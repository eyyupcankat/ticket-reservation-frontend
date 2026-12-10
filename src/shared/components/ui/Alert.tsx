import { cva } from "class-variance-authority";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  type LucideIcon,
} from "lucide-react";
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

/**
 * `cva` tabanlı semantik uyarı bandı stil haritası (`status-*` token sözleşmesi).
 */
export const alertVariants = cva(
  "flex items-start gap-3 rounded-lg border px-4 py-3 text-sm",
  {
    variants: {
      variant: {
        info: "border-status-info-border bg-status-info-soft text-status-info-ink",
        success:
          "border-status-success-border bg-status-success-soft text-status-success-ink",
        warning:
          "border-status-warning-border bg-status-warning-soft text-status-warning-ink",
        error:
          "border-status-danger-border bg-status-danger-soft text-status-danger-ink",
      } satisfies Record<AlertVariant, string>,
    },
    defaultVariants: {
      variant: "info",
    },
  },
);

interface AlertMetaConfig {
  Icon: LucideIcon;
  iconClassName: string;
  role: "alert" | "status";
}

const ALERT_META: Record<AlertVariant, AlertMetaConfig> = {
  info: {
    Icon: Info,
    iconClassName: "text-status-info",
    role: "status",
  },
  success: {
    Icon: CheckCircle2,
    iconClassName: "text-status-success",
    role: "status",
  },
  warning: {
    Icon: AlertTriangle,
    iconClassName: "text-status-warning",
    role: "alert",
  },
  error: {
    Icon: AlertCircle,
    iconClassName: "text-status-danger",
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
 * - `warning` ve `error` için `role="alert"` (yüksek öncelikli canlı duyuru),
 *   `info` ve `success` için `role="status"` (kibar durum duyurusu) atar.
 * - Server Component uyumludur (`onDismiss` yalnızca Client Component'lerden geçirilir).
 */
export function Alert({
  variant = "info",
  title,
  children,
  onDismiss,
  className,
}: AlertProps) {
  const { Icon, iconClassName, role } = ALERT_META[variant];

  return (
    <div role={role} className={cn(alertVariants({ variant }), className)}>
      <Icon
        className={cn("mt-0.5 size-5 shrink-0", iconClassName)}
        strokeWidth={1.75}
        aria-hidden="true"
      />

      <div className="min-w-0 flex-1 space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        <div>{children}</div>
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Bildirimi kapat"
          className="rounded-md p-1 text-current opacity-75 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-1"
        >
          <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
