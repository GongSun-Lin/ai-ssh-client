import {
  Fragment,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Archive,
  Bug,
  Check,
  ChevronDown,
  Copy,
  HardDrive,
  History,
  SendHorizontal,
  Sparkles,
  SquarePen,
} from "lucide-react";
import type { AgentId, Conversation, ServerConfig } from "../types";
import { AGENTS, getAgent } from "../data";
import { getProvider, useSettingsStore } from "../stores/settingsStore";
import { timeLabel } from "../lib/utils";

interface ChatPanelProps {
  conversation: Conversation;
  conversations: Conversation[];
  server?: ServerConfig;
  isReplying: boolean;
  isBusy: boolean;
  onSend: (text: string) => void;
  onNewConversation: () => void;
  onSelectConversation: (id: string) => void;
  onChangeAgent: (agent: AgentId) => void;
  onCopy: (text: string) => void;
}

const SUGGESTIONS = [
  { icon: HardDrive, text: "检查服务器磁盘使用情况" },
  { icon: Bug, text: "解释 Nginx 502 报错" },
  { icon: Archive, text: "生成一条日志备份命令" },
];

function InlineText({ text }: { text: string }) {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).filter(Boolean);
  return (
    <>
      {tokens.map((token, index) => {
        if (token.startsWith("**") && token.endsWith("**")) {
          return <strong key={index}>{token.slice(2, -2)}</strong>;
        }
        if (token.startsWith("`") && token.endsWith("`")) {
          return (
            <code className="inline-code" key={index}>
              {token.slice(1, -1)}
            </code>
          );
        }
        return <Fragment key={index}>{token}</Fragment>;
      })}
    </>
  );
}

function TextBlock({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <div className="rich-block">
      {lines.map((line, index) => {
        if (!line.trim()) return <div className="md-gap" key={`gap-${index}`} />;
        const bullet = line.match(/^[-*]\s+(.*)$/);
        if (bullet) {
          return (
            <div className="md-row" key={`line-${index}`}>
              <span className="md-marker">•</span>
              <span className="md-text">
                <InlineText text={bullet[1]} />
              </span>
            </div>
          );
        }
        const numbered = line.match(/^(\d+)\.\s+(.*)$/);
        if (numbered) {
          return (
            <div className="md-row" key={`line-${index}`}>
              <span className="md-marker md-marker--number">{numbered[1]}.</span>
              <span className="md-text">
                <InlineText text={numbered[2]} />
              </span>
            </div>
          );
        }
        if (line.startsWith("### ")) {
          return (
            <p className="md-heading" key={`line-${index}`}>
              <InlineText text={line.slice(4)} />
            </p>
          );
        }
        return (
          <p className="md-paragraph" key={`line-${index}`}>
            <InlineText text={line} />
          </p>
        );
      })}
    </div>
  );
}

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

function RichContent({ content }: { content: string }) {
  const segments = content.split("```");
  const nodes: ReactNode[] = [];

  segments.forEach((segment, index) => {
    if (index % 2 === 1) {
      const normalized = segment.replace(/^\n/, "");
      const lines = normalized.split("\n");
      const firstLine = lines[0]?.trim() ?? "";
      const hasLanguage = /^[a-zA-Z0-9+#.-]+$/.test(firstLine);
      const code = (hasLanguage ? lines.slice(1) : lines).join("\n").replace(/\n+$/, "");
      nodes.push(
        <CodeBlock key={`code-${index}`} code={code} language={hasLanguage ? firstLine : ""} />,
      );
      return;
    }
    const text = segment.replace(/^\n+|\n+$/g, "");
    if (!text) return;
    nodes.push(<TextBlock text={text} key={`text-${index}`} />);
  });

  return <div className="rich-text">{nodes}</div>;
}

export function ChatPanel({
  conversation,
  conversations,
  server,
  isReplying,
  isBusy,
  onSend,
  onNewConversation,
  onSelectConversation,
  onChangeAgent,
  onCopy,
}: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const [agentOpen, setAgentOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const messagesRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const agentRef = useRef<HTMLDivElement>(null);
  const historyRef = useRef<HTMLDivElement>(null);

  const providerId = useSettingsStore((state) => state.providerId);
  const providerConfig = useSettingsStore((state) => state.configs[state.providerId]);
  const provider = getProvider(providerId);
  const modelLabel = providerConfig.model.trim() || "未配置模型";
  const activeAgent = getAgent(conversation.agent);
  const hasUserMessage = conversation.messages.some((message) => message.role === "user");
  const sortedConversations = [...conversations].sort(
    (left, right) => right.updatedAt - left.updatedAt,
  );

  useEffect(() => {
    setDraft("");
    if (textareaRef.current) textareaRef.current.style.height = "38px";
  }, [conversation.id]);

  useEffect(() => {
    const element = messagesRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [conversation.id, conversation.messages.length, isReplying]);

  useEffect(() => {
    if (!agentOpen && !historyOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (agentOpen && !agentRef.current?.contains(event.target as Node)) setAgentOpen(false);
      if (historyOpen && !historyRef.current?.contains(event.target as Node)) setHistoryOpen(false);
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

  return (
    <aside className="chat-panel" aria-label="AI 助手">
      <div className="chat-header">
        <span className="chat-avatar">
          <Sparkles size={15} />
        </span>
        <div className="chat-heading">
          <h2>AI 助手</h2>
          <p title={`${provider.name} · ${modelLabel}`}>
            <span className="status-dot is-connected" aria-hidden="true" />
            <span className="chat-subtitle-text">
              {provider.name}
              <span className="chat-subtitle-sep">·</span>
              {modelLabel}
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
            onClick={() => setHistoryOpen((current) => !current)}
          >
            <History size={15} />
          </button>
          {historyOpen && (
            <div className="chat-history-menu">
              <div className="chat-history-heading">最近对话</div>
              {sortedConversations.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className={`chat-history-item${
                    item.id === conversation.id ? " is-active" : ""
                  }`}
                  onClick={() => {
                    onSelectConversation(item.id);
                    setHistoryOpen(false);
                  }}
                >
                  <span className="chat-history-meta">
                    <strong>{item.title}</strong>
                    <small>
                      {item.messages.length} 条消息 · {timeLabel(item.updatedAt)}
                    </small>
                  </span>
                  {item.id === conversation.id && <Check size={13} />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="chat-messages" ref={messagesRef} role="log" aria-live="polite">
        {conversation.messages.map((message) => {
          const agent = getAgent(message.agent);
          if (message.role === "assistant") {
            return (
              <div className="chat-message chat-message--assistant" key={message.id}>
                <span className="message-avatar" aria-hidden="true">
                  <Sparkles size={13} />
                </span>
                <div className="message-content">
                  <div className="message-meta">
                    <span>
                      Wali AI <span className="message-meta-sep">·</span> {agent.name}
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
                  <div className="message-bubble">
                    <RichContent content={message.content} />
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
                  <p className="user-text">{message.content}</p>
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

        {isReplying && (
          <div className="chat-message chat-message--assistant">
            <span className="message-avatar" aria-hidden="true">
              <Sparkles size={13} />
            </span>
            <div className="message-content">
              <div className="message-meta">
                <span>
                  Wali AI <span className="message-meta-sep">·</span> {activeAgent.name}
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
                    {AGENTS.map((agent) => (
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
