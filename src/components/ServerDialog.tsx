import { useRef, useState } from "react";
import { Check, Eye, EyeOff, KeyRound, LockKeyhole, Server, ShieldCheck, X } from "lucide-react";
import type { AuthType, ServerConfig } from "../types";
import { ACCENT_COLORS, SERVER_GROUPS } from "../data";
import { useDialogFocus } from "../hooks/useDialogFocus";
import { uid } from "../lib/utils";

interface ServerDialogProps {
  mode: "create" | "edit";
  initial?: ServerConfig;
  groups: string[];
  onClose: () => void;
  onSave: (server: ServerConfig) => void;
}

interface FormState {
  name: string;
  group: string;
  host: string;
  port: string;
  username: string;
  authType: AuthType;
  password: string;
  privateKeyPath: string;
  color: string;
}

export function ServerDialog({ mode, initial, groups, onClose, onSave }: ServerDialogProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState<FormState>({
    name: initial?.name ?? "",
    group: initial?.group ?? groups[0] ?? SERVER_GROUPS[0],
    host: initial?.host ?? "",
    port: String(initial?.port ?? 22),
    username: initial?.username ?? "root",
    authType: initial?.authType ?? "key",
    password: initial?.password ?? "",
    privateKeyPath: initial?.privateKeyPath ?? "~/.ssh/id_ed25519",
    color: initial?.color ?? ACCENT_COLORS[0],
  });

  useDialogFocus(dialogRef, onClose, nameRef);

  const update = (key: keyof FormState, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    if (!form.name.trim()) nextErrors.name = "请输入服务器名称";
    if (!form.host.trim()) nextErrors.host = "请输入主机地址";
    else if (/\s/.test(form.host.trim())) nextErrors.host = "主机地址不能包含空格";
    if (!form.username.trim()) nextErrors.username = "请输入登录用户";
    const port = Number(form.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      nextErrors.port = "端口需在 1–65535 之间";
    }
    if (form.authType === "password" && !form.password) {
      nextErrors.password = "请输入登录密码";
    }
    if (form.authType === "key" && !form.privateKeyPath.trim()) {
      nextErrors.privateKeyPath = "请输入私钥路径";
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    onSave({
      id: initial?.id ?? uid("srv"),
      name: form.name.trim(),
      group: form.group.trim() || "未分组",
      host: form.host.trim(),
      port,
      username: form.username.trim(),
      authType: form.authType,
      password: form.authType === "password" ? form.password : "",
      privateKeyPath: form.authType === "key" ? form.privateKeyPath.trim() : "",
      color: form.color,
    });
  };

  const groupOptions = Array.from(new Set([...groups, ...SERVER_GROUPS]));

  return (
    <div
      className="modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="modal server-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="server-dialog-title"
      >
        <div className="modal-header">
          <span className="modal-title-icon">
            <Server size={18} />
          </span>
          <div className="modal-heading">
            <h2 id="server-dialog-title">
              {mode === "create" ? "添加 SSH 服务器" : "编辑服务器配置"}
            </h2>
            <p>{mode === "create" ? "保存后可从顶部连接菜单快速连接。" : "更新连接信息与认证方式。"}</p>
          </div>
          <button type="button" className="icon-button" aria-label="关闭" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="modal-body">
            <div className="form-grid">
              <label className={`field${errors.name ? " has-error" : ""}`}>
                <span className="field-label">服务器名称</span>
                <input
                  ref={nameRef}
                  type="text"
                  value={form.name}
                  placeholder="例如 prod-web-01"
                  spellCheck={false}
                  onChange={(event) => update("name", event.target.value)}
                />
                {errors.name && <span className="field-error">{errors.name}</span>}
              </label>

              <label className="field">
                <span className="field-label">分组</span>
                <input
                  type="text"
                  value={form.group}
                  list="server-group-options"
                  placeholder="生产环境"
                  onChange={(event) => update("group", event.target.value)}
                />
                <datalist id="server-group-options">
                  {groupOptions.map((group) => (
                    <option value={group} key={group} />
                  ))}
                </datalist>
              </label>

              <label className={`field field--grow${errors.host ? " has-error" : ""}`}>
                <span className="field-label">主机地址</span>
                <input
                  type="text"
                  value={form.host}
                  placeholder="10.24.8.11 或 example.com"
                  spellCheck={false}
                  onChange={(event) => update("host", event.target.value)}
                />
                {errors.host && <span className="field-error">{errors.host}</span>}
              </label>

              <label className={`field field--port${errors.port ? " has-error" : ""}`}>
                <span className="field-label">端口</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={form.port}
                  placeholder="22"
                  onChange={(event) => update("port", event.target.value.replace(/[^\d]/g, ""))}
                />
                {errors.port && <span className="field-error">{errors.port}</span>}
              </label>

              <label className={`field field--full${errors.username ? " has-error" : ""}`}>
                <span className="field-label">登录用户</span>
                <input
                  type="text"
                  value={form.username}
                  placeholder="root"
                  spellCheck={false}
                  onChange={(event) => update("username", event.target.value)}
                />
                {errors.username && <span className="field-error">{errors.username}</span>}
              </label>
            </div>

            <div className="field field--full">
              <span className="field-label">认证方式</span>
              <div className="segmented" role="group" aria-label="认证方式">
                <button
                  type="button"
                  className={form.authType === "password" ? "is-active" : ""}
                  aria-pressed={form.authType === "password"}
                  onClick={() => update("authType", "password")}
                >
                  <LockKeyhole size={13} />
                  密码
                </button>
                <button
                  type="button"
                  className={form.authType === "key" ? "is-active" : ""}
                  aria-pressed={form.authType === "key"}
                  onClick={() => update("authType", "key")}
                >
                  <KeyRound size={13} />
                  私钥
                </button>
              </div>
            </div>

            {form.authType === "password" ? (
              <label className={`field field--full${errors.password ? " has-error" : ""}`}>
                <span className="field-label">登录密码</span>
                <div className="input-with-action">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={form.password}
                    placeholder="输入密码"
                    autoComplete="off"
                    onChange={(event) => update("password", event.target.value)}
                  />
                  <button
                    type="button"
                    className="input-action"
                    aria-label={showPassword ? "隐藏密码" : "显示密码"}
                    title={showPassword ? "隐藏密码" : "显示密码"}
                    onClick={() => setShowPassword((current) => !current)}
                  >
                    {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
                  </button>
                </div>
                {errors.password && <span className="field-error">{errors.password}</span>}
              </label>
            ) : (
              <label className={`field field--full${errors.privateKeyPath ? " has-error" : ""}`}>
                <span className="field-label">私钥路径</span>
                <input
                  type="text"
                  value={form.privateKeyPath}
                  placeholder="~/.ssh/id_ed25519"
                  spellCheck={false}
                  onChange={(event) => update("privateKeyPath", event.target.value)}
                />
                {errors.privateKeyPath && (
                  <span className="field-error">{errors.privateKeyPath}</span>
                )}
                <span className="field-hint">支持 ~ 展开，例如 ~/.ssh/company_ed25519</span>
              </label>
            )}

            <div className="field field--full">
              <span className="field-label">强调色</span>
              <div className="color-swatches" role="group" aria-label="服务器强调色">
                {ACCENT_COLORS.map((color, index) => (
                  <button
                    type="button"
                    key={color}
                    className={`color-swatch${form.color === color ? " is-active" : ""}`}
                    style={{ backgroundColor: color }}
                    aria-label={`强调色 ${index + 1}`}
                    aria-pressed={form.color === color}
                    onClick={() => update("color", color)}
                  >
                    {form.color === color && <Check size={12} />}
                  </button>
                ))}
              </div>
            </div>

            <p className="form-note">
              <ShieldCheck size={13} />
              凭据仅保存在本地设备，当前界面为演示环境，不会发起真实 SSH 连接。
            </p>
          </div>

          <div className="modal-footer">
            <span className="modal-footer-hint">连接配置会自动保存在本地</span>
            <div className="modal-footer-actions">
              <button type="button" className="button button--ghost" onClick={onClose}>
                取消
              </button>
              <button type="submit" className="button button--primary">
                {mode === "create" ? "添加服务器" : "保存更改"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
