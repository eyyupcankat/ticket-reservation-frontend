import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/shared/lib/cn";

/**
 * Spinner boyut varyantları (`cva` ile tip güvenli ölçekleme).
 * Tüm ikonlar tasarım sistemine uygun olarak `lucide-react` `Loader2` SVG'si ile çizilir.
 */
const spinnerVariants = cva("shrink-0 animate-spin", {
  variants: {
    size: {
      sm: "size-4",
      md: "size-5",
      lg: "size-8",
    },
  },
  defaultVariants: {
    size: "md",
  },
});

export type SpinnerSize = NonNullable<
  VariantProps<typeof spinnerVariants>["size"]
>;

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

/**
 * Asenkron yükleme durumlarını gösteren erişilebilir dönen gösterge (Spinner).
 *
 * Neden var?
 * - Server Component'lerde de sıfır istemci JS maliyetiyle render edilebilir (`'use client'` gerektirmez).
 * - Tek başına kullanıldığında `role="status"` ve `aria-live="polite"` ile ekran okuyuculara
 *   yüklenme bilgisini iletir; buton içinde kullanıldığında `decorative={true}` ile yalnızca görsel
 *   destek sağlar.
 * - Ham CSS kenarlık hilesi yerine `lucide-react` `Loader2` (`strokeWidth={1.75}`) kullanarak
 *   tüm uygulama ikonografisiyle tutarlı çizgi ağırlığı sunar.
 */
export function Spinner({
  size = "md",
  label = "Yükleniyor...",
  decorative = false,
  className,
}: SpinnerProps) {
  if (decorative) {
    return (
      <Loader2
        aria-hidden="true"
        strokeWidth={1.75}
        className={cn(spinnerVariants({ size }), className)}
      />
    );
  }

  return (
    <span
      role="status"
      aria-live="polite"
      className={cn("inline-flex items-center gap-2", className)}
    >
      <Loader2
        aria-hidden="true"
        strokeWidth={1.75}
        className={spinnerVariants({ size })}
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}
