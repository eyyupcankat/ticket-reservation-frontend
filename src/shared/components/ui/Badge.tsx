import { cva } from "class-variance-authority";
import {
  AlertCircle,
  AlertTriangle,
  BadgeCheck,
  Ban,
  Check,
  CircleCheck,
  CircleDot,
  Clock,
  Flame,
  Info,
  ShieldAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

export type BadgeVariant =
  | "default"
  | "brand"
  | "available"
  | "selected"
  | "locked"
  | "sold"
  | "blocked"
  | "verified"
  | "suspended"
  | "info"
  | "warning"
  | "danger";

export interface BadgeProps {
  /** Domain statüsüne, koltuk durumuna veya bildirim türüne uygun görsel varyant */
  variant?: BadgeVariant;
  /** Rozet içeriği (örn: "Müsait", "Kilitli", "Onaylı Kulüp", "Derbi") */
  children: ReactNode;
  className?: string;
}

/**
 * `cva` (Class Variance Authority) tabanlı semantik rozet stil haritası.
 *
 * Mimari Not:
 * - Tüm renkler `src/app/globals.css` içindeki semantik token'lara (`seat-*`, `brand-*`,
 *   `status-*`, `surface-subtle`, `line`, `ink-secondary`) bağlanır; ham Tailwind renk paleti
 *   veya `dark:*` sınıfları kullanılmaz.
 * - `satisfies Record<BadgeVariant, string>` kısıtı sayesinde yeni bir `BadgeVariant`
 *   eklendiğinde stil tanımının unutulması derleme zamanında yakalanır.
 */
export const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-semibold leading-tight",
  {
    variants: {
      variant: {
        default: "border-line bg-surface-subtle text-ink-secondary",
        brand: "border-brand-border bg-brand-soft text-brand-ink",
        available:
          "border-seat-available-border bg-seat-available-soft text-seat-available-ink",
        selected:
          "border-seat-selected-border bg-seat-selected-soft text-seat-selected-ink",
        locked:
          "border-seat-locked-border bg-seat-locked-soft text-seat-locked-ink",
        sold: "border-seat-sold-border bg-seat-sold-soft text-seat-sold-ink",
        blocked:
          "border-seat-blocked-border bg-seat-blocked-soft text-seat-blocked-ink",
        verified:
          "border-status-success-border bg-status-success-soft text-status-success-ink",
        suspended:
          "border-status-danger-border bg-status-danger-soft text-status-danger-ink",
        info: "border-status-info-border bg-status-info-soft text-status-info-ink",
        warning:
          "border-status-warning-border bg-status-warning-soft text-status-warning-ink",
        danger:
          "border-status-danger-border bg-status-danger-soft text-status-danger-ink",
      } satisfies Record<BadgeVariant, string>,
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

/**
 * Erişilebilirlik kuralı (a11y — Sadece Renkle Bilgi Verme Yasağı):
 * Koltuk (`AVAILABLE`/`SELECTED`/`LOCKED`/`SOLD`/`BLOCKED`), marka (`brand`) ve
 * hesap/etkinlik (`verified`/`suspended`/`info`/`warning`/`danger`) statüleri yalnızca
 * renkle değil, ayırt edici `lucide-react` SVG ikonu + açık Türkçe metin ile birlikte sunulur.
 */
const BADGE_ICONS: Record<BadgeVariant, LucideIcon> = {
  default: CircleDot,
  brand: Flame,
  available: CircleCheck,
  selected: Check,
  locked: Clock,
  sold: X,
  blocked: Ban,
  verified: BadgeCheck,
  suspended: ShieldAlert,
  info: Info,
  warning: AlertTriangle,
  danger: AlertCircle,
};

/**
 * Koltuk, bilet, maç ve hesap statüleri için renk + ikon + metin tabanlı rozet (Badge).
 *
 * Neden Server Component uyumlu?
 * - Tarayıcı olayı veya React state'i gerektirmez; `'use client'` sınırı olmadan
 *   hem Server Component'lerde hem Client Component'lerde doğrudan kullanılabilir.
 * - Dekoratif SVG ikonlar `aria-hidden="true"` taşır; ekran okuyucular yalnızca
 *   anlamlı rozet metnini okur.
 */
export function Badge({
  variant = "default",
  children,
  className,
}: BadgeProps) {
  const Icon = BADGE_ICONS[variant];

  return (
    <span className={cn(badgeVariants({ variant }), className)}>
      <Icon
        className="size-3.5 shrink-0"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span>{children}</span>
    </span>
  );
}
