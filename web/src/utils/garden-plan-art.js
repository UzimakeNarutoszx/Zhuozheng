import {
  PLAN_BOUNDS, PLAN_ISLANDS, PLAN_LABELS, PLAN_LANDMARKS, PLAN_PATHS, PLAN_SIZE,
  PLAN_STREAMS, PLAN_TREES, PLAN_WATER, project
} from '../data/garden-plan.js'

// 平面示意图的配色（纸本 + 淡青 + 赭石），深一点的水色让水系先被看见。
const C = {
  paper: '#f5efe1',
  land: '#eef0d8',
  water: '#c6dbd2',
  waterEdge: '#a6c1b6',
  island: '#f3ecd8',
  islandEdge: '#d3c6a9',
  hill: '#e6ead0',
  path: '#cbbda1',
  wall: '#d8cbb1',
  ink: '#8b7f68',
  inkDeep: '#6d6453',
  cloth: '#efe2c9'
}

const n = value => Number(value.toFixed(1))

// 用固定参数的有机多边形画洲岛与山体，避免路径一眼看出是椭圆。
function organic(cx, cy, rx, ry, rot = 0, wobble = 0.12, seed = 1) {
  const points = []
  const count = 12
  for (let i = 0; i < count; i += 1) {
    const angle = (i / count) * Math.PI * 2
    const drift = 1 + Math.sin(i * 2.3 + seed) * wobble + Math.cos(i * 1.7 + seed * 2) * wobble * 0.5
    const px = Math.cos(angle) * rx * drift
    const py = Math.sin(angle) * ry * drift
    const rad = (rot * Math.PI) / 180
    points.push([cx + px * Math.cos(rad) - py * Math.sin(rad), cy + px * Math.sin(rad) + py * Math.cos(rad)])
  }
  let d = `M${n(points[0][0])},${n(points[0][1])}`
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count]
    const p1 = points[i]
    const p2 = points[(i + 1) % count]
    const p3 = points[(i + 2) % count]
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${n(c1[0])},${n(c1[1])} ${n(c2[0])},${n(c2[1])} ${n(p2[0])},${n(p2[1])}`
  }
  return `${d} Z`
}

// 建筑符号：亭（内外双框）、堂（长框带前廊）、楼（框内两道楼板线）、
// 榭（临水方框 + 圆窗）、舫（舟形）。
function building(kind, x, y) {
  if (kind === 'pavilion') {
    const s = 21
    return `<g class="plan-bld"><rect x="${n(x - s / 2)}" y="${n(y - s / 2)}" width="${s}" height="${s}"/><rect x="${n(x - s / 6)}" y="${n(y - s / 6)}" width="${n(s / 3)}" height="${n(s / 3)}"/></g>`
  }
  if (kind === 'hall') {
    const w = 52
    const h = 28
    return `<g class="plan-bld"><rect x="${n(x - w / 2)}" y="${n(y - h / 2)}" width="${w}" height="${h}"/><path d="M${n(x - w / 2 + 8)},${n(y - h / 2)} V${n(y + h / 2)} M${n(x + w / 2 - 8)},${n(y - h / 2)} V${n(y + h / 2)}"/></g>`
  }
  if (kind === 'storey') {
    const w = 38
    const h = 24
    return `<g class="plan-bld"><rect x="${n(x - w / 2)}" y="${n(y - h / 2)}" width="${w}" height="${h}"/><path d="M${n(x - w / 2)},${n(y - 3)} H${n(x + w / 2)} M${n(x - w / 2)},${n(y + 5)} H${n(x + w / 2)}"/></g>`
  }
  if (kind === 'waterside') {
    const s = 20
    return `<g class="plan-bld"><rect x="${n(x - s / 2)}" y="${n(y - s / 2)}" width="${s}" height="${s}"/><circle cx="${n(x)}" cy="${n(y)}" r="6" fill="none"/></g>`
  }
  if (kind === 'bridge') {
    const w = 24
    return `<g class="plan-bridge"><path d="M${n(x - w)},${n(y - w * 0.6)} L${n(x + w)},${n(y + w * 0.6)} M${n(x - w)},${n(y + w * 0.6)} L${n(x + w)},${n(y - w * 0.6)}"/></g>`
  }
  // boat
  return `<g class="plan-bld" transform="rotate(-16 ${n(x)} ${n(y)})"><path d="M${n(x - 30)},${n(y)} Q${n(x)},${n(y - 14)} ${n(x + 30)},${n(y)} Q${n(x)},${n(y + 14)} ${n(x - 30)},${n(y)} Z"/><path d="M${n(x - 20)},${n(y)} H${n(x + 18)}"/></g>`
}

// 树丛：用固定伪随机序列播撒，保证每次渲染一致（也方便测试）。
function trees() {
  const out = []
  let seed = 17
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648
    return seed / 2147483648
  }
  for (const [cx, cy, count, radius] of PLAN_TREES) {
    for (let i = 0; i < count; i += 1) {
      const x = cx + (rand() - 0.5) * radius * 5.6
      const y = cy + (rand() - 0.5) * radius * 4
      const r = radius * (0.55 + rand() * 0.5)
      out.push(`<circle class="plan-tree" cx="${n(x)}" cy="${n(y)}" r="${n(r)}"/><circle cx="${n(x)}" cy="${n(y)}" r="1.6" fill="#b8c8a4"/>`)
    }
  }
  return out.join('')
}

// 生成整张底图的 SVG 字符串：组件把它塞进 <img> 的 data URI，
// 同时 tests 直接对返回的字符串做断言（不依赖浏览器）。
export function planSvgMarkup() {
  const { width, height } = PLAN_SIZE
  const scaleBarMeters = 50
  // 50 米在画布上的长度：画布宽度对应经度跨度在该纬度上的实际距离
  const metersPerUnit = ((PLAN_BOUNDS.lngMax - PLAN_BOUNDS.lngMin) * 111320 * Math.cos((PLAN_BOUNDS.latMax * Math.PI) / 180)) / width
  const barWidth = n(scaleBarMeters / metersPerUnit)

  const stains = [
    [280, 180, 320, 150, 0.3], [980, 120, 280, 120, 0.22], [1620, 220, 300, 140, 0.24],
    [420, 700, 300, 130, 0.2], [1180, 760, 340, 150, 0.22], [180, 520, 260, 120, 0.18]
  ].map(([cx, cy, rx, ry, o]) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#eee3ce" opacity="${o}" filter="url(#plan-soft)"/>`).join('')

  const water = [
    ...PLAN_WATER.map(item => {
      const d = item.d || organic(item.cx, item.cy, item.rx, item.ry, item.rot, 0.12, item.seed || 2)
      return `<path class="plan-water" d="${d}"/>`
    }),
    ...PLAN_STREAMS.map(s => `<path d="${s.d}" fill="none" stroke="url(#plan-hatch)" stroke-width="${s.width}" stroke-linecap="round"/><path d="${s.d}" fill="none" stroke="${C.waterEdge}" stroke-width="${s.width}" stroke-linecap="round" opacity=".55"/>`)
  ].join('')

  const islands = PLAN_ISLANDS.map((island, index) => `<path class="plan-island" d="${organic(island.cx, island.cy, island.rx, island.ry, island.rot, 0.1, index + 3)}"/>`).join('')

  const hills = [
    organic(764, 300, 168, 96, -6, 0.14, 9),
    organic(1200, 372, 132, 74, 8, 0.16, 4),
    organic(640, 186, 150, 62, -4, 0.16, 6)
  ].map(d => `<path class="plan-hill" d="${d}"/>`).join('')

  const walkways = PLAN_PATHS.map(d => `<path class="plan-path" d="${d}"/>`).join('')

  const buildings = PLAN_LANDMARKS.map(landmark => {
    const { x, y } = project(landmark.lat, landmark.lng)
    return building(landmark.kind, x, y)
  }).join('')

  // 浅色地名：只标几处好认的建筑，观察点的地名留给 HTML 小标志，避免两套文字打架
  const labelById = new Map(PLAN_LANDMARKS.map(item => [item.id, item]))
  const contextLabels = PLAN_LABELS.map(label => {
    const landmark = labelById.get(label.id)
    if (!landmark) return ''
    const { x, y } = project(landmark.lat, landmark.lng)
    return `<text class="plan-label" x="${n(x + label.dx)}" y="${n(y + label.dy)}" text-anchor="middle">${label.id}</text>`
  }).join('')

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="拙政园中部平面示意图">`,
    `<defs>`,
    `<filter id="plan-soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="18"/></filter>`,
    `<pattern id="plan-hatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><rect width="12" height="12" fill="#e4efe7"/><path d="M0,0 V12" stroke="#b4ccc1" stroke-width="1.5"/></pattern>`,
    `<style>`,
    `.plan-water{fill:url(#plan-hatch);stroke:${C.waterEdge};stroke-width:1.6}`,
    `.plan-island{fill:${C.island};stroke:${C.islandEdge};stroke-width:1.8}`,
    `.plan-hill{fill:${C.hill};opacity:.9}`,
    `.plan-path{fill:none;stroke:${C.path};stroke-width:5;stroke-dasharray:1 10;stroke-linecap:round;stroke-linejoin:round}`,
    `.plan-bld rect,.plan-bld path,.plan-bld circle{fill:none;stroke:${C.ink};stroke-width:1.8;stroke-linejoin:round}`,
    `.plan-bld rect:first-child{fill:#f1e7d2}`,
    `.plan-bridge path{fill:none;stroke:${C.ink};stroke-width:3.6;stroke-linecap:round}`,
    `.plan-tree{fill:none;stroke:#b8c8a4;stroke-width:1.6}`,
    `.plan-note{font-family:"Songti SC","Noto Serif SC",serif;fill:${C.inkDeep};font-size:20px;letter-spacing:.08em}`,
    `.plan-label{font-family:"Songti SC","Noto Serif SC",serif;fill:#8b8168;font-size:21px;letter-spacing:.06em;opacity:.9}`,
    `</style>`,
    `</defs>`,
    `<rect width="${width}" height="${height}" fill="${C.paper}"/>`,
    stains,
    hills,
    water,
    islands,
    walkways,
    buildings,
    trees(),
    contextLabels,
    `<text class="plan-note" x="66" y="86" font-size="21" letter-spacing=".2em">拙政园中部 · 平面示意</text>`,
    `<g opacity=".72" transform="translate(${n(width - 90)},96)"><path d="M0,-34 L9,13 L0,4 L-9,13 Z" fill="${C.inkDeep}"/><text class="plan-note" x="0" y="44" text-anchor="middle" font-size="18">北</text></g>`,
    `<g opacity=".8" transform="translate(70,${n(height - 58)})"><path d="M0,0 H${barWidth}" stroke="${C.inkDeep}" stroke-width="3"/><path d="M0,-7 V7 M${barWidth},-7 V7" stroke="${C.inkDeep}" stroke-width="3"/><text class="plan-note" x="${n(barWidth / 2)}" y="30" text-anchor="middle" font-size="17">50 米</text></g>`,
    `<rect x="26" y="26" width="${n(width - 52)}" height="${n(height - 52)}" fill="none" stroke="#d9cdb4" stroke-width="1.4"/>`,
    `<rect x="34" y="34" width="${n(width - 68)}" height="${n(height - 68)}" fill="none" stroke="#e6dcc6" stroke-width="1"/>`,
    `<text class="plan-note" x="${n(width - 66)}" y="${n(height - 46)}" text-anchor="end" font-size="15" opacity=".55">据公开园林资料重绘 · 非测绘</text>`,
    `</svg>`
  ].join('')
}
