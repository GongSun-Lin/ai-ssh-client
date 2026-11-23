import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import type { ToastItem } from "../types";

interface ToastStackProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastStack({ toasts, onDismiss }: ToastStackProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((toast) => {
        const Icon =
          toast.tone === "success" ? CheckCircle2 : toast.tone === "error" ? AlertTriangle : Info;
        return (
          <div className={`toast toast--${toast.tone}`} key={toast.id}>
            <Icon size={15} className="toast-icon" />
            <span>{toast.message}</span>
            <button
              type="button"
              className="toast-close"
              aria-label="关闭提示"
              onClick={() => onDismiss(toast.id)}
            >
              <X size={12} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
