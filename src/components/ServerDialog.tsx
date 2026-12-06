import { useRef, useState } from "react";
import { Check, Eye, EyeOff, KeyRound, LockKeyhole, Server, ShieldCheck, X } from "lucide-react";
import type { AuthType, ServerConfig } from "../types";
import { ACCENT_COLORS, SERVER_GROUPS } from "../data";
import { useDialogFocus } from "../hooks/useDialogFocus";
import { errorMessage } from "../lib/ssh";
import { uid } from "../lib/utils";

interface ServerDialogProps {
  mode: "create" | "edit";
  initial?: ServerConfig;
  groups: string[];
  onClose: () => void;
  onSave: (server: ServerConfig) => Promise<void>;
}

interface FormState {
  name: string;
  group: string;
  host: string;
  port: string;
  username: string;
  authType: AuthType;
  password: string;
  privateKey: string;
  color: string;
}

export function ServerDialog({ mode, initial, groups, onClose, onSave }: ServerDialogProps) {
  const nameRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const isEdit = mode === "edit";
  const [form, setForm] = useState<FormState>({
    name: initial?.name ?? "",
    group: initial?.group ?? groups[0] ?? SERVER_GROUPS[0],
    host: initial?.host ?? "",
    port: String(initial?.port ?? 22),
    username: initial?.username ?? "root",
    authType: initial?.authType ?? "password",
    password: initial?.password ?? "",
    privateKey: initial?.privateKey ?? "",
    color: initial?.color ?? ACCENT_COLORS[0],
  });

  useDialogFocus(dialogRef, onClose, nameRef);

  const update = (key: keyof FormState, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setSubmitError("");
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;

    const nextErrors: Record<string, string> = {};
    if (!form.name.trim()) nextErrors.name = "请输入服务器名称";
    if (!form.host.trim()) nextErrors.host = "请输入主机地址";
    else if (/\s/.test(form.host.trim())) nextErrors.host = "主机地址不能包含空格";
    if (!form.username.trim()) nextErrors.username = "请输入登录用户";
    const port = Number(form.port);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      nextErrors.port = "端口需在 1–65535 之间";
    }
    const switchingAuthType = isEdit && initial != null && form.authType !== initial.authType;
    if (form.authType === "password" && !form.password && (!isEdit || switchingAuthType)) {
      nextErrors.password = "请输入登录密码";
    }
    if (form.authType === "key" && !form.privateKey.trim() && (!isEdit || switchingAuthType)) {
      nextErrors.privateKey = "请输入私钥内容";
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    setSubmitError("");
    try {
      await onSave({
        id: initial?.id ?? uid("srv"),
        name: form.name.trim(),
        group: form.group.trim() || "未分组",
        host: form.host.trim(),
        port,
        username: form.username.trim(),
        authType: form.authType,
        password: form.authType === "password" ? form.password : "",
        privateKey: form.authType === "key" ? form.privateKey.trim() : "",
        color: form.color,
      });
    } catch (error) {
      setSubmitError(errorMessage(error));
    } finally {
      setSaving(false);
    }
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
                    placeholder={isEdit ? "留空则沿用原密码" : "输入密码"}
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
                {isEdit && (
                  <span className="field-hint">后端不会回传密码，留空表示继续使用已保存的密码。</span>
                )}
              </label>
            ) : (
              <label className={`field field--full${errors.privateKey ? " has-error" : ""}`}>
                <span className="field-label">私钥内容</span>
                <textarea
                  value={form.privateKey}
                  placeholder={
                    isEdit
                      ? "留空则沿用原私钥"
                      : "-----BEGIN OPENSSH PRIVATE KEY-----\n…"
                  }
                  spellCheck={false}
                  rows={5}
                  onChange={(event) => update("privateKey", event.target.value)}
                />
                {errors.privateKey && <span className="field-error">{errors.privateKey}</span>}
                <span className="field-hint">
                  粘贴私钥文件内容（PEM / OpenSSH 格式），后端通过 JSch 使用该私钥认证。
                </span>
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

            {submitError && (
              <div className="inline-alert inline-alert--error" role="alert">
                <ShieldCheck size={13} />
                {submitError}
              </div>
            )}

            <p className="form-note">
              <ShieldCheck size={13} />
              连接配置会保存到后端数据库，密码 / 私钥由后端加密存储。
            </p>
          </div>

          <div className="modal-footer">
            <span className="modal-footer-hint">
              {isEdit ? "留空的密码或私钥会沿用原凭据" : "保存后可从顶部连接菜单连接"}
            </span>
            <div className="modal-footer-actions">
              <button type="button" className="button button--ghost" disabled={saving} onClick={onClose}>
                取消
              </button>
              <button type="submit" className="button button--primary" disabled={saving}>
                {saving ? "保存中…" : mode === "create" ? "添加服务器" : "保存更改"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
