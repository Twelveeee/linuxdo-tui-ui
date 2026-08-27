# Linux DO · TUI Shell

Tampermonkey userscript：给 [linux.do](https://linux.do/) 增加可切换的 TUI 外观、命令行和键鼠导航。脚本只改变呈现与导航入口，登录、搜索、通知、点赞、回复、草稿、上传和提交仍由 Discourse 原生逻辑处理。

## 界面预览

### 列表页

保留 Discourse 原生链接和更新机制，同时提供 TUI 信息层级、键盘选择态与鼠标操作。

![Linux DO TUI 列表页](./docs/images/list.jpg)

### 详情页

正文、媒体与帖子操作继续使用原生节点；`j/k` 可选择楼层，`r/R` 可进入原生回复流程。

![Linux DO TUI 详情页](./docs/images/detail.jpg)

### 命令面板

按 `/` 打开命令面板，使用 `↑/↓` 选择命令、Enter 执行、Tab 补全。

![Linux DO TUI 命令面板](./docs/images/command.jpg)

## 安装

1. 安装 Tampermonkey。
2. 点击 **[安装 Linux DO · TUI Shell](https://raw.githubusercontent.com/Twelveeee/linuxdo-tui-ui/main/linuxdo-tui.user.js)**。
3. 在 Tampermonkey 安装页面确认安装。
4. 打开 <https://linux.do/>；首次安装默认使用 Codex Mono。

如果浏览器直接显示源码，可以在 Tampermonkey 中新建脚本，将根目录 [`linuxdo-tui.user.js`](./linuxdo-tui.user.js) 的完整内容粘贴并保存。脚本会通过仓库 `main` 分支上的构建产物检查更新。

## 交互

- `/` 打开命令输入，`↑/↓` 选择候选，Enter 执行，Tab 补全，Escape 取消；Ctrl+↑/Ctrl+↓ 浏览历史。
- `j/k` 或方向键选择列表/楼层，Enter 打开话题。
- `gg/G` 到当前已加载的首项/末项。
- PageUp/PageDown 整页移动，Ctrl+u/Ctrl+d 半页移动。
- `r` 回复当前话题，`R` 回复选中楼层。
- 输入框、搜索、composer 进入 INSERT；非输入弹层和 IME 组词期间也不劫持按键。
- 鼠标点击列表行空白区可打开话题；标题、作者、分类、标签和原生按钮仍保持各自行为。
- 中屏可从底栏打开稳定的主题摘要浮层，手机为全宽 bottom sheet；原生 timeline 在 TUI 模式隐藏，`Escape` 关闭并返回触发按钮。

命令包括：`/latest`、`/hot`、`/new`、`/unread`、`/top`、`/categories`、`/refresh`、`/tag`、`/search`、`/open`、`/reply [楼层]`、`/back`、`/forward`、`/theme`、`/density`、`/media`、`/native`、`/tui`、`/help`。旧的 `:` 前缀仍可解析，但不再作为主快捷键。

`/refresh` 点击 Discourse 当前视图已有的原生更新提示，将新话题或更新合并进列表；没有更新提示时只显示状态，不会整页重载。

正常导航优先点击站内原生链接并走 Discourse SPA，不需要手动刷新。找不到原生入口时才退回普通 URL 导航。

## 外观与降级

- Codex Mono：默认的克制深色 TUI。
- Operator Amber：暖色串口终端。
- Paper TTY：日间浅色终端纸张。
- Follow linux.do：跟随站点深浅色。

外观 palette 还可以切换 Compact/Comfortable、Inline/Focus/Links 媒体模式和 Native/TUI 内容模式。Native 模式会卸载列表与详情增强，恢复原生顶栏控件，只保留底部模式 / 命令入口便于输入 `/tui`。

关键 Discourse DOM 不存在时，对应模块会停止并保留原生页面；正文 `.cooked` 与 composer textarea 从不被复制或替换。
详情页的基础排版直接作用于原生 `.topic-post`，并为楼层号预留固定空间；这样 Discourse 虚拟滚动回收楼层节点时，增强前后不会因高度变化造成明显跳动。

## 开发

需要 Node.js 22 或更高版本。

```bash
npm install
npm run build
npm run check
npm run test:visual
```

`npm run test:live` 是可选的只读实站 smoke：访问列表并通过首个原生话题链接进入详情，不登录、不点赞、不发帖、不回复。运行时没有第三方依赖、远程字体、统计或额外 API 请求。

视觉回归会先重建根目录当前的 `linuxdo-tui.user.js`，再由 Chromium 把这份产物注入真实 Discourse 结构 fixture；不直接引用未构建的源码。桌面主基线为 `1920×1200`，另有 `2560×1440`、`1024×768` 和 `390×844` 回归。

若站点拦截无头浏览器，可用 `LINUXDO_SMOKE_BROWSERS=chrome LINUXDO_SMOKE_HEADED=1 npm run test:live` 启动本机稳定版 Chrome 复测。
实站 smoke 默认使用 `1920×1200`，也可通过 `LINUXDO_SMOKE_WIDTH` / `LINUXDO_SMOKE_HEIGHT` 调整。

## 兼容与声明

首发目标为近期 Chromium + Tampermonkey。Chrome Manifest V3 下可能出现极短的首屏样式闪现，但失败时不得遮挡原生页面。

MIT License。本项目参考并派生自 [Twelveeee/linuxdo-vscode-ui](https://github.com/Twelveeee/linuxdo-vscode-ui) 与 [czm15053/linuxdo-idea-ui](https://github.com/czm15053/linuxdo-idea-ui)，保留原署名。本项目是社区制作的非官方脚本，与 linux.do、OpenAI 或 Codex 均无隶属关系；“Codex”仅用于描述视觉参考，不使用相关标识。

## 友链

- [linux.do](https://linux.do/)
