# 拙政观景

独立的拙政园造景手法互动出版网站。

## 启动

日常使用：双击项目根目录的 `启动拙政观景.command`，它会启动或复用前后端并打开 `http://127.0.0.1:4173/`。详见 [项目启动说明](../README.md)。

首次安装前端依赖：

```bash
npm install
```

手动开发时可运行 `npm run dev -- --host 127.0.0.1 --port 4173 --strictPort`，并另行启动后端。不要直接双击 `index.html`；开发入口需要由 Vite 提供模块资源。

## 构建

```bash
npm run build
npm run preview
```

正式图片、来源和许可记录位于 `public/sources/`。首页与「游园观察」用的底图是教材《拙政园中部及西部平面图》（图 7-135）插图，经使用者确认已获教材授权；文件在 `public/assets/garden/plan-zhongbu-xibu.webp`，已裁掉图例与图注并按站点纸本配色重新处理。Leaflet 以 `CRS.Simple` 按图片像素铺图，不联网加载任何瓦片；5 个观察点在 `src/data/garden-points.js` 里以图片百分比记录，改图后只需重标这 5 个坐标。图下保留「教材插图，已获授权」署名。网站不依赖项目外部目录。

## UI 回归检查

`scripts/audit-ui.mjs` 把分享信息、移动端点击目标与 skip-link 的检查固化成脚本，可对本地 preview 或线上运行。Playwright 不写进仓库依赖，用环境变量提供：

```bash
PLAYWRIGHT_MODULE=/path/to/playwright-core \
CHROMIUM_PATH="/path/to/Chromium" \
npm run audit:ui -- --base https://jianwen.xin/zhuozheng/ --json /tmp/audit-ui.json
```

默认检查 `home,methods,studio,login,mine,ask` 六路由、`1440/390/360` 三档宽度：横向溢出、逐路由 title、og:title/description/canonical、移动端导航高度 ≥40px、skip-link 首个 Tab 可见并把焦点移到 `main`。退出码 0/1/2 分别是全过/有失败/缺 Playwright。
