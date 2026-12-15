# 深蓝回响 · Abyssal Echoes

驾驶海灵号穿过珊瑚廊道、幽光深窟与曙光遗迹，在 624 米航程中挑战 12 道信标环。

![深蓝回响游戏画面](cover.jpg)

## 直接游玩

[下载单文件游戏](https://github.com/zjr3301-hash/nocode/raw/refs/heads/main/abyssal-echoes/index.html)，用支持 WebGL 2 的 Chrome 或 Edge 打开。游戏内置模型、场景与合成音效，离线可玩。

## 驾驶

潜航器自动前进。用 WASD、方向键或拖动屏幕控制方向，菱形准星变青时就对准了光环。按住空格或加速按钮消耗能量。Esc 暂停，F 全屏，M 切换声音。

穿环回复 25% 能量，穿过圆心回复 40% 并短时提速。漏环加时 3 秒。最佳成绩和航迹保存在当前浏览器，清除本地数据后会丢失。自动巡航不计成绩。进入艇库即可旋转、缩放和更换涂装。

## 从源码构建

使用 Node.js 22 或更高版本，在本项目目录 `abyssal-echoes/`运行

```sh
npm ci
npm run build
```

生成的 index.html 可单独部署到静态网站。src/main.js 负责航行逻辑，src/ui.html 定义界面。场景、艇库、海洋生物、潜航器、信标、后期效果和声音均在 src 下独立实现。渲染使用 Three.js，其 MIT 许可声明已嵌入生成文件。

## 开源许可

本项目采用 [MIT 许可](LICENSE)。
