import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

export type BadgeVariant =
  | "default"
  | "available"
  | "locked"
  | "sold"
  | "blocked"
  | "verified"
  | "suspended"
  | "info"
  | "warning"
  | "danger";

export interface BadgeProps {
  /** Domain statüsüne veya bildirim türüne uygun görsel varyant */
  variant?: BadgeVariant;
  /** Rozet içeriği (örn: "Müsait", "Kilitli", "Onaylı Kulüp") */
  children: ReactNode;
  className?: string;
}

interface BadgeStyleConfig {
  classes: string;
  symbol: string;
}

/**
 * Erişilebilirlik kuralı (a11y):
 * Koltuk (AVAILABLE/LOCKED/SOLD/BLOCKED) ve hesap/etkinlik (VERIFIED/SUSPENDED) statüleri
 * yalnızca kırmızı/yeşil renkle değil, ayırt edici sembol + metin ile birlikte sunulur.
 */
const BADGE_STYLES: Record<BadgeVariant, BadgeStyleConfig> = {
  default: {
    classes:
      "bg-zinc-100 text-zinc-800 ring-zinc-300 dark:bg-zinc-800 dark:text-zinc-200 dark:ring-zinc-700",
    symbol: "•",
  },
  available: {
    classes:
      "bg-emerald-50 text-emerald-800 ring-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-800",
    symbol: "●",
  },
  locked: {
    classes:
      "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800",
    symbol: "◷",
  },
  sold: {
    classes:
      "bg-red-50 text-red-800 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-800",
    symbol: "✕",
  },
  blocked: {
    classes:
      "bg-zinc-200 text-zinc-700 ring-zinc-300 dark:bg-zinc-800 dark:text-zinc-400 dark:ring-zinc-700",
    symbol: "⊘",
  },
  verified: {
    classes:
      "bg-sky-50 text-sky-800 ring-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-800",
    symbol: "✓",
  },
  suspended: {
    classes:
      "bg-rose-50 text-rose-800 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800",
    symbol: "!",
  },
  info: {
    classes:
      "bg-blue-50 text-blue-800 ring-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-800",
    symbol: "i",
  },
  warning: {
    classes:
      "bg-amber-50 text-amber-800 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800",
    symbol: "▲",
  },
  danger: {
    classes:
      "bg-red-50 text-red-800 ring-red-200 dark:bg-red-950/60 dark:text-red-300 dark:ring-red-800",
    symbol: "✕",
  },
};

/**
 * Koltuk, bilet, maç ve hesap statüleri için renk + sembol + metin tabanlı rozet (Badge).
 */
export function Badge({
  variant = "default",
  children,
  className,
}: BadgeProps) {
  const { classes, symbol } = BADGE_STYLES[variant];

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset",
        classes,
        className,
      )}
    >
      <span aria-hidden="true" className="leading-none">
        {symbol}
      </span>
      <span>{children}</span>
    </span>
  );
}
