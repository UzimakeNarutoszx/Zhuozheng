import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { gardenPoints } from '../src/data/garden-points.js'
import { PLAN_IMAGE, planLatLng, planPixel } from '../src/data/garden-plan.js'

const componentSource = await readFile(new URL('../src/components/GardenMap.vue', import.meta.url), 'utf8')

test('底图是本地的教材平面图，不再请求任何在线瓦片服务', () => {
  const lower = componentSource.toLowerCase()
  for (const host of ['autonavi', 'openstreetmap', 'tile.', 'amap', 'webrd']) {
    assert.ok(!lower.includes(host), `组件里不应再出现瓦片服务 ${host}`)
  }
  assert.match(componentSource, /imageOverlay/)
  assert.match(componentSource, /CRS\.Simple/)
  assert.match(componentSource, /assetUrl\(PLAN_IMAGE\.src\)\}\?v=\$\{PLAN_IMAGE\.version\}/)
  assert.match(PLAN_IMAGE.src, /^\/assets\/garden\/[\w-]+\.webp$/)
  assert.ok(PLAN_IMAGE.version, '换图要带版本号，避免长缓存拿旧图')
})

test('平面图文件存在，并且保留教材署名', async () => {
  const file = new URL(`../public${PLAN_IMAGE.src}`, import.meta.url)
  const info = await stat(file)
  assert.ok(info.size > 150 * 1024, '底图应是有足够分辨率的位置图，而不是占位图')
  const head = await readFile(file, { encoding: null })
  assert.equal(head.subarray(0, 4).toString('ascii'), 'RIFF')
  assert.equal(head.subarray(8, 12).toString('ascii'), 'WEBP')
  assert.match(PLAN_IMAGE.credit, /教材插图/)
  assert.match(PLAN_IMAGE.credit, /授权/)
})

test('画布尺寸与图片比例符合原始扫描（2334 × 1398）', () => {
  assert.equal(PLAN_IMAGE.width, 2334)
  assert.equal(PLAN_IMAGE.height, 1398)
  const aspect = PLAN_IMAGE.width / PLAN_IMAGE.height
  assert.ok(aspect > 1.6 && aspect < 1.7, `平面图比例应为横长形，当前 ${aspect.toFixed(2)}`)
})

test('5 个观察点都落在图纸可点区域内，并避开图框边距', () => {
  assert.equal(gardenPoints.length, 5)
  for (const point of gardenPoints) {
    assert.ok(point.plan && Number.isFinite(point.plan.x) && Number.isFinite(point.plan.y), `${point.place} 缺少平面图坐标`)
    assert.ok(point.plan.x > 0.05 && point.plan.x < 0.95, `${point.place} 的 x 太靠边，容易被裁掉`)
    assert.ok(point.plan.y > 0.08 && point.plan.y < 0.92, `${point.place} 的 y 太靠边，容易被裁掉`)
  }
})

test('点位不重叠：任意两点在图上至少隔开 4% 的图宽', () => {
  for (let i = 0; i < gardenPoints.length; i += 1) {
    for (let j = i + 1; j < gardenPoints.length; j += 1) {
      const a = planPixel(gardenPoints[i])
      const b = planPixel(gardenPoints[j])
      const distance = Math.hypot(a.x - b.x, a.y - b.y) / PLAN_IMAGE.width
      assert.ok(distance > 0.04, `${gardenPoints[i].place} 与 ${gardenPoints[j].place} 太近（${(distance * 100).toFixed(1)}%）`)
    }
  }
})

test('图片像素与 Leaflet 坐标互相对得上（y 轴翻转一次）', () => {
  for (const point of gardenPoints) {
    const pixel = planPixel(point)
    const latlng = planLatLng(point)
    assert.ok(Math.abs(latlng.lng - pixel.x) < 1e-9)
    assert.ok(Math.abs(latlng.lat - (PLAN_IMAGE.height - pixel.y)) < 1e-9)
    assert.ok(latlng.lat >= 0 && latlng.lat <= PLAN_IMAGE.height)
    assert.ok(latlng.lng >= 0 && latlng.lng <= PLAN_IMAGE.width)
  }
})

test('地名与手法名完整、让位方向合法', () => {
  const sides = new Set(['east', 'west', 'north', 'south'])
  const places = new Set()
  const names = new Set()
  for (const point of gardenPoints) {
    assert.ok(point.name && point.place && point.text && point.methodId)
    assert.ok(sides.has(point.labelSide), `${point.place} 的 labelSide 不合法`)
    places.add(point.place)
    names.add(point.name)
  }
  assert.equal(places.size, gardenPoints.length, '地名应唯一')
  assert.equal(names.size, gardenPoints.length, '手法对象名应唯一')
})

test('组件保留可访问性与交互约定', () => {
  assert.match(componentSource, /role="application"/)
  assert.match(componentSource, /aria-label="造景观察点列表"/)
  assert.match(componentSource, /keyboard: true/, '标记要能用键盘聚焦')
  assert.match(componentSource, /bindTooltip/)
  assert.match(componentSource, /emit\('open'/)
  assert.match(componentSource, /ResizeObserver/)
  assert.match(componentSource, /invalidateSize/)
  assert.match(componentSource, /garden-plan-credit/)
})
