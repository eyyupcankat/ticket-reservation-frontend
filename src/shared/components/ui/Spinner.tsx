import { cn } from "@/shared/lib/cn";

export type SpinnerSize = "sm" | "md" | "lg";

export interface SpinnerProps {
  /** Spinner boyutu (varsayılan: "md") */
  size?: SpinnerSize;
  /** Ekran okuyucular için durum metni (varsayılan: "Yükleniyor...") */
  label?: string;
  /**
   * True olduğunda görsel dekoratif kabul edilir (`aria-hidden="true"`).
   * Örn: `aria-busy="true"` taşıyan bir `Button` içinde mükerrer ekran okuyucu anonsunu önler.
   */
  decorative?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<SpinnerSize, string> = {
  sm: "h-4 w-4 border-2",
  md: "h-6 w-6 border-2",
  lg: "h-10 w-10 border-[3px]",
};

/**
 * Asenkron yükleme durumlarını gösteren erişilebilir dönen gösterge (Spinner).
 *
 * Neden var?
 * - Server Component'lerde de sıfır istemci JS maliyetiyle render edilebilir (`'use client'` gerektirmez).
 * - Tek başına kullanıldığında `role="status"` ile ekran okuyuculara yüklenme bilgisini iletir;
 *   buton içinde kullanıldığında `decorative={true}` ile görsel destek sağlar.
 */
export function Spinner({
  size = "md",
  label = "Yükleniyor...",
  decorative = false,
  className,
}: SpinnerProps) {
  if (decorative) {
    return (
      <span
        aria-hidden="true"
        className={cn(
          "inline-block animate-spin rounded-full border-current border-t-transparent",
          SIZE_CLASSES[size],
          className,
        )}
      />
    );
  }

  return (
    <span
      role="status"
      aria-live="polite"
      className={cn("inline-flex items-center gap-2", className)}
    >
      <span
        aria-hidden="true"
        className={cn(
          "inline-block animate-spin rounded-full border-current border-t-transparent",
          SIZE_CLASSES[size],
        )}
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}
