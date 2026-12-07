export type AuthType = "password" | "key";

export interface ServerConfig {
  id: string;
  name: string;
  group: string;
  host: string;
  port: number;
  username: string;
  authType: AuthType;
  password: string;
  /** 私钥内容（认证方式为 key 时使用；后端不会回传，编辑时留空表示沿用原值） */
  privateKey: string;
  color: string;
}

export type SessionStatus = "connecting" | "connected" | "disconnected" | "error";

export interface TerminalSession {
  id: string;
  serverId: string;
  status: SessionStatus;
  cwd: string;
  startedAt: number;
  /** 后端终端会话 ID，open 成功后才有 */
  terminalSessionId?: string;
  /** 终端原始输出（含 ANSI 转义序列，由 xterm.js 渲染） */
  output: string;
}

/** 智能体 ID 由后端下发，前端不再写死枚举 */
export type AgentId = string;

export type ChatRole = "user" | "assistant";

export type ToolStatus = "running" | "success" | "error";

/** 对话气泡里展示的一次工具调用（SSH 命令执行） */
export interface ChatToolCall {
  id: string;
  name: string;
  /** 原始工具参数 JSON（后端下发的是序列化后的字符串） */
  args?: string;
  /** 工具返回结果（后端下发的是截断后的 JSON 预览） */
  result?: string;
  status: ToolStatus;
}

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  agent: AgentId;
  createdAt: number;
  /** assistant 消息中发生的工具调用，前端按卡片渲染 */
  tools?: ChatToolCall[];
  /** 思考过程（流式累积，前端折叠展示） */
  thought?: string;
  /** 思考是否仍在输出 */
  thoughtStreaming?: boolean;
  /** 是否仍在流式输出 */
  streaming?: boolean;
}

export interface Conversation {
  id: string;
  /** 后端会话 ID；新对话在首条消息发送时创建 */
  sessionId?: string;
  title: string;
  agent: AgentId;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  /** 来自服务端历史列表但尚未拉取详情的占位会话 */
  needsLoad?: boolean;
}

export type FocusArea = "servers" | "terminal" | "ai";

export type ToastTone = "info" | "success" | "error";

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

export interface AgentInfo {
  id: AgentId;
  name: string;
  short: string;
  description: string;
}

export interface ServerDialogState {
  mode: "create" | "edit";
  server?: ServerConfig;
}

export interface FileNode {
  id: string;
  name: string;
  type: "file" | "folder";
  size?: string;
  children?: FileNode[];
}

export type SettingsTab = "provider" | "appearance" | "terminal" | "about";

