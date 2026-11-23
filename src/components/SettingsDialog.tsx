import { useRef, useState } from "react";
import {
  BrainCircuit,
  Check,
  Eye,
  EyeOff,
  Info,
  Palette,
  Settings,
  SquareTerminal,
  X,
  type LucideIcon,
} from "lucide-react";
import type { SettingsTab } from "../types";
import { THEMES, useThemeStore } from "../stores/themeStore";
import {
  PROVIDER_PRESETS,
  TERMINAL_FONTS,
  getProvider,
  useSettingsStore,
} from "../stores/settingsStore";
import { useDialogFocus } from "../hooks/useDialogFocus";

interface SettingsDialogProps {
  initialTab: SettingsTab;
  onClose: () => void;
}

const TABS: Array<{ id: SettingsTab; label: string; description: string; icon: LucideIcon }> = [
  { id: "provider", label: "大模型", description: "提供商与端点", icon: BrainCircuit },
  { id: "appearance", label: "外观", description: "主题与配色", icon: Palette },
  { id: "terminal", label: "终端", description: "字体与字号", icon: SquareTerminal },
  { id: "about", label: "关于", description: "版本与快捷键", icon: Info },
];

const SHORTCUTS: Array<{ keys: string[]; label: string }> = [
  { keys: ["Ctrl", "B"], label: "显示 / 隐藏左侧面板" },
  { keys: ["Ctrl", "J"], label: "显示 / 隐藏终端" },
  { keys: ["Ctrl", "Alt", "B"], label: "显示 / 隐藏 AI 面板" },
  { keys: ["Ctrl", ","], label: "打开设置" },
  { keys: ["Ctrl", "Shift", "N"], label: "新建 AI 对话" },
  { keys: ["Ctrl", "`"], label: "聚焦终端输入" },
];

export function SettingsDialog({ initialTab, onClose }: SettingsDialogProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [showApiKey, setShowApiKey] = useState(false);

  const themeId = useThemeStore((state) => state.themeId);
  const setTheme = useThemeStore((state) => state.setTheme);
  const providerId = useSettingsStore((state) => state.providerId);
  const providerConfig = useSettingsStore((state) => state.configs[state.providerId]);
  const setProvider = useSettingsStore((state) => state.setProvider);
  const updateProviderConfig = useSettingsStore((state) => state.updateProviderConfig);
  const terminalFont = useSettingsStore((state) => state.terminalFont);
  const terminalFontSize = useSettingsStore((state) => state.terminalFontSize);
  const setTerminalFont = useSettingsStore((state) => state.setTerminalFont);
  const setTerminalFontSize = useSettingsStore((state) => state.setTerminalFontSize);

  useDialogFocus(dialogRef, onClose);

  const activeProvider = getProvider(providerId);

  return (
    <div
      className="modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="modal settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <div className="modal-header">
          <span className="modal-title-icon">
            <Settings size={18} />
          </span>
          <div className="modal-heading">
            <h2 id="settings-title">设置</h2>
            <p>模型、主题与终端偏好会自动保存到本地</p>
          </div>
          <button type="button" className="icon-button" aria-label="关闭设置" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="settings-layout">
          <nav className="settings-nav" aria-label="设置分类">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  type="button"
                  key={tab.id}
                  className={`settings-nav-item${activeTab === tab.id ? " is-active" : ""}`}
                  aria-current={activeTab === tab.id ? "page" : undefined}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <Icon size={16} />
                  <span>
                    <strong>{tab.label}</strong>
                    <small>{tab.description}</small>
                  </span>
                </button>
              );
            })}
          </nav>

          <div className="settings-content">
            {activeTab === "provider" && (
              <section className="settings-section">
                <div className="settings-section-heading">
                  <h3>大模型提供商</h3>
                  <p>选择内置服务商，或接入兼容 OpenAI 协议的自定义模型端点。</p>
                </div>

                <div className="provider-grid" role="radiogroup" aria-label="大模型提供商">
                  {PROVIDER_PRESETS.map((provider) => {
                    const selected = provider.id === providerId;
                    return (
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        key={provider.id}
                        className={`provider-option${selected ? " is-active" : ""}`}
                        onClick={() => setProvider(provider.id)}
                      >
                        <span className="provider-mark">{provider.short}</span>
                        <span className="provider-option-meta">
                          <strong>{provider.name}</strong>
                          <small>{provider.description}</small>
                        </span>
                        {selected && <Check size={14} className="provider-check" />}
                      </button>
                    );
                  })}
                </div>

                <div className="settings-form">
                  <label className="field field--full">
                    <span className="field-label">API 密钥</span>
                    <div className="input-with-action">
                      <input
                        type={showApiKey ? "text" : "password"}
                        value={providerConfig.apiKey}
                        placeholder="sk-…"
                        autoComplete="off"
                        spellCheck={false}
                        onChange={(event) =>
                          updateProviderConfig("apiKey", event.target.value)
                        }
                      />
                      <button
                        type="button"
                        className="input-action"
                        aria-label={showApiKey ? "隐藏 API 密钥" : "显示 API 密钥"}
                        onClick={() => setShowApiKey((current) => !current)}
                      >
                        {showApiKey ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                    </div>
                  </label>

                  <label className="field">
                    <span className="field-label">Base URL</span>
                    <input
                      type="text"
                      value={providerConfig.baseUrl}
                      placeholder={activeProvider.baseUrl || "https://your-endpoint/v1"}
                      spellCheck={false}
                      onChange={(event) =>
                        updateProviderConfig("baseUrl", event.target.value)
                      }
                    />
                  </label>

                  <label className="field">
                    <span className="field-label">模型名称</span>
                    <input
                      type="text"
                      value={providerConfig.model}
                      placeholder={activeProvider.model || "model-name"}
                      spellCheck={false}
                      onChange={(event) => updateProviderConfig("model", event.target.value)}
                    />
                  </label>
                </div>

                <div className="settings-note">
                  <Info size={14} />
                  当前为界面演示，密钥仅保存在本地浏览器存储中，不会发起真实模型请求。
                </div>
              </section>
            )}

            {activeTab === "appearance" && (
              <section className="settings-section">
                <div className="settings-section-heading">
                  <h3>外观</h3>
                  <p>主题会同步应用到工作区、AI 对话与终端配色。</p>
                </div>

                <div className="theme-grid">
                  {THEMES.map((theme) => {
                    const selected = theme.id === themeId;
                    return (
                      <button
                        type="button"
                        key={theme.id}
                        className={`theme-card${selected ? " is-active" : ""}`}
                        aria-pressed={selected}
                        onClick={() => setTheme(theme.id)}
                      >
                        <span
                          className="theme-preview"
                          style={{
                            background: theme.ui.bgApp,
                            borderColor: theme.ui.border,
                          }}
                        >
                          <span
                            className="theme-preview-header"
                            style={{
                              background: theme.ui.bgHeader,
                              borderColor: theme.ui.borderSoft,
                            }}
                          >
                            <i style={{ background: theme.ui.accent }} />
                            <i style={{ background: theme.ui.textMuted }} />
                            <i style={{ background: theme.ui.textDim }} />
                          </span>
                          <span className="theme-preview-body">
                            <span
                              className="theme-preview-sidebar"
                              style={{
                                background: theme.ui.bgSidebar,
                                borderColor: theme.ui.borderSoft,
                              }}
                            >
                              <i style={{ background: theme.terminal.promptUser }} />
                              <i style={{ background: theme.ui.textMuted }} />
                              <i style={{ background: theme.ui.textDim }} />
                            </span>
                            <span
                              className="theme-preview-terminal"
                              style={{ background: theme.terminal.bg }}
                            >
                              <i style={{ background: theme.terminal.promptUser }} />
                              <i style={{ background: theme.terminal.command }} />
                              <i style={{ background: theme.terminal.promptHost }} />
                              <i style={{ background: theme.terminal.command }} />
                            </span>
                          </span>
                        </span>

                        <span className="theme-card-meta">
                          <span className="theme-card-title">
                            <strong>{theme.name}</strong>
                            <small>{theme.label}</small>
                          </span>
                          <span className="theme-card-description">{theme.description}</span>
                        </span>

                        {selected && (
                          <span className="theme-check" aria-hidden="true">
                            <Check size={13} />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

              </section>
            )}

            {activeTab === "terminal" && (
              <section className="settings-section">
                <div className="settings-section-heading">
                  <h3>终端</h3>
                  <p>字体与字号会实时作用于当前终端会话。</p>
                </div>

                <div className="settings-form">
                  <label className="field">
                    <span className="field-label">终端字体</span>
                    <select
                      className="settings-select"
                      value={terminalFont}
                      onChange={(event) => setTerminalFont(event.target.value)}
                    >
                      {TERMINAL_FONTS.map((font) => (
                        <option value={font.value} key={font.value}>
                          {font.label}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="field">
                    <span className="field-label">终端字号</span>
                    <div className="range-field">
                      <input
                        type="range"
                        min={11}
                        max={20}
                        step={1}
                        value={terminalFontSize}
                        aria-label="终端字号"
                        onChange={(event) => setTerminalFontSize(Number(event.target.value))}
                      />
                      <span className="range-value">{terminalFontSize}px</span>
                    </div>
                  </label>
                </div>

                <div className="settings-subheading">实时预览</div>
                <div
                  className="terminal-preview"
                  style={{
                    fontFamily: terminalFont,
                    fontSize: `${terminalFontSize}px`,
                  }}
                >
                  <div>
                    <span className="preview-user">deploy@prod-web-01</span>
                    <span className="preview-at">:</span>
                    <span className="preview-path">~</span>
                    <span className="preview-symbol">$</span>
                    <span className="preview-command">df -h</span>
                  </div>
                  <div className="preview-output">Filesystem      Size  Used Avail Use% Mounted on</div>
                  <div className="preview-output">/dev/vda1        80G   52G   24G  69% /</div>
                  <div className="preview-output">/dev/vdb1       200G  124G   66G  66% /data</div>
                  <div>
                    <span className="preview-user">deploy@prod-web-01</span>
                    <span className="preview-at">:</span>
                    <span className="preview-path">~</span>
                    <span className="preview-symbol">$</span>
                    <span className="preview-caret" aria-hidden="true" />
                  </div>
                </div>
                <p className="settings-hint">
                  提示：等宽字体更适合终端显示；字号设置在重新打开应用后仍会保留。
                </p>
              </section>
            )}

            {activeTab === "about" && (
              <section className="settings-section">
                <div className="about-hero">
                  <span className="about-mark">
                    <SquareTerminal size={22} />
                  </span>
                  <div>
                    <h3>WaliSSH</h3>
                    <p>版本 0.1.0 · SSH 工作台</p>
                  </div>
                </div>

                <p className="about-copy">
                  一个 VS Code 风格的 SSH 工作台，把服务器连接、远程文件、终端与 AI
                  协作放在同一个工作区里。
                </p>

                <div className="about-stats">
                  <div>
                    <span>技术栈</span>
                    <strong>Tauri 2 · React 19 · Vite</strong>
                  </div>
                  <div>
                    <span>界面主题</span>
                    <strong>{THEMES.find((theme) => theme.id === themeId)?.label}</strong>
                  </div>
                  <div>
                    <span>当前模型</span>
                    <strong>{activeProvider.name}</strong>
                  </div>
                </div>

                <div className="settings-subheading">快捷键</div>
                <div className="shortcut-list">
                  {SHORTCUTS.map((shortcut) => (
                    <div className="shortcut-row" key={shortcut.label}>
                      <span>{shortcut.label}</span>
                      <span className="shortcut-keys">
                        {shortcut.keys.map((key) => (
                          <kbd key={key}>{key}</kbd>
                        ))}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="settings-note">
                  <Info size={14} />
                  当前为界面演示版本：SSH 会话、SFTP 传输、终端命令与 AI 回复均在本地模拟，
                  不会发起真实网络请求。
                </div>
              </section>
            )}
          </div>
        </div>

        <div className="modal-footer">
          <span className="modal-footer-hint">设置自动保存在本地</span>
          <div className="modal-footer-actions">
            <button type="button" className="button button--primary" onClick={onClose}>
              完成
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

