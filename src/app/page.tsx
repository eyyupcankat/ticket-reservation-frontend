import {
  FixtureRowList,
  MatchdayHero,
  type ShowcaseMatchItem,
} from "@/features/matches";
import { StadiumShowcaseGrid } from "@/features/venues";
import { STADIUM_CATALOG } from "@/shared/lib/stadiumCatalog";

/**
 * Trendyol Süper Lig 2026–2027 maç günü vitrin önizleme verisi.
 *
 * Mimari Not (Aşama 3 Geçişi):
 * - Aşama 3'te bu statik dizi yerine doğrudan `GET /api/v1/events` + `GET /api/v1/venues`
 *   verisi bağlanacak; `MatchdayHero`, `FixtureRowList` ve `StadiumShowcaseGrid` bileşenlerinin
 *   imzası değişmeden canlı veriyi render edecek.
 */
const SHOWCASE_MATCHES: readonly ShowcaseMatchItem[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    matchWeek: 24,
    season: "2026–2027",
    homeTeam: "Galatasaray",
    awayTeam: "Fenerbahçe",
    homeTeamCode: "GS",
    awayTeamCode: "FB",
    venueName: "RAMS Park",
    city: "İstanbul",
    dateLabel: "14 Mar Cmt",
    kickoffTime: "19:00",
    doorsOpenTime: "17:00",
    minPriceTry: 1450,
    availableSeats: 1840,
    totalCapacity: 52600,
    demandLevel: "high-demand",
    isDerby: true,
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    matchWeek: 24,
    season: "2026–2027",
    homeTeam: "Beşiktaş",
    awayTeam: "Trabzonspor",
    homeTeamCode: "BJK",
    awayTeamCode: "TS",
    venueName: "Tüpraş Stadyumu",
    city: "İstanbul",
    dateLabel: "15 Mar Paz",
    kickoffTime: "20:00",
    doorsOpenTime: "18:00",
    minPriceTry: 1150,
    availableSeats: 3420,
    totalCapacity: 42590,
    demandLevel: "low",
    isDerby: true,
  },
  {
    id: "33333333-3333-4333-8333-333333333333",
    matchWeek: 24,
    season: "2026–2027",
    homeTeam: "Fenerbahçe",
    awayTeam: "Göztepe",
    homeTeamCode: "FB",
    awayTeamCode: "GOZ",
    venueName: "Ülker Stadyumu",
    city: "İstanbul",
    dateLabel: "21 Mar Cmt",
    kickoffTime: "19:00",
    doorsOpenTime: "17:00",
    minPriceTry: 950,
    availableSeats: 11250,
    totalCapacity: 47834,
    demandLevel: "available",
  },
  {
    id: "44444444-4444-4444-8444-444444444444",
    matchWeek: 24,
    season: "2026–2027",
    homeTeam: "Trabzonspor",
    awayTeam: "Samsunspor",
    homeTeamCode: "TS",
    awayTeamCode: "SAM",
    venueName: "Papara Park",
    city: "Trabzon",
    dateLabel: "22 Mar Paz",
    kickoffTime: "16:00",
    doorsOpenTime: "14:00",
    minPriceTry: 650,
    availableSeats: 14800,
    totalCapacity: 40782,
    demandLevel: "available",
  },
];

/**
 * Uygulama ana sayfası — Trendyol Süper Lig "Matchday Editorial" vitrini.
 *
 * Saf Server Component olarak çalışır; 3 odaklı bölümden oluşur:
 * 1. Gerçek stadyum fotoğraflı öne çıkan derbi vitrini (`MatchdayHero`)
 * 2. Kulüp renk şeritli ve `tabular-data` hizalı haftanın fikstürü (`FixtureRowList`)
 * 3. Açık lisanslı gerçek Süper Lig stadyum fotoğrafları (`StadiumShowcaseGrid`)
 */
export default function HomePage() {
  const featuredMatch = SHOWCASE_MATCHES[0];

  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {featuredMatch && <MatchdayHero match={featuredMatch} />}

      <FixtureRowList
        matches={SHOWCASE_MATCHES}
        heading="Haftanın Fikstürü"
        subtitle="Trendyol Süper Lig 2026–2027 · 24. Hafta karşılaşmaları"
      />

      <StadiumShowcaseGrid stadiums={STADIUM_CATALOG} />
    </div>
  );
}
