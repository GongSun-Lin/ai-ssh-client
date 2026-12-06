# WaliSSH

一个 VS Code 风格的 SSH 工作台，基于 **Tauri 2 + React 19 + TypeScript + Vite + Zustand** 构建。

主界面由顶部标题栏、左侧资源管理器、中间终端和右侧 AI 对话面板组成。主题色由 `themeStore` 统一管理，支持 4 套主题；终端颜色与字体随主题/设置实时联动。SSH 连接配置的增删改查、连接/断开以及交互式终端已对接 `walissh-server`（后端 JSch 建立真实连接，前端使用 xterm.js 渲染 PTY）；SFTP 传输和 AI 回复仍为本地模拟。

## 界面结构

### 顶部标题栏

- 折叠 / 展开左侧面板
- 添加 SSH 连接
- 当前连接信息与快速连接菜单（分组、状态、编辑、删除、添加）
- 终端 / AI 助手面板开关
- 设置入口与桌面窗口控制

### 左侧面板

- **新建目录**：在远程文件树中创建文件夹
- **SFTP 传输**：展开传输队列，支持上传 / 下载的任务演示与进度
- **设置**：打开设置弹窗
- 远程文件树：分组展开、文件选择、路径面包屑、SFTP 状态
- 三个面板（左侧、终端、AI）可独立显示 / 隐藏；面板之间有拖拽条，支持鼠标拖拽和方向键调整宽度

### 中间区域

- 多会话终端标签、快速连接、连接 / 断开 / 重连
- 命令历史、清屏、自动滚动、服务器信息条
- 演示命令：`help`、`ls`、`cd`、`pwd`、`whoami`、`hostname`、`uname`、`uptime`、`date`、`df`、`free`、`ps`、`systemctl`、`docker ps`、`tail`、`journalctl`、`cat`、`echo`、`ping`、`exit`
- 字体族和字号来自设置，实时生效

### 右侧 AI 面板

- AI 消息居左、用户消息居右
- 底部输入框：发送、智能体选择、新建对话
- 历史对话、建议问题、Markdown / 代码块与复制
- 当前服务器上下文标签
- 顶部展示当前大模型提供商与模型名称
- 宽度可拖拽（320–620px）

## 主题与设置

### `themeStore`

`src/stores/themeStore.ts` 是唯一的界面颜色来源，定义了 4 套主题：

| 主题 | 标签 | 风格 |
| --- | --- | --- |
| `dark` | VS Code Dark | 经典 VS Code 深色主题 |
| `light` | 浅色 | 明亮的浅色主题 |
| `midnight` | GitHub Dark | GitHub 风格深色主题 |
| `forest` | 森林 | 绿色调的护眼主题 |

每套主题包含 UI 颜色令牌和独立的终端颜色令牌（背景、正文、提示符、路径、成功 / 错误等）。切换主题时，`applyTheme()` 会把 CSS 变量写入 `documentElement`，终端、代码块、AI 对话、文件树和弹窗全部同步变化。主题选择持久化在 `localStorage`（`walissh.theme.v1`）。

`src/App.css` 中不再硬编码颜色值，只使用 `var(--…)` 与基于主题变量的 `color-mix()`。

### 设置弹窗

- **大模型**：Anthropic Claude / OpenAI / DeepSeek / 自定义模型；每个提供商可独立保存 API 密钥、Base URL、模型名称
- **外观**：4 套主题卡片，点击即时切换，带预览缩略图
- **终端**：字体族与字号（11–20px），实时预览
- **关于**：版本、技术栈、当前主题 / 模型、快捷键与演示说明

设置持久化在 `localStorage`（`walissh.settings.v1`）。

## 快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Ctrl + B` | 显示 / 隐藏左侧面板 |
| `Ctrl + J` | 显示 / 隐藏终端 |
| `Ctrl + Alt + B` | 显示 / 隐藏 AI 面板 |
| `Ctrl + ,` | 打开设置 |
| `Ctrl + Shift + N` | 新建 AI 对话 |
| `Ctrl + 反引号` | 聚焦终端输入 |
| `Enter` | 执行命令 / 发送消息 |
| `Shift + Enter` | 输入框换行 |
| `Ctrl + L` | 清空当前终端 |

## 运行

先启动后端 `walissh-server`（开发环境默认 `http://localhost:8101`），再启动客户端：

```bash
npm install
npm run dev        # 浏览器开发：http://localhost:1420
npm run tauri-dev  # Tauri 桌面窗口
npm run build      # TypeScript 检查 + 生产构建
```

后端地址可通过 `VITE_API_BASE_URL` 覆盖，默认值为 `http://localhost:8101`。

### SSH 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/v1/ssh/list` | 查询连接列表 |
| `GET` | `/v1/ssh/{connectionId}` | 查询单个连接 |
| `POST` | `/v1/ssh/create` | 创建连接 |
| `POST` | `/v1/ssh/update` | 更新连接 |
| `DELETE` | `/v1/ssh/{connectionId}` | 删除连接 |
| `POST` | `/v1/ssh/{connectionId}/connect` | 建立 SSH 连接 |
| `POST` | `/v1/ssh/{connectionId}/disconnect` | 断开 SSH 连接 |
| `POST` | `/v1/ssh/terminal/open` | 打开终端会话，返回初始输出 |
| `POST` | `/v1/ssh/terminal/write` | 写入原始按键数据 |
| `GET` | `/v1/ssh/terminal/read` | 轮询读取终端输出 |
| `POST` | `/v1/ssh/terminal/resize` | 调整 PTY 尺寸 |
| `POST` | `/v1/ssh/terminal/close` | 关闭终端会话 |
| `POST` | `/v1/ssh/terminal/exec` | 执行单条命令并读取输出 |

## 目录

```text
src/
  components/        # Header、WorkspaceSidebar、Terminal、Chat、Settings、弹窗等
  hooks/             # localStorage 状态、弹窗焦点管理
  lib/               # SSH / 终端接口封装、AI 演示回复、工具函数
  stores/            # themeStore（颜色系统）、settingsStore（模型/终端设置）
  data.ts            # 示例服务器、文件树、智能体、初始会话
  types.ts           # 领域类型
  App.tsx            # 工作区状态编排
  App.css            # 基于主题变量的全部样式
src-tauri/           # Tauri 2 外壳与窗口配置
```

## 说明

- SSH 连接配置（创建 / 更新 / 删除 / 查询）、连接 / 断开和交互式终端已通过 `walissh-server` 的 `/v1/ssh/**` 接口与后端 JSch 会话对接；终端使用 `@xterm/xterm` 渲染原始 PTY 输出，按键通过 `/terminal/write` 发送。SFTP 传输和 AI 回复仍为本地模拟。
- 密码 / 私钥由后端接收并加密存储，前端不会从接口回读凭据；编辑时密码或私钥留空表示沿用原值。服务器分组和强调色暂存于浏览器 `localStorage`。
- 大模型 API 密钥仍明文保存在浏览器 `localStorage` 中，接入真实产品时请改用系统钥匙串 / 凭据管理器。
- 服务器强调色属于用户配置数据，不属于主题色系统；界面主题色全部来自 `themeStore`。
