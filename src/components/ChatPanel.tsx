import {
  isValidElement,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkBreaks from "remark-breaks";
import {
  AlertCircle,
  Archive,
  Bug,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  HardDrive,
  History,
  Loader2,
  Pencil,
  RefreshCw,
  SendHorizontal,
  Sparkles,
  SquarePen,
  Trash2,
} from "lucide-react";
import type {
  AgentId,
  AgentInfo,
  Conversation,
  ServerConfig,
  ChatToolCall,
} from "../types";
import { formatToolArgs } from "../lib/agent";
import { timeLabel } from "../lib/utils";

interface ChatPanelProps {
  conversation: Conversation;
  conversations: Conversation[];
  agents: AgentInfo[];
  server?: ServerConfig;
  isReplying: boolean;
  isBusy: boolean;
  onSend: (text: string) => void;
  onNewConversation: () => void;
  onSelectConversation: (id: string) => void;
  onChangeAgent: (agent: AgentId) => void;
  onDeleteConversation: (id: string) => void;
  onRenameConversation: (id: string, title: string) => void;
  onRefreshHistory: () => Promise<void> | void;
  onCopy: (text: string) => void;
}

const SUGGESTIONS = [
  { icon: HardDrive, text: "检查服务器磁盘使用情况" },
  { icon: Bug, text: "解释 Nginx 502 报错" },
  { icon: Archive, text: "生成一条日志备份命令" },
];

const FALLBACK_AGENT: AgentInfo = {
  id: "",
  name: "智能体",
  short: "AI",
  description: "后端智能体",
};

function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard access can be blocked; the code remains selectable.
    }
  };

  return (
    <div className="code-block">
      <div className="code-block-header">
        <span>{language || "shell"}</span>
        <button type="button" className="code-copy" onClick={() => void handleCopy()}>
          {copied ? <Check size={11} /> : <Copy size={11} />}
          {copied ? "已复制" : "复制"}
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

type MarkdownComponents = NonNullable<ComponentProps<typeof Markdown>["components"]>;

function nodeText(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return nodeText(node.props.children);
  return "";
}

const markdownComponents: MarkdownComponents = {
  // 块级代码交给 CodeBlock（带语言标签和复制按钮），避免默认 <pre> 再包一层
  pre({ children }) {
    const child = Array.isArray(children) ? children[0] : children;
    if (isValidElement<{ className?: string; children?: ReactNode }>(child)) {
      const language = /language-([\w-]+)/.exec(child.props.className ?? "")?.[1] ?? "";
      const code = nodeText(child.props.children).replace(/\n$/, "");
      return <CodeBlock code={code} language={language} />;
    }
    return <pre>{children}</pre>;
  },
  code({ className, children, node, ...rest }) {
    void node;
    return (
      <code className={`inline-code${className ? ` ${className}` : ""}`} {...rest}>
        {children}
      </code>
    );
  },
  a({ children, node, ...rest }) {
    void node;
    return (
      <a {...rest} target="_blank" rel="noreferrer noopener">
        {children}
      </a>
    );
  },
  table({ children, node, ...rest }) {
    void node;
    return (
      <div className="md-table-wrap">
        <table {...rest}>{children}</table>
      </div>
    );
  },
};

function MarkdownContent({ content, user = false }: { content: string; user?: boolean }) {
  return (
    <div className={`markdown-content${user ? " markdown-content--user" : ""}`}>
      <Markdown remarkPlugins={[remarkGfm, remarkBreaks]} components={markdownComponents}>
        {content}
      </Markdown>
    </div>
  );
}

function ThoughtBlock({ thought, streaming }: { thought: string; streaming: boolean }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={`thought-block${streaming ? " is-streaming" : ""}`}>
      <button
        type="button"
        className="thought-toggle"
        aria-expanded={expanded}
        onClick={() => setExpanded((current) => !current)}
      >
        <span className="thought-icon" aria-hidden="true">
          {streaming ? <Loader2 size={12} className="spin" /> : <Sparkles size={12} />}
        </span>
        <span className="thought-title">{streaming ? "正在思考…" : "思考过程"}</span>
        <ChevronDown
          size={12}
          className={`thought-chevron${expanded ? " is-open" : ""}`}
        />
      </button>
      {expanded && <div className="thought-content">{thought}</div>}
    </div>
  );
}

function ToolActivity({ tool }: { tool: ChatToolCall }) {
  const command = formatToolArgs(tool.args);
  const label = tool.name === "executeCommand" ? "执行 SSH 命令" : tool.name;
  const statusLabel =
    tool.status === "running" ? "执行中" : tool.status === "error" ? "失败" : "完成";

  return (
    <div className={`tool-activity tool-activity--${tool.status}`}>
      <div className="tool-activity-head">
        <span className="tool-activity-icon" aria-hidden="true">
          {tool.status === "running" ? (
            <Loader2 size={12} className="spin" />
          ) : tool.status === "error" ? (
            <AlertCircle size={12} />
          ) : (
            <CheckCircle2 size={12} />
          )}
        </span>
        <span className="tool-activity-name">{label}</span>
        <span className="tool-activity-status">{statusLabel}</span>
      </div>
      {command && (
        <pre className="tool-activity-command">
          <code>$ {command}</code>
        </pre>
      )}
      {tool.result && <pre className="tool-activity-output">{tool.result}</pre>}
    </div>
  );
}

export function ChatPanel({
  conversation,
  conversations,
  agents,
  server,
  isReplying,
  isBusy,
  onSend,
  onNewConversation,
  onSelectConversation,
  onChangeAgent,
  onDeleteConversation,
  onRenameConversation,
  onRefreshHistory,
  onCopy,
}: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const [agentOpen, setAgentOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const messagesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const agentRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);

  const activeAgent =
    agents.find((agent) => agent.id === conversation.agent) ?? agents[0] ?? FALLBACK_AGENT;
  const hasUserMessage = conversation.messages.some((message) => message.role === "user");
  const sortedConversations = [...conversations].sort(
    (left, right) => right.updatedAt - left.updatedAt,
  );
  const lastMessage = conversation.messages[conversation.messages.length - 1];
  const showTyping = isReplying && !(lastMessage?.role === "assistant" && lastMessage.streaming);

  useEffect(() => {
    setDraft("");
    stickToBottomRef.current = true;
    if (textareaRef.current) textareaRef.current.style.height = "38px";
  }, [conversation.id]);

  useEffect(() => {
    const element = messagesRef.current;
    if (element && stickToBottomRef.current) element.scrollTop = element.scrollHeight;
  }, [conversation.id, conversation.messages, isReplying]);

  useEffect(() => {
    if (!agentOpen && !historyOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (agentOpen && !agentRef.current?.contains(event.target as Node)) setAgentOpen(false);
      if (historyOpen && !historyRef.current?.contains(event.target as Node)) {
        setHistoryOpen(false);
        setRenamingId(null);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [agentOpen, historyOpen]);

  const sendDraft = () => {
    const text = draft.trim();
    if (!text || isReplying || isBusy) return;
    onSend(text);
    setDraft("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "38px";
      textareaRef.current.focus();
    }
  };

  const handleTextareaInput = () => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 112)}px`;
  };

  const handleMessagesScroll = () => {
    const element = messagesRef.current;
    if (!element) return;
    stickToBottomRef.current =
      element.scrollHeight - element.scrollTop - element.clientHeight < 80;
  };

  const refreshSessions = () => {
    if (refreshing) return;
    setRefreshing(true);
    void Promise.resolve(onRefreshHistory())
      .catch(() => undefined)
      .finally(() => setRefreshing(false));
  };

  const toggleHistory = () => {
    if (historyOpen) {
      setHistoryOpen(false);
      setRenamingId(null);
      return;
    }
    setHistoryOpen(true);
    refreshSessions();
  };

  const beginRename = (id: string, title: string) => {
    setRenamingId(id);
    setRenameDraft(title);
  };

  const commitRename = (id: string) => {
    const title = renameDraft.trim();
    if (title) onRenameConversation(id, title);
    setRenamingId(null);
  };

  return (
    <aside className="chat-panel" aria-label="AI 助手">
      <div className="chat-header">
        <span className="chat-avatar">
          <Sparkles size={15} />
        </span>
        <div className="chat-heading">
          <h2>AI 助手</h2>
          <p title={`${activeAgent.name} · 服务端智能体`}>
            <span className="status-dot is-connected" aria-hidden="true" />
            <span className="chat-subtitle-text">
              {activeAgent.name}
              <span className="chat-subtitle-sep">·</span>
              服务端
            </span>
          </p>
        </div>
        <div className="chat-header-actions" ref={historyRef}>
          <button
            type="button"
            className={`icon-button${historyOpen ? " is-active" : ""}`}
            aria-label="历史对话"
            title="历史对话"
            aria-expanded={historyOpen}
            onClick={toggleHistory}
          >
            <History size={15} />
          </button>
          {historyOpen && (
            <div className="chat-history-menu">
              <div className="chat-history-heading">
                <span>历史对话</span>
                <button
                  type="button"
                  className="chat-history-refresh"
                  aria-label="刷新历史对话"
                  title="刷新历史对话"
                  disabled={refreshing}
                  onClick={refreshSessions}
                >
                  <RefreshCw size={11} className={refreshing ? "spin" : undefined} />
                </button>
              </div>
              {sortedConversations.length === 0 && (
                <div className="chat-history-empty">还没有历史对话</div>
              )}
              {sortedConversations.map((item) => (
                <div
                  className={`chat-history-item${
                    item.id === conversation.id ? " is-active" : ""
                  }`}
                  key={item.id}
                >
                  {renamingId === item.id ? (
                    <input
                      className="chat-history-rename"
                      value={renameDraft}
                      autoFocus
                      aria-label="会话标题"
                      onChange={(event) => setRenameDraft(event.target.value)}
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          commitRename(item.id);
                        } else if (event.key === "Escape") {
                          event.preventDefault();
                          setRenamingId(null);
                        }
                      }}
                      onBlur={() => commitRename(item.id)}
                    />
                  ) : (
                    <button
                      type="button"
                      className="chat-history-select"
                      onClick={() => {
                        onSelectConversation(item.id);
                        setHistoryOpen(false);
                        setRenamingId(null);
                      }}
                    >
                      <span className="chat-history-meta">
                        <strong>{item.title}</strong>
                        <small>
                          {item.needsLoad
                            ? "服务端会话"
                            : `${item.messages.length} 条消息`}
                          {" · "}
                          {timeLabel(item.updatedAt)}
                        </small>
                      </span>
                      {item.id === conversation.id && <Check size={13} />}
                    </button>
                  )}
                  {renamingId !== item.id && (
                    <span className="chat-history-actions">
                      <button
                        type="button"
                        className="chat-history-action"
                        aria-label={`重命名 ${item.title}`}
                        title="重命名"
                        onClick={(event) => {
                          event.stopPropagation();
                          beginRename(item.id, item.title);
                        }}
                      >
                        <Pencil size={11} />
                      </button>
                      <button
                        type="button"
                        className="chat-history-action is-danger"
                        aria-label={`删除 ${item.title}`}
                        title="删除"
                        onClick={(event) => {
                          event.stopPropagation();
                          onDeleteConversation(item.id);
                          setHistoryOpen(false);
                          setRenamingId(null);
                        }}
                      >
                        <Trash2 size={11} />
                      </button>
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div
        className="chat-messages"
        ref={messagesRef}
        role="log"
        aria-live="polite"
        onScroll={handleMessagesScroll}
      >
        {conversation.messages.map((message) => {
          const agent =
            agents.find((item) => item.id === message.agent) ?? activeAgent;
          if (message.role === "assistant") {
            const tools = message.tools ?? [];
            const thought = message.thought?.trim() ?? "";
            const showThought = thought.length > 0 || Boolean(message.thoughtStreaming);
            return (
              <div className="chat-message chat-message--assistant" key={message.id}>
                <span className="message-avatar" aria-hidden="true">
                  <Sparkles size={13} />
                </span>
                <div className="message-content">
                  <div className="message-meta">
                    <span>
                      {agent.name} <span className="message-meta-sep">·</span> Wali AI
                    </span>
                    <span>{timeLabel(message.createdAt)}</span>
                    <button
                      type="button"
                      className="message-copy"
                      aria-label="复制回复"
                      title="复制回复"
                      onClick={() => onCopy(message.content)}
                    >
                      <Copy size={11} />
                    </button>
                  </div>
                  <div className={`message-bubble${message.streaming ? " is-streaming" : ""}`}>
                    {showThought && (
                      <ThoughtBlock
                        thought={thought}
                        streaming={Boolean(message.thoughtStreaming)}
                      />
                    )}
                    {tools.length > 0 && (
                      <div className="tool-activities">
                        {tools.map((tool) => (
                          <ToolActivity tool={tool} key={tool.id} />
                        ))}
                      </div>
                    )}
                    {message.content ? (
                      <MarkdownContent content={message.content} />
                    ) : message.streaming && !showThought && tools.length === 0 ? (
                      <span className="message-thinking">
                        <Loader2 size={12} className="spin" />
                        正在思考…
                      </span>
                    ) : null}
                    {message.streaming && message.content && (
                      <span className="stream-caret" aria-hidden="true" />
                    )}
                  </div>
                </div>
              </div>
            );
          }
          return (
            <div className="chat-message chat-message--user" key={message.id}>
              <div className="message-content">
                <div className="message-meta message-meta--user">
                  <span>{timeLabel(message.createdAt)}</span>
                  <span>你</span>
                </div>
                <div className="message-bubble">
                  <MarkdownContent content={message.content} user />
                </div>
              </div>
            </div>
          );
        })}

        {!hasUserMessage && !isReplying && (
          <div className="chat-suggestions">
            <span className="chat-suggestions-label">试试这样问</span>
            {SUGGESTIONS.map((suggestion) => {
              const Icon = suggestion.icon;
              return (
                <button
                  type="button"
                  className="suggestion-chip"
                  key={suggestion.text}
                  disabled={isBusy}
                  onClick={() => onSend(suggestion.text)}
                >
                  <Icon size={13} />
                  {suggestion.text}
                </button>
              );
            })}
          </div>
        )}

        {showTyping && (
          <div className="chat-message chat-message--assistant">
            <span className="message-avatar" aria-hidden="true">
              <Sparkles size={13} />
            </span>
            <div className="message-content">
              <div className="message-meta">
                <span>
                  {activeAgent.name} <span className="message-meta-sep">·</span> Wali AI
                </span>
              </div>
              <div className="message-bubble message-bubble--typing">
                <span className="typing-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                <span className="typing-label">正在分析上下文…</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="chat-composer">
        <div className="composer-box">
          <div className="composer-toolbar">
            <div className="composer-tools">
              <button
                type="button"
                className="composer-new"
                onClick={() => {
                  onNewConversation();
                  setDraft("");
                }}
              >
                <SquarePen size={12} />
                新对话
              </button>

              <div className="composer-popover-wrap" ref={agentRef}>
                <button
                  type="button"
                  className={`composer-control${agentOpen ? " is-open" : ""}`}
                  aria-haspopup="listbox"
                  aria-expanded={agentOpen}
                  onClick={() => setAgentOpen((current) => !current)}
                >
                  <span className="agent-tag">{activeAgent.short}</span>
                  {activeAgent.name}
                  <ChevronDown size={12} />
                </button>
                {agentOpen && (
                  <div className="composer-popover agent-popover" role="listbox">
                    <div className="composer-popover-heading">选择智能体</div>
                    {agents.map((agent) => (
                      <button
                        type="button"
                        role="option"
                        aria-selected={agent.id === conversation.agent}
                        key={agent.id}
                        className={`agent-option${
                          agent.id === conversation.agent ? " is-active" : ""
                        }`}
                        onClick={() => {
                          onChangeAgent(agent.id);
                          setAgentOpen(false);
                          textareaRef.current?.focus();
                        }}
                      >
                        <span className="agent-tag agent-tag--large">{agent.short}</span>
                        <span className="agent-option-meta">
                          <strong>{agent.name}</strong>
                          <small>{agent.description}</small>
                        </span>
                        {agent.id === conversation.agent && <Check size={13} />}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {server ? (
              <span
                className="chat-context-chip"
                title={`${server.username}@${server.host}:${server.port}`}
              >
                <span
                  className="context-dot"
                  style={{ backgroundColor: server.color }}
                  aria-hidden="true"
                />
                {server.name}
              </span>
            ) : (
              <span className="chat-context-chip is-muted">无主机上下文</span>
            )}
          </div>

          <textarea
            id="chat-input"
            ref={textareaRef}
            className="composer-input"
            value={draft}
            rows={1}
            placeholder="询问关于 SSH、服务器或代码的问题…"
            aria-label="向 AI 助手发送消息"
            onChange={(event) => {
              setDraft(event.target.value);
              handleTextareaInput();
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                sendDraft();
              }
            }}
          />

          <div className="composer-footer">
            <span className="composer-hint">
              {isReplying
                ? "AI 正在回复…"
                : isBusy
                  ? "其他对话正在回复…"
                  : "Enter 发送 · Shift+Enter 换行"}
            </span>
            <button
              type="button"
              className="send-button"
              aria-label="发送消息"
              title="发送消息"
              disabled={!draft.trim() || isReplying || isBusy}
              onClick={sendDraft}
            >
              <SendHorizontal size={15} />
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}
