import type { Metadata } from "next";
import { Suspense } from "react";
import { MatchesCatalogView } from "@/features/matches";
import { Spinner } from "@/shared/components/ui";

export const metadata: Metadata = {
  title: "Süper Lig Maçları — Süper Lig Bilet",
  description:
    "Trendyol Süper Lig yaklaşan karşılaşmalarını takım, stadyum, tarih aralığı ve onay durumuna göre filtreleyin.",
};

/**
 * `/matches` Dinamik Maç Kataloğu sayfası (Server Component).
 *
 * Neden `<Suspense>` sınırı?
 * - Next.js 16 `cacheComponents: true` yapılandırmasında `MatchesCatalogView`
 *   içindeki `useSearchParams()` çağrısı statik kabuk ön-render'ında Suspense
 *   sınırı gerektirir.
 */
export default function MatchesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex max-w-7xl justify-center px-4 py-16 sm:px-6 lg:px-8">
          <Spinner size="lg" label="Maç kataloğu yükleniyor..." />
        </div>
      }
    >
      <MatchesCatalogView />
    </Suspense>
  );
}
