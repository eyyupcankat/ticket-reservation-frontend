"use client";

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/shared/lib/cn";

export type ToastVariant = "info" | "success" | "warning" | "error";

export interface ToastInput {
  /** Bildirim türü (varsayılan: "info") */
  variant?: ToastVariant;
  /** Kısa başlık */
  title?: string;
  /** Kullanıcıya gösterilecek açıklama mesajı */
  message: string;
  /** Otomatik kapanma süresi (ms, varsayılan: 5000; 0 verilirse manuel kapatılır) */
  durationMs?: number;
}

interface ToastItem extends Required<Pick<ToastInput, "variant" | "message">> {
  id: string;
  title?: string;
}

export interface ToastContextValue {
  showToast: (toast: ToastInput) => string;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

interface ToastVariantConfig {
  accentClassName: string;
  iconClassName: string;
  titleClassName: string;
  Icon: LucideIcon;
  role: "alert" | "status";
}

/**
 * Her toast varyantı için sol kenar vurgu çizgisi (`status-*`), durum ikonu ve
 * ARIA rolü eşlemesi. Kart gövdesi daima yüksek kontrastlı `bg-surface` ve
 * `border-line` üzerinde sunulur.
 */
const TOAST_VARIANT_CONFIG: Record<ToastVariant, ToastVariantConfig> = {
  info: {
    accentClassName: "border-l-status-info",
    iconClassName: "text-status-info",
    titleClassName: "text-status-info-ink",
    Icon: Info,
    role: "status",
  },
  success: {
    accentClassName: "border-l-status-success",
    iconClassName: "text-status-success",
    titleClassName: "text-status-success-ink",
    Icon: CheckCircle2,
    role: "status",
  },
  warning: {
    accentClassName: "border-l-status-warning",
    iconClassName: "text-status-warning",
    titleClassName: "text-status-warning-ink",
    Icon: AlertTriangle,
    role: "alert",
  },
  error: {
    accentClassName: "border-l-status-danger",
    iconClassName: "text-status-danger",
    titleClassName: "text-status-danger-ink",
    Icon: AlertCircle,
    role: "alert",
  },
};

const DEFAULT_DURATION_MS = 5000;

/**
 * Uygulama geneli erişilebilir anlık bildirim (Toast) sağlayıcısı.
 *
 * Neden `'use client'`?
 * - Aktif bildirim listesini React state'inde tutar ve otomatik kapanma zamanlayıcılarını yönetir.
 * - `aria-live="polite"` bölgesi içinde `error`/`warning` için `role="alert"`,
 *   `info`/`success` için `role="status"` kullanarak ekran okuyucu uyumluluğunu sağlar.
 * - Bileşen unmount edildiğinde aktif `setTimeout` referanslarını temizleyerek bellek sızıntısını önler.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearToasts = useCallback(() => {
    for (const timer of timersRef.current.values()) {
      clearTimeout(timer);
    }
    timersRef.current.clear();
    setToasts([]);
  }, []);

  const showToast = useCallback(
    (input: ToastInput): string => {
      const id = globalThis.crypto.randomUUID();
      const variant = input.variant ?? "info";
      const durationMs = input.durationMs ?? DEFAULT_DURATION_MS;

      setToasts((prev) => [
        ...prev,
        {
          id,
          variant,
          title: input.title,
          message: input.message,
        },
      ]);

      if (durationMs > 0) {
        const timer = setTimeout(() => {
          dismissToast(id);
        }, durationMs);
        timersRef.current.set(id, timer);
      }

      return id;
    },
    [dismissToast],
  );

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  return (
    <ToastContext.Provider value={{ showToast, dismissToast, clearToasts }}>
      {children}

      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2"
      >
        {toasts.map((toast) => {
          const {
            accentClassName,
            iconClassName,
            titleClassName,
            Icon,
            role,
          } = TOAST_VARIANT_CONFIG[toast.variant];

          return (
            <div
              key={toast.id}
              role={role}
              className={cn(
                "pointer-events-auto flex items-start gap-3 rounded-lg border border-line border-l-4 bg-surface p-4 text-sm text-ink shadow-lg",
                accentClassName,
              )}
            >
              <Icon
                className={cn("mt-0.5 size-5 shrink-0", iconClassName)}
                strokeWidth={1.75}
                aria-hidden="true"
              />

              <div className="min-w-0 flex-1 space-y-0.5">
                {toast.title && (
                  <p className={cn("font-semibold", titleClassName)}>
                    {toast.title}
                  </p>
                )}
                <p className="text-ink-secondary">{toast.message}</p>
              </div>

              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Bildirimi kapat"
                className="rounded-md p-1 text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-1"
              >
                <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

/**
 * Herhangi bir Client Component içinden anlık Toast bildirimi göstermek için hook.
 * `ToastProvider` dışında çağrılırsa erken geliştirici hatası fırlatır (fail-fast).
 */
export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast, ToastProvider içinde kullanılmalıdır.");
  }
  return context;
}
