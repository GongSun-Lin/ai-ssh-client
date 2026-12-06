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

export type AgentId = "ops" | "code" | "general";

export type ChatRole = "user" | "assistant";

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  agent: AgentId;
  createdAt: number;
}

export interface Conversation {
  id: string;
  title: string;
  agent: AgentId;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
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

