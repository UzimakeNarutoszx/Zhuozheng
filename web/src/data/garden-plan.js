// 底图：教材里的《拙政园中部及西部平面图》。
// 图片已按站点纸本配色重新处理（去扫描底色、统一墨色），并裁掉了图例与图注；
// 平面图本身的方向以图上的指北针为准（这张图不是正北朝上）。
// 点位坐标用图片百分比表示：x 从左到右、y 从上到下，0-1。
export const PLAN_IMAGE = {
  src: '/assets/garden/plan-zhongbu-xibu.webp',
  // 图片文件名固定、缓存又长，换图时必须改版本号，否则浏览器会用旧图
  version: '20261128-color',
  width: 2334,
  height: 1398,
  credit: '底图：拙政园中部及西部平面图（教材插图，已获授权；本站填色）'
}

// 图片百分比 -> 图片像素
export function planPixel(point) {
  return {
    x: (point.plan?.x ?? 0.5) * PLAN_IMAGE.width,
    y: (point.plan?.y ?? 0.5) * PLAN_IMAGE.height
  }
}

// 图片像素 -> Leaflet CRS.Simple 坐标（该坐标系 y 轴向上，所以要把图片 y 翻过来）
export function planLatLng(point) {
  const { x, y } = planPixel(point)
  return { lat: PLAN_IMAGE.height - y, lng: x }
}
