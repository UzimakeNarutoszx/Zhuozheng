import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { gardenPoints } from '../src/data/garden-points.js'

// 纯逻辑内联在组件里，这里按标记抽出纯函数块在 Node 中求值，直接测真实实现。
const mapSource = await readFile(new URL('../src/components/GardenMap.vue', import.meta.url), 'utf8')
const pureBlock = mapSource.match(/\/\* PURE_HELPERS_START[\s\S]*?\*\/([\s\S]*?)\/\* PURE_HELPERS_END \*\//)
assert.ok(pureBlock, 'GardenMap.vue 缺少 PURE_HELPERS 标记，纯函数无法被测试')
const pureExports = [
  'TILE_SOURCES', 'TILE_PRECONNECT_HOSTS', 'TILE_ERROR_LIMIT', 'TILE_TIMEOUT_MS',
  'GARDEN_CENTER', 'FALLBACK_PADDING', 'createTileState', 'gardenBounds', 'latLngToPercent',
  'advanceTileState', 'wgs84ToGcj02', 'gcj02ToWgs84', 'coordForSource'
]
const pureModule = await import(`data:text/javascript;base64,${Buffer.from(`${pureBlock[1]}\nexport { ${pureExports.join(', ')} }`).toString('base64')}`)
const {
  TILE_SOURCES, TILE_PRECONNECT_HOSTS, TILE_ERROR_LIMIT, TILE_TIMEOUT_MS,
  createTileState, gardenBounds, latLngToPercent, advanceTileState,
  wgs84ToGcj02, gcj02ToWgs84, coordForSource
} = pureModule

function clickErrors(times, state = createTileState()) {
  let next = state
  for (let i = 0; i < times; i += 1) next = advanceTileState(next, { type: 'tileerror' })
  return next
}
const lastIndex = TILE_SOURCES.length - 1

test('底图源都是国内可访问的 OSM 镜像，并把 Esri 的高缩放占位图挡在原生层级外', () => {
  assert.equal(TILE_SOURCES.length, 4)
  assert.equal(TILE_SOURCES[0].id, 'osm-de')
  assert.match(TILE_SOURCES[0].url, /^https:\/\/tile\.openstreetmap\.de\/\{z\}\/\{x\}\/\{y\}\.png$/)
  assert.equal(TILE_SOURCES[1].id, 'osm-fr')
  assert.match(TILE_SOURCES[1].url, /^https:\/\/a\.tile\.openstreetmap\.fr\/osmfr\/\{z\}\/\{x\}\/\{y\}\.png$/)
  assert.equal(TILE_SOURCES[2].id, 'esri')
  // 官方 OSM 在国内连不上，不能再用
  for (const source of TILE_SOURCES) {
    assert.doesNotMatch(source.url, /^https:\/\/tile\.openstreetmap\.org\//, '官方 OSM 在国内不可达')
    assert.match(source.url, /^https:\/\//, `${source.id} 必须走 https`)
    assert.ok(source.attribution, `${source.id} 需要版权署名`)
    assert.ok(!/[?&](?:key|token|apikey)=/i.test(source.url), `${source.id} 不能内置 key`)
    assert.ok(['wgs84', 'gcj02'].includes(source.crs))
  }
  // Esri 在 z17+ 会返回 "Map data not yet available" 占位图 → 原生层级只到 16
  assert.equal(TILE_SOURCES[2].maxNativeZoom, 16)
  assert.ok(TILE_SOURCES[2].maxNativeZoom < TILE_SOURCES[2].maxZoom)
  // 最后兜底用高德（GCJ-02），保证 OSM/Esri 全挂时地图不空白
  assert.equal(TILE_SOURCES[3].id, 'amap')
  assert.equal(TILE_SOURCES[3].crs, 'gcj02')
  assert.equal(TILE_SOURCES[3].maxNativeZoom, 18)
  assert.match(TILE_SOURCES[3].url, /^https:\/\/webrd0\{s\}\.is\.autonavi\.com\/appmaptile\?/)
  assert.equal(TILE_SOURCES[3].subdomains, '1234')
  for (const host of TILE_PRECONNECT_HOSTS) {
    assert.ok(TILE_SOURCES.some(source => source.url.replace('{s}', '1').startsWith(host)), `${host} 没有对应的瓦片源`)
  }
  assert.match(mapSource, /maxNativeZoom: source\.maxNativeZoom/)
  assert.equal(TILE_TIMEOUT_MS, 8000)
  assert.ok(TILE_ERROR_LIMIT >= 2 && TILE_ERROR_LIMIT <= 5)
})

test('GCJ-02 与 WGS-84 互转：园内偏移约 400-500m，往返误差可忽略', () => {
  const gcj = { lat: 31.3243, lng: 120.6293 }
  const wgs = gcj02ToWgs84(gcj.lat, gcj.lng)
  const dy = (gcj.lat - wgs.lat) * 111320
  const dx = (gcj.lng - wgs.lng) * 111320 * Math.cos((gcj.lat * Math.PI) / 180)
  const offset = Math.hypot(dx, dy)
  assert.ok(offset > 300 && offset < 800, `园内 GCJ/WGS 偏移应在 300-800m，实际 ${offset.toFixed(0)}m`)
  const back = wgs84ToGcj02(wgs.lat, wgs.lng)
  assert.ok(Math.abs(back.lat - gcj.lat) < 1e-6 && Math.abs(back.lng - gcj.lng) < 1e-6)
  // 境外坐标原样返回，不做偏移
  assert.deepEqual(gcj02ToWgs84(48.85, 2.35), { lat: 48.85, lng: 2.35 })
})

test('coordForSource 按瓦片坐标系换算：OSM/Esri（WGS-84）要偏移，GCJ 源直用', () => {
  const point = gardenPoints[0]
  const wgs = coordForSource(point.lat, point.lng, TILE_SOURCES[0])
  assert.notEqual(wgs.lat, point.lat)
  assert.notEqual(wgs.lng, point.lng)
  const gcj = coordForSource(point.lat, point.lng, { crs: 'gcj02' })
  assert.deepEqual(gcj, { lat: point.lat, lng: point.lng })
})

test('经纬度包围盒完整覆盖园内点位并留出边距', () => {
  const bounds = gardenBounds(gardenPoints)
  const lats = gardenPoints.map(point => point.lat)
  const lngs = gardenPoints.map(point => point.lng)
  assert.ok(bounds.latMin < Math.min(...lats))
  assert.ok(bounds.latMax > Math.max(...lats))
  assert.ok(bounds.lngMin < Math.min(...lngs))
  assert.ok(bounds.lngMax > Math.max(...lngs))
  assert.ok(bounds.latMax > bounds.latMin && bounds.lngMax > bounds.lngMin)
  const empty = gardenBounds([])
  assert.ok(Number.isFinite(empty.latMin) && Number.isFinite(empty.lngMax))
})

test('经纬度到百分比是线性映射：东→x 增大、北→y 减小', () => {
  const bounds = { latMin: 0, latMax: 10, lngMin: 100, lngMax: 110 }
  assert.deepEqual(latLngToPercent({ lat: 2.5, lng: 107.5 }, bounds), { x: 75, y: 75 })
  assert.deepEqual(latLngToPercent({ lat: 10, lng: 100 }, bounds), { x: 0, y: 0 })
  assert.deepEqual(latLngToPercent({ lat: 0, lng: 110 }, bounds), { x: 100, y: 100 })
  const gardenBox = gardenBounds(gardenPoints)
  const midLat = (Math.min(...gardenPoints.map(p => p.lat)) + Math.max(...gardenPoints.map(p => p.lat))) / 2
  const midLng = (Math.min(...gardenPoints.map(p => p.lng)) + Math.max(...gardenPoints.map(p => p.lng))) / 2
  const middle = latLngToPercent({ lat: midLat, lng: midLng }, gardenBox)
  assert.ok(Math.abs(middle.x - 50) < 0.001 && Math.abs(middle.y - 50) < 0.001)
  for (const point of gardenPoints) {
    const percent = latLngToPercent(point, gardenBox)
    assert.ok(Number.isFinite(percent.x) && Number.isFinite(percent.y))
    assert.ok(percent.x >= 0 && percent.x <= 100 && percent.y >= 0 && percent.y <= 100)
    assert.ok(percent.x > 5 && percent.x < 95 && percent.y > 5 && percent.y < 95)
  }
})

test('越界经纬度夹到 0-100，避免卡片跑出降级图', () => {
  const bounds = { latMin: 0, latMax: 10, lngMin: 0, lngMax: 10 }
  assert.deepEqual(latLngToPercent({ lat: 99, lng: 99 }, bounds), { x: 100, y: 0 })
  assert.deepEqual(latLngToPercent({ lat: -99, lng: -99 }, bounds), { x: 0, y: 100 })
  assert.deepEqual(latLngToPercent({ lat: NaN, lng: undefined }, bounds), { x: 50, y: 50 })
})

test('状态机：主源失败后顺着源列表降级，全部失败才 failed，retry 回主源', () => {
  let state = createTileState()
  assert.equal(state.status, 'loading')
  assert.equal(state.sourceIndex, 0)
  state = clickErrors(1, state)
  assert.equal(state.sourceIndex, 0)
  for (let index = 1; index < TILE_SOURCES.length; index += 1) {
    state = clickErrors(TILE_ERROR_LIMIT, state)
    assert.equal(state.sourceIndex, index, `第 ${index} 个源应被启用`)
    assert.equal(state.status, 'loading')
    assert.equal(state.backupTried, true)
  }
  state = clickErrors(TILE_ERROR_LIMIT, state)
  assert.equal(state.status, 'failed', '所有源都失败才进入失败态')
  const generationBefore = state.generation
  state = advanceTileState(state, { type: 'retry' })
  assert.equal(state.status, 'loading')
  assert.equal(state.sourceIndex, 0)
  assert.equal(state.backupTried, false)
  assert.equal(state.errors, 0)
  assert.equal(state.generation, generationBefore + 1)
  state = advanceTileState(state, { type: 'tileload' })
  assert.equal(state.status, 'ready')
})

test('超时同样顺着源列表降级，全部超时才 failed', () => {
  let state = createTileState()
  for (let index = 1; index < TILE_SOURCES.length; index += 1) {
    state = advanceTileState(state, { type: 'timeout' })
    assert.equal(state.sourceIndex, index)
    assert.equal(state.status, 'loading')
  }
  state = advanceTileState(state, { type: 'timeout' })
  assert.equal(state.status, 'failed')
  state = advanceTileState(state, { type: 'tileload' })
  assert.equal(state.status, 'failed', '失败后迟到的瓦片不应悄悄恢复')
  state = advanceTileState(state, { type: 'retry' })
  state = advanceTileState(state, { type: 'tileload' })
  assert.equal(state.status, 'ready')
})

test('全部瓦片报错（含 load 但零成功）也顺着源列表降级', () => {
  let state = createTileState()
  for (let index = 1; index < TILE_SOURCES.length; index += 1) {
    state = advanceTileState(state, { type: 'allerror' })
    assert.equal(state.sourceIndex, index)
  }
  state = advanceTileState(state, { type: 'allerror' })
  assert.equal(state.status, 'failed')
})

test('ready 之后忽略迟到的失败事件，但允许手动 retry', () => {
  let state = advanceTileState(createTileState(), { type: 'tileload' })
  assert.equal(state.status, 'ready')
  assert.equal(advanceTileState(state, { type: 'tileerror' }), state)
  assert.equal(advanceTileState(state, { type: 'timeout' }), state)
  assert.equal(advanceTileState(state, { type: 'allerror' }), state)
  state = advanceTileState(state, { type: 'retry' })
  assert.equal(state.status, 'loading')
  assert.equal(state.sourceIndex, 0)
})

test('点位都带让位方向，5 张照片卡片不会叠在一起', () => {
  const sides = new Set(['north', 'south', 'east', 'west'])
  assert.equal(gardenPoints.length, 5)
  for (const point of gardenPoints) {
    assert.ok(sides.has(point.photoSide), `${point.name} 缺少合法的 photoSide`)
    assert.ok(point.thumb || point.image, `${point.name} 需要照片`)
  }
  assert.match(mapSource, /garden-pin--\$\{point\.photoSide/)
  assert.match(mapSource, /class="garden-pin__card"/)
  assert.match(mapSource, /class="garden-pin__dot"/)
  assert.match(mapSource, /keyboard: true/)
})

test('切到高德兜底时点位用 GCJ-02，OSM/Esri 时用 WGS-84', () => {
  assert.match(mapSource, /function applySourceCoords\(source\)/)
  assert.match(mapSource, /applySourceCoords\(source\)/)
  assert.match(mapSource, /entry\.marker\.setLatLng/)
  assert.match(mapSource, /maxNativeZoom: source\.maxNativeZoom/)
})

test('组件在 failed 时渲染不依赖网络的降级图，并在成功时隐藏', () => {
  assert.match(mapSource, /v-else-if="tileState\.status === 'failed'" class="map-fallback"/)
  assert.match(mapSource, /class="map-fallback-art"/)
  assert.match(mapSource, /fallbackPoints = gardenPoints\.map\(point => \(\{ point, \.\.\.latLngToPercent\(point, fallbackBounds\) \}\)\)/)
  assert.match(mapSource, /:style="\{ left: item\.x \+ '%', top: item\.y \+ '%' \}"/)
  assert.doesNotMatch(mapSource.slice(mapSource.indexOf('class="map-fallback"'), mapSource.indexOf('class="map-live')), /<img\b/)
  assert.match(mapSource, /地图加载失败，点击重试/)
  assert.match(mapSource, /地图已加载/)
  assert.match(mapSource, /aria-live="polite"/)
  assert.match(mapSource, /layer\.on\('tileerror'/)
  assert.match(mapSource, /TILE_TIMEOUT_MS\)/)
  assert.match(mapSource, /ensurePreconnect/)
  assert.match(mapSource, /startTileCycle\(next\.sourceIndex\)/)
})

test('状态类加在外层：Vue 不能 patch Leaflet 自己维护的 class', () => {
  assert.match(mapSource, /<div class="garden-map-frame" :class="\{ 'is-degraded': tileState\.status === 'failed' \}">/)
  const mapTag = mapSource.match(/<div ref="mapElement"[^>]*>/)
  assert.ok(mapTag)
  assert.match(mapTag[0], /class="garden-map"/)
  assert.doesNotMatch(mapTag[0], /:class=/)
  assert.match(mapSource, /\.garden-map-frame\.is-degraded :deep\(\.leaflet-control-container\) \{ display: none; \}/)
})
