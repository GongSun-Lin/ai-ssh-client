import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { SquareTerminal } from "lucide-react";
import { Header } from "./components/Header";
import { WorkspaceSidebar } from "./components/WorkspaceSidebar";
import { ServerDialog } from "./components/ServerDialog";
import { ConfirmDialog } from "./components/ConfirmDialog";
import { SettingsDialog } from "./components/SettingsDialog";
import { TerminalPanel } from "./components/TerminalPanel";
import { ChatPanel } from "./components/ChatPanel";
import { StatusBar } from "./components/StatusBar";
import { ToastStack } from "./components/ToastStack";
import { usePersistentState } from "./hooks/usePersistentState";
import {
  SEED_SERVERS,
  createConversation,
  createDemoSession,
  createSeedConversation,
} from "./data";
import { buildAssistantReply } from "./lib/ai";
import { homeDir, simulateCommand } from "./lib/terminal";
import { clamp, uid } from "./lib/utils";
import { applyTheme, getTheme, useThemeStore } from "./stores/themeStore";
import { getProvider, useSettingsStore } from "./stores/settingsStore";
import type {
  AgentId,
  ChatMessage,
  Conversation,
  ServerConfig,
  ServerDialogState,
  SettingsTab,
  TerminalLine,
  TerminalSession,
  ToastItem,
  ToastTone,
} from "./types";
import "./App.css";

const DEFAULT_LEFT_WIDTH = 292;
const DEFAULT_AI_WIDTH = 404;

function connectionBanner(server: ServerConfig): TerminalLine[] {
  return [
    {
      id: uid("line"),
      kind: "success",
      text: "Welcome to Ubuntu 24.04.1 LTS (GNU/Linux 6.8.0-45-generic x86_64)",
    },
    {
      id: uid("line"),
      kind: "system",
      text: `Last login: ${new Date().toLocaleString("zh-CN", { hour12: false })} from 10.24.0.8`,
    },
    {
      id: uid("line"),
      kind: "system",
      text: `演示连接已建立：${server.username}@${server.host}:${server.port}，命令在本地模拟执行。`,
    },
  ];
}

function App() {
  const [servers, setServers] = usePersistentState<ServerConfig[]>("walissh.servers.v1", SEED_SERVERS);
  const [conversations, setConversations] = usePersistentState<Conversation[]>(
    "walissh.conversations.v1",
    () => [createSeedConversation(servers[0])],
  );
  const [sessions, setSessions] = useState<TerminalSession[]>(() =>
    servers[0] ? [createDemoSession(servers[0])] : [],
  );
  const [activeSessionId, setActiveSessionId] = useState<string | null>(
    () => sessions[0]?.id ?? null,
  );
  const [activeConversationId, setActiveConversationId] = useState<string>(
    () => conversations[0]?.id ?? "",
  );
  const [leftVisible, setLeftVisible] = useState(true);
  const [terminalVisible, setTerminalVisible] = useState(true);
  const [aiVisible, setAiVisible] = useState(true);
  const [leftWidth, setLeftWidth] = usePersistentState<number>(
    "walissh.ui.left-width",
    DEFAULT_LEFT_WIDTH,
  );
  const [aiWidth, setAiWidth] = usePersistentState<number>(
    "walissh.ui.ai-width",
    DEFAULT_AI_WIDTH,
  );
  const [serverDialog, setServerDialog] = useState<ServerDialogState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ServerConfig | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>("provider");
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [replyingConversationId, setReplyingConversationId] = useState<string | null>(null);

  const themeId = useThemeStore((state) => state.themeId);
  const theme = getTheme(themeId);
  const providerId = useSettingsStore((state) => state.providerId);
  const provider = getProvider(providerId);
  const terminalFont = useSettingsStore((state) => state.terminalFont);
  const terminalFontSize = useSettingsStore((state) => state.terminalFontSize);

  const sessionsRef = useRef(sessions);
  const timersRef = useRef<number[]>([]);
  const replyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      if (replyTimerRef.current) window.clearTimeout(replyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (conversations.length === 0) {
      const conversation = createConversation("ops", servers[0]);
      setConversations([conversation]);
      setActiveConversationId(conversation.id);
      return;
    }
    if (!conversations.some((conversation) => conversation.id === activeConversationId)) {
      setActiveConversationId(conversations[0].id);
    }
  }, [conversations, activeConversationId, servers, sessions, setConversations]);

  useEffect(() => {
    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.id === "chat-input" || target.closest(".chat-composer")) {
        setAiVisible(true);
      }
      if (target.id === "terminal-input") {
        setTerminalVisible(true);
      }
    };
    document.addEventListener("focusin", handleFocusIn);
    return () => document.removeEventListener("focusin", handleFocusIn);
  }, []);

  const activeSession = sessions.find((session) => session.id === activeSessionId) ?? null;
  const activeServer = activeSession
    ? servers.find((server) => server.id === activeSession.serverId)
    : undefined;
  const activeConversation =
    conversations.find((conversation) => conversation.id === activeConversationId) ??
    conversations[0];
  const connectedCount = sessions.filter((session) => session.status === "connected").length;
  const isReplying =
    replyingConversationId !== null && replyingConversationId === activeConversation?.id;

  const addToast = (message: string, tone: ToastTone = "info") => {
    const id = uid("toast");
    setToasts((current) => [...current, { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 3600);
  };

  const openSettings = (tab: SettingsTab = "provider") => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  };

  const startConversation = () => {
    setAiVisible(true);
    const agent = activeConversation?.agent ?? "ops";
    const conversation = createConversation(agent, activeServer);
    setConversations((current) => [conversation, ...current]);
    setActiveConversationId(conversation.id);
    window.setTimeout(() => {
      document.querySelector<HTMLTextAreaElement>("#chat-input")?.focus();
    }, 80);
  };

  const changeAgent = (agent: AgentId) => {
    if (!activeConversation) return;
    const conversationId = activeConversation.id;
    setConversations((current) =>
      current.map((conversation) =>
        conversation.id === conversationId
          ? { ...conversation, agent, updatedAt: Date.now() }
          : conversation,
      ),
    );
  };

  const sendMessage = (text: string) => {
    const value = text.trim();
    if (!value || !activeConversation || replyingConversationId) return;
    const conversationId = activeConversation.id;
    const agent = activeConversation.agent;
    const now = Date.now();
    const userMessage: ChatMessage = {
      id: uid("msg"),
      role: "user",
      content: value,
      agent,
      createdAt: now,
    };

    setConversations((current) =>
      current.map((conversation) => {
        if (conversation.id !== conversationId) return conversation;
        const hasUserMessage = conversation.messages.some((message) => message.role === "user");
        return {
          ...conversation,
          title: hasUserMessage
            ? conversation.title
            : value.length > 24
              ? `${value.slice(0, 24)}…`
              : value,
          messages: [...conversation.messages, userMessage],
          updatedAt: now,
        };
      }),
    );
    setReplyingConversationId(conversationId);

    const replyTimer = window.setTimeout(() => {
      const reply: ChatMessage = {
        id: uid("msg"),
        role: "assistant",
        agent,
        content: buildAssistantReply(value, agent, activeServer),
        createdAt: Date.now(),
      };
      setConversations((current) =>
        current.map((conversation) =>
          conversation.id === conversationId
            ? {
                ...conversation,
                messages: [...conversation.messages, reply],
                updatedAt: Date.now(),
              }
            : conversation,
        ),
      );
      setReplyingConversationId((current) => (current === conversationId ? null : current));
    }, 1150 + Math.round(Math.random() * 450));
    replyTimerRef.current = replyTimer;
  };

  const copyText = (text: string) => {
    navigator.clipboard
      .writeText(text)
      .then(() => addToast("已复制到剪贴板", "success"))
      .catch(() => addToast("复制失败，请手动选择文本", "error"));
  };

  const scheduleConnection = (sessionId: string, server: ServerConfig) => {
    const timer = window.setTimeout(() => {
      const current = sessionsRef.current.find((session) => session.id === sessionId);
      if (!current || current.status !== "connecting") return;
      setSessions((previous) =>
        previous.map((session) =>
          session.id === sessionId && session.status === "connecting"
            ? {
                ...session,
                status: "connected",
                lines: [...session.lines, ...connectionBanner(server)],
              }
            : session,
        ),
      );
      addToast(`已连接到 ${server.name}`, "success");
    }, 900);
    timersRef.current.push(timer);
  };

  const connectToServer = (server: ServerConfig) => {
    setTerminalVisible(true);
    const existing = sessions.find((session) => session.serverId === server.id);

    if (existing) {
      setActiveSessionId(existing.id);
      if (existing.status === "connecting") return;
      if (existing.status === "disconnected" || existing.status === "error") {
        setSessions((previous) =>
          previous.map((session) =>
            session.id === existing.id
              ? {
                  ...session,
                  status: "connecting",
                  lines: [
                    ...session.lines,
                    {
                      id: uid("line"),
                      kind: "system",
                      text: `正在重新连接 ${server.username}@${server.host}:${server.port} …`,
                    },
                  ],
                }
              : session,
          ),
        );
        scheduleConnection(existing.id, server);
        addToast(`正在重新连接 ${server.name}`, "info");
      }
      return;
    }

    const session: TerminalSession = {
      id: uid("term"),
      serverId: server.id,
      status: "connecting",
      cwd: homeDir(server),
      startedAt: Date.now(),
      lines: [
        {
          id: uid("line"),
          kind: "system",
          text: `正在解析主机并连接 ${server.username}@${server.host}:${server.port} …`,
        },
      ],
    };
    setSessions((current) => [...current, session]);
    setActiveSessionId(session.id);
    scheduleConnection(session.id, server);
  };

  const disconnectSession = (sessionId: string) => {
    const target = sessions.find((session) => session.id === sessionId);
    if (!target) return;
    const owner = servers.find((server) => server.id === target.serverId);
    setSessions((current) =>
      current.map((session) =>
        session.id === sessionId && session.status !== "disconnected"
          ? {
              ...session,
              status: "disconnected",
              lines: [
                ...session.lines,
                {
                  id: uid("line"),
                  kind: "system",
                  text: "连接已断开。",
                },
              ],
            }
          : session,
      ),
    );
    if (target.status === "connected" && owner) {
      addToast(`已断开 ${owner.name}`, "info");
    }
  };

  const closeSession = (sessionId: string) => {
    const remaining = sessions.filter((session) => session.id !== sessionId);
    setSessions(remaining);
    if (activeSessionId === sessionId) {
      setActiveSessionId(remaining[remaining.length - 1]?.id ?? null);
    }
  };

  const clearSession = (sessionId: string) => {
    setSessions((current) =>
      current.map((session) => (session.id === sessionId ? { ...session, lines: [] } : session)),
    );
  };

  const runCommand = (sessionId: string, raw: string) => {
    const command = raw.trim();
    if (!command) return;
    const session = sessions.find((item) => item.id === sessionId);
    const owner = session ? servers.find((server) => server.id === session.serverId) : undefined;
    if (!session || !owner || session.status !== "connected") return;

    if (command === "clear" || command === "cls") {
      clearSession(sessionId);
      return;
    }

    const result = simulateCommand(command, owner, session.cwd);
    const commandLine: TerminalLine = {
      id: uid("line"),
      kind: "command",
      text: command,
      cwd: session.cwd,
    };
    const output: TerminalLine[] = result.lines.map((line) => ({
      id: uid("line"),
      kind: line.kind,
      text: line.text,
    }));

    setSessions((current) =>
      current.map((item) =>
        item.id === sessionId
          ? {
              ...item,
              cwd: result.cwd,
              status: result.close ? "disconnected" : item.status,
              lines: [...item.lines, commandLine, ...output],
            }
          : item,
      ),
    );

    if (result.close) addToast(`已断开 ${owner.name}`, "info");
  };

  const saveServer = (server: ServerConfig) => {
    if (serverDialog?.mode === "edit") {
      setServers((current) => current.map((item) => (item.id === server.id ? server : item)));
      addToast(`已更新 ${server.name}`, "success");
    } else {
      setServers((current) => [...current, server]);
      addToast(`已添加 ${server.name}，可从连接菜单连接`, "success");
    }
    setServerDialog(null);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const remainingSessions = sessions.filter((session) => session.serverId !== target.id);
    setServers((current) => current.filter((server) => server.id !== target.id));
    setSessions(remainingSessions);
    if (activeSessionId && !remainingSessions.some((session) => session.id === activeSessionId)) {
      setActiveSessionId(remainingSessions[remainingSessions.length - 1]?.id ?? null);
    }
    setDeleteTarget(null);
    addToast(`已删除 ${target.name}`, "info");
  };

  const startResize = (side: "left" | "ai", event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = side === "left" ? leftWidth : aiWidth;

    const handleMove = (moveEvent: PointerEvent) => {
      const delta = moveEvent.clientX - startX;
      if (side === "left") setLeftWidth(clamp(startWidth + delta, 240, 400));
      else setAiWidth(clamp(startWidth - delta, 320, 620));
    };
    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      document.body.classList.remove("is-resizing");
    };

    document.body.classList.add("is-resizing");
    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
  };

  const resizeWithKeyboard = (side: "left" | "ai", direction: "left" | "right") => {
    const delta = direction === "left" ? -12 : 12;
    if (side === "left") setLeftWidth((current) => clamp(current + delta, 240, 400));
    else setAiWidth((current) => clamp(current - delta, 320, 620));
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector(".modal-backdrop")) return;
      const key = event.key.toLowerCase();
      if (event.ctrlKey && !event.altKey && key === "b") {
        event.preventDefault();
        setLeftVisible((current) => !current);
        return;
      }
      if (event.ctrlKey && !event.altKey && key === "j") {
        event.preventDefault();
        setTerminalVisible((current) => !current);
        return;
      }
      if (event.ctrlKey && event.altKey && key === "b") {
        event.preventDefault();
        setAiVisible((current) => !current);
        return;
      }
      if (event.ctrlKey && !event.altKey && event.key === ",") {
        event.preventDefault();
        openSettings("provider");
        return;
      }
      if (event.ctrlKey && event.shiftKey && key === "n") {
        event.preventDefault();
        startConversation();
        return;
      }
      if (event.ctrlKey && event.key === "`") {
        event.preventDefault();
        setTerminalVisible(true);
        window.setTimeout(() => {
          document.querySelector<HTMLInputElement>("#terminal-input")?.focus();
        }, 60);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  const appStyle = {
    "--term-font": terminalFont,
    "--term-font-size": `${terminalFontSize}px`,
  } as CSSProperties;

  const deleteHasSession = deleteTarget
    ? sessions.some((session) => session.serverId === deleteTarget.id)
    : false;

  return (
    <div className="app-shell" style={appStyle}>
      <Header
        servers={servers}
        sessions={sessions}
        activeServer={activeServer}
        activeSession={activeSession ?? undefined}
        activeSessionId={activeSessionId}
        leftVisible={leftVisible}
        terminalVisible={terminalVisible}
        aiVisible={aiVisible}
        onToggleLeft={() => setLeftVisible((current) => !current)}
        onToggleTerminal={() => setTerminalVisible((current) => !current)}
        onToggleAi={() => setAiVisible((current) => !current)}
        onAddConnection={() => setServerDialog({ mode: "create" })}
        onConnect={connectToServer}
        onEditServer={(server) => setServerDialog({ mode: "edit", server })}
        onDeleteServer={(server) => setDeleteTarget(server)}
        onOpenSettings={() => openSettings("provider")}
      />

      <div className="workspace">
        {leftVisible && (
          <>
            <aside
              className="left-panel-wrap"
              style={{ width: clamp(leftWidth, 240, 400) }}
              aria-label="左侧工作区面板"
            >
              <WorkspaceSidebar
                server={activeServer}
                onAddConnection={() => setServerDialog({ mode: "create" })}
                onOpenSettings={() => openSettings("provider")}
              />
            </aside>
            <div
              className="splitter"
              role="separator"
              aria-orientation="vertical"
              aria-label="调整左侧面板宽度"
              tabIndex={0}
              onPointerDown={(event) => startResize("left", event)}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft") resizeWithKeyboard("left", "left");
                if (event.key === "ArrowRight") resizeWithKeyboard("left", "right");
              }}
            />
          </>
        )}

        <main className="center-panel">
          {terminalVisible ? (
            <TerminalPanel
              servers={servers}
              sessions={sessions}
              activeSessionId={activeSessionId}
              onActivateSession={(sessionId) => setActiveSessionId(sessionId)}
              onCloseSession={closeSession}
              onConnect={connectToServer}
              onRunCommand={runCommand}
              onClearSession={clearSession}
              onDisconnect={disconnectSession}
            />
          ) : (
            <div className="panel-placeholder">
              <span className="panel-placeholder-icon">
                <SquareTerminal size={26} strokeWidth={1.6} />
              </span>
              <h2>终端面板已隐藏</h2>
              <p>终端会话仍在后台保持连接，可通过顶部“终端”按钮或下方按钮重新显示。</p>
              <button
                type="button"
                className="button button--primary button--compact"
                onClick={() => setTerminalVisible(true)}
              >
                显示终端
              </button>
            </div>
          )}
        </main>

        {aiVisible && (
          <>
            <div
              className="splitter"
              role="separator"
              aria-orientation="vertical"
              aria-label="调整 AI 面板宽度"
              tabIndex={0}
              onPointerDown={(event) => startResize("ai", event)}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft") resizeWithKeyboard("ai", "left");
                if (event.key === "ArrowRight") resizeWithKeyboard("ai", "right");
              }}
            />
            <aside
              className="ai-panel-wrap"
              style={{ width: clamp(aiWidth, 320, 620) }}
              aria-label="AI 助手面板"
            >
              {activeConversation ? (
                <ChatPanel
                  conversation={activeConversation}
                  conversations={conversations}
                  server={activeServer}
                  isReplying={Boolean(isReplying)}
                  isBusy={replyingConversationId !== null}
                  onSend={sendMessage}
                  onNewConversation={startConversation}
                  onSelectConversation={(id) => setActiveConversationId(id)}
                  onChangeAgent={changeAgent}
                  onCopy={copyText}
                />
              ) : (
                <div className="chat-panel" />
              )}
            </aside>
          </>
        )}
      </div>

      <StatusBar
        activeServer={activeServer}
        activeSession={activeSession ?? undefined}
        connectedCount={connectedCount}
        themeLabel={theme.label}
        providerLabel={provider.name}
        terminalFontSize={terminalFontSize}
        onOpenAppearance={() => openSettings("appearance")}
        onOpenTerminal={() => openSettings("terminal")}
        onOpenProvider={() => openSettings("provider")}
      />

      {serverDialog && (
        <ServerDialog
          mode={serverDialog.mode}
          initial={serverDialog.server}
          groups={Array.from(new Set(servers.map((server) => server.group)))}
          onClose={() => setServerDialog(null)}
          onSave={saveServer}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          server={deleteTarget}
          isConnected={deleteHasSession}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
        />
      )}

      {settingsOpen && (
        <SettingsDialog
          key={settingsTab}
          initialTab={settingsTab}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      <ToastStack
        toasts={toasts}
        onDismiss={(id) => setToasts((current) => current.filter((toast) => toast.id !== id))}
      />
    </div>
  );
}

export default App;
