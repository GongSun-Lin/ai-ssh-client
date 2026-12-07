import { ACCENT_COLORS } from "../data";
import type { ServerConfig } from "../types";

/** 后端统一返回结构 */
export interface BaseResponse<T> {
  code: number;
  data: T;
  message: string;
}

/** 后端 SSH 连接响应 DTO */
export interface SshConnectionDto {
  connectionId: string;
  connectionName: string;
  host: string;
  port: number;
  username: string;
  /** 1-密码 2-私钥 */
  authType: number;
  /** 0-未连接 1-已连接 2-连接中 3-连接失败 */
  status: number;
  encrypted: number;
  userId: string;
  createdAt: string | null;
  updatedAt: string | null;
}

/** 创建 / 更新 SSH 连接的请求体 */
export interface SshConnectionPayload {
  connectionId?: string;
  connectionName: string;
  host: string;
  port: number;
  username: string;
  authType: number;
  password?: string;
  privateKey?: string;
  userId?: string;
}

/** 打开终端会话的响应 */
export interface TerminalOpenResult {
  sessionId: string;
  connectionId: string;
  initialOutput: string;
}

/** 终端读取 / 执行命令的响应 */
export interface TerminalOutputResult {
  output: string;
}

const DEFAULT_API_BASE = "http://localhost:8101/api";

function resolveApiBase(): string {
  const configured = import.meta.env.VITE_API_BASE_URL as string | undefined;
  return (configured?.trim() || DEFAULT_API_BASE).replace(/\/+$/, "");
}

export const API_BASE_URL = resolveApiBase();

export class ApiError extends Error {
  readonly code: number;

  constructor(message: string, code = -1) {
    super(message);
    this.name = "ApiError";
    this.code = code;
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "操作失败，请稍后重试";
}

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      credentials: "include",
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(`无法连接后端服务（${API_BASE_URL}），请确认服务已启动`);
  }

  if (!response.ok) {
    throw new ApiError(`请求失败（HTTP ${response.status}）`, response.status);
  }

  let body: BaseResponse<T> | null = null;
  try {
    body = (await response.json()) as BaseResponse<T>;
  } catch {
    throw new ApiError("后端返回了无法解析的数据");
  }

  if (!body || typeof body.code !== "number") {
    throw new ApiError("后端返回了无法解析的数据");
  }
  if (body.code !== 0) {
    throw new ApiError(body.message || "操作失败", body.code);
  }
  return body.data;
}

/** 后端 SSH 接口封装 */
export const sshApi = {
  list(): Promise<SshConnectionDto[]> {
    return request<SshConnectionDto[]>("/v1/ssh/list");
  },

  get(connectionId: string): Promise<SshConnectionDto> {
    return request<SshConnectionDto>(`/v1/ssh/${encodeURIComponent(connectionId)}`);
  },

  create(payload: SshConnectionPayload): Promise<SshConnectionDto> {
    return request<SshConnectionDto>("/v1/ssh/create", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  update(payload: SshConnectionPayload): Promise<SshConnectionDto> {
    return request<SshConnectionDto>("/v1/ssh/update", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  remove(connectionId: string): Promise<void> {
    return request<void>(`/v1/ssh/${encodeURIComponent(connectionId)}`, { method: "DELETE" });
  },

  connect(connectionId: string): Promise<void> {
    return request<void>(`/v1/ssh/${encodeURIComponent(connectionId)}/connect`, {
      method: "POST",
    });
  },

  disconnect(connectionId: string): Promise<void> {
    return request<void>(`/v1/ssh/${encodeURIComponent(connectionId)}/disconnect`, {
      method: "POST",
    });
  },
};

/** 后端 SSH 终端接口封装（原始 PTY 输入输出，交给 xterm.js 渲染） */
export const terminalApi = {
  open(connectionId: string, cols = 120, rows = 30): Promise<TerminalOpenResult> {
    return request<TerminalOpenResult>("/v1/ssh/terminal/open", {
      method: "POST",
      body: JSON.stringify({ connectionId, cols, rows }),
    });
  },

  write(sessionId: string, input: string): Promise<void> {
    return request<void>("/v1/ssh/terminal/write", {
      method: "POST",
      body: JSON.stringify({ sessionId, input }),
    });
  },

  read(sessionId: string): Promise<TerminalOutputResult> {
    return request<TerminalOutputResult>(
      `/v1/ssh/terminal/read?sessionId=${encodeURIComponent(sessionId)}`,
    );
  },

  resize(sessionId: string, cols: number, rows: number): Promise<void> {
    return request<void>("/v1/ssh/terminal/resize", {
      method: "POST",
      body: JSON.stringify({ sessionId, cols, rows }),
    });
  },

  close(sessionId: string): Promise<void> {
    return request<void>(
      `/v1/ssh/terminal/close?sessionId=${encodeURIComponent(sessionId)}`,
      { method: "POST" },
    );
  },
};

// ---------------------------------------------------------------------------
// 后端 DTO ↔ 界面模型
// ---------------------------------------------------------------------------

/**
 * 分组 / 强调色目前只存在于客户端（后端暂未建模），
 * 以 connectionId 为键保存在 localStorage 中，避免编辑时丢失。
 */
interface ServerMeta {
  group: string;
  color: string;
}

const SERVER_META_KEY = "walissh.server-meta.v1";
const DEFAULT_GROUP = "默认分组";

function readMetaMap(): Record<string, ServerMeta> {
  try {
    const raw = window.localStorage.getItem(SERVER_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ServerMeta>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeMetaMap(map: Record<string, ServerMeta>): void {
  try {
    window.localStorage.setItem(SERVER_META_KEY, JSON.stringify(map));
  } catch {
    // localStorage 不可用时只影响分组/颜色的持久化，不影响主流程。
  }
}

export function rememberServerMeta(connectionId: string, meta: ServerMeta): void {
  const map = readMetaMap();
  map[connectionId] = meta;
  writeMetaMap(map);
}

export function forgetServerMeta(connectionId: string): void {
  const map = readMetaMap();
  if (!(connectionId in map)) return;
  delete map[connectionId];
  writeMetaMap(map);
}

function fallbackColor(connectionId: string): string {
  let hash = 0;
  for (let index = 0; index < connectionId.length; index += 1) {
    hash = (hash * 31 + connectionId.charCodeAt(index)) >>> 0;
  }
  return ACCENT_COLORS[hash % ACCENT_COLORS.length] ?? ACCENT_COLORS[0];
}

export function toServerConfig(dto: SshConnectionDto): ServerConfig {
  const meta = readMetaMap()[dto.connectionId];
  return {
    id: dto.connectionId,
    name: dto.connectionName,
    group: meta?.group || DEFAULT_GROUP,
    host: dto.host,
    port: dto.port ?? 22,
    username: dto.username,
    authType: dto.authType === 2 ? "key" : "password",
    // 后端不会把密码 / 私钥回传给前端；编辑时留空表示沿用原凭据。
    password: "",
    privateKey: "",
    color: meta?.color || fallbackColor(dto.connectionId),
  };
}

export function toPayload(server: ServerConfig): SshConnectionPayload {
  return {
    connectionName: server.name,
    host: server.host,
    port: server.port,
    username: server.username,
    authType: server.authType === "key" ? 2 : 1,
    password: server.authType === "password" ? server.password : "",
    privateKey: server.authType === "key" ? server.privateKey : "",
    userId: "default",
  };
}
