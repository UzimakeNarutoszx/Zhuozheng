import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gardenPoints } from '../src/data/garden-points.js'
import { PLAN_BOUNDS, PLAN_LANDMARKS, PLAN_SIZE, PLAN_WATER, project } from '../src/data/garden-plan.js'
import { planSvgMarkup } from '../src/utils/garden-plan-art.js'

const componentSource = await readFile(new URL('../src/components/GardenMap.vue', import.meta.url), 'utf8')

test('平面图是本地生成的 SVG，不再依赖任何在线瓦片服务', () => {
  const lower = componentSource.toLowerCase()
  for (const host of ['autonavi', 'openstreetmap', 'tile.', 'amap', 'webrd']) {
    assert.ok(!lower.includes(host), `组件里不应再出现瓦片服务 ${host}`)
  }
  assert.match(componentSource, /data:image\/svg\+xml/)
  assert.match(componentSource, /planSvgMarkup/)
})

test('画布与经纬度是线性映射：西北角落在 (0,0)，东南角落在 (宽,高)', () => {
  const nw = project(PLAN_BOUNDS.latMax, PLAN_BOUNDS.lngMin)
  const se = project(PLAN_BOUNDS.latMin, PLAN_BOUNDS.lngMax)
  assert.ok(Math.abs(nw.x) < 1e-6 && Math.abs(nw.y) < 1e-6, '西北角应是画布原点')
  assert.ok(Math.abs(se.x - PLAN_SIZE.width) < 1e-6, '东南角 x 应等于画布宽度')
  assert.ok(Math.abs(se.y - PLAN_SIZE.height) < 1e-6, '东南角 y 应等于画布高度')
  // 东在右、南在下
  assert.ok(project(PLAN_BOUNDS.latMax, PLAN_BOUNDS.lngMax).x > project(PLAN_BOUNDS.latMax, PLAN_BOUNDS.lngMin).x)
  assert.ok(project(PLAN_BOUNDS.latMin, PLAN_BOUNDS.lngMin).y > project(PLAN_BOUNDS.latMax, PLAN_BOUNDS.lngMin).y)
})

test('5 个观察点都在图纸范围内，并落在对应建筑上', () => {
  assert.equal(gardenPoints.length, 5)
  const landmarks = new Map(PLAN_LANDMARKS.map(item => [item.id, item]))
  for (const point of gardenPoints) {
    const pos = project(point.lat, point.lng)
    assert.ok(pos.x > 0 && pos.x < PLAN_SIZE.width, `${point.place} 的 x 应在图纸内`)
    assert.ok(pos.y > 0 && pos.y < PLAN_SIZE.height, `${point.place} 的 y 应在图纸内`)
    const landmark = landmarks.get(point.place)
    assert.ok(landmark, `${point.place} 应该出现在建筑清单里`)
    assert.equal(landmark.lat, point.lat, `${point.place} 的纬度要和建筑符号一致`)
    assert.equal(landmark.lng, point.lng, `${point.place} 的经度要和建筑符号一致`)
  }
})

test('地名不重复、让位方向合法，避免小标志互相压住', () => {
  const sides = new Set(['east', 'west', 'north', 'south'])
  assert.equal(new Set(gardenPoints.map(point => point.place)).size, gardenPoints.length, '地名应唯一')
  for (const point of gardenPoints) {
    assert.ok(sides.has(point.labelSide), `${point.place} 的 labelSide 不合法`)
    assert.ok(point.name && point.place, '每个点都要有手法名和地名')
  }
  // 5 个点两两之间至少留出 6 个画布单位，否则地名会挤在一起
  for (let i = 0; i < gardenPoints.length; i += 1) {
    for (let j = i + 1; j < gardenPoints.length; j += 1) {
      const a = project(gardenPoints[i].lat, gardenPoints[i].lng)
      const b = project(gardenPoints[j].lat, gardenPoints[j].lng)
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 6, `${gardenPoints[i].place} 与 ${gardenPoints[j].place} 太近`)
    }
  }
})

test('园内建筑清单都落在图纸内，图框不会被符号压住', () => {
  assert.ok(PLAN_LANDMARKS.length >= 10, '平面图要标出足够多的园内建筑')
  for (const landmark of PLAN_LANDMARKS) {
    const { x, y } = project(landmark.lat, landmark.lng)
    assert.ok(x > 20 && x < PLAN_SIZE.width - 20, `${landmark.id} 离左右图框太近`)
    assert.ok(y > 20 && y < PLAN_SIZE.height - 20, `${landmark.id} 离上下图框太近`)
  }
})

test('主水面路径的坐标都落在画布附近，没有跑飞的坐标', () => {
  assert.ok(PLAN_WATER.length >= 2, '至少要有中部主水面和东部水池')
  const numbers = PLAN_WATER.find(item => item.d).d.match(/-?\d+(?:\.\d+)?/g).map(Number)
  for (let i = 0; i < numbers.length; i += 2) {
    assert.ok(numbers[i] >= -20 && numbers[i] <= PLAN_SIZE.width + 20, '水面 x 超出画布')
    assert.ok(numbers[i + 1] >= -20 && numbers[i + 1] <= PLAN_SIZE.height + 20, '水面 y 超出画布')
  }
})

test('平面图 SVG：无外链、有比例尺/指北针/非测绘声明，且是确定性的', () => {
  const svg = planSvgMarkup()
  assert.match(svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
  assert.match(svg, /viewBox="0 0 2000 958"/)
  assert.ok(!/https?:\/\/(?!www\.w3\.org)/.test(svg), '底图不能引用外部资源')
  assert.ok(svg.includes('plan-hatch'), '水系用斜线填充，和实色块区分')
  assert.ok(svg.includes('class="plan-water"'))
  assert.ok(svg.includes('class="plan-bld"'))
  assert.ok(svg.includes('50 米'))
  assert.ok(svg.includes('>北<'))
  assert.ok(svg.includes('非测绘'))
  assert.ok(svg.includes('拙政园中部'))
  assert.equal(planSvgMarkup(), planSvgMarkup(), '同一份几何两次渲染应完全一致')
})

test('组件保留可访问性与交互约定', () => {
  assert.match(componentSource, /role="application"/)
  assert.match(componentSource, /aria-label="造景观察点列表"/)
  assert.match(componentSource, /keyboard: true/, '标记要能用键盘聚焦')
  assert.match(componentSource, /bindTooltip/)
  assert.match(componentSource, /emit\('open'/)
  assert.match(componentSource, /ResizeObserver/)
  assert.match(componentSource, /invalidateSize/)
})
