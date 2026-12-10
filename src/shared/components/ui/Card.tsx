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
 * Neden bileşik (Compound) yapı?
 * - Tek bir devasa prop listesi yerine (`title`, `subtitle`, `footerActions`, ...),
 *   `CardHeader`, `CardContent`, `CardFooter` alt parçalarıyla Açık/Kapalı Prensibine (OCP)
 *   uygun esnek içerik yerleşimi sunar.
 */
export function Card({ className, ...rest }: CardProps) {
  return (
    <div
      className={cn(
        "rounded-xl border border-zinc-200 bg-white shadow-xs dark:border-zinc-800 dark:bg-zinc-950",
        className,
      )}
      {...rest}
    />
  );
}

/** Kart üst başlık ve özet alanı. */
export function CardHeader({ className, ...rest }: CardHeaderProps) {
  return (
    <div
      className={cn("flex flex-col gap-1 border-b border-zinc-100 p-5 dark:border-zinc-800", className)}
      {...rest}
    />
  );
}

/** Kart başlığı (`h3`). */
export function CardTitle({ className, ...rest }: CardTitleProps) {
  return (
    <h3
      className={cn("text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100", className)}
      {...rest}
    />
  );
}

/** Kart ikincil açıklaması. */
export function CardDescription({ className, ...rest }: CardDescriptionProps) {
  return (
    <p
      className={cn("text-sm text-zinc-500 dark:text-zinc-400", className)}
      {...rest}
    />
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
        "flex items-center justify-end gap-2 border-t border-zinc-100 px-5 py-3.5 dark:border-zinc-800",
        className,
      )}
      {...rest}
    />
  );
}
