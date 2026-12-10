"use client";

import { X } from "lucide-react";
import { useEffect, useId, type ReactNode } from "react";
import { cn } from "@/shared/lib/cn";

export interface ModalProps {
  /** Modal görünürlük durumu */
  isOpen: boolean;
  /** Modal kapatılmak istendiğinde çağrılır (Escape, arka plan tıklaması veya kapat butonu) */
  onClose: () => void;
  /** Erişilebilir diyalog başlığı (`aria-labelledby` ile bağlanır) */
  title: string;
  /** İsteğe bağlı alt açıklama (`aria-describedby` ile bağlanır) */
  description?: string;
  /** Modal ana içeriği */
  children: ReactNode;
  /** Alt aksiyon butonları alanı */
  footer?: ReactNode;
  /** Karartılmış arka plana tıklandığında kapansın mı? (varsayılan: true) */
  closeOnBackdropClick?: boolean;
  className?: string;
}

/**
 * Erişilebilir diyalog penceresi (Modal).
 *
 * Neden `'use client'` sınırı burada?
 * - Tarayıcı klavye olayını (`keydown` -> `Escape`) dinlemek ve modal açıkken arka sayfanın
 *   kaymasını kilitlemek (`document.body.style.overflow`) için `useEffect` kullanır.
 * - Bu etkileşimler yalnızca tarayıcı ortamında çalışır.
 *
 * Görsel Sözleşme ("Matchday Editorial") & Durum Geçişleri:
 * - Karartma perdesi `bg-matchday/60`, diyalog paneli `rounded-xl border border-line bg-surface shadow-lg`
 *   semantik token'larını kullanır.
 * - `isOpen=false` iken DOM'a hiç basılmaz (`return null`).
 * - Açıkken `role="dialog"`, `aria-modal="true"`, `aria-labelledby` ve varsa `aria-describedby` taşır.
 * - `Escape` tuşuna basıldığında `onClose` tetiklenir ve bileşen kapanırken listener temizlenir.
 */
export function Modal({
  isOpen,
  onClose,
  title,
  description,
  children,
  footer,
  closeOnBackdropClick = true,
  className,
}: ModalProps) {
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    if (!isOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-matchday/60 p-4 backdrop-blur-xs"
      onClick={(event) => {
        // Yalnızca dış karartma katmanına tıklandığında kapat (iç panele tıklamaları yutma)
        if (closeOnBackdropClick && event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        className={cn(
          "w-full max-w-lg rounded-xl border border-line bg-surface shadow-lg",
          className,
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line p-5">
          <div className="space-y-1">
            <h2
              id={titleId}
              className="text-base font-semibold leading-snug text-ink"
            >
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="text-sm text-ink-secondary">
                {description}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Modalı kapat"
            className="rounded-lg p-1.5 text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
          >
            <X className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 text-sm text-ink">{children}</div>

        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
