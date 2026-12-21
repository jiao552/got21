# 余晖禁区 · LAST LIGHT

原创单人浏览器 FPS。黄昏林地、废弃营地、自动拾取补给和不断收缩的安全区；击落全部 8 架无人机即获胜。无需账号、下载额外素材或安装依赖。

## 游玩

直接打开 `index.html`，点击「进入禁区」。推荐使用当前版本的 Edge、Chrome、Firefox 或 Safari；移动设备建议横屏。

- **电脑：** WASD 或方向键移动，Shift 冲刺，鼠标瞄准，左键或空格开火，R 换弹，Esc / P 暂停。也可用 J/L 左右瞄准、I/K 上下瞄准。若浏览器不允许锁定鼠标，可按住左键拖动瞄准，用空格开火。
- **触屏：** 左侧摇杆移动，拖动右半屏瞄准，按住「开火」连续射击，轻触「换弹」；左上角可暂停。
- 绿色箱恢复生命，黄色箱补充弹药；小地图标出安全区和附近的无人机，地面的黄线标记安全区边界。切换标签页会自动暂停。

## GitHub Pages

把本目录里的文件放到 GitHub 仓库根目录。在仓库的 **Settings → Pages** 选择 **Deploy from a branch**，指定发布分支（通常为 `main`）和 `/(root)`，然后保存。部署成功后，访问 Pages 设置显示的 URL 即可开始游戏。游戏使用相对路径，适用于 `https://<用户名>.github.io/<仓库名>/`。

## 测试与实现

游戏用原生 HTML、CSS、JavaScript 和 Canvas 2D 光线投射渲染，音效由 Web Audio 合成。没有联网、资源 CDN 或构建步骤。

运行 `node --test test/core.test.cjs` 可检查运动、碰撞、命中、补给、换弹和胜负结算逻辑。使用 Node.js 22 或更新版本时，可运行 `node test/run-browser.cjs "浏览器可执行文件的路径"`，以无头 Chrome 或 Edge 在仓库子路径下验证游戏首页和键鼠、触控操作。发布后，也可访问公开站点下的 `test/browser.html` 运行同样的冒烟测试。
