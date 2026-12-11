import type { Metadata } from "next";
import { Suspense } from "react";
import { VenuesCatalogView } from "@/features/venues";
import { Spinner } from "@/shared/components/ui";

export const metadata: Metadata = {
  title: "Süper Lig Stadyumları — Süper Lig Bilet",
  description:
    "Trendyol Süper Lig stadyumlarını şehir, ad ve kapasiteye göre keşfedin; adres ve yaklaşan maç bilgilerine ulaşın.",
};

/**
 * `/venues` Stadyum Rehberi sayfası (Server Component).
 *
 * Neden `<Suspense>` sınırı?
 * - Next.js 16 `cacheComponents: true` yapılandırmasında `VenuesCatalogView` içindeki
 *   `useSearchParams()` çağrısı statik kabuk ön-render'ında `<Suspense>` sınırı gerektirir.
 */
export default function VenuesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex max-w-7xl justify-center px-4 py-16 sm:px-6 lg:px-8">
          <Spinner size="lg" label="Stadyum rehberi yükleniyor..." />
        </div>
      }
    >
      <VenuesCatalogView />
    </Suspense>
  );
}
