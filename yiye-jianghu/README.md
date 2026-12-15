# 一叶江湖 · Yiye Jianghu

一幅可以行舟的山水画。轻点江面，让小舟驶向落霞。打开「听江」，沿水面划过，涟漪就会奏出一串琴音。

![落霞下，一叶乌篷船驶过江面](docs/sunset.jpg)

| 烟雨 · 桥下半篙春水 | 雪夜 · 千山共此微明 |
| :---: | :---: |
| ![细雨中的水乡与石桥](docs/rain.jpg) | ![月下雪山与河灯](docs/snow.jpg) |

## 打开画卷

下载后，用浏览器打开 [index.html](index.html)。这一个文件包含页面、画作和声音合成代码，可以单独保存，离线运行。无需安装依赖或启动服务器。

| 操作 | 鼠标或触屏 | 键盘 |
| --- | --- | --- |
| 行舟 | 点击江面或沿水面拖动 | ← / → |
| 切换落霞、烟雨、雪夜 | 选择左下角的画境 | 1 / 2 / 3 |
| 开关琴声和环境声 | 选择「听江」或「静音」 | M |
| 放河灯 | 选择「放河灯」，可写下心愿或留白 | L |
| 隐藏或恢复界面 | 选择眼睛图标，轻点画面恢复 | 空格 |
| 切换全屏 | 选择全屏图标，需浏览器支持 | F |
| 保存 PNG 壁纸 | 选择「存画」 | S |

初始静音。心愿只在当前页面的内存中短暂停留，不会上传或写入浏览器存储。壁纸保留当前画面比例，长边为 3840 像素。存画时会隐藏题字和按钮，仍在江上的心愿会出现在图片里。

## 发布到 GitHub Pages

- **独立仓库**　把本目录的内容放在仓库根目录，让 `index.html` 与 `README.md` 同级。在 **Settings → Pages** 选择 **Deploy from a branch**，选定实际使用的分支和 `/(root)`，保存后从 Pages 页面打开站点。
- **已有站点**　保留整个 `yiye-jianghu/` 文件夹，放到已发布的静态目录中。通过原站点地址下的 `yiye-jianghu/` 访问。若只想发布网页，复制本项目的 `index.html` 到该子目录即可。保留原站点的首页和许可证。

详见 [GitHub Pages 发布源配置](https://docs.github.com/zh/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。

## 修改与构建

日常修改放在 `src/` 和 `assets/`。使用 Node.js 18 或更高版本，在本目录运行下面的命令。构建脚本只用 Node.js 内置模块。

```sh
node scripts/build.mjs
node scripts/build.mjs --check
```

第一条命令重新生成 `index.html`，会覆盖对成品的手工修改。第二条只检查脚本语法、图片标记、许可证和成品是否与源码一致。发布时请将更新后的 `index.html` 一同提交。

| 文件 | 修改位置 |
| --- | --- |
| `src/page.html`、`src/style.css` | 按钮、弹窗和响应式布局 |
| `src/landscape.js` | 题诗、岸线、镜头取景、江面反光和雨雪 |
| `src/boat.js` | Canvas 2D 船体、倒影、涟漪、河灯和题字 |
| `src/audio.js` | Web Audio 五声音阶、旋律、泛音和环境声 |
| `src/app.js` | 动画计时、行舟逻辑、触控、快捷键和导出 |
| `assets/` | 三幅 WebP 底画与黑白书法题字 |
| `scripts/build.mjs` | 按既定顺序合并脚本，并内嵌样式、图片与许可证 |

例如，修改 `src/landscape.js` 中的 `poems` 就能换题诗。每景两列，每列六字最适合现有版式。更换底画后，可调整同一文件中的 `bank`，让水面特效与新岸线对齐。

## 素材与许可

三幅底画和书法题字使用 OpenAI 图像生成工具制作，见[生成提示词](docs/image-prompts.txt)。舟灯、飞鸟和天气由 Canvas 实时绘制，琴声与环境声由浏览器实时合成。界面使用系统字体。

本项目采用 [MIT 许可证](LICENSE)。单文件网页中也保留了完整的许可声明。

