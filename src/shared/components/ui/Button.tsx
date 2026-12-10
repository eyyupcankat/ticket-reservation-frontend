import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";
import { Spinner } from "./Spinner";

/**
 * "Matchday Editorial" tasarım sistemi için `cva` tabanlı buton stil varyantları.
 *
 * Neden dışa aktarılıyor (`export const buttonVariants`)?
 * - Next.js `<Link>` veya `<a>` öğelerinin buton görünümü alması gerektiğinde
 *   `<Button>` içine `<Link>` gömmek (geçersiz HTML) yerine doğrudan
 *   `className={cn(buttonVariants({ variant: "primary", size: "md" }))}` kullanılabilir.
 * - `matchday` varyantı `#0A0D12` koyu antrasit yüzeylerde yüksek kontrast ve beyaz odak
 *   halkası (`focus-visible:ring-white focus-visible:ring-offset-matchday`) sağlar; `cn()` içindeki
 *   `tailwind-merge` tabandaki `focus-visible:ring-focus` sınıfını otomatik olarak ezer.
 */
export const buttonVariants = cva(
  [
    "inline-flex items-center justify-center rounded-lg font-medium transition-colors",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2",
    "disabled:cursor-not-allowed disabled:opacity-60",
  ],
  {
    variants: {
      variant: {
        primary:
          "bg-brand text-white hover:bg-brand-hover active:bg-brand-active",
        secondary:
          "border border-line-strong bg-surface text-ink hover:bg-surface-subtle",
        danger: "bg-status-danger text-white hover:bg-status-danger-ink",
        ghost:
          "bg-transparent text-ink-secondary hover:bg-surface-subtle hover:text-ink",
        matchday:
          "border border-white/25 bg-white/10 text-ink-inverse hover:bg-white/20 focus-visible:ring-white focus-visible:ring-offset-matchday",
      },
      size: {
        sm: "h-8 px-3 text-xs gap-1.5",
        md: "h-10 px-4 text-sm gap-2",
        lg: "h-12 px-6 text-base gap-2.5",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export type ButtonVariant = NonNullable<
  VariantProps<typeof buttonVariants>["variant"]
>;
export type ButtonSize = NonNullable<
  VariantProps<typeof buttonVariants>["size"]
>;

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
      className={cn(buttonVariants({ variant, size }), className)}
      {...rest}
    >
      {isLoading && <Spinner size="sm" decorative />}
      <span>{isLoading && loadingText ? loadingText : children}</span>
    </button>
  );
}
