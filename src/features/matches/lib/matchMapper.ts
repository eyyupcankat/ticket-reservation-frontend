import { findStadiumVisual } from "@/shared/lib/stadiumCatalog";
import type { EventResponseDto, VenueResponseDto } from "@/shared/types";
import { parseMatchAttributes } from "../schemas/matchSchemas";
import type {
  ShowcaseDemandLevel,
  ShowcaseMatchItem,
} from "../types/showcase";

function parseIsoDateSafe(isoDate: string): Date | null {
  if (!isoDate) {
    return null;
  }
  const parsed = new Date(isoDate);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * ISO-8601 maç tarihini kısa Türkçe fikstür formatına çevirir (örn: `"14 Mar Cmt"`).
 * Geçersiz tarih gelirse çökmeden `"Tarih belirlenecek"` döner.
 */
export function formatMatchDateShort(isoDate: string): string {
  const date = parseIsoDateSafe(isoDate);
  if (!date) {
    return "Tarih belirlenecek";
  }

  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "short",
    weekday: "short",
  })
    .format(date)
    .replace(/\./g, "");
}

/**
 * ISO-8601 maç tarihinden 24 saatlik başlama saatini üretir (örn: `"19:00"`).
 * Geçersiz tarih gelirse `"--:--"` döner.
 */
export function formatMatchTime(isoDate: string): string {
  const date = parseIsoDateSafe(isoDate);
  if (!date) {
    return "--:--";
  }

  return new Intl.DateTimeFormat("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

/**
 * Maç detay sayfası ve alt başlıklar için tam Türkçe tarih + saat formatlayıcı
 * (örn: `"14 Mart 2027 Cumartesi, 19:00"`).
 */
export function formatMatchDateTimeLong(isoDate: string): string {
  const date = parseIsoDateSafe(isoDate);
  if (!date) {
    return "Tarih belirlenecek";
  }

  return new Intl.DateTimeFormat("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    weekday: "long",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

/**
 * Kalan koltuk sayısı ve toplam stadyum kapasitesine göre satış yoğunluğu seviyesini hesaplar.
 *
 * Kurallar:
 * - `availableSeats === null` (henüz yüklenemedi veya hata aldı) → `"unknown"`
 * - `availableSeats <= 0` → `"sold-out"`
 * - Kapasite biliniyorsa: oran `<= %5` → `"high-demand"`, `<= %15` → `"low"`, aksi `"available"`
 * - Kapasite bilinmiyorsa mutlak eşik: `<= 500` → `"high-demand"`, `<= 2000` → `"low"`, aksi `"available"`
 */
export function deriveDemandLevel(
  availableSeats: number | null,
  totalCapacity: number | null,
): ShowcaseDemandLevel {
  if (availableSeats === null) {
    return "unknown";
  }

  if (availableSeats <= 0) {
    return "sold-out";
  }

  if (totalCapacity !== null && totalCapacity > 0) {
    const ratio = availableSeats / totalCapacity;
    if (ratio <= 0.05) {
      return "high-demand";
    }
    if (ratio <= 0.15) {
      return "low";
    }
    return "available";
  }

  if (availableSeats <= 500) {
    return "high-demand";
  }
  if (availableSeats <= 2000) {
    return "low";
  }
  return "available";
}

/**
 * Backend'den gelen `venueAddress` alanından (`"Huzur Mah. Metin Oktay Cad., Sarıyer/İstanbul"`)
 * il/şehir bilgisini çıkarır; çözülemezse `null` döner.
 */
export function extractCityFromAddress(address: string | null): string | null {
  if (!address) {
    return null;
  }

  const trimmed = address.trim();
  if (!trimmed) {
    return null;
  }

  const slashParts = trimmed.split("/");
  const lastSlashPart = slashParts[slashParts.length - 1]?.trim();
  if (slashParts.length > 1 && lastSlashPart) {
    return lastSlashPart;
  }

  const commaParts = trimmed.split(",");
  const lastCommaPart = commaParts[commaParts.length - 1]?.trim();
  if (commaParts.length > 1 && lastCommaPart) {
    return lastCommaPart;
  }

  return null;
}

export interface MapEventToShowcaseOptions {
  /** `GET /api/v1/seats/available-count` sonucu (yüklenmediyse veya hata verdiyse `null`) */
  availableSeats?: number | null;
  /** Eşleşen `VenueResponseDto` kaydı (şehir ve toplam kapasite zenginleştirmesi için) */
  venue?: VenueResponseDto | null;
}

/**
 * Backend `EventResponseDto` + opsiyonel `availableSeats` ve `VenueResponseDto` verilerini
 * ana sayfa vitrini ve fikstür satırları (`MatchdayHero`, `FixtureRowList`) için tek tip
 * `ShowcaseMatchItem` görünüm modeline dönüştürür.
 *
 * @param event Backend `EventResponseDto` kaydı
 * @param options Koltuk sayacı ve mekan kapasitesi zenginleştirme seçenekleri
 * @returns UI bileşenlerinin doğrudan tüketeceği güvenli `ShowcaseMatchItem`
 */
export function mapEventToShowcaseMatch(
  event: EventResponseDto,
  options: MapEventToShowcaseOptions = {},
): ShowcaseMatchItem {
  const attrs = parseMatchAttributes(event);
  const venueName =
    event.venueName?.trim() || options.venue?.name.trim() || "Stadyum Belirtilmedi";
  const visual = findStadiumVisual(venueName);

  const city =
    options.venue?.city.trim() ||
    extractCityFromAddress(event.venueAddress) ||
    visual?.city ||
    "Türkiye";

  const totalCapacity = options.venue?.capacity ?? visual?.capacity ?? null;
  const availableSeats =
    typeof options.availableSeats === "number" ? options.availableSeats : null;
  const doorsOpenTime = event.eventDetails?.doorsOpenTime?.trim() || null;

  return {
    id: event.id,
    league: attrs.league,
    matchWeek: attrs.matchWeek,
    season: attrs.season,
    homeTeam: attrs.homeTeam,
    awayTeam: attrs.awayTeam,
    homeTeamCode: attrs.homeTeamCode,
    awayTeamCode: attrs.awayTeamCode,
    venueName,
    city,
    dateLabel: formatMatchDateShort(event.date),
    kickoffTime: formatMatchTime(event.date),
    doorsOpenTime,
    minPriceTry: attrs.minPriceTry,
    availableSeats,
    totalCapacity,
    demandLevel: deriveDemandLevel(availableSeats, totalCapacity),
    isDerby: attrs.isDerby,
    isVerified: event.isVerified,
    status: event.status,
  };
}

/**
 * Ana sayfa Hero alanı için öncelikli olarak ilk derbi maçını, derbi yoksa
 * fikstürdeki ilk yayındaki maçı seçer.
 */
export function selectFeaturedShowcaseMatch(
  matches: readonly ShowcaseMatchItem[],
): ShowcaseMatchItem | undefined {
  return matches.find((match) => match.isDerby) ?? matches[0];
}

/**
 * Vitrin maçlarının ortak lig, sezon ve hafta bilgisinden dinamik alt başlık üretir.
 */
export function buildFixtureSubtitle(
  matches: readonly ShowcaseMatchItem[],
): string {
  const first = matches[0];
  if (!first) {
    return "Trendyol Süper Lig yaklaşan karşılaşmaları";
  }

  const segments: string[] = [first.league];
  if (first.season) {
    segments.push(first.season);
  }

  const weeks = Array.from(
    new Set(
      matches
        .map((match) => match.matchWeek)
        .filter((week): week is number => week !== null),
    ),
  );

  if (weeks.length === 1 && weeks[0] !== undefined) {
    segments.push(`${weeks[0]}. Hafta karşılaşmaları`);
  } else {
    segments.push("Yaklaşan karşılaşmalar");
  }

  return segments.join(" · ");
}
