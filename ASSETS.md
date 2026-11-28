# 资源与许可

- `web/public` 内 JPG / PNG / WebP / ICO：公开版程序绘制的抽象园林示意图，非实景照片，无人物、无 EXIF，CC0-1.0。
- `web/public/assets/motion`：由上述示意图制作的无声动态示意，无真人素材，CC0-1.0。
- `docs/media/cloud-*.png`：云服务器正式产品 `http://8.147.110.194/garden/` 的实拍界面截图，仅作成果展示。
- `docs/media/promo-v2-poster.jpg`：正式宣传片 v2 缩略图；有声视频通过 GitHub Release 链接展示，未将原始视频复制进 Git。
- 上述真实产品截图、宣传片及缩略图中的摄影、设计、声音等素材不按 MIT 或 CC0 重新授权，权利归各原权利人；不能从代码开源推导出这些媒体可自由再利用。展示范围不得扩张至真人肖像、学生身份或私人账户资料。
- `docs/media/home.png`、`methods.png`、`studio.png` 与 `demo.mp4` 为早期清理源码界面演示，使用程序绘制素材；无声轮播不是当前主宣传片。详细边界见 `docs/MEDIA.md`。
- 原虚拟角色 GLB 未分发，避免将原设计的权利边界混入本版；界面改为公开版自行绘制的抽象 SVG 花窗，按 MIT 许可。`blender/` 保留项目构建脚本，不包含模型二进制。
- 前端依赖 Vue、Vite、Leaflet、Three.js、markdown-it，以及 Python 依赖，保留各上游许可；通过包管理器安装，未把依赖源码捆绑进仓库。
- 在线底图：主源高德地图（© 高德地图，GCJ-02，地名纯中文）；备用 OpenStreetMap 德国 / 法国镜像（© OpenStreetMap contributors）与 Esri World Street Map（Tiles © Esri）。均联网加载并按各服务条款使用；切到非高德源时点位会自动换算 WGS-84。

清理源码运行资源未包含原项目的实拍、学生作品、研究报告、原始视频与 Blender 工程二进制；其园林案例配图为示意而非现场证据。文档中另行提供的正式产品截图和宣传片缩略图仅展示实际部署成果，许可边界独立于源码。

原创应用实现与项目脚本使用根目录 MIT LICENSE（Copyright 2026 ENS）；不扩张至任何第三方资产。
