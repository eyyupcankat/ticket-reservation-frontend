import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";

export type CardProps = ComponentProps<"div">;
export type CardHeaderProps = ComponentProps<"div">;
export type CardTitleProps = ComponentProps<"h3">;
export type CardDescriptionProps = ComponentProps<"p">;
export type CardContentProps = ComponentProps<"div">;
export type CardFooterProps = ComponentProps<"div">;

/**
 * Maç kartları, bilet özetleri ve yönetim panelleri için bileşik (composable) Kart bileşeni.
 *
 * Tasarım ve Mimari Notları:
 * - "Matchday Editorial" çerçeve öncelikli (border-first) hiyerarşisini uygular: ağır gölgeler yerine
 *   keskin `1px` `border-line` çerçeve ve yüksek kontrastlı `bg-surface` zemin kullanılır.
 * - Tek bir devasa prop listesi yerine (`title`, `subtitle`, `footerActions`, ...),
 *   `CardHeader`, `CardContent`, `CardFooter` alt parçalarıyla Açık/Kapalı Prensibine (OCP)
 *   uygun esnek içerik yerleşimi sunar.
 * - `'use client'` gerektirmez; Server Component içinde sıfır istemci JS maliyetiyle render edilir.
 */
export function Card({ className, ...rest }: CardProps) {
  return (
    <div
      className={cn("rounded-xl border border-line bg-surface", className)}
      {...rest}
    />
  );
}

/** Kart üst başlık ve özet alanı. */
export function CardHeader({ className, ...rest }: CardHeaderProps) {
  return (
    <div
      className={cn("flex flex-col gap-1 border-b border-line p-5", className)}
      {...rest}
    />
  );
}

/** Kart başlığı (`h3`). */
export function CardTitle({ className, ...rest }: CardTitleProps) {
  return (
    <h3
      className={cn(
        "text-base font-semibold leading-snug tracking-tight text-ink",
        className,
      )}
      {...rest}
    />
  );
}

/** Kart ikincil açıklaması. */
export function CardDescription({ className, ...rest }: CardDescriptionProps) {
  return (
    <p className={cn("text-sm text-ink-secondary", className)} {...rest} />
  );
}

/** Kart ana içerik gövdesi. */
export function CardContent({ className, ...rest }: CardContentProps) {
  return <div className={cn("p-5", className)} {...rest} />;
}

/** Kart alt aksiyon çubuğu. */
export function CardFooter({ className, ...rest }: CardFooterProps) {
  return (
    <div
      className={cn(
        "flex items-center justify-end gap-2 border-t border-line px-5 py-3.5",
        className,
      )}
      {...rest}
    />
  );
}
