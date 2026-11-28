// 5 个观察点。lat/lng 是 GCJ-02，取的是园内真实建筑位置：
// 水面 → 荷风四面亭、远香堂、窗洞 → 梧竹幽居、廊桥 → 小飞虹、植物 → 待霜亭。
// place 是地名（图上小标志显示它），name 是页面里用的手法对象名。
// labelSide 决定地名朝哪边让位，避免 5 个地名在图中间互相压住。
export const gardenPoints = [
  { id: 'water', name: '水面', place: '荷风四面亭', labelSide: 'west', lat: 31.32434, lng: 120.62833, methodId: 'borrow', image: '/assets/garden/garden-002.jpg', thumb: '/assets/optimized/garden/garden-002-480.webp', text: '水面把天空、建筑与植物连在一起。' },
  { id: 'hall', name: '远香堂', place: '远香堂', labelSide: 'south', lat: 31.32406, lng: 120.62875, methodId: 'opposition', image: '/assets/garden/method-opposition-waterfront.jpg', thumb: '/assets/optimized/garden/method-opposition-waterfront-480.webp', text: '从停留点望向水面，寻找空间另一端的回应。' },
  { id: 'window', name: '窗洞', place: '梧竹幽居', labelSide: 'east', lat: 31.32454, lng: 120.62917, methodId: 'frame', image: '/assets/garden/method-frame-hexagonal.jpg', thumb: '/assets/optimized/garden/method-frame-hexagonal-480.webp', text: '开口把景色裁成画面，也限定了观看的位置。' },
  { id: 'bridge', name: '廊桥', place: '小飞虹', labelSide: 'west', lat: 31.3241, lng: 120.62845, methodId: 'screen', image: '/assets/garden/method-screen-zhuiyun.jpg', thumb: '/assets/optimized/garden/method-screen-zhuiyun-480.webp', text: '转折与遮挡让下一处景色延迟出现。' },
  { id: 'plant', name: '植物', place: '待霜亭', labelSide: 'north', lat: 31.32448, lng: 120.62893, methodId: 'leak', image: '/assets/garden/method-leak-lattice.jpg', thumb: '/assets/optimized/garden/method-leak-lattice-480.webp', text: '疏密有致的枝叶让景色只露出一部分。' }
]
