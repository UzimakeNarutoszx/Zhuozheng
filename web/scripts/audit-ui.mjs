#!/usr/bin/env node
// UI / 分享信息 / 移动端回归检查（拙政观景）。
// 不把 Playwright 写进仓库依赖：用环境变量提供模块与浏览器即可。
//   PLAYWRIGHT_MODULE=/path/to/playwright-core \
//   CHROMIUM_PATH="/path/to/chrome" npm run audit:ui -- --base http://127.0.0.1:4173/zhuozheng/
// 检查：横向溢出、逐路由 title、OG/描述/canonical、移动端导航点击目标、skip-link 可聚焦。
// 退出码：0 全过；1 有失败；2 缺少 Playwright。
import process from 'node:process'
import { createRequire } from 'node:module'

function parseArgs(argv) {
  const out = {}
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (!arg.startsWith('--')) continue
    const [flag, ...rest] = arg.slice(2).split('=')
    const value = rest.length > 0 ? rest.join('=') : argv[i + 1]
    if (rest.length === 0) i += 1
    out[flag] = value
  }
  return out
}

const args = parseArgs(process.argv.slice(2))
if (args.help || args.h) {
  console.log(`Usage: node scripts/audit-ui.mjs [--base URL] [--routes home,methods,...] [--widths 1440,390,360] [--json path]
Env: PLAYWRIGHT_MODULE=<module>, CHROMIUM_PATH=<executable>`)
  process.exit(0)
}
const base = (args.base || 'http://127.0.0.1:4173/zhuozheng/').replace(/\/?$/, '/')
const origin = new URL(base).origin
const routes = (args.routes || 'home,methods,studio,login,mine,ask').split(',').map(item => item.trim()).filter(Boolean)
const widths = (args.widths || '1440,390,360').split(',').map(Number).filter(Number.isFinite)
const jsonPath = args.json || null

const require = createRequire(import.meta.url)

async function loadPlaywright() {
  const candidates = [process.env.PLAYWRIGHT_MODULE, 'playwright', 'playwright-core'].filter(Boolean)
  for (const name of candidates) {
    try {
      return name.startsWith('/') ? require(name) : await import(name)
    } catch {
      /* 试下一个 */
    }
  }
  console.error('缺少 Playwright。安装 playwright 或设置 PLAYWRIGHT_MODULE 指向 playwright-core，例如：')
  console.error('  PLAYWRIGHT_MODULE=/tmp/pw/node_modules/playwright-core CHROMIUM_PATH="/path/to/Chromium" node scripts/audit-ui.mjs')
  process.exit(2)
}

const { chromium } = await loadPlaywright()
const launchOptions = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
let browser
try {
  browser = await chromium.launch(launchOptions)
} catch (error) {
  console.error(`无法启动 Chromium：${error.message}`)
  console.error('请设置 CHROMIUM_PATH 指向本机 Chromium/Chrome，或运行 npx playwright install chromium。')
  process.exit(2)
}
const context = await browser.newContext()
const page = await context.newPage()

const urlFor = route => (route === 'home' ? base : `${base}#${route}`)
const failures = []
const results = []
let skipChecked = false

function check(condition, label, detail, record) {
  if (condition) return
  failures.push({ label, detail })
  record.failures.push(`${label}${detail ? `: ${detail}` : ''}`)
}

for (const width of widths) {
  await page.setViewportSize({ width, height: 900 })
  for (const route of routes) {
    const record = { route, width, failures: [] }
    await page.goto(urlFor(route), { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForTimeout(700)
    const state = await page.evaluate(() => {
      const meta = name => document.querySelector(`meta[name="${name}"]`)?.content || null
      const prop = name => document.querySelector(`meta[property="${name}"]`)?.content || null
      return {
        title: document.title,
        description: meta('description'),
        ogTitle: prop('og:title'),
        ogImage: prop('og:image'),
        canonical: document.querySelector('link[rel="canonical"]')?.href || null,
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        navHeights: [...document.querySelectorAll('.site-nav nav button')].map(el => Math.round(el.getBoundingClientRect().height)),
      }
    })
    Object.assign(record, state)
    check(state.scrollWidth <= state.innerWidth + 1, '横向溢出', `${state.scrollWidth} > ${state.innerWidth}`, record)
    check(Boolean(state.title), 'title 为空', '', record)
    check(Boolean(state.ogTitle), '缺少 og:title', '', record)
    check(Boolean(state.description), '缺少 description', '', record)
    check(Boolean(state.canonical) && state.canonical.startsWith(origin), 'canonical 缺失或跨域', state.canonical || '', record)
    if (width < 700) {
      const tooSmall = state.navHeights.filter(height => height < 40)
      check(state.navHeights.length > 0 && tooSmall.length === 0, '移动端导航点击目标 <40px', JSON.stringify(state.navHeights), record)
    }
    if (!skipChecked && route === routes[0]) {
      skipChecked = true
      await page.keyboard.press('Tab')
      await page.waitForTimeout(450)
      const skip = await page.evaluate(() => {
        const active = document.activeElement
        const rect = active.getBoundingClientRect()
        return { cls: active.className, tag: active.tagName, visible: rect.top >= 0 && rect.bottom <= innerHeight, text: (active.textContent || '').trim() }
      })
      record.skipLink = skip
      check(skip.tag === 'A' && String(skip.cls).includes('skip-link'), 'skip-link 未作为首个 Tab 落点', JSON.stringify(skip), record)
      check(skip.visible, 'skip-link 聚焦后不可见', JSON.stringify(skip), record)
      await page.keyboard.press('Enter')
      await page.waitForTimeout(300)
      const main = await page.evaluate(() => ({ id: document.activeElement.id, hash: location.hash }))
      record.skipTarget = main
      check(main.id === 'main', 'skip-link 未把焦点移到 main', JSON.stringify(main), record)
    }
    results.push(record)
    const status = record.failures.length === 0 ? 'PASS' : `FAIL (${record.failures.length})`
    console.log(`${String(width).padEnd(5)} #${route.padEnd(12)} ${status}`)
    for (const failure of record.failures) console.log(`        - ${failure}`)
  }
}

const titles = [...new Set(results.map(item => item.title).filter(Boolean))]
if (titles.length !== routes.length) {
  failures.push({ label: '逐路由 title 不唯一', detail: `${titles.length}/${routes.length}` })
}

if (jsonPath) {
  const { writeFile } = await import('node:fs/promises')
  await writeFile(jsonPath, `${JSON.stringify({ base, routes, widths, results, failures }, null, 2)}\n`)
}

await browser.close()
console.log(`\n${failures.length === 0 ? 'audit-ui: OK' : `audit-ui: ${failures.length} 项失败`}（${routes.length} 路由 × ${widths.length} 宽度）`)
if (failures.length > 0) {
  for (const failure of failures) console.log(`  - ${failure.label}${failure.detail ? `: ${failure.detail}` : ''}`)
  process.exit(1)
}
