import { API_BASE_URL, ApiError, request, type BaseResponse } from "./ssh";
import type { AgentId, AgentInfo, ChatMessage } from "../types";
import { uid } from "./utils";

// ---------------------------------------------------------------------------
// 后端 DTO
// ---------------------------------------------------------------------------

export interface AgentConfigDto {
  agentId: string;
  agentName: string;
  agentDesc: string;
}

export interface CreateSessionDto {
  sessionId: string;
  title?: string | null;
}

/** Jackson 序列化 LocalDateTime 可能是 ISO 字符串，也可能是 [y, M, d, h, m, s, ns] 数组 */
export type ServerTime = string | number[] | null | undefined;

export interface SessionMessageDto {
  eventSeq: number;
  author: string;
  /** text / thought / tool_call / tool_response / multimodal / code / error */
  type: string;
  text?: string | null;
  toolName?: string | null;
  toolCallId?: string | null;
  toolArgs?: Record<string, unknown> | null;
  mimeType?: string | null;
  fileUri?: string | null;
  timestamp: number;
  partial: boolean;
  turnComplete: boolean;
}

export interface SessionDetailDto {
  sessionId: string;
  title?: string | null;
  createTime?: ServerTime;
  lastUpdateTime?: ServerTime;
  eventCount: number;
  messages: SessionMessageDto[];
}

export interface SessionListItemDto {
  sessionId: string;
  title?: string | null;
  createTime?: ServerTime;
  lastUpdateTime?: ServerTime;
  eventCount: number;
  firstUserMessage?: string | null;
  lastMessage?: string | null;
}

export interface SessionListDto {
  total: number;
  page: number;
  pageSize: number;
  records: SessionListItemDto[];
}

export interface SessionDeleteDto {
  sessionId: string;
  deleted: boolean;
}

export interface SessionTitleUpdateDto {
  sessionId: string;
  title: string | null;
}

// ---------------------------------------------------------------------------
// 流式对话
// ---------------------------------------------------------------------------

export interface ChatStreamRequest {
  agentId: string;
  sessionId: string;
  message: string;
  /** 执行命令所用的 SSH 终端会话 ID；为空时智能体只能纯文本对话 */
  terminalSessionId?: string;
}

export interface TextEventPayload {
  content: string;
  fullText: string;
  partial: boolean;
}

export interface ToolCallEventPayload {
  toolCallId?: string;
  toolName?: string;
  /** 后端已序列化为 JSON 字符串 */
  toolArgs?: string;
}

export interface ToolResultEventPayload {
  toolCallId?: string;
  toolName?: string;
  content?: string;
  status?: string;
}

export interface ErrorEventPayload {
  content: string;
  code?: string;
}

export interface DoneEventPayload {
  content: string;
  fullText: string;
}

export interface MultimodalEventPayload {
  mimeType?: string;
  fileUri?: string;
}

export interface ChatStreamHandlers {
  onText?: (payload: TextEventPayload) => void;
  /** 思考过程事件；后端 SSE 事件名为 thought，载荷结构与文本事件一致 */
  onThought?: (payload: TextEventPayload) => void;
  onToolCall?: (payload: ToolCallEventPayload) => void;
  onToolResult?: (payload: ToolResultEventPayload) => void;
  onError?: (payload: ErrorEventPayload) => void;
  onDone?: (payload: DoneEventPayload) => void;
  onMultimodal?: (payload: MultimodalEventPayload) => void;
}

function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  );
}

function dispatchSseEvent(
  eventName: string,
  rawData: string,
  handlers: ChatStreamHandlers,
): void {
  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(rawData) as Record<string, unknown>;
  } catch {
    return;
  }

  // 后端 THOUGHT 与 TEXT 共用了 textPayload，载荷里的 event 恒为 "text"，
  // 因此以 SSE 事件名 "thought" 优先识别思考事件。
  const name =
    eventName === "thought"
      ? "thought"
      : typeof payload.event === "string"
        ? payload.event
        : eventName;
  const asString = (value: unknown): string =>
    typeof value === "string" ? value : value == null ? "" : String(value);
  const content = asString(payload.content);
  const fullText = asString(payload.fullText) || content;
  const partial = Boolean(payload.partial);

  switch (name) {
    case "thought":
      handlers.onThought?.({ content, fullText, partial });
      break;
    case "text":
    case "message":
      handlers.onText?.({ content, fullText, partial });
      break;
    case "tool_call":
      handlers.onToolCall?.({
        toolCallId: asString(payload.toolCallId) || undefined,
        toolName: asString(payload.toolName) || undefined,
        toolArgs: asString(payload.toolArgs) || undefined,
      });
      break;
    case "tool_result":
    case "tool_response":
      handlers.onToolResult?.({
        toolCallId: asString(payload.toolCallId) || undefined,
        toolName: asString(payload.toolName) || undefined,
        content: asString(payload.content) || undefined,
        status: asString(payload.status) || undefined,
      });
      break;
    case "error":
      handlers.onError?.({
        content: asString(payload.content) || "智能体执行失败",
        code: asString(payload.code) || undefined,
      });
      break;
    case "done":
      handlers.onDone?.({
        content: asString(payload.content),
        fullText: asString(payload.fullText) || asString(payload.content),
      });
      break;
    case "multimodal":
      handlers.onMultimodal?.({
        mimeType: asString(payload.mimeType) || undefined,
        fileUri: asString(payload.fileUri) || undefined,
      });
      break;
    // thought / empty / heartbeat / code 当前界面不展示
    default:
      break;
  }
}

/**
 * POST + ReadableStream 解析 SSE。
 * EventSource 只支持 GET，无法携带 ChatRequest JSON，因此手动解析事件流。
 */
export async function chatStream(
  payload: ChatStreamRequest,
  handlers: ChatStreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/v1/agent/chat_stream`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (error) {
    if (isAbortError(error)) return;
    throw new ApiError(`无法连接后端服务（${API_BASE_URL}），请确认服务已启动`);
  }

  if (!response.ok) {
    let message = `请求失败（HTTP ${response.status}）`;
    try {
      const body = (await response.json()) as BaseResponse<unknown>;
      if (body?.message) message = body.message;
    } catch {
      // 非 JSON 响应，保留 HTTP 状态描述
    }
    throw new ApiError(message, response.status);
  }

  if (!response.body) {
    throw new ApiError("当前环境不支持流式响应");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let eventName = "message";
  let dataLines: string[] = [];

  const flush = () => {
    if (dataLines.length > 0) {
      dispatchSseEvent(eventName, dataLines.join("\n"), handlers);
    }
    dataLines = [];
    eventName = "message";
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      // 最后一段可能是不完整的行，留到下一块数据
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (line === "") {
          flush();
          continue;
        }
        // SSE 注释行（心跳），忽略
        if (line.startsWith(":")) continue;

        const colon = line.indexOf(":");
        const field = colon < 0 ? line : line.slice(0, colon);
        let value = colon < 0 ? "" : line.slice(colon + 1);
        if (value.startsWith(" ")) value = value.slice(1);

        if (field === "event") eventName = value;
        else if (field === "data") dataLines.push(value);
      }
    }

    buffer += decoder.decode();
    if (buffer.length > 0) {
      // 流结束时可能没有尾随空行
      const tail = buffer.split(/\r?\n/);
      for (const line of tail) {
        if (line === "") continue;
        if (line.startsWith(":")) continue;
        const colon = line.indexOf(":");
        const field = colon < 0 ? line : line.slice(0, colon);
        let value = colon < 0 ? "" : line.slice(colon + 1);
        if (value.startsWith(" ")) value = value.slice(1);
        if (field === "event") eventName = value;
        else if (field === "data") dataLines.push(value);
      }
      flush();
    }
  } catch (error) {
    if (isAbortError(error)) return;
    throw error;
  } finally {
    reader.releaseLock();
  }
}

// ---------------------------------------------------------------------------
// REST 接口
// ---------------------------------------------------------------------------

export const agentApi = {
  queryConfigs(): Promise<AgentConfigDto[]> {
    return request<AgentConfigDto[]>("/v1/agent/query_ai_agent_config_list");
  },

  createSession(agentId: string, title?: string): Promise<CreateSessionDto> {
    return request<CreateSessionDto>("/v1/agent/create_session", {
      method: "POST",
      body: JSON.stringify({ agentId, title: title?.trim() || undefined }),
    });
  },

  sessionDetail(agentId: string, sessionId: string): Promise<SessionDetailDto> {
    return request<SessionDetailDto>("/v1/agent/session/detail", {
      method: "POST",
      body: JSON.stringify({ agentId, sessionId }),
    });
  },

  listSessions(
    agentId: string,
    keyword?: string,
    page = 1,
    pageSize = 50,
  ): Promise<SessionListDto> {
    return request<SessionListDto>("/v1/agent/session/list", {
      method: "POST",
      body: JSON.stringify({
        agentId,
        keyword: keyword?.trim() || undefined,
        page,
        pageSize,
      }),
    });
  },

  deleteSession(agentId: string, sessionId: string): Promise<SessionDeleteDto> {
    return request<SessionDeleteDto>("/v1/agent/session/delete", {
      method: "POST",
      body: JSON.stringify({ agentId, sessionId }),
    });
  },

  updateSessionTitle(
    agentId: string,
    sessionId: string,
    title: string,
  ): Promise<SessionTitleUpdateDto> {
    return request<SessionTitleUpdateDto>("/v1/agent/session/title", {
      method: "POST",
      body: JSON.stringify({ agentId, sessionId, title }),
    });
  },

  chatStream,
};

// ---------------------------------------------------------------------------
// DTO ↔ 界面模型
// ---------------------------------------------------------------------------

export function toAgentInfo(dto: AgentConfigDto): AgentInfo {
  const name = dto.agentName?.trim() || dto.agentId;
  const compact = name.replace(/\s+/g, "");
  const words = name.split(/\s+/).filter(Boolean);
  const short =
    words.length >= 2
      ? `${words[0][0]}${words[1][0]}`.toUpperCase()
      : compact
        ? compact.slice(0, 2).toUpperCase()
        : "AI";
  return {
    id: dto.agentId,
    name,
    short,
    description: dto.agentDesc?.trim() || "后端智能体",
  };
}

export function parseServerTime(value: ServerTime): number | null {
  if (value == null) return null;
  if (Array.isArray(value)) {
    const [year, month = 1, day = 1, hour = 0, minute = 0, second = 0, nano = 0] = value;
    if (!year) return null;
    return new Date(
      year,
      month - 1,
      day,
      hour,
      minute,
      second,
      Math.floor(nano / 1_000_000),
    ).getTime();
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    // 后端返回 "yyyy-MM-dd HH:mm:ss"；部分浏览器只稳定支持 ISO 的 "T" 分隔符
    const normalized = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
    const parsed = Date.parse(normalized);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

/** 把工具参数 JSON 字符串里的 command 提取出来，失败时原样返回 */
export function formatToolArgs(args?: string): string {
  if (!args) return "";
  try {
    const parsed = JSON.parse(args) as Record<string, unknown>;
    const command = parsed?.command;
    if (typeof command === "string" && command.trim()) return command.trim();
  } catch {
    // 非 JSON，直接展示原文
  }
  return args;
}

/** 工具回包是 JSON 预览，优先展示其中的 output */
export function formatToolResult(content?: string): string {
  if (!content) return "";
  try {
    const parsed = JSON.parse(content) as Record<string, unknown>;
    const nested =
      parsed?.result && typeof parsed.result === "object"
        ? (parsed.result as Record<string, unknown>)
        : parsed;
    const output = nested?.output;
    if (typeof output === "string" && output.trim()) return output.trim();
  } catch {
    // 非 JSON，直接展示原文
  }
  return content;
}

function isFailedToolResult(content?: string): boolean {
  if (!content) return false;
  if (/"(success|is_error)"\s*:\s*false/i.test(content)) return true;
  return /"error"\s*:/.test(content);
}

function jsonString(value: unknown): string | undefined {
  if (value == null) return undefined;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * 把后端会话详情还原成聊天气泡。
 * 流式落库时同一段正文既有 partial 分片，也有最终的完整聚合事件，
 * 因此非 partial 文本会覆盖已拼接的分片，避免历史消息重复。
 */
export function toChatMessages(
  messages: SessionMessageDto[],
  agentId: AgentId,
): ChatMessage[] {
  const result: ChatMessage[] = [];
  let assistant: ChatMessage | null = null;
  let assistantText = "";
  let assistantThought = "";
  let sawAggregatedText = false;
  let sawAggregatedThought = false;

  const ensureAssistant = (timestamp: number): ChatMessage => {
    if (!assistant) {
      assistant = {
        id: uid("msg"),
        role: "assistant",
        agent: agentId,
        content: "",
        createdAt: timestamp,
        tools: [],
      };
      result.push(assistant);
    }
    return assistant;
  };

  const flushAssistant = () => {
    if (assistant) {
      assistant.content = assistantText;
      if (assistantThought.trim()) {
        assistant.thought = assistantThought;
      } else {
        delete assistant.thought;
      }
      if (!assistant.tools || assistant.tools.length === 0) delete assistant.tools;
      assistant = null;
    }
    assistantText = "";
    assistantThought = "";
    sawAggregatedText = false;
    sawAggregatedThought = false;
  };

  for (const message of messages) {
    const timestamp = message.timestamp > 0 ? message.timestamp : Date.now();
    const type = message.type;
    const text = message.text ?? "";

    if (type === "thought") {
      ensureAssistant(timestamp);
      if (message.partial) {
        if (!sawAggregatedThought) assistantThought += text;
      } else {
        assistantThought = text;
        sawAggregatedThought = true;
      }
      continue;
    }

    if (message.author === "user" && type === "text") {
      flushAssistant();
      if (text.trim()) {
        result.push({
          id: uid("msg"),
          role: "user",
          agent: agentId,
          content: text,
          createdAt: timestamp,
        });
      }
      continue;
    }

    if (type === "text") {
      ensureAssistant(timestamp);
      if (message.partial) {
        if (!sawAggregatedText) assistantText += text;
      } else {
        assistantText = text;
        sawAggregatedText = true;
      }
      continue;
    }

    if (type === "tool_call") {
      const current = ensureAssistant(timestamp);
      current.tools = current.tools ?? [];
      current.tools.push({
        id: message.toolCallId || uid("tool"),
        name: message.toolName || "tool",
        args: jsonString(message.toolArgs),
        status: "running",
      });
      continue;
    }

    if (type === "tool_response") {
      const current = ensureAssistant(timestamp);
      current.tools = current.tools ?? [];
      const id = message.toolCallId || uid("tool");
      const existing = current.tools.find((tool) => tool.id === id);
      if (existing) {
        existing.status = "success";
      } else {
        current.tools.push({
          id,
          name: message.toolName || "tool",
          status: "success",
        });
      }
      continue;
    }

    if (type === "error") {
      ensureAssistant(timestamp);
      assistantText += `${assistantText ? "\n\n" : ""}${text || "智能体执行失败"}`;
      continue;
    }

    if (type === "multimodal") {
      ensureAssistant(timestamp);
      const attachment = message.fileUri || message.mimeType || "附件";
      assistantText += `${assistantText ? "\n\n" : ""}[附件] ${attachment}`;
    }
  }

  flushAssistant();
  return result;
}

export { isFailedToolResult as toolResultFailed };
