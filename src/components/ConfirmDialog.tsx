import { useRef } from "react";
import { AlertTriangle, X } from "lucide-react";
import type { ServerConfig } from "../types";
import { useDialogFocus } from "../hooks/useDialogFocus";

interface ConfirmDialogProps {
  server: ServerConfig;
  isConnected: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmDialog({ server, isConnected, onCancel, onConfirm }: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useDialogFocus(dialogRef, onCancel, cancelRef);

  return (
    <div
      className="modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        className="modal confirm-dialog"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
      >
        <div className="modal-header">
          <span className="modal-title-icon modal-title-icon--danger">
            <AlertTriangle size={18} />
          </span>
          <div className="modal-heading">
            <h2 id="confirm-dialog-title">删除服务器</h2>
            <p>此操作无法撤销</p>
          </div>
          <button type="button" className="icon-button" aria-label="关闭" onClick={onCancel}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">
          <p id="confirm-dialog-description" className="confirm-copy">
            确定要删除 <strong>{server.name}</strong>（{server.username}@{server.host}:
            {server.port}）吗？
          </p>
          {isConnected && (
            <div className="inline-alert">
              <AlertTriangle size={14} />
              该服务器存在活动会话，删除后将同时关闭对应终端。
            </div>
          )}
        </div>
        <div className="modal-footer">
          <span className="modal-footer-hint">配置仅从本地移除</span>
          <div className="modal-footer-actions">
            <button
              ref={cancelRef}
              type="button"
              className="button button--ghost"
              onClick={onCancel}
            >
              取消
            </button>
            <button type="button" className="button button--danger" onClick={onConfirm}>
              删除服务器
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
