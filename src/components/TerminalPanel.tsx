import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Eraser,
  Keyboard,
  Plus,
  RotateCw,
  Server as ServerIcon,
  SquareTerminal,
  Unplug,
  X,
} from "lucide-react";
import type { ServerConfig, TerminalLine, TerminalSession } from "../types";
import { displayCwd } from "../lib/terminal";

interface TerminalPanelProps {
  servers: ServerConfig[];
  sessions: TerminalSession[];
  activeSessionId: string | null;
  onActivateSession: (sessionId: string) => void;
  onCloseSession: (sessionId: string) => void;
  onConnect: (server: ServerConfig) => void;
  onRunCommand: (sessionId: string, command: string) => void;
  onClearSession: (sessionId: string) => void;
  onDisconnect: (sessionId: string) => void;
}

function Prompt({ server, cwd }: { server: ServerConfig; cwd: string }) {
  return (
    <span className="terminal-prompt" aria-hidden="true">
      <span className="prompt-user">{server.username}</span>
      <span className="prompt-at">@</span>
      <span className="prompt-host">{server.name}</span>
      <span className="prompt-colon">:</span>
      <span className="prompt-cwd">{displayCwd(server, cwd)}</span>
      <span className="prompt-symbol">$</span>
    </span>
  );
}

function statusText(status: TerminalSession["status"]): string {
  if (status === "connected") return "已连接";
  if (status === "connecting") return "连接中";
  if (status === "error") return "连接失败";
  return "已断开";
}

export function TerminalPanel({
  servers,
  sessions,
  activeSessionId,
  onActivateSession,
  onCloseSession,
  onConnect,
  onRunCommand,
  onClearSession,
  onDisconnect,
}: TerminalPanelProps) {
  const [input, setInput] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [quickOpen, setQuickOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const quickRef = useRef<HTMLDivElement>(null);

  const activeSession = sessions.find((session) => session.id === activeSessionId) ?? null;
  const server = activeSession
    ? servers.find((item) => item.id === activeSession.serverId)
    : undefined;
  const connected = activeSession?.status === "connected";

  useEffect(() => {
    setInput("");
    setHistory([]);
    setHistoryIndex(-1);
  }, [activeSessionId]);

  useEffect(() => {
    if (!activeSession || activeSession.status !== "connected") return;
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [activeSessionId, activeSession?.status]);

  useEffect(() => {
    const element = bodyRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [activeSession?.lines.length, activeSession?.status, activeSessionId]);

  useEffect(() => {
    if (!quickOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!quickRef.current?.contains(event.target as Node)) setQuickOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [quickOpen]);

  const submitCommand = (event: FormEvent) => {
    event.preventDefault();
    const value = input.trim();
    if (!value || !activeSession || !connected) return;
    onRunCommand(activeSession.id, value);
    setHistory((current) =>
      current[current.length - 1] === value ? current : [...current, value],
    );
    setHistoryIndex(-1);
    setInput("");
    inputRef.current?.focus();
  };

  const renderLine = (line: TerminalLine, session: TerminalSession, owner: ServerConfig) => {
    if (line.kind === "command") {
      return (
        <div className="term-line term-line--command" key={line.id}>
          <Prompt server={owner} cwd={line.cwd ?? session.cwd} />
          <span className="term-command-text">{line.text}</span>
        </div>
      );
    }
    return (
      <div className={`term-line term-line--${line.kind}`} key={line.id}>
        {line.text || " "}
      </div>
    );
  };

  return (
    <section className="terminal-panel" aria-label="SSH 终端">
      <div className="terminal-tabs">
        <div className="terminal-tab-list" role="tablist" aria-label="终端会话">
          {sessions.map((session) => {
            const owner = servers.find((item) => item.id === session.serverId);
            const isActive = session.id === activeSessionId;
            return (
              <div
                key={session.id}
                role="tab"
                tabIndex={0}
                aria-selected={isActive}
                aria-label={owner?.name ?? "终端"}
                className={`terminal-tab${isActive ? " is-active" : ""}`}
                onClick={() => onActivateSession(session.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onActivateSession(session.id);
                  }
                }}
              >
                <span
                  className={`status-dot${
                    session.status === "connected"
                      ? " is-connected"
                      : session.status === "connecting"
                        ? " is-connecting"
                        : ""
                  }`}
                  aria-hidden="true"
                />
                <span className="terminal-tab-label">{owner?.name ?? "未知服务器"}</span>
                <button
                  type="button"
                  className="terminal-tab-close"
                  aria-label={`关闭 ${owner?.name ?? "终端"}`}
                  title="关闭终端"
                  onClick={(event) => {
                    event.stopPropagation();
                    onCloseSession(session.id);
                  }}
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
          {sessions.length === 0 && <span className="terminal-tabs-empty">终端</span>}
        </div>

        <div className="terminal-actions">
          <div className="terminal-action-wrap" ref={quickRef}>
            <button
              type="button"
              className={`icon-button${quickOpen ? " is-active" : ""}`}
              aria-label="新建连接"
              title="连接到服务器"
              aria-expanded={quickOpen}
              onClick={() => setQuickOpen((current) => !current)}
            >
              <Plus size={15} />
            </button>
            {quickOpen && (
              <div className="quick-connect-menu">
                <div className="quick-connect-heading">连接到服务器</div>
                {servers.length === 0 ? (
                  <div className="quick-connect-empty">还没有服务器配置</div>
                ) : (
                  servers.map((item) => {
                    const openSession = sessions.find((session) => session.serverId === item.id);
                    return (
                      <button
                        type="button"
                        className="quick-connect-item"
                        key={item.id}
                        onClick={() => {
                          onConnect(item);
                          setQuickOpen(false);
                        }}
                      >
                        <span
                          className="quick-connect-dot"
                          style={{ backgroundColor: item.color }}
                          aria-hidden="true"
                        />
                        <span className="quick-connect-meta">
                          <span>{item.name}</span>
                          <small>
                            {item.username}@{item.host}:{item.port}
                          </small>
                        </span>
                        {openSession && (
                          <span className="quick-connect-state">
                            {openSession.status === "connected" ? "已连接" : "会话"}
                          </span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="清空终端"
            title="清空终端"
            disabled={!activeSession}
            onClick={() => activeSession && onClearSession(activeSession.id)}
          >
            <Eraser size={15} />
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="断开连接"
            title="断开连接"
            disabled={!activeSession || activeSession.status === "disconnected"}
            onClick={() => activeSession && onDisconnect(activeSession.id)}
          >
            <Unplug size={15} />
          </button>
        </div>
      </div>

      {server && activeSession ? (
        <div className="terminal-info">
          <div className="terminal-info-main">
            <ServerIcon size={13} style={{ color: server.color }} />
            <strong>{server.name}</strong>
            <span className="terminal-info-host">
              {server.username}@{server.host}:{server.port}
            </span>
          </div>
          <div className="terminal-info-meta">
            <span
              className={`terminal-conn-state terminal-conn-state--${activeSession.status}`}
            >
              <span className="status-dot" aria-hidden="true" />
              {statusText(activeSession.status)}
            </span>
            {connected && <span className="terminal-meta-item">18 ms</span>}
            <span className="terminal-meta-item">
              {server.authType === "key" ? "Ed25519" : "密码"}
            </span>
            <span className="terminal-demo-chip">演示会话</span>
          </div>
        </div>
      ) : (
        <div className="terminal-info terminal-info--empty">
          <div className="terminal-info-main">
            <SquareTerminal size={13} />
            <span>未打开会话</span>
          </div>
        </div>
      )}

      <div
        className={`terminal-body${activeSession ? "" : " terminal-body--empty"}`}
        ref={bodyRef}
        onClick={() => {
          if (connected) inputRef.current?.focus();
        }}
      >
        {!activeSession || !server ? (
          <div className="terminal-empty">
            <span className="terminal-empty-icon">
              <SquareTerminal size={26} strokeWidth={1.5} />
            </span>
            <h2>还没有打开的 SSH 会话</h2>
            <p>从顶部连接菜单选择服务器，或使用下面的快捷入口。命令会在本地模拟执行。</p>
            {servers.length > 0 && (
              <div className="terminal-quick-list">
                {servers.slice(0, 3).map((item) => (
                  <button
                    type="button"
                    className="terminal-quick-item"
                    key={item.id}
                    onClick={(event) => {
                      event.stopPropagation();
                      onConnect(item);
                    }}
                  >
                    <span
                      className="quick-connect-dot"
                      style={{ backgroundColor: item.color }}
                      aria-hidden="true"
                    />
                    <span>
                      <strong>{item.name}</strong>
                      <small>
                        {item.username}@{item.host}
                      </small>
                    </span>
                  </button>
                ))}
              </div>
            )}
            <span className="terminal-empty-hint">
              <Keyboard size={12} />
              提示：Ctrl + ` 可随时聚焦终端
            </span>
          </div>
        ) : (
          <>
            <div className="terminal-output">
              {activeSession.lines.map((line) => renderLine(line, activeSession, server))}
            </div>

            {activeSession.status === "connecting" && (
              <div className="terminal-state-bar">
                <span className="spinner" aria-hidden="true" />
                正在建立 SSH 握手并验证凭据…
              </div>
            )}

            {activeSession.status === "disconnected" && (
              <div className="terminal-state-bar terminal-state-bar--warn">
                <Unplug size={14} />
                连接已断开
                <button
                  type="button"
                  className="button button--compact button--secondary"
                  onClick={() => onConnect(server)}
                >
                  <RotateCw size={12} />
                  重新连接
                </button>
              </div>
            )}

            {(activeSession.status === "connected" || activeSession.status === "error") && (
              <form className="terminal-input-row" onSubmit={submitCommand}>
                <Prompt server={server} cwd={activeSession.cwd} />
                <input
                  ref={inputRef}
                  id="terminal-input"
                  className="terminal-input"
                  type="text"
                  value={input}
                  placeholder="输入命令，help 查看帮助"
                  aria-label="终端命令输入"
                  autoComplete="off"
                  spellCheck={false}
                  disabled={!connected}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowUp") {
                      if (history.length === 0) return;
                      event.preventDefault();
                      const next =
                        historyIndex === -1 ? history.length - 1 : Math.max(0, historyIndex - 1);
                      setHistoryIndex(next);
                      setInput(history[next]);
                    }
                    if (event.key === "ArrowDown") {
                      if (historyIndex === -1) return;
                      event.preventDefault();
                      const next = historyIndex + 1;
                      if (next >= history.length) {
                        setHistoryIndex(-1);
                        setInput("");
                      } else {
                        setHistoryIndex(next);
                        setInput(history[next]);
                      }
                    }
                    if (event.key === "l" && event.ctrlKey) {
                      event.preventDefault();
                      onClearSession(activeSession.id);
                    }
                  }}
                />
              </form>
            )}
          </>
        )}
      </div>
    </section>
  );
}
