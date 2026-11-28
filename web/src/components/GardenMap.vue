<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L from 'leaflet'
import { gardenPoints } from '../data/garden-points.js'
import { PLAN_IMAGE, planLatLng } from '../data/garden-plan.js'
import { assetUrl } from '../utils/assets.js'

const emit = defineEmits(['open'])
const props = defineProps({
  pointList: { type: Boolean, default: true },
  pointCounts: { type: Object, default: () => ({}) },
  label: { type: String, default: '拙政园中部及西部平面图与造景观察点' }
})

// 平面图是固定的一张图，用 CRS.Simple（像素坐标）铺，不需要经纬度，也不会去请求任何底图服务。
const PLAN_URL = `${assetUrl(PLAN_IMAGE.src)}?v=${PLAN_IMAGE.version}`
const PLAN_BOUNDS = [[0, 0], [PLAN_IMAGE.height, PLAN_IMAGE.width]]

const mapElement = ref(null)
const ready = ref(false)

const listPoints = computed(() => gardenPoints.map((point, index) => ({ ...point, index })))
const markerLatLng = point => {
  const { lat, lng } = planLatLng(point)
  return [lat, lng]
}

function pointCount(pointId) {
  const count = Number(props.pointCounts?.[pointId] || 0)
  return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0
}
function tooltipFor(point) {
  const count = pointCount(point.id)
  const base = `${point.place} · ${point.name}`
  return count ? `${base} · 我的作品 ${count} 幅` : `${base} · 点击查看这一处的造景手法`
}
function markerIcon(point) {
  const count = pointCount(point.id)
  const badge = count ? `<i>${count}</i>` : ''
  // 图上建筑与编号已经很密，标记只留一个赭石小点 + 地名，不再放照片卡片。
  return L.divIcon({
    className: `garden-pin garden-pin--${point.labelSide || 'east'}`,
    html: `<span class="garden-pin__inner"><span class="garden-pin__dot">${badge}</span><span class="garden-pin__name">${point.place}</span></span>`,
    // 根节点给一个 16×16 的可点区域（0×0 的 divIcon 在自动化/键盘下会被当成不可见）
    iconSize: [16, 16],
    iconAnchor: [8, 8]
  })
}
function markerTitle(point) {
  return `${point.place}（${point.name}）`
}

let map
let planLayer = null
let resizeObserver = null
let resizeTimer = null
const markers = []

function syncZoomRange() {
  if (!map) return
  // 以「整张图刚好放进容器」的缩放为最小缩放：再缩小就只剩四周的纸边了。
  const fitZoom = map.getBoundsZoom(PLAN_BOUNDS, false)
  map.setMinZoom(fitZoom)
  map.setMaxZoom(fitZoom + 2.5)
}
function refreshMapSize() {
  if (!map || !mapElement.value) return
  map.invalidateSize({ pan: false, animate: false })
}
function scheduleMapRefresh(delay = 120) {
  clearTimeout(resizeTimer)
  resizeTimer = setTimeout(refreshMapSize, delay)
}
function refreshMarkers() {
  for (const entry of markers) {
    entry.marker.setIcon(markerIcon(entry.point))
    entry.marker.setTooltipContent(tooltipFor(entry.point))
    entry.marker.options.title = markerTitle(entry.point)
  }
}

onMounted(() => {
  map = L.map(mapElement.value, {
    crs: L.CRS.Simple,
    zoomControl: false,
    attributionControl: false,
    // 连续缩放：0.25 的吸附会把「整张图入框」的缩放取整，图会缩在容器中央留大边
    zoomSnap: 0,
    scrollWheelZoom: false,
    maxBoundsViscosity: 0.7,
    minZoom: -3
  })
  planLayer = L.imageOverlay(PLAN_URL, PLAN_BOUNDS, { className: 'garden-plan-image', interactive: false }).addTo(map)
  // 图纸外的留白限制在一屏的 1/4 内，避免把图拖丢。
  const padX = PLAN_IMAGE.width * 0.08
  const padY = PLAN_IMAGE.height * 0.08
  map.setMaxBounds([[-padY, -padX], [PLAN_IMAGE.height + padY, PLAN_IMAGE.width + padX]])

  // 桌面端把整张图放进容器；窄屏整张图会缩成一小条，改成贴合 5 个观察点，
  // 图和地名才读得清，其余部分靠手势平移。
  const narrow = typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches
  const pointsBounds = L.latLngBounds(gardenPoints.map(markerLatLng))
  if (narrow) map.fitBounds(pointsBounds, { paddingTopLeft: [40, 46], paddingBottomRight: [104, 46], animate: false })
  else map.fitBounds(PLAN_BOUNDS, { padding: [6, 6], animate: false })
  syncZoomRange()

  for (const point of gardenPoints) {
    const marker = L.marker(markerLatLng(point), {
      icon: markerIcon(point),
      keyboard: true,
      riseOnHover: true,
      title: markerTitle(point),
      alt: `${point.place}：${point.name}`
    }).addTo(map)
    marker.on('click', () => emit('open', point.methodId))
    // Leaflet 只在部分浏览器里把 Enter 转成 click；这里显式补上键盘激活
    const element = marker.getElement()
    if (element) {
      element.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar') {
          event.preventDefault()
          emit('open', point.methodId)
        }
      })
    }
    marker.bindTooltip(tooltipFor(point), { direction: 'top', offset: [0, -12], opacity: 1 })
    markers.push({ point, marker })
  }

  ready.value = true
  requestAnimationFrame(refreshMapSize)
  setTimeout(refreshMapSize, 300)
  if (typeof ResizeObserver !== 'undefined' && mapElement.value) {
    resizeObserver = new ResizeObserver(() => scheduleMapRefresh())
    resizeObserver.observe(mapElement.value)
  }
})

watch(() => props.pointCounts, refreshMarkers, { deep: true })

onBeforeUnmount(() => {
  clearTimeout(resizeTimer)
  markers.length = 0
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
  if (map) map.remove()
  map = undefined
  planLayer = null
})
</script>

<template>
  <div class="garden-map-shell">
    <div class="garden-map-frame">
      <div ref="mapElement" class="garden-map" :class="{ 'is-ready': ready }" role="application" :aria-label="props.label"></div>
    </div>
    <p class="garden-plan-credit">
      {{ PLAN_IMAGE.credit }} · 点击图上的小标志，看它对应哪一种造景手法
    </p>
    <div v-if="props.pointList" class="map-point-list" aria-label="造景观察点列表">
      <button v-for="point in listPoints" :key="point.id" type="button" @click="emit('open', point.methodId)">
        <span><em>{{ point.index + 1 }}</em>{{ point.name }}</span>
        <small>{{ point.place }} · {{ point.text }}</small>
      </button>
    </div>
  </div>
</template>
