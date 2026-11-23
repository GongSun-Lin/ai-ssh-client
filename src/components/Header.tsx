import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Server,
  Settings,
  Sparkles,
  Square,
  SquareTerminal,
  Trash2,
  X,
} from "lucide-react";
import type { ServerConfig, TerminalSession } from "../types";

interface HeaderProps {
  servers: ServerConfig[];
  sessions: TerminalSession[];
  activeServer?: ServerConfig;
  activeSession?: TerminalSession;
  activeSessionId: string | null;
  leftVisible: boolean;
  terminalVisible: boolean;
  aiVisible: boolean;
  onToggleLeft: () => void;
  onToggleTerminal: () => void;
  onToggleAi: () => void;
  onAddConnection: () => void;
  onConnect: (server: ServerConfig) => void;
  onEditServer: (server: ServerConfig) => void;
  onDeleteServer: (server: ServerConfig) => void;
  onOpenSettings: () => void;
}

function sessionStatus(session?: TerminalSession): string {
  if (!session) return "未连接";
  if (session.status === "connected") return "已连接";
  if (session.status === "connecting") return "连接中";
  if (session.status === "error") return "连接失败";
  return "已断开";
}

async function runWindowAction(action: "minimize" | "maximize" | "close") {
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const appWindow = getCurrentWindow();
    if (action === "minimize") await appWindow.minimize();
    if (action === "maximize") await appWindow.toggleMaximize();
    if (action === "close") await appWindow.close();
  } catch {
    // Browser preview has no desktop window to control.
  }
}

export function Header({
  servers,
  sessions,
  activeServer,
  activeSession,
  activeSessionId,
  leftVisible,
  terminalVisible,
  aiVisible,
  onToggleLeft,
  onToggleTerminal,
  onToggleAi,
  onAddConnection,
  onConnect,
  onEditServer,
  onDeleteServer,
  onOpenSettings,
}: HeaderProps) {
  const [connectionOpen, setConnectionOpen] = useState(false);
  const connectionRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!connectionOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!connectionRef.current?.contains(event.target as Node)) setConnectionOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setConnectionOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [connectionOpen]);

  const groups = Array.from(new Set(servers.map((server) => server.group)));

  const closeAndConnect = (server: ServerConfig) => {
    setConnectionOpen(false);
    onConnect(server);
  };

  return (
    <header className="header" data-tauri-drag-region>
      <div className="header-left">
        <div className="header-brand">
          <span className="brand-mark">
            <SquareTerminal size={14} strokeWidth={2.5} />
          </span>
          <span className="brand-name">
            Wali<span>SSH</span>
          </span>
        </div>

        <button
          type="button"
          className={`icon-button header-icon-button${leftVisible ? " is-active" : ""}`}
          aria-label={leftVisible ? "折叠左侧面板" : "展开左侧面板"}
          title={leftVisible ? "折叠左侧面板" : "展开左侧面板"}
          aria-pressed={leftVisible}
          onClick={onToggleLeft}
        >
          {leftVisible ? <PanelLeftClose size={17} /> : <PanelLeftOpen size={17} />}
        </button>

        <button
          type="button"
          className="header-add-connection"
          aria-label="添加 SSH 连接"
          title="添加 SSH 连接"
          onClick={onAddConnection}
        >
          <Plus size={15} />
          <span>添加连接</span>
        </button>

        <div className="header-connection" ref={connectionRef}>
          <button
            type="button"
            className={`connection-button${connectionOpen ? " is-open" : ""}`}
            aria-haspopup="menu"
            aria-expanded={connectionOpen}
            onClick={() => setConnectionOpen((current) => !current)}
          >
            <span
              className={`connection-state-dot${
                activeSession?.status === "connected"
                  ? " is-connected"
                  : activeSession?.status === "connecting"
                    ? " is-connecting"
                    : ""
              }`}
              aria-hidden="true"
            />
            <span className="connection-button-meta">
              <span className="connection-button-title">
                {activeServer?.name ?? "未连接"}
              </span>
              <span className="connection-button-sub">
                {activeServer
                  ? `${activeServer.username}@${activeServer.host}:${activeServer.port}`
                  : "选择一台服务器开始工作"}
              </span>
            </span>
            <span className="connection-button-status">{sessionStatus(activeSession)}</span>
            <ChevronDown size={13} className="connection-button-chevron" />
          </button>

          {connectionOpen && (
            <div className="connection-menu" role="menu" aria-label="SSH 连接">
              <div className="connection-menu-heading">
                <span>SSH 连接</span>
                <span className="connection-menu-count">{servers.length}</span>
              </div>

              <div className="connection-menu-list">
                {servers.length === 0 && (
                  <div className="connection-empty">
                    <Server size={18} />
                    <span>还没有 SSH 连接</span>
                    <small>添加服务器后即可从这里快速连接。</small>
                  </div>
                )}

                {groups.map((group) => {
                  const groupServers = servers.filter((server) => server.group === group);
                  if (groupServers.length === 0) return null;
                  return (
                    <div className="connection-group" key={group}>
                      <div className="connection-group-label">{group}</div>
                      {groupServers.map((server) => {
                        const session = sessions.find((item) => item.serverId === server.id);
                        const isActive = activeSessionId !== null && session?.id === activeSessionId;
                        return (
                          <div
                            className={`connection-row${isActive ? " is-active" : ""}`}
                            key={server.id}
                          >
                            <button
                              type="button"
                              className="connection-row-main"
                              onClick={() => closeAndConnect(server)}
                            >
                              <span
                                className="connection-server-dot"
                                style={{ backgroundColor: server.color }}
                                aria-hidden="true"
                              />
                              <span className="connection-row-meta">
                                <span className="connection-row-name">
                                  {server.name}
                                  {isActive && <Check size={11} className="connection-active-check" />}
                                </span>
                                <small>
                                  {server.username}@{server.host}:{server.port}
                                </small>
                              </span>
                              <span className="connection-row-state">
                                {session ? sessionStatus(session) : "连接"}
                              </span>
                            </button>
                            <div className="connection-row-actions">
                              <button
                                type="button"
                                className="icon-button icon-button--tiny"
                                aria-label={`编辑 ${server.name}`}
                                title="编辑连接"
                                onClick={() => {
                                  setConnectionOpen(false);
                                  onEditServer(server);
                                }}
                              >
                                <Pencil size={12} />
                              </button>
                              <button
                                type="button"
                                className="icon-button icon-button--tiny icon-button--danger"
                                aria-label={`删除 ${server.name}`}
                                title="删除连接"
                                onClick={() => {
                                  setConnectionOpen(false);
                                  onDeleteServer(server);
                                }}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>

              <div className="connection-menu-footer">
                <button
                  type="button"
                  className="button button--secondary button--compact"
                  onClick={() => {
                    setConnectionOpen(false);
                    onAddConnection();
                  }}
                >
                  <Plus size={13} />
                  添加 SSH 连接
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="header-right">
        <div className="panel-toggles" role="group" aria-label="面板显示">
          <button
            type="button"
            className={`panel-toggle${terminalVisible ? " is-active" : ""}`}
            aria-pressed={terminalVisible}
            title="显示或隐藏终端"
            onClick={onToggleTerminal}
          >
            <SquareTerminal size={14} />
            <span>终端</span>
          </button>
          <button
            type="button"
            className={`panel-toggle${aiVisible ? " is-active" : ""}`}
            aria-pressed={aiVisible}
            title="显示或隐藏 AI 助手"
            onClick={onToggleAi}
          >
            <Sparkles size={14} />
            <span>AI 助手</span>
          </button>
        </div>

        <button
          type="button"
          className="icon-button header-icon-button"
          aria-label="打开设置"
          title="设置"
          onClick={onOpenSettings}
        >
          <Settings size={16} />
        </button>

        <div className="window-controls" aria-label="窗口控制">
          <button
            type="button"
            className="window-control"
            aria-label="最小化窗口"
            title="最小化"
            onClick={() => void runWindowAction("minimize")}
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            className="window-control"
            aria-label="最大化窗口"
            title="最大化"
            onClick={() => void runWindowAction("maximize")}
          >
            <Square size={11} />
          </button>
          <button
            type="button"
            className="window-control window-control--close"
            aria-label="关闭窗口"
            title="关闭"
            onClick={() => void runWindowAction("close")}
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </header>
  );
}
