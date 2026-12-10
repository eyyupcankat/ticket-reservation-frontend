/**
 * Ana sayfa vitrini ve maç fikstürü bileşenlerinin tükettiği görünüm modeli (ViewModel).
 *
 * Neden `EventResponseDto`'dan ayrı ince bir arayüz?
 * - Görev 1B.3'te vitrin gerçekçi Süper Lig maç önizlemesiyle beslenir; Aşama 3'te canlı
 *   `GET /api/v1/events` + `GET /api/v1/seats/available-count` yanıtları bu modele map edilerek
 *   `MatchdayHero` ve `FixtureRowList` bileşenleri tek satır değişmeden canlı veriye geçer (DIP/OCP).
 */
export interface ShowcaseMatchItem {
  id: string;
  matchWeek: number;
  season: string;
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
  /** Kapı açılış saati (örn: "17:00") */
  doorsOpenTime: string;
  /** Sunucu referanslı başlangıç bilet fiyatı (TL) */
  minPriceTry: number;
  /** Kalan müsait koltuk sayısı */
  availableSeats: number;
  /** Stadyum toplam kapasitesi (doluluk yüzdesi hesabı için) */
  totalCapacity: number;
  /** Satış yoğunluğu durumu (semantik Badge eşlemesi için) */
  demandLevel: "available" | "low" | "high-demand";
  /** Derbi / öne çıkan karşılaşma işareti */
  isDerby?: boolean;
}
