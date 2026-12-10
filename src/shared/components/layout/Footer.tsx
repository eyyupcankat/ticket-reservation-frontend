import Link from "next/link";

/**
 * Uygulama alt bilgi çubuğu (Footer).
 * Etkileşimli state içermediği için saf Server Component olarak çalışır.
 */
export function Footer() {
  return (
    <footer className="border-t border-zinc-200 bg-zinc-50 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-sm text-zinc-600 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8 dark:text-zinc-400">
        <div className="space-y-1">
          <p className="font-semibold text-zinc-900 dark:text-zinc-100">
            Süper Lig Bilet — Stadyum &amp; Maç Rezervasyon Platformu
          </p>
          <p className="text-xs">
            Yüksek eşzamanlı koltuk kilitleme, idempotent ödeme ve QR turnike
            doğrulama altyapısı.
          </p>
        </div>

        <nav aria-label="Alt bilgi bağlantıları" className="flex gap-5 text-xs">
          <Link
            href="/matches"
            className="transition-colors hover:text-emerald-600"
          >
            Maçlar
          </Link>
          <Link
            href="/venues"
            className="transition-colors hover:text-emerald-600"
          >
            Stadyumlar
          </Link>
          <Link
            href="/tickets"
            className="transition-colors hover:text-emerald-600"
          >
            Biletlerim
          </Link>
        </nav>
      </div>
    </footer>
  );
}
