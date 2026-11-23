import { CircleDot, Palette, Radio, Server, Sparkles, Type } from "lucide-react";
import type { ServerConfig, TerminalSession } from "../types";

interface StatusBarProps {
  activeServer?: ServerConfig;
  activeSession?: TerminalSession;
  connectedCount: number;
  themeLabel: string;
  providerLabel: string;
  terminalFontSize: number;
  onOpenAppearance: () => void;
  onOpenTerminal: () => void;
  onOpenProvider: () => void;
}

function sessionLabel(session?: TerminalSession): string {
  if (!session) return "无活动会话";
  if (session.status === "connected") return "已连接";
  if (session.status === "connecting") return "连接中";
  if (session.status === "error") return "连接失败";
  return "已断开";
}

export function StatusBar({
  activeServer,
  activeSession,
  connectedCount,
  themeLabel,
  providerLabel,
  terminalFontSize,
  onOpenAppearance,
  onOpenTerminal,
  onOpenProvider,
}: StatusBarProps) {
  return (
    <footer className="statusbar" aria-label="状态栏">
      <div className="statusbar-left">
        <span className="statusbar-item statusbar-item--strong">
          <Radio size={12} />
          SSH 工作台
        </span>
        <span className="statusbar-item">
          <CircleDot size={12} />
          {connectedCount} 个会话
        </span>
        {activeServer && (
          <span className="statusbar-item statusbar-item--session">
            <Server size={12} />
            {activeServer.name}
            <span className="statusbar-sep">·</span>
            {sessionLabel(activeSession)}
          </span>
        )}
      </div>

      <div className="statusbar-right">
        <button
          type="button"
          className="statusbar-item statusbar-button"
          title="打开外观设置"
          onClick={onOpenAppearance}
        >
          <Palette size={12} />
          {themeLabel}
        </button>
        <button
          type="button"
          className="statusbar-item statusbar-button"
          title="打开终端设置"
          onClick={onOpenTerminal}
        >
          <Type size={12} />
          {terminalFontSize}px
        </button>
        <button
          type="button"
          className="statusbar-item statusbar-button"
          title="打开大模型设置"
          onClick={onOpenProvider}
        >
          <Sparkles size={12} />
          {providerLabel}
        </button>
        <span className="statusbar-item">WaliSSH 0.1.0</span>
      </div>
    </footer>
  );
}
