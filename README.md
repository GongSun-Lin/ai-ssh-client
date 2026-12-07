# WaliSSH

一个 VS Code 风格的 SSH 工作台，基于 **Tauri 2 + React 19 + TypeScript + Vite + Zustand** 构建。

主界面由顶部标题栏、左侧资源管理器、中间终端和右侧 AI 对话面板组成。主题色由 `themeStore` 统一管理，支持 4 套主题；终端颜色与字体随主题/设置实时联动。SSH 连接配置的增删改查、连接/断开、交互式终端以及 AI 智能体均已对接 `walissh-server`（后端 JSch 建立真实连接，前端使用 xterm.js 渲染 PTY；AI 使用服务端 ADK 智能体并通过 SSE 流式返回）；SFTP 传输仍为本地模拟。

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
- 智能体列表来自服务端 `/v1/agent/query_ai_agent_config_list`
- 对话通过 `/v1/agent/chat_stream`（POST SSE）流式返回：正文增量、思考过程、工具调用、工具结果、错误与完成事件
- 思考过程（`thought` 事件）以可折叠块展示：流式时显示“正在思考…”，点击展开/收起思考内容
- AI 的工具调用（`executeCommand`）在**当前激活的 SSH 终端**中执行，命令与结果会同步出现在终端里
- 每条回复中的工具调用以卡片展示：执行中 / 完成 / 失败，含命令与输出预览
- 新建对话在发送首条消息时调用 `create_session`，后续消息复用该 `sessionId`
- 历史对话支持服务端列表、详情回放、重命名与删除
- AI 与用户消息均使用 `react-markdown` + `remark-gfm` 渲染：标题、表格、任务列表、引用、链接、行内代码与代码块；代码块保留语言标签与复制按钮
- `remark-breaks` 保留聊天中的单行换行
- 建议问题
- 当前服务器上下文标签
- 顶部展示当前智能体名称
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

### Agent 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/v1/agent/query_ai_agent_config_list` | 查询智能体配置列表 |
| `POST` | `/v1/agent/create_session` | 创建会话 |
| `POST` | `/v1/agent/chat_stream` | 流式对话（SSE，携带 `terminalSessionId` 时由智能体执行 SSH 命令） |
| `POST` | `/v1/agent/session/detail` | 查询会话详情与消息列表 |
| `POST` | `/v1/agent/session/list` | 分页查询历史会话 |
| `POST` | `/v1/agent/session/title` | 修改会话标题 |
| `POST` | `/v1/agent/session/delete` | 删除会话 |

非流式 `/v1/agent/chat` 未接入；对话统一走 `chat_stream`。

## 目录

```text
src/
  components/        # Header、WorkspaceSidebar、Terminal、Chat、Settings、弹窗等
  hooks/             # localStorage 状态、弹窗焦点管理
  lib/               # SSH / 终端接口、Agent SSE 客户端、工具函数
  stores/            # themeStore（颜色系统）、settingsStore（模型/终端设置）
  data.ts            # 示例服务器、文件树、智能体、初始会话
  types.ts           # 领域类型
  App.tsx            # 工作区状态编排
  App.css            # 基于主题变量的全部样式
src-tauri/           # Tauri 2 外壳与窗口配置
```

## 说明

- SSH 连接配置（创建 / 更新 / 删除 / 查询）、连接 / 断开和交互式终端已通过 `walissh-server` 的 `/v1/ssh/**` 接口与后端 JSch 会话对接；终端使用 `@xterm/xterm` 渲染原始 PTY 输出，按键通过 `/terminal/write` 发送。
- AI 对话已通过 `/v1/agent/**` 接入服务端 ADK 智能体，流式事件由 `src/lib/agent.ts` 手工解析（`EventSource` 不支持 POST JSON）。发送消息时会自动带上当前激活终端的 `terminalSessionId`，智能体的 `executeCommand` 工具因此能在真实 SSH 终端中执行命令，命令和输出会同时出现在终端与对话的工具卡片中。
- 后端目前 `THOUGHT` 与 `TEXT` 共用 `textPayload`（载荷内 `event` 恒为 `text`）和同一个 `textAccumulator`，因此前端以 SSE 事件名 `thought` 识别思考事件，并改用增量 `content` 累加正文/思考，避免 `fullText` 把思考内容混入最终答案。
- 智能体配置中的 `tool-adk-list` 必须是 YAML 列表，否则 `List<ToolAdk>` 绑定为空、`executeCommand` 不会注册（模型只会输出伪工具文本）。
- 密码 / 私钥由后端接收并加密存储，前端不会从接口回读凭据；编辑时密码或私钥留空表示沿用原值。服务器分组和强调色暂存于浏览器 `localStorage`。
- 设置中的大模型 API 密钥仅用于界面展示与本地存储；实际对话模型由服务端 `ssh-agent.yml` 配置。
- 服务器强调色属于用户配置数据，不属于主题色系统；界面主题色全部来自 `themeStore`。
