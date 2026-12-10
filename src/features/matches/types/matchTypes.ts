import type { ReportReason, ReportStatus } from "@/shared/types";

/**
 * `GET /api/v1/events` dinamik maç arama ve filtreleme parametreleri.
 *
 * Spring Boot Karşılığı:
 * - Backend'deki `EventFilterRequestDto` + Spring Data `Pageable`
 *   (`?name=...&venueId=...&fromDate=...&toDate=...&isVerified=true&page=0&size=20&sort=date,asc`)
 *   sözleşmesine birebir karşılık gelir.
 */
export interface EventFilterParams {
  /** Takım adı veya maç adı araması (örn: "Galatasaray") */
  name?: string;
  /** Stadyum UUID filtresi */
  venueId?: string;
  /** Başlangıç tarih/saat sınırı (ISO-8601 LocalDateTime) */
  fromDate?: string;
  /** Bitiş tarih/saat sınırı (ISO-8601 LocalDateTime) */
  toDate?: string;
  /** Yalnızca admin onaylı (`isVerified: true`) etkinlikleri getir */
  isVerified?: boolean;
  /** 0-tabanlı sayfa numarası */
  page?: number;
  /** Sayfa başına maç sayısı */
  size?: number;
  /** Sıralama kuralı (örn: "date,asc" | "date,desc") */
  sort?: string;
}

/**
 * `GET /api/v1/seats/available-count?eventId=...` uç noktasından dönebilecek
 * ham yanıt şekilleri (`ControllerResponse.payload` açıldıktan sonra).
 *
 * Backend düz `number` veya saran bir DTO nesnesi dönebilir; `parseAvailableSeatCount()`
 * iki varyantı da runtime'da Zod ile güvenle sayıya indirger.
 */
export type AvailableSeatCountResponse =
  | number
  | {
      availableCount?: number;
      availableSeats?: number;
      count?: number;
    };

/**
 * `POST /api/v1/events/{id}/reports` topluluk şikayeti / fraud bildirimi gövdesi.
 */
export interface CreateEventReportRequestDto {
  reason: ReportReason;
  description: string;
}

/**
 * `POST /api/v1/events/{id}/reports` sunucu yanıt DTO'su.
 */
export interface EventReportResponseDto {
  id: string;
  eventId: string;
  reporterId: string;
  reason: ReportReason;
  description: string;
  status: ReportStatus;
  createdAt: string;
}

/**
 * `EventResponseDto.eventDetails.extraAttributes` alanının Zod doğrulaması ve
 * başlık fallback ayrıştırması sonucunda elde edilen güvenli maç meta verisi.
 */
export interface ParsedMatchAttributes {
  sport: "FOOTBALL";
  league: string;
  season: string | null;
  matchWeek: number | null;
  homeTeam: string;
  awayTeam: string;
  homeTeamCode: string;
  awayTeamCode: string;
  /** Sunucu `extraAttributes.minPriceTry` pozitif sayı ise değeri; aksi halde `null` */
  minPriceTry: number | null;
  isDerby: boolean;
  /** `extraAttributes` katı Zod şemasından eksiksiz geçtiyse `true`, fallback kullanıldıysa `false` */
  isStructured: boolean;
}
