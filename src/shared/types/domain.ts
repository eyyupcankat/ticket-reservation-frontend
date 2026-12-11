/**
 * Backend domain enum'ları ve çekirdek DTO tipleri (`docs/api-contract.md` ile birebir senkron).
 *
 * Mimari Kural:
 * - Tüm feature modülleri ortak domain tiplerini buradan tüketir; `any` kesinlikle kullanılmaz.
 * - `extraAttributes` ve `layoutJson` gibi esnek/harici alanlar tüketilmeden önce Zod ile doğrulanır.
 */

export type Role = "USER" | "ORGANIZER" | "ADMIN";

export type SubMerchantType =
  | "PERSONAL"
  | "PRIVATE_COMPANY"
  | "LIMITED_OR_JOINT_STOCK_COMPANY";

export type EventStatus =
  | "DRAFT"
  | "PUBLISHED"
  | "SUSPENDED"
  | "CANCELLED"
  | "COMPLETED";

export type SeatStatus = "AVAILABLE" | "LOCKED" | "SOLD" | "BLOCKED";

export type TicketStatus =
  | "PENDING"
  | "COMPLETED"
  | "CANCELLED"
  | "USED"
  | "REFUND_PENDING"
  | "REFUNDED"
  | "REFUND_FAILED";

export type PayoutStatus = "HELD" | "APPROVED" | "FROZEN" | "REFUNDED";

export type ReportReason =
  | "FAKE_EVENT"
  | "VENUE_MISMATCH"
  | "ORGANIZER_FRAUD"
  | "INAPPROPRIATE_CONTENT"
  | "OTHER";

export type ReportStatus =
  | "PENDING"
  | "AUTO_SUSPENDED"
  | "DISMISSED"
  | "ACTIONED";

export interface UserResponseDto {
  id: string;
  email: string;
  name: string;
  phoneNumber: string | null;
  role: Role;
  isVerified: boolean;
  isSuspended: boolean;
  subMerchantType: SubMerchantType | null;
  identityMasked: string | null;
  ibanMasked: string | null;
  isPayoutFrozen: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AuthResponseDto {
  accessToken: string;
  refreshToken: string;
  tokenType: "Bearer";
  /** Access token geçerlilik süresi (milisaniye, örn: 900000 = 15 dk) */
  expiresIn: number;
  user: UserResponseDto;
}

export interface VenueResponseDto {
  id: string;
  name: string;
  city: string;
  address: string;
  capacity: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface VenueSeatMapResponseDto {
  /** Backend JSON yanıtında MongoDB _id dışarı verilmez (opsiyonel) */
  id?: string;
  venueId: string;
  /** MongoDB'den gelen ham kroki JSON'ı; render öncesi Zod şemasıyla doğrulanır */
  layoutJson: string;
}

export interface SuperLigMatchAttributes {
  sport: "FOOTBALL";
  league: string;
  season: string;
  matchWeek: number;
  homeTeam: string;
  awayTeam: string;
  homeTeamCode?: string;
  awayTeamCode?: string;
}

export interface EventMetadataDto {
  artists?: string[];
  ageRestriction?: number;
  doorsOpenTime?: string;
  guidelines?: string[];
  /** Süper Lig maçları için `SuperLigMatchAttributes` taşır (runtime'da Zod ile daraltılır) */
  extraAttributes?: Record<string, unknown>;
}

export interface EventResponseDto {
  id: string;
  userId: string;
  venueId: string | null;
  venueName: string | null;
  venueAddress: string | null;
  name: string;
  date: string;
  endDate: string | null;
  eventDetails: EventMetadataDto | null;
  isVerified: boolean;
  status: EventStatus;
  createdAt: string;
  updatedAt: string;
}

export interface SeatResponseDto {
  id: string;
  eventId: string;
  /** Deterministik koltuk kodu: `{sectionCode}-{rowLabel}-{seatNumber}` (örn: `KUZEY-101-A-14`) */
  seatCode: string;
  price: number;
  status: SeatStatus;
  /** Optimistic Locking versiyon numarası */
  version: number;
  lockedBy: string | null;
  /** ISO-8601 Instant — 10 dk koltuk kilidi geri sayımının tek kaynağı */
  lockExpiresAt: string | null;
}

export interface TicketResponseDto {
  id: string;
  userId: string;
  seatId: string;
  eventId: string;
  eventName: string;
  eventDate: string;
  venueName: string;
  seatCode: string;
  purchasePrice: number;
  qrCodeHash: string | null;
  paymentTransId: string | null;
  status: TicketStatus;
  createdAt: string;
  updatedAt: string;
}
