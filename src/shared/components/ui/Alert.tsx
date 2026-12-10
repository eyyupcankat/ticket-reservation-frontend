import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

export type AlertVariant = "info" | "success" | "warning" | "error";

export interface AlertProps {
  /** Bildirim şiddeti (varsayılan: "info") */
  variant?: AlertVariant;
  /** İsteğe bağlı kısa başlık */
  title?: string;
  /** Kullanıcıya gösterilecek açık açıklama mesajı */
  children: ReactNode;
  /** Kapatma aksiyonu sağlanırsa erişilebilir kapatma butonu gösterilir */
  onDismiss?: () => void;
  className?: string;
}

interface AlertStyleConfig {
  container: string;
  icon: string;
  role: "alert" | "status";
}

const ALERT_STYLES: Record<AlertVariant, AlertStyleConfig> = {
  info: {
    container:
      "border-blue-200 bg-blue-50 text-blue-900 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200",
    icon: "ℹ",
    role: "status",
  },
  success: {
    container:
      "border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200",
    icon: "✓",
    role: "status",
  },
  warning: {
    container:
      "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200",
    icon: "▲",
    role: "alert",
  },
  error: {
    container:
      "border-red-200 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950/50 dark:text-red-200",
    icon: "✕",
    role: "alert",
  },
};

/**
 * Sayfa içi açık durum/hata bildirim bandı (Alert).
 *
 * Neden var?
 * - Backend `409 Conflict`, `429 Too Many Requests`, `503 Service Unavailable` veya
 *   `SUSPENDED` / `isPayoutFrozen` gibi kritik uyarıları sessizce yutmak yerine
 *   kullanıcıya görünür ve ekran okuyucu dostu biçimde sunar.
 * - `warning` ve `error` için `role="alert"` (yüksek öncelik), `info` ve `success` için
 *   `role="status"` (kibar duyuru) atar.
 */
export function Alert({
  variant = "info",
  title,
  children,
  onDismiss,
  className,
}: AlertProps) {
  const { container, icon, role } = ALERT_STYLES[variant];

  return (
    <div
      role={role}
      className={cn(
        "flex items-start gap-3 rounded-lg border px-4 py-3 text-sm",
        container,
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold"
      >
        {icon}
      </span>

      <div className="flex-1 space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        <div>{children}</div>
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Bildirimi kapat"
          className="rounded p-1 text-current opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current"
        >
          <span aria-hidden="true">✕</span>
        </button>
      )}
    </div>
  );
}
