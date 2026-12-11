import type { Metadata } from "next";
import { Suspense } from "react";
import { MatchSeatsView } from "@/features/stadium-map";
import { Spinner } from "@/shared/components/ui";

export const metadata: Metadata = {
  title: "Tribün ve Koltuk Seçimi — Süper Lig Bilet",
  description:
    "Stadyum tribün haritasından blok ve koltuk seçimi yaparak bilet rezervasyonu başlatın.",
};

interface MatchSeatsPageProps {
  params: Promise<{ id: string }>;
}

/**
 * Next.js 16 `cacheComponents: true` kuralı gereği `await params`
 * mutlaka `<Suspense>` sınırının içindeki asenkron çocuk bileşende çağrılır.
 */
async function MatchSeatsContent({ params }: MatchSeatsPageProps) {
  const { id } = await params;
  return <MatchSeatsView eventId={id} />;
}

/**
 * `/matches/[id]/seats` Stadyum Haritası & Koltuk Seçimi sayfası (Server Component).
 */
export default function MatchSeatsPage({ params }: MatchSeatsPageProps) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex max-w-7xl justify-center px-4 py-16 sm:px-6 lg:px-8">
          <Spinner size="lg" label="Stadyum haritası yükleniyor..." />
        </div>
      }
    >
      <MatchSeatsContent params={params} />
    </Suspense>
  );
}
