import { HomeShowcaseView } from "@/features/matches";

/**
 * Uygulama ana sayfası — Trendyol Süper Lig "Matchday Editorial" canlı vitrini.
 *
 * Mimari Rol (Aşama 3.1):
 * - Sayfa kabuğu Server Component olarak kalır; canlı `/api/v1/events`,
 *   `/api/v1/seats/available-count` ve `/api/v1/venues` verisi TanStack Query
 *   üzerinden `HomeShowcaseView` Client Component orkestratörü ile beslenir.
 */
export default function HomePage() {
  return <HomeShowcaseView />;
}
