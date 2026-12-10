import { AlertCircle } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

export interface InputProps extends ComponentProps<"input"> {
  /** Girdi alanının erişilebilir etiketi (`<label htmlFor>` ile bağlanır) */
  label: string;
  /** Doğrulama hatası metni; verildiğinde `aria-invalid="true"` ve `role="alert"` üretir */
  error?: string;
  /** Kullanıcıya yardımcı açıklama metni (hata yoksa gösterilir) */
  hint?: string;
  /** Girdi solunda gösterilecek dekoratif ikon (`aria-hidden="true"` kapsayıcıda) */
  leftIcon?: ReactNode;
  /** Girdi sağında gösterilecek yardımcı içerik (ör. şifre göster/gizle butonu veya birim etiketi) */
  rightSlot?: ReactNode;
  /**
   * True olduğunda `tabular-data` (`font-mono tabular-nums`) uygular.
   * OTP, IBAN, TCKN, kart numarası ve `seatCode` girişlerinde sabit genişlikli rakam hizalaması sağlar.
   */
  numeric?: boolean;
  /** Dış kapsayıcı `<div>` için ek CSS sınıfı */
  containerClassName?: string;
}

/**
 * Erişilebilir form girdi (Input) bileşeni.
 *
 * Mimari ve Erişilebilirlik Notları:
 * - Çağıran bileşen `id` vermese bile React `useId()` ile benzersiz bir ID üretilir ve
 *   `<label htmlFor={inputId}>` bağlantısı %100 garanti edilir (`getByLabelText` test uyumu).
 * - `error` geldiğinde girdi kırmızı semantik çerçeve (`border-status-danger`), `aria-invalid="true"`,
 *   `aria-describedby` ve `AlertCircle` ikonlu `role="alert"` hata satırı üretir; hata yalnızca
 *   renkle değil ikon + açık metinle de bildirilir.
 * - React 19 `ref` desteği sayesinde `react-hook-form`'un `{...register(...)}` çağrısıyla doğrudan uyumludur.
 * - `'use client'` içermez; `useId` Server Component'lerde de deterministik olarak çalışır.
 */
export function Input({
  label,
  error,
  hint,
  leftIcon,
  rightSlot,
  numeric = false,
  id,
  required,
  disabled,
  className,
  containerClassName,
  "aria-describedby": externalDescribedBy,
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;

  const describedBy =
    [
      externalDescribedBy,
      error ? errorId : undefined,
      !error && hint ? hintId : undefined,
    ]
      .filter(Boolean)
      .join(" ") || undefined;

  return (
    <div className={cn("flex flex-col gap-1.5", containerClassName)}>
      <label htmlFor={inputId} className="text-sm font-medium text-ink">
        {label}
        {required && (
          <span aria-hidden="true" className="ml-0.5 text-status-danger">
            *
          </span>
        )}
      </label>

      <div className="relative flex items-center">
        {leftIcon && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 inline-flex items-center text-ink-muted"
          >
            {leftIcon}
          </span>
        )}

        <input
          id={inputId}
          required={required}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            "h-10 w-full rounded-md border bg-surface px-3 text-sm text-ink transition-colors",
            "placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1",
            "disabled:cursor-not-allowed disabled:bg-surface-subtle disabled:text-ink-muted",
            error
              ? "border-status-danger focus-visible:ring-status-danger"
              : "border-line-strong focus-visible:ring-focus",
            leftIcon && "pl-9",
            rightSlot && "pr-10",
            numeric && "tabular-data",
            className,
          )}
          {...rest}
        />

        {rightSlot && (
          <div className="absolute right-2 inline-flex items-center">
            {rightSlot}
          </div>
        )}
      </div>

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="flex items-center gap-1.5 text-xs font-medium text-status-danger"
        >
          <AlertCircle
            aria-hidden="true"
            strokeWidth={1.75}
            className="size-3.5 shrink-0"
          />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
