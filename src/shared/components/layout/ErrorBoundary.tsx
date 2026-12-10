"use client";

import { AlertTriangle } from "lucide-react";
import { Component, type ReactNode } from "react";
import { Button } from "@/shared/components/ui";

export interface ErrorBoundaryProps {
  children: ReactNode;
  /** Fallback kartında gösterilecek başlık */
  fallbackTitle?: string;
  /** Kullanıcı "Tekrar Dene" butonuna bastığında çağrılan isteğe bağlı sıfırlama kancası */
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

/**
 * Beklenmedik React render hatalarını yakalayan hata sınırı (Error Boundary).
 *
 * Neden Class Component?
 * - React 19'da dahi senkron render hatalarını yakalayan `getDerivedStateFromError` ve
 *   `componentDidCatch` yaşam döngüsü metotlarının henüz hook karşılığı yoktur.
 * - Tüm sayfanın beyaz ekrana düşmesini engeller ve kullanıcıya kontrollü bir "Tekrar Dene"
 *   kurtarma aksiyonu sunar (Spring'deki global fallback hata görünümü karşılığı).
 * - Görsel geri bildirim, tasarım sisteminin semantik `status-danger-*` token'ları ve
 *   `lucide-react` `AlertTriangle` ikonuyla (renk + ikon erişilebilirlik kuralı) sunulur.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  override componentDidCatch(): void {
    // Üretimde merkezi telemetri/loglama hattına (Sentry/OTel vb.) bağlanacak kanca noktası
  }

  private readonly handleReset = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="mx-auto my-12 max-w-lg rounded-xl border border-status-danger-border bg-status-danger-soft p-6 text-center"
        >
          <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full border border-status-danger-border bg-surface">
            <AlertTriangle
              className="size-6 text-status-danger"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>
          <h2 className="text-lg font-semibold tracking-tight text-status-danger-ink">
            {this.props.fallbackTitle ?? "Bir şeyler ters gitti"}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-status-danger-ink/90">
            Bu ekran yüklenirken beklenmeyen bir hata oluştu. İşlemi yeniden
            deneyebilir veya ana sayfaya dönebilirsiniz.
          </p>
          <div className="mt-5 flex justify-center">
            <Button variant="danger" onClick={this.handleReset}>
              Tekrar Dene
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
