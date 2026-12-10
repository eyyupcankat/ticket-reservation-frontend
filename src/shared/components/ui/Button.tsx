import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";
import { Spinner } from "./Spinner";

export type ButtonVariant = "primary" | "secondary" | "danger" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ComponentProps<"button"> {
  /** Görsel hiyerarşi varyantı (varsayılan: "primary") */
  variant?: ButtonVariant;
  /** Buton yüksekliği ve boşluk boyutu (varsayılan: "md") */
  size?: ButtonSize;
  /**
   * Asenkron işlem sürerken true verilir.
   * Otomatik olarak `disabled` ve `aria-busy="true"` uygular — ödeme/iade gibi
   * finansal mutasyonlarda çift tıklama (double-submit) korumasının UI temelidir.
   */
  isLoading?: boolean;
  /** `isLoading=true` iken gösterilecek alternatif metin (verilmezse `children` korunur) */
  loadingText?: string;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:ring-emerald-500 disabled:bg-emerald-400",
  secondary:
    "border border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-50 focus-visible:ring-zinc-500 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800",
  danger:
    "bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-500 disabled:bg-red-400",
  ghost:
    "bg-transparent text-zinc-700 hover:bg-zinc-100 focus-visible:ring-zinc-500 dark:text-zinc-200 dark:hover:bg-zinc-800",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-xs gap-1.5",
  md: "h-10 px-4 text-sm gap-2",
  lg: "h-12 px-6 text-base gap-2.5",
};

/**
 * Uygulama geneli erişilebilir temel Buton bileşeni.
 *
 * Mimari ve Güvenlik Notları:
 * - Varsayılan `type="button"` atanır; böylece `<form>` içindeki yardımcı butonlar
 *   yanlışlıkla form submit tetiklemez.
 * - `isLoading=true` durumunda hem native `disabled` hem de `aria-busy="true"` aktif olur;
 *   kullanıcı işlem bitmeden tekrar tıklayamaz (çift tıklama koruması).
 * - React 19 ile `ref` artık `ComponentProps<"button">` içinde doğrudan desteklenir (`forwardRef` gerekmez).
 * - `'use client'` içermez; Server Component içinde saf HTML olarak render edilebilir,
 *   Client Component içinde ise `onClick` ile etkileşimli çalışır.
 */
export function Button({
  variant = "primary",
  size = "md",
  isLoading = false,
  loadingText,
  disabled,
  type = "button",
  className,
  children,
  ...rest
}: ButtonProps) {
  const isDisabled = Boolean(disabled || isLoading);

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={isLoading ? true : undefined}
      className={cn(
        "inline-flex items-center justify-center rounded-lg font-medium transition-colors",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
        "disabled:cursor-not-allowed disabled:opacity-60",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...rest}
    >
      {isLoading && <Spinner size="sm" decorative />}
      <span>{isLoading && loadingText ? loadingText : children}</span>
    </button>
  );
}
