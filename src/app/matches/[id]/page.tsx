import type { Metadata } from "next";
import { Suspense } from "react";
import { MatchDetailView } from "@/features/matches";
import { Spinner } from "@/shared/components/ui";

export const metadata: Metadata = {
  title: "Maç Detayı — Süper Lig Bilet",
  description:
    "Karşılaşma takvimi, stadyum bilgileri, giriş kuralları ve canlı koltuk müsaitlik durumu.",
};

interface MatchDetailPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Next.js 16 `cacheComponents: true` yapılandırmasında dinamik `params` Promise'ı
 * çalışma zamanı verisi sayılır. Üst seviye `Page` bileşeni senkron kalarak
 * statik kabuğu ön-render eder; `await params` ise mutlaka `<Suspense>` sınırı
 * altındaki asenkron çocuk bileşende çağrılır.
 */
async function MatchDetailContent({ params }: MatchDetailPageProps) {
  const { id } = await params;
  return <MatchDetailView eventId={id} />;
}

/**
 * `/matches/[id]` Maç Detay & Stadyum Bilgi sayfası (Server Component).
 */
export default function MatchDetailPage({ params }: MatchDetailPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex max-w-7xl justify-center px-4 py-16 sm:px-6 lg:px-8">
          <Spinner size="lg" label="Maç detayları yükleniyor..." />
        </div>
      }
    >
      <MatchDetailContent params={params} />
    </Suspense>
  );
}
