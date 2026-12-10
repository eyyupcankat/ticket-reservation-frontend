import type { EventStatus } from "@/shared/types";

/**
 * Canlı koltuk müsaitlik durumuna göre UI rozeti ve doluluk çubuğu seviyesi.
 * - `"unknown"`: `available-count` henüz yükleniyor veya tekil sorgu hata verdi (zarif degrade).
 * - `"sold-out"`: Kalan koltuk sayısı `0`.
 */
export type ShowcaseDemandLevel =
  | "available"
  | "low"
  | "high-demand"
  | "sold-out"
  | "unknown";

/**
 * Ana sayfa vitrini ve maç fikstürü bileşenlerinin tükettiği görünüm modeli (ViewModel).
 *
 * Neden `EventResponseDto`'dan ayrı ince bir arayüz?
 * - Canlı `GET /api/v1/events`, `GET /api/v1/venues` ve `GET /api/v1/seats/available-count`
 *   yanıtları `mapEventToShowcaseMatch()` üzerinden bu modele dönüştürülür; böylece UI
 *   bileşenleri backend şema ayrıntılarından veya eksik `extraAttributes` durumlarından izole kalır.
 * - `minPriceTry` sunucudan gelmediğinde istemcide sahte fiyat üretilmez (`null`), UI
 *   `"Koltuk Seçiminde"` etiketini gösterir (`AGENTS.md` No Price Tampering kuralı).
 */
export interface ShowcaseMatchItem {
  id: string;
  league: string;
  matchWeek: number | null;
  season: string | null;
  homeTeam: string;
  awayTeam: string;
  homeTeamCode: string;
  awayTeamCode: string;
  venueName: string;
  city: string;
  /** Kısa Türkçe maç günü etiketi (örn: "14 Mar Cmt") */
  dateLabel: string;
  /** 24 saatlik başlama saati (örn: "19:00") */
  kickoffTime: string;
  /** Kapı açılış saati (örn: "17:00" veya bilinmiyorsa `null`) */
  doorsOpenTime: string | null;
  /** Sunucu kaynaklı başlangıç fiyatı (TL); sunulmamışsa `null` */
  minPriceTry: number | null;
  /** Kalan müsait koltuk sayısı (`available-count` yüklenemediyse `null`) */
  availableSeats: number | null;
  /** Stadyum toplam kapasitesi (`venue.capacity` veya katalog eşleşmesi; yoksa `null`) */
  totalCapacity: number | null;
  /** Satış yoğunluğu durumu (semantik Badge eşlemesi için) */
  demandLevel: ShowcaseDemandLevel;
  /** Derbi / öne çıkan karşılaşma işareti */
  isDerby: boolean;
  /** Admin resmi onay rozeti */
  isVerified: boolean;
  /** Backend `EventStatus` değeri (`PUBLISHED` dışındaki durumlarda aksiyon kilitlenir) */
  status: EventStatus;
}
