import { useId, type ComponentProps } from "react";
import { cn } from "@/shared/lib/cn";

export interface InputProps extends ComponentProps<"input"> {
  /** Girdi alanının erişilebilir etiketi (`<label htmlFor>` ile bağlanır) */
  label: string;
  /** Doğrulama hatası metni; verildiğinde `aria-invalid="true"` ve `role="alert"` üretir */
  error?: string;
  /** Kullanıcıya yardımcı açıklama metni (hata yoksa gösterilir) */
  hint?: string;
  /** Dış kapsayıcı `<div>` için ek CSS sınıfı */
  containerClassName?: string;
}

/**
 * Erişilebilir form girdi (Input) bileşeni.
 *
 * Mimari ve Erişilebilirlik Notları:
 * - Çağıran bileşen `id` vermese bile React `useId()` ile benzersiz bir ID üretilir ve
 *   `<label htmlFor={inputId}>` bağlantısı %100 garanti edilir (`getByLabelText` test uyumu).
 * - `error` geldiğinde girdi kırmızı çerçeve + `aria-invalid="true"` + `aria-describedby`
 *   kazanır ve hata metni `role="alert"` ile ekran okuyuculara anında bildirilir.
 * - React 19 `ref` desteği sayesinde `react-hook-form`'un `{...register(...)}` çağrısıyla doğrudan uyumludur.
 */
export function Input({
  label,
  error,
  hint,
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
      <label
        htmlFor={inputId}
        className="text-sm font-medium text-zinc-800 dark:text-zinc-200"
      >
        {label}
        {required && (
          <span aria-hidden="true" className="ml-0.5 text-red-600">
            *
          </span>
        )}
      </label>

      <input
        id={inputId}
        required={required}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "h-10 w-full rounded-lg border bg-white px-3 text-sm text-zinc-900 shadow-xs transition-colors",
          "placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1",
          "disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-500",
          "dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:disabled:bg-zinc-800",
          error
            ? "border-red-500 focus-visible:ring-red-500"
            : "border-zinc-300 focus-visible:ring-emerald-500 dark:border-zinc-700",
          className,
        )}
        {...rest}
      />

      {error ? (
        <p
          id={errorId}
          role="alert"
          className="text-xs font-medium text-red-600 dark:text-red-400"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-zinc-500 dark:text-zinc-400">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
