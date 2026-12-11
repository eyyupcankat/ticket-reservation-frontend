import type { Metadata } from "next";
import { JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import { Suspense } from "react";
import { AppNavbar } from "@/features/auth";
import { ErrorBoundary, Footer } from "@/shared/components/layout";
import { Providers } from "./providers";
import "./globals.css";

/**
 * Birincil arayüz ve başlık fontu (`Plus Jakarta Sans` — variable font).
 *
 * Neden `subsets: ["latin", "latin-ext"]`?
 * - Türkçe gliflerin (`ğ, Ğ, ş, Ş, ı, İ, ö, Ö, ü, Ü, ç, Ç`) sistem fontuna düşmeden
 *   aynı tipografik ağırlık ve metrikle çizilmesi için `latin-ext` alt kümesi zorunludur.
 * - `next/font/google` derleme zamanında fontları otomatik self-host eder; tarayıcı
 *   çalışma anında Google sunucularına dış istek atmaz ve CLS (layout shift) oluşmaz.
 */
const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta-sans",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

/**
 * Sayısal veri, fiyat (`₺1.250`), 10 dk kilit geri sayımı (`09:42`) ve `seatCode`
 * (`KUZEY-101-A-14`) için sabit genişlikli monospace font (`JetBrains Mono`).
 * `globals.css` içindeki `@theme inline` ve `@utility tabular-data` ile birlikte çalışır.
 */
const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Süper Lig Bilet — Stadyum & Maç Rezervasyon",
  description:
    "Trendyol Süper Lig yüksek eşzamanlı koltuk kilitleme, interaktif stadyum haritası ve güvenli maç biletleme platformu.",
};

/**
 * Uygulama kök layout bileşeni (Server Component).
 *
 * Sorumluluklar:
 * - Türkçe belge dilini (`lang="tr"`) ve Google Font CSS değişkenlerini `<html>` köküne bağlar.
 * - Semantik tasarım sistemi zeminini (`bg-canvas text-ink font-sans`) uygular.
 * - Client-only provider'ları (`QueryClientProvider`, `ToastProvider`) `Providers` sınırı içine izole eder.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="tr"
      className={`${plusJakartaSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-canvas font-sans text-ink">
        <Providers>
          {/* Next.js 16 cacheComponents altında Navbar içindeki usePathname() dinamik rotalarda
              CLIENT_HOOK_DYNAMIC vermesin diye aynı yükseklikte (h-16, sıfır CLS) Suspense sınırı */}
          <Suspense
            fallback={
              <header
                aria-hidden="true"
                className="sticky top-0 z-40 h-16 border-b border-matchday-border bg-matchday"
              />
            }
          >
            <AppNavbar />
          </Suspense>
          <ErrorBoundary>
            <main className="flex-1">{children}</main>
          </ErrorBoundary>
          <Footer />
        </Providers>
      </body>
    </html>
  );
}
