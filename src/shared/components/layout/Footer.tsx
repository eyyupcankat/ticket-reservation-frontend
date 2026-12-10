import Link from "next/link";

const FOOTER_LINK_CLASSES =
  "rounded-sm font-medium text-ink-secondary transition-colors hover:text-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2";

/**
 * Uygulama alt bilgi çubuğu (Footer).
 *
 * Mimari Notlar:
 * - Etkileşimli istemci durumu (`useState`, olay dinleyici vb.) barındırmadığı için
 *   `'use client'` direktifi olmadan saf Server Component olarak çalışır ve istemci JS paketine
 *   ek yük getirmez.
 * - "Matchday Editorial" tasarım sisteminin açık gündüz yüzeyi (`bg-surface`, `border-line`) ve
 *   yüksek kontrastlı metin hiyerarşisi (`text-ink`, `text-ink-muted`) token'larını kullanır.
 */
export function Footer() {
  return (
    <footer className="border-t border-line bg-surface text-ink-secondary">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-sm sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="space-y-1">
          <p className="font-semibold tracking-tight text-ink">
            Süper Lig Bilet — Stadyum &amp; Maç Rezervasyon Platformu
          </p>
          <p className="text-xs text-ink-muted">
            Yüksek eşzamanlı koltuk kilitleme, idempotent ödeme ve QR turnike
            doğrulama altyapısı.
          </p>
        </div>

        <nav aria-label="Alt bilgi bağlantıları" className="flex gap-5 text-xs">
          <Link href="/matches" className={FOOTER_LINK_CLASSES}>
            Maçlar
          </Link>
          <Link href="/venues" className={FOOTER_LINK_CLASSES}>
            Stadyumlar
          </Link>
          <Link href="/tickets" className={FOOTER_LINK_CLASSES}>
            Biletlerim
          </Link>
        </nav>
      </div>
    </footer>
  );
}
