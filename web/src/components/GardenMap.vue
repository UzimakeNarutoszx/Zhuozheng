<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import L from 'leaflet'
import { gardenPoints } from '../data/garden-points.js'
import { PLAN_BOUNDS } from '../data/garden-plan.js'
import { planSvgMarkup } from '../utils/garden-plan-art.js'

const emit = defineEmits(['open'])
const props = defineProps({
  pointList: { type: Boolean, default: true },
  pointCounts: { type: Object, default: () => ({}) },
  label: { type: String, default: '拙政园中部平面示意图与造景观察点' }
})

// 底图是运行时生成的 SVG（不联网、不失真、可换配色），用 data URI 交给 Leaflet 铺在经纬度范围上。
const PLAN_IMAGE = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(planSvgMarkup())}`
const PLAN_LATLNG = [[PLAN_BOUNDS.latMin, PLAN_BOUNDS.lngMin], [PLAN_BOUNDS.latMax, PLAN_BOUNDS.lngMax]]
// 允许在图纸外再拖一点，避免边缘点位被卡在容器边。
const PAN_PADDING = [0.00045, 0.0009]

const mapElement = ref(null)
const ready = ref(false)

const listPoints = computed(() => gardenPoints.map((point, index) => ({ ...point, index })))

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
  // 只用一个小点 + 地名，不再放照片卡片：图上有 13 个建筑符号，标记再大就糊成一片。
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
  const fitZoom = map.getBoundsZoom(PLAN_LATLNG, false, L.point(16, 16))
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
    zoomControl: false,
    scrollWheelZoom: false,
    attributionControl: false,
    zoomSnap: 0.25,
    maxBoundsViscosity: 0.7,
    // 图纸本身最远只放到能看到 1 个点位的尺度，再放大就只剩线条了。
    minZoom: 0
  })
  planLayer = L.imageOverlay(PLAN_IMAGE, PLAN_LATLNG, { className: 'garden-plan-image', interactive: false }).addTo(map)
  // 图纸外的留白限制在一屏的 1/3 以内，避免用户把图拖丢。
  const latSpan = PLAN_BOUNDS.latMax - PLAN_BOUNDS.latMin
  const lngSpan = PLAN_BOUNDS.lngMax - PLAN_BOUNDS.lngMin
  map.setMaxBounds([
    [PLAN_BOUNDS.latMin - latSpan * PAN_PADDING[0] * 1000, PLAN_BOUNDS.lngMin - lngSpan * PAN_PADDING[1] * 1000],
    [PLAN_BOUNDS.latMax + latSpan * PAN_PADDING[0] * 1000, PLAN_BOUNDS.lngMax + lngSpan * PAN_PADDING[1] * 1000]
  ])
  // 桌面端把整张图放进容器；窄屏整张图会缩成一小条，改成贴合 5 个观察点的范围，
  // 图例和地名才读得清，其余部分靠手势平移。
  const narrow = typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches
  const pointsBounds = L.latLngBounds(gardenPoints.map(point => [point.lat, point.lng]))
  if (narrow) map.fitBounds(pointsBounds, { paddingTopLeft: [40, 46], paddingBottomRight: [104, 46], animate: false })
  else map.fitBounds(PLAN_LATLNG, { padding: [8, 8], animate: false })
  syncZoomRange()

  for (const point of gardenPoints) {
    const marker = L.marker([point.lat, point.lng], {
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
    <div v-if="props.pointList" class="map-point-list" aria-label="造景观察点列表">
      <button v-for="point in listPoints" :key="point.id" type="button" @click="emit('open', point.methodId)">
        <span><em>{{ point.index + 1 }}</em>{{ point.name }}</span>
        <small>{{ point.place }} · {{ point.text }}</small>
      </button>
    </div>
  </div>
</template>
