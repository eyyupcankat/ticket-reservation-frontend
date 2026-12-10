"use client";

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
          className="mx-auto my-12 max-w-lg rounded-xl border border-red-200 bg-red-50/70 p-6 text-center dark:border-red-900 dark:bg-red-950/30"
        >
          <h2 className="text-lg font-semibold text-red-900 dark:text-red-200">
            {this.props.fallbackTitle ?? "Bir şeyler ters gitti"}
          </h2>
          <p className="mt-2 text-sm text-red-800 dark:text-red-300">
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
