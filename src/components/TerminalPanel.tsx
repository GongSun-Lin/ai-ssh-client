import { useEffect, useRef, useState } from "react";
import {
  Eraser,
  Plus,
  RotateCw,
  Server as ServerIcon,
  SquareTerminal,
  Unplug,
  X,
} from "lucide-react";
import { Terminal, type ITheme } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import type { ServerConfig, TerminalSession } from "../types";

interface TerminalPanelProps {
  servers: ServerConfig[];
  sessions: TerminalSession[];
  activeSessionId: string | null;
  onActivateSession: (sessionId: string) => void;
  onCloseSession: (sessionId: string) => void;
  onConnect: (server: ServerConfig) => void;
  onTerminalInput: (sessionId: string, data: string) => void;
  onResize: (sessionId: string, cols: number, rows: number) => void;
  onClearSession: (sessionId: string) => void;
  onDisconnect: (sessionId: string) => void;
  fontFamily: string;
  fontSize: number;
  themeId: string;
}

function statusText(status: TerminalSession["status"]): string {
  if (status === "connected") return "已连接";
  if (status === "connecting") return "连接中";
  if (status === "error") return "连接失败";
  return "已断开";
}

function cssColor(variable: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return value || fallback;
}

function readTerminalTheme(): ITheme {
  return {
    background: cssColor("--term-bg", "#1e1e1e"),
    foreground: cssColor("--term-text", "#d4d4d4"),
    cursor: cssColor("--term-caret", "#4ec9b0"),
    selectionBackground: cssColor("--selection", "#264f78"),
    black: cssColor("--term-text", "#000000"),
    red: cssColor("--term-error", "#f48771"),
    green: cssColor("--term-success", "#89d185"),
    yellow: cssColor("--term-prompt-cwd", "#cca700"),
    blue: cssColor("--term-prompt-user", "#75beff"),
    magenta: cssColor("--term-prompt-host", "#c586c0"),
    cyan: cssColor("--term-prompt-at", "#4ec9b0"),
    white: cssColor("--term-command", "#ffffff"),
    brightBlack: cssColor("--term-muted", "#808080"),
  };
}

export function TerminalPanel({
  servers,
  sessions,
  activeSessionId,
  onActivateSession,
  onCloseSession,
  onConnect,
  onTerminalInput,
  onResize,
  onClearSession,
  onDisconnect,
  fontFamily,
  fontSize,
  themeId,
}: TerminalPanelProps) {
  const [quickOpen, setQuickOpen] = useState(false);
  const quickRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitRef = useRef<FitAddon | null>(null);
  const fitTimerRef = useRef<number | null>(null);
  const activeSessionRef = useRef<TerminalSession | null>(null);
  const inputHandlerRef = useRef(onTerminalInput);
  const resizeHandlerRef = useRef(onResize);
  const renderedSessionRef = useRef<string | null>(null);
  const renderedTerminalRef = useRef<string | undefined>(undefined);
  const writtenLengthRef = useRef(0);

  const activeSession = sessions.find((session) => session.id === activeSessionId) ?? null;
  const server = activeSession
    ? servers.find((item) => item.id === activeSession.serverId)
    : undefined;
  const connected = activeSession?.status === "connected";
  const hasSession = Boolean(activeSession && server);

  useEffect(() => {
    activeSessionRef.current = activeSession;
  }, [activeSession]);

  useEffect(() => {
    inputHandlerRef.current = onTerminalInput;
  }, [onTerminalInput]);

  useEffect(() => {
    resizeHandlerRef.current = onResize;
  }, [onResize]);

  useEffect(() => {
    if (!quickOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!quickRef.current?.contains(event.target as Node)) setQuickOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [quickOpen]);

  // 创建 xterm 实例（仅一次），输入交给后端 write 接口。
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const term = new Terminal({
      cursorBlink: true,
      fontFamily,
      fontSize,
      lineHeight: 1.2,
      scrollback: 8000,
      convertEol: false,
      theme: readTerminalTheme(),
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);
    termRef.current = term;
    fitRef.current = fit;

    const disposable = term.onData((data) => {
      const session = activeSessionRef.current;
      if (session?.status === "connected" && session.terminalSessionId) {
        inputHandlerRef.current(session.id, data);
      }
    });

    const fitAndReport = () => {
      try {
        fit.fit();
      } catch {
        return;
      }
      const session = activeSessionRef.current;
      if (session?.terminalSessionId) {
        resizeHandlerRef.current(session.id, term.cols, term.rows);
      }
    };

    const frame = requestAnimationFrame(fitAndReport);
    const observer = new ResizeObserver(() => {
      if (fitTimerRef.current) window.clearTimeout(fitTimerRef.current);
      fitTimerRef.current = window.setTimeout(fitAndReport, 120);
    });
    observer.observe(host);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      if (fitTimerRef.current) window.clearTimeout(fitTimerRef.current);
      disposable.dispose();
      term.dispose();
      termRef.current = null;
      fitRef.current = null;
    };
    // 字体 / 主题变化由下面的独立 effect 更新。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 切换会话 / 首次连上终端时重新适配尺寸并聚焦。
  useEffect(() => {
    const term = termRef.current;
    const fit = fitRef.current;
    if (!term || !fit) return;
    const frame = requestAnimationFrame(() => {
      try {
        fit.fit();
      } catch {
        return;
      }
      const session = activeSessionRef.current;
      if (session?.terminalSessionId) {
        resizeHandlerRef.current(session.id, term.cols, term.rows);
      }
      if (session?.status === "connected") term.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [activeSession?.id, activeSession?.terminalSessionId, activeSession?.status]);

  // 会话输出变化时增量写入 xterm；切换会话 / 重连时重置屏幕。
  const sessionId = activeSession?.id;
  const terminalSessionId = activeSession?.terminalSessionId;
  const output = activeSession?.output ?? "";

  useEffect(() => {
    const term = termRef.current;
    if (!term || !sessionId) return;

    if (
      renderedSessionRef.current !== sessionId ||
      renderedTerminalRef.current !== terminalSessionId ||
      output.length < writtenLengthRef.current
    ) {
      term.reset();
      renderedSessionRef.current = sessionId;
      renderedTerminalRef.current = terminalSessionId;
      writtenLengthRef.current = 0;
    }

    if (output.length > writtenLengthRef.current) {
      term.write(output.slice(writtenLengthRef.current));
      writtenLengthRef.current = output.length;
      term.scrollToBottom();
    }
  }, [sessionId, terminalSessionId, output]);

  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    // 父组件 applyTheme 在同一轮 commit 的 effect 中写入 CSS 变量，
    // 放到下一帧读取，确保拿到的是新主题的颜色。
    const frame = requestAnimationFrame(() => {
      term.options.theme = readTerminalTheme();
    });
    return () => cancelAnimationFrame(frame);
  }, [themeId]);

  useEffect(() => {
    const term = termRef.current;
    if (!term) return;
    term.options.fontFamily = fontFamily;
    term.options.fontSize = fontSize;
    const frame = requestAnimationFrame(() => {
      try {
        fitRef.current?.fit();
      } catch {
        return;
      }
      const session = activeSessionRef.current;
      if (session?.terminalSessionId) {
        resizeHandlerRef.current(session.id, term.cols, term.rows);
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [fontFamily, fontSize]);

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
            disabled={!activeSession || !connected}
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
            <span className="terminal-meta-item">
              {server.authType === "key" ? "私钥认证" : "密码认证"}
            </span>
            <span className="terminal-demo-chip">后端 SSH</span>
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

      <div className={`terminal-body terminal-body--xterm${hasSession ? "" : " terminal-body--empty"}`}>
        <div
          ref={hostRef}
          className={`xterm-host${hasSession ? "" : " is-hidden"}`}
          aria-hidden={!hasSession}
        />

        {!activeSession || !server ? (
          <div className="terminal-empty">
            <span className="terminal-empty-icon">
              <SquareTerminal size={26} strokeWidth={1.5} />
            </span>
            <h2>还没有打开的 SSH 会话</h2>
            <p>从顶部连接菜单选择服务器，或使用下面的快捷入口，连接将由后端建立。</p>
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
          </div>
        ) : (
          <>
            {activeSession.status === "connecting" && (
              <div className="terminal-state-bar terminal-state-bar--overlay">
                <span className="spinner" aria-hidden="true" />
                正在建立 SSH 连接并打开终端…
              </div>
            )}

            {activeSession.status === "disconnected" && (
              <div className="terminal-state-bar terminal-state-bar--warn terminal-state-bar--overlay">
                <Unplug size={14} />
                连接已断开
                <button
                  type="button"
                  className="button button--compact button--secondary"
                  onClick={() => onConnect(server!)}
                >
                  <RotateCw size={12} />
                  重新连接
                </button>
              </div>
            )}

            {activeSession.status === "error" && (
              <div className="terminal-state-bar terminal-state-bar--warn terminal-state-bar--overlay">
                <Unplug size={14} />
                终端连接失败
                <button
                  type="button"
                  className="button button--compact button--secondary"
                  onClick={() => onConnect(server!)}
                >
                  <RotateCw size={12} />
                  重试
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
