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
import { createConversation, createSeedConversation } from "./data";
import { buildAssistantReply } from "./lib/ai";
import { homeDir } from "./lib/terminal";
import {
  errorMessage,
  forgetServerMeta,
  rememberServerMeta,
  sshApi,
  terminalApi,
  toPayload,
  toServerConfig,
} from "./lib/ssh";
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
  TerminalSession,
  ToastItem,
  ToastTone,
} from "./types";
import "./App.css";

const DEFAULT_LEFT_WIDTH = 292;
const DEFAULT_AI_WIDTH = 404;

/** 生成带 ANSI 颜色的终端提示行，交给 xterm.js 渲染 */
function ansiLine(text: string, color = "31"): string {
  return `\r\n\u001b[${color}m${text}\u001b[0m\r\n`;
}

function App() {
  const [servers, setServers] = useState<ServerConfig[]>([]);
  const [conversations, setConversations] = usePersistentState<Conversation[]>(
    "walissh.conversations.v1",
    () => [createSeedConversation()],
  );
  const [sessions, setSessions] = useState<TerminalSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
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

  const replyTimerRef = useRef<number | null>(null);
  const serversLoadStartedRef = useRef(false);
  const sessionsRef = useRef(sessions);
  const readingSessionsRef = useRef<Set<string>>(new Set());
  const writeQueuesRef = useRef<Map<string, Promise<void>>>(new Map());

  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    return () => {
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

  useEffect(() => {
    if (serversLoadStartedRef.current) return;
    serversLoadStartedRef.current = true;
    sshApi
      .list()
      .then((list) => setServers(list.map(toServerConfig)))
      .catch((error) => addToast(errorMessage(error), "error"));
  }, []);

  // 轮询后端终端缓冲区，把原始 PTY 输出追加到会话状态，由 xterm.js 渲染。
  useEffect(() => {
    const timer = window.setInterval(() => {
      for (const session of sessionsRef.current) {
        const terminalSessionId = session.terminalSessionId;
        if (!terminalSessionId || session.status !== "connected") continue;
        if (readingSessionsRef.current.has(session.id)) continue;

        readingSessionsRef.current.add(session.id);
        terminalApi
          .read(terminalSessionId)
          .then(({ output }) => {
            if (!output) return;
            const closed = output.includes("[连接已断开]");
            if (closed) {
              void sshApi.disconnect(session.serverId).catch(() => undefined);
            }
            setSessions((current) =>
              current.map((item) => {
                if (item.id !== session.id || item.terminalSessionId !== terminalSessionId) {
                  return item;
                }
                return {
                  ...item,
                  output: item.output + output,
                  status: closed ? "disconnected" : item.status,
                  terminalSessionId: closed ? undefined : item.terminalSessionId,
                };
              }),
            );
          })
          .catch((error) => {
            setSessions((current) =>
              current.map((item) =>
                item.id === session.id &&
                item.status === "connected" &&
                item.terminalSessionId === terminalSessionId
                  ? {
                      ...item,
                      status: "error",
                      terminalSessionId: undefined,
                      output: item.output + ansiLine(`终端读取失败：${errorMessage(error)}`),
                    }
                  : item,
              ),
            );
          })
          .finally(() => {
            readingSessionsRef.current.delete(session.id);
          });
      }
    }, 120);

    return () => window.clearInterval(timer);
  }, []);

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

  const connectToServer = async (server: ServerConfig) => {
    setTerminalVisible(true);
    const existing = sessions.find((session) => session.serverId === server.id);

    if (existing?.status === "connected" || existing?.status === "connecting") {
      setActiveSessionId(existing.id);
      return;
    }

    let sessionId: string;
    if (existing) {
      sessionId = existing.id;
      setSessions((previous) =>
        previous.map((session) =>
          session.id === sessionId
            ? { ...session, status: "connecting", terminalSessionId: undefined }
            : session,
        ),
      );
    } else {
      sessionId = uid("term");
      const session: TerminalSession = {
        id: sessionId,
        serverId: server.id,
        status: "connecting",
        cwd: homeDir(server),
        startedAt: Date.now(),
        output: "",
      };
      setSessions((current) => [...current, session]);
    }
    setActiveSessionId(sessionId);

    const isStillConnecting = () =>
      sessionsRef.current.some(
        (session) => session.id === sessionId && session.status === "connecting",
      );

    try {
      await sshApi.connect(server.id);
    } catch (error) {
      const message = errorMessage(error);
      setSessions((previous) =>
        previous.map((session) =>
          session.id === sessionId
            ? { ...session, status: "error", output: ansiLine(`SSH 连接失败：${message}`) }
            : session,
        ),
      );
      addToast(`连接 ${server.name} 失败：${message}`, "error");
      return;
    }

    if (!isStillConnecting()) {
      // 连接期间用户已断开或关闭标签页，回收刚建立的 SSH 会话。
      void sshApi.disconnect(server.id).catch(() => undefined);
      return;
    }

    try {
      const opened = await terminalApi.open(server.id, 120, 30);
      if (!isStillConnecting()) {
        void terminalApi.close(opened.sessionId).catch(() => undefined);
        void sshApi.disconnect(server.id).catch(() => undefined);
        return;
      }
      setSessions((previous) =>
        previous.map((session) =>
          session.id === sessionId && session.status === "connecting"
            ? {
                ...session,
                status: "connected",
                terminalSessionId: opened.sessionId,
                output: opened.initialOutput,
              }
            : session,
        ),
      );
      addToast(`已连接到 ${server.name}`, "success");
    } catch (error) {
      const message = errorMessage(error);
      setSessions((previous) =>
        previous.map((session) =>
          session.id === sessionId && session.status === "connecting"
            ? {
                ...session,
                status: "error",
                terminalSessionId: undefined,
                output: ansiLine(`终端打开失败：${message}`),
              }
            : session,
        ),
      );
      addToast(`打开 ${server.name} 终端失败：${message}`, "error");
    }
  };

  const disconnectSession = async (sessionId: string) => {
    const target = sessions.find((session) => session.id === sessionId);
    if (!target) return;
    const owner = servers.find((server) => server.id === target.serverId);

    if (target.terminalSessionId) {
      try {
        await terminalApi.close(target.terminalSessionId);
      } catch {
        // 终端可能已随 SSH 会话断开，忽略即可。
      }
    }

    try {
      await sshApi.disconnect(target.serverId);
    } catch (error) {
      addToast(`断开连接失败：${errorMessage(error)}`, "error");
    }

    setSessions((current) =>
      current.map((session) =>
        session.id === sessionId && session.status !== "disconnected"
          ? {
              ...session,
              status: "disconnected",
              terminalSessionId: undefined,
              output: session.output + ansiLine("连接已断开。", "33"),
            }
          : session,
      ),
    );
    writeQueuesRef.current.delete(sessionId);
    if (target.status === "connected" && owner) {
      addToast(`已断开 ${owner.name}`, "info");
    }
  };

  const closeSession = (sessionId: string) => {
    const target = sessions.find((session) => session.id === sessionId);
    if (target?.terminalSessionId) {
      void terminalApi.close(target.terminalSessionId).catch(() => undefined);
    }
    if (target && (target.status === "connected" || target.status === "connecting")) {
      // 关闭标签页时同步释放后端 SSH 会话，失败不影响界面。
      void sshApi.disconnect(target.serverId).catch(() => undefined);
    }
    writeQueuesRef.current.delete(sessionId);
    const remaining = sessions.filter((session) => session.id !== sessionId);
    setSessions(remaining);
    if (activeSessionId === sessionId) {
      setActiveSessionId(remaining[remaining.length - 1]?.id ?? null);
    }
  };

  const clearSession = (sessionId: string) => {
    const target = sessionsRef.current.find((session) => session.id === sessionId);
    if (target?.terminalSessionId) {
      // Ctrl+L，让远程 Shell 自行清屏。
      void terminalApi.write(target.terminalSessionId, "\u000c").catch(() => undefined);
    }
    setSessions((current) =>
      current.map((session) => (session.id === sessionId ? { ...session, output: "" } : session)),
    );
  };

  /** 按会话串行发送原始按键，避免多个请求并发写入同一 Shell 导致乱序。 */
  const sendTerminalInput = (sessionId: string, data: string) => {
    const session = sessionsRef.current.find((item) => item.id === sessionId);
    const terminalSessionId = session?.terminalSessionId;
    if (!terminalSessionId || !data) return;

    const previous = writeQueuesRef.current.get(sessionId) ?? Promise.resolve();
    const next = previous
      .catch(() => undefined)
      .then(() => {
        const current = sessionsRef.current.find((item) => item.id === sessionId);
        if (!current || current.terminalSessionId !== terminalSessionId) return;
        return terminalApi.write(terminalSessionId, data);
      })
      .catch((error) => {
        setSessions((current) =>
          current.map((item) =>
            item.id === sessionId && item.terminalSessionId === terminalSessionId
              ? {
                  ...item,
                  status: "error",
                  terminalSessionId: undefined,
                  output: item.output + ansiLine(`发送输入失败：${errorMessage(error)}`),
                }
              : item,
          ),
        );
      });
    writeQueuesRef.current.set(sessionId, next);
  };

  const resizeTerminal = (sessionId: string, cols: number, rows: number) => {
    const session = sessionsRef.current.find((item) => item.id === sessionId);
    if (!session?.terminalSessionId) return;
    void terminalApi
      .resize(session.terminalSessionId, cols, rows)
      .catch(() => undefined);
  };

  const saveServer = async (server: ServerConfig) => {
    const isEdit = serverDialog?.mode === "edit";
    const dto = isEdit
      ? await sshApi.update({ ...toPayload(server), connectionId: server.id })
      : await sshApi.create(toPayload(server));

    rememberServerMeta(dto.connectionId, { group: server.group, color: server.color });
    const saved = toServerConfig(dto);

    setServers((current) =>
      isEdit
        ? current.map((item) => (item.id === saved.id ? saved : item))
        : [...current, saved],
    );
    setServerDialog(null);
    addToast(isEdit ? `已更新 ${saved.name}` : `已添加 ${saved.name}`, "success");
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const targetSession = sessions.find((session) => session.serverId === target.id);

    if (targetSession?.terminalSessionId) {
      try {
        await terminalApi.close(targetSession.terminalSessionId);
      } catch {
        // 终端可能已断开，忽略即可。
      }
    }
    if (targetSession && targetSession.status !== "disconnected") {
      try {
        await sshApi.disconnect(target.id);
      } catch {
        // 删除前尽量释放会话，失败不阻塞删除。
      }
    }

    try {
      await sshApi.remove(target.id);
    } catch (error) {
      addToast(`删除失败：${errorMessage(error)}`, "error");
      return;
    }

    forgetServerMeta(target.id);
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
              onTerminalInput={sendTerminalInput}
              onResize={resizeTerminal}
              onClearSession={clearSession}
              onDisconnect={disconnectSession}
              fontFamily={terminalFont}
              fontSize={terminalFontSize}
              themeId={theme.id}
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
