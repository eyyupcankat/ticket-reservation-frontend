# 📡 Backend–Frontend API Sözleşmesi (`ticket-reservation-ecosystem`)

Bu belge, Spring Boot backend (`ticket-reservation-ecosystem`) ile Next.js frontend (`ticket-reservation-frontend`) arasındaki **tek gerçek kaynak (Single Source of Truth)** sözleşmesidir.
* **`[Hazır]`** etiketli uçlar backend'de halihazırda kodlanmış ve test edilmiştir.
* **`[Backend 6.x / 7.x Planlı]`** etiketli uçlar backend yol haritasında tanımlıdır; frontend geliştirme sırasında **MSW (Mock Service Worker)** ile bu sözleşmeye birebir uygun olarak geliştirilir, backend tamamlandığında sıfır refactor ile canlıya bağlanır.

---

## 1. Standart Yanıt Zarfları & Hata Formatı

### A. Başarılı Yanıt Zarfı (`ControllerResponse<T>`)
`GET /api/v1/tickets/{id}/pdf` (ham `application/pdf` binary) ve `204 No Content` dışındaki tüm REST uçları `GlobalResponseHandler` tarafından şu zarfa sarılır:

```ts
export interface ControllerResponse<T> {
  status: number;     // HTTP durum kodu (200, 201, 202 vb.)
  payload: T;         // Gerçek DTO veya PageResponse<T>
  timestamp: number;  // Epoch milisaniye
}
```

### B. Sayfalama Yanıtı (`PageResponse<T>`)
```ts
export interface PageResponse<T> {
  content: T[];
  pageNumber: number;    // 0-tabanlı sayfa indeksi
  pageSize: number;
  totalElements: number;
  totalPages: number;
  first?: boolean;       // Jackson getter serileştirmesi (isFirst / first uyumlu okunmalı)
  last?: boolean;        // Jackson getter serileştirmesi (isLast / last uyumlu okunmalı)
  isFirst?: boolean;
  isLast?: boolean;
}
```
> **Not:** Spring `Pageable` query parametreleri: `?page=0&size=20&sort=date,asc`

### C. Hata Yanıtı (`ApiError<T>`)
Tüm `4xx` ve `5xx` hataları tek bir standartta döner:
```ts
export interface ApiError<T = string | Record<string, string | string[]>> {
  status: number;        // 400, 401, 403, 404, 409, 422, 429, 503 vb.
  errorCode: string;     // Backend MessageType kodu (sayısal "8000", "1005" veya sembolik)
  message: T;            // Hata açıklaması veya Jakarta validasyon map'i (Record<string, string | string[]>)
  path: string;          // İstek URI'si
  timestamp: string;     // ISO-8601 LocalDateTime
  hostName?: string;
}
```

---

## 2. Zorunlu HTTP Başlıkları (Headers)

| Başlık | Kullanıldığı Yer | Kural |
| :--- | :--- | :--- |
| `Authorization` | Korumalı tüm uçlar & `/graphql` | `Bearer <accessToken>` (15 dk ömür) |
| `Idempotency-Key` | `POST /api/v1/tickets`, `POST /api/v1/tickets/{id}/refund` | **Zorunlu.** Her yeni ödeme/iade denemesinde taze UUID v4 üretilir. Eksikse backend fail-secure hata döner; aynı anahtarla farklı payload gönderilirse `IDEMPOTENCY_PAYLOAD_MISMATCH` döner. |
| `Content-Type` | JSON gövdeli istekler | `application/json` |

---

## 3. Domain Enum'ları

```ts
export type Role = 'USER' | 'ORGANIZER' | 'ADMIN';
export type SubMerchantType = 'PERSONAL' | 'PRIVATE_COMPANY' | 'LIMITED_OR_JOINT_STOCK_COMPANY';
export type EventStatus = 'DRAFT' | 'PUBLISHED' | 'SUSPENDED' | 'CANCELLED' | 'COMPLETED';
export type SeatStatus = 'AVAILABLE' | 'LOCKED' | 'SOLD' | 'BLOCKED';
export type TicketStatus =
  | 'PENDING'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'USED'
  | 'REFUND_PENDING'
  | 'REFUNDED'
  | 'REFUND_FAILED';
export type PayoutStatus = 'HELD' | 'APPROVED' | 'FROZEN' | 'REFUNDED';
export type ReportReason =
  | 'FAKE_EVENT'
  | 'VENUE_MISMATCH'
  | 'ORGANIZER_FRAUD'
  | 'INAPPROPRIATE_CONTENT'
  | 'OTHER';
export type ReportStatus = 'PENDING' | 'AUTO_SUSPENDED' | 'DISMISSED' | 'ACTIONED';
```

---

## 4. Çekirdek DTO Tipleri

### Auth & User
```ts
export interface UserResponseDto {
  id: string; // UUID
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
  tokenType: 'Bearer';
  expiresIn: number; // ms (örn: 900000 = 15 dk)
  user: UserResponseDto;
}
```

### Venue & MongoDB Seat Map
```ts
export interface VenueResponseDto {
  id: string;
  name: string;
  city: string;
  address: string;
  capacity: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface VenueSeatMapRequestDto {
  layoutJson: string; // @NotBlank; Zod ile doğrulanmış kroki JSON string'i
}

export interface VenueSeatMapResponseDto {
  id?: string;        // Backend JSON yanıtında MongoDB _id döndürülmez (opsiyonel)
  venueId: string;
  layoutJson: string; // Zod ile parse edilip doğrulanır
}
```

### Event (Süper Lig Maç Meta Verisi Dahil)
```ts
export interface SuperLigMatchAttributes {
  sport: 'FOOTBALL';
  league: string;        // Örn: "Trendyol Süper Lig"
  season: string;        // Örn: "2026-2027"
  matchWeek: number;     // Örn: 24
  homeTeam: string;      // Örn: "Galatasaray"
  awayTeam: string;      // Örn: "Fenerbahçe"
  homeTeamCode?: string; // Örn: "GS"
  awayTeamCode?: string; // Örn: "FB"
}

export interface EventMetadataDto {
  artists?: string[];
  ageRestriction?: number;
  doorsOpenTime?: string;      // Örn: "17:00"
  guidelines?: string[];
  extraAttributes?: Record<string, unknown>; // Süper Lig maçları için SuperLigMatchAttributes taşır
}

export interface EventResponseDto {
  id: string;
  userId: string;        // Organizatör UUID
  venueId: string | null;
  venueName: string | null;
  venueAddress: string | null;
  name: string;          // Örn: "Galatasaray - Fenerbahçe"
  date: string;          // ISO LocalDateTime
  endDate: string | null;
  eventDetails: EventMetadataDto | null;
  isVerified: boolean;
  status: EventStatus;
  createdAt: string;
  updatedAt: string;
}

export interface EventFilterRequestDto {
  name?: string;
  venueName?: string;
  startDateFrom?: string; // ISO LocalDateTime (YYYY-MM-DDTHH:mm:ss)
  startDateTo?: string;   // ISO LocalDateTime (YYYY-MM-DDTHH:mm:ss)
  status?: EventStatus;
  userId?: string;        // Organizatör UUID
  isVerified?: boolean;
  includeCancelled?: boolean;
}

export interface EventReportCreateRequestDto {
  reason: ReportReason;
  description?: string; // Backend @Size(max = 1000); frontend formunda zorunlu (min 10 / max 1000)
}

export interface EventReportResponseDto {
  id: string;
  eventId: string;
  reporterId: string;
  reason: ReportReason;
  description: string | null;
  status: ReportStatus;
  /** Jackson serileştirmesi: Java `boolean isVerifiedBuyer` -> JSON `"verifiedBuyer"` */
  verifiedBuyer: boolean;
  createdAt: string;
  updatedAt?: string;
}
```

### Seat & Ticket
```ts
export interface SeatResponseDto {
  id: string;
  eventId: string;
  seatCode: string;          // Örn: "KUZEY-101-A-14" (DB VARCHAR(50))
  price: number;             // BigDecimal -> JSON number
  status: SeatStatus;
  version: number;           // Optimistic Locking versiyonu
  lockedBy: string | null;   // Kilitleyen kullanıcı UUID
  lockExpiresAt: string | null; // ISO-8601 Instant (10 dk geri sayım kaynağı)
}

export interface SeatRowSpecDto {
  rowLabel?: string; // Opsiyonel; boşsa 1->A, 26->Z, 27->AA... otomatik üretilir
  seatCount: number; // @Min(1)
  price?: number;    // Opsiyonel satır fiyat geçersiz kılma (>= 0)
}

export interface SeatSectionSpecDto {
  sectionCode: string;        // @NotBlank (ör: "KUZEY-101")
  rows?: SeatRowSpecDto[];    // Doluysa rowCount/seatsPerRow yerine kullanılır
  rowCount?: number;          // @Min(0); 0 veya null ise sırasız Genel Giriş ({sectionCode}-{s})
  seatsPerRow?: number;       // @Min(1) (rows yoksa zorunlu)
  price: number;              // @NotNull @DecimalMin("0.0")
}

export interface SeatBulkCreateRequestDto {
  eventId: string;
  totalSeats?: number;             // Düz mod (@Min(1), @Max(100000))
  basePrice?: number;              // Düz mod (> 0)
  seatCodePrefix?: string;         // Düz mod varsayılan: "SEAT"
  sections?: SeatSectionSpecDto[]; // Yapısal blok/sıra modu
}

export interface SeatBulkCreateResponseDto {
  eventId: string;
  generatedCount: number;
  message: string;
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
```

---

## 5. REST Uç Noktaları Envanteri

### A. Auth (`/api/v1/auth`)
| Metot & Yol | Yetki | Durum | Açıklama |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/auth/register` | Public | `[Hazır]` | Kayıt (`201 Created` → `AuthResponseDto`) |
| `POST /api/v1/auth/login` | Public | `[Hazır]` | Giriş (`200 OK` → `AuthResponseDto`) |
| `POST /api/v1/auth/refresh` | Public | `[Hazır]` | Body `{ refreshToken }` → Yeni `AuthResponseDto` |
| `GET /api/v1/auth/me` | Authenticated | `[Hazır]` | Aktif `UserResponseDto` |
| `POST /api/v1/auth/logout` | Authenticated | `[Hazır]` | `Authorization` + Body `{ refreshToken }` (tek cihaz çıkış) |
| `POST /api/v1/auth/logout-all` | Authenticated | `[Hazır]` | `Authorization` (tüm cihazlardan çıkış) |
| `POST /api/v1/auth/change-password/otp` | Authenticated | `[Backend 6.10 Planlı]` | 6 haneli 2FA OTP e-postası tetikler (60 sn cooldown, Tier 3 RL) |
| `PATCH /api/v1/auth/change-password` | Authenticated | `[Backend 6.10 Planlı]` | `{ currentPassword, newPassword, otpCode }` + global oturum iptali |
| `POST /api/v1/auth/forgot-password` | Public | `[Backend 6.10 Planlı]` | `{ email }` — user-enumeration korumalı sabit `200 OK` |
| `POST /api/v1/auth/reset-password` | Public | `[Backend 6.10 Planlı]` | `{ email, otpCode, newPassword }` + global oturum iptali |

### B. Users & Sub-Merchant KYC (`/api/v1/users`)
| Metot & Yol | Yetki | Durum | Açıklama |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/users` | `ADMIN` | `[Hazır]` | `?email=...&page=0&size=10` sayfalı kullanıcı listesi |
| `GET /api/v1/users/{id}` | `ADMIN` veya Owner | `[Hazır]` | Kullanıcı detayı |
| `PUT /api/v1/users/{id}` | Owner | `[Hazır]` | Profil güncelleme |
| `DELETE /api/v1/users/{id}` | `ADMIN` veya Owner | `[Hazır]` | Soft-delete (`204`) |
| `PATCH /api/v1/users/{id}/verify` | `ADMIN` | `[Hazır]` | Kullanıcı/organizatör onayı |
| `PATCH /api/v1/users/{id}/role` | `ADMIN` | `[Hazır]` | Rol değişikliği |
| `PATCH /api/v1/users/{id}/suspend` | `ADMIN` | `[Hazır]` | `?suspended=true|false` hesap dondurma |
| `POST /api/v1/users/sub-merchant` | `ORGANIZER` | `[Hazır]` | Iyzico KYC onboarding (IBAN, TCKN/VKN; DB'de yalnız maskeli özet) |
| `PATCH /api/v1/users/{id}/payout-freeze` | `ADMIN` | `[Backend 6.7 Planlı]` | Hakediş dondurma/çözme (`releaseFrozenTickets`) |

### C. Venues & Stadium Maps (`/api/v1/venues`)
| Metot & Yol | Yetki | Durum | Açıklama |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/venues` | Public | `[Hazır]` | `?name=...` (case-insensitive `LIKE`), `?city=...` (case-insensitive exact match), `?page=0&size=10&sort=name,asc\|capacity,desc` |
| `GET /api/v1/venues/{id}` | Public | `[Hazır]` | Stadyum detayı (Redis 10 dk cache) |
| `POST /api/v1/venues` | `ORGANIZER`, `ADMIN` | `[Hazır]` | Yeni stadyum oluştur (`201`) |
| `PUT /api/v1/venues/{id}` | Venue Owner | `[Hazır]` | Stadyum güncelle |
| `DELETE /api/v1/venues/{id}` | `ADMIN` veya Owner | `[Hazır]` | Soft-delete (`204`) |
| `GET /api/v1/venues/{id}/seat-map` | Public | `[Hazır]` | MongoDB tam kroki JSON'ı (`404`: `6000` mekan yok, `6001` kroki yok) |
| `PUT /api/v1/venues/{id}/seat-map` | `ADMIN` veya Owner | `[Hazır]` | `{ layoutJson }` Upsert → **`200 OK`** (oluşturma ve güncelleme) |
| `DELETE /api/v1/venues/{id}/seat-map` | `ADMIN` veya Owner | `[Hazır]` | Kroki silme (`204 No Content`) |

### D. Events & Reports (`/api/v1/events`)
| Metot & Yol | Yetki | Durum | Açıklama |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/events` | Public | `[Hazır]` | Dinamik filtre (`?name=...&venueName=...&startDateFrom=...&startDateTo=...&status=...&isVerified=...`) + `Pageable` |
| `GET /api/v1/events/{id}` | Public | `[Hazır]` | Maç detayı (Redis 5 dk cache) |
| `POST /api/v1/events` | `ORGANIZER`, `ADMIN` | `[Hazır]` | Yeni maç (`409` çakışma korumalı; `isPayoutFrozen` → `403`) |
| `PUT /api/v1/events/{id}` | Event Organizer | `[Hazır]` | Maç bilgisi güncelleme |
| `PATCH /api/v1/events/{id}/status` | `ADMIN` veya Organizer | `[Hazır]` | `{ targetStatus, reason? }` (State Pattern) |
| `PATCH /api/v1/events/{id}/verify` | `ADMIN` | `[Hazır]` | Resmi onay rozeti |
| `DELETE /api/v1/events/{id}` | `ADMIN` veya Organizer | `[Hazır]` | Soft-delete (`204`) |
| `POST /api/v1/events/{id}/reports` | `USER`, `ADMIN` | `[Hazır]` | `201 Created` → `EventReportResponseDto` (biletsiz kullanıcıda `verifiedBuyer: false`; 5 doğrulanmış raporda otomatik `SUSPENDED` + `@CacheEvict`; `409` `8000`, `403` `1005`/`1011`, `429` `1012` `TIER_2`) |
| `GET /api/v1/events/{id}/reports` | `ADMIN` veya Organizer | `[Hazır]` | Etkinlik şikayet listesi |

### E. Seats & Hold Lock (`/api/v1/seats`)
| Metot & Yol | Yetki | Durum | Açıklama |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/seats/bulk` | `ADMIN` veya Organizer | `[Hazır]` | Toplu koltuk üretimi (`201 Created`; `409` `4006` zaten üretilmiş; `400` `4007` mekan kapasitesi aşımı) |
| `GET /api/v1/seats` | Public | `[Hazır]` | `?eventId=...&status=...&page=0&size=20` (varsayılan `size=20`, maks `size=2000`; `block` filtresi henüz yok) |
| `GET /api/v1/seats/{id}` | Public | `[Hazır]` | Tekil koltuk detayı |
| `GET /api/v1/seats/available-count` | Public | `[Hazır]` | `?eventId=...` kalan müsait koltuk sayısı |
| `PATCH /api/v1/seats/{id}/status` | `ADMIN` veya Organizer | `[Hazır]` | `{ targetStatus: 'BLOCKED' | 'AVAILABLE' }` |
| `POST /api/v1/seats/{id}/lock` | Authenticated | `[Hazır]` | 10 dk geçici kilit (Redis `hold:seat` + DB `LOCKED`) |
| `POST /api/v1/seats/{id}/unlock` | `ADMIN` veya Lock Owner | `[Hazır]` | Geçici kilidi serbest bırak (`AVAILABLE`) |

### F. Tickets, PDF/QR & Refunds (`/api/v1/tickets`)
| Metot & Yol | Yetki | Durum | Açıklama |
| :--- | :--- | :--- | :--- |
| `POST /api/v1/tickets` | `USER`, `ADMIN` | `[Hazır]` | **`Idempotency-Key` zorunlu.** `{ userId, seatId, eventId, cardToken, currency }` → `201 Created` |
| `GET /api/v1/tickets` | Authenticated | `[Hazır]` | `?userId=...&eventId=...&status=...&page=0&size=10` |
| `GET /api/v1/tickets/{id}` | `ADMIN` veya Owner | `[Hazır]` | Bilet detayı |
| `POST /api/v1/tickets/{id}/refund` | `ADMIN` veya Owner | `[Hazır]` | **`Idempotency-Key` zorunlu.** `{ reason? }` → **`202 Accepted`** (`REFUND_PENDING`) |
| `GET /api/v1/tickets/{id}/pdf` | `ADMIN` veya Owner | `[Backend 6.8 Planlı]` | Ham `application/pdf` binary (JSON zarfına sarılmaz! `TIER_2` RL) |
| `POST /api/v1/tickets/validate-qr` | `ADMIN` veya Organizer | `[Backend 6.8 Planlı]` | `{ qrCodeHash, eventId }` → Turnike atomik `COMPLETED -> USED` |

### G. Analytics (`/api/v1/analytics` & `/api/v1/events/{id}/analytics`)
| Metot & Yol | Yetki | Durum | Açıklama |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/events/{id}/analytics` | `ADMIN` veya Organizer | `[Backend 7.4 Planlı]` | Tekil maç satış, doluluk, iade ve gelir özeti |
| `GET /api/v1/analytics/organizer` | `ORGANIZER`, `ADMIN` | `[Backend 7.4 Planlı]` | Organizatörün tüm maçları kümülatif özeti |
| `GET /api/v1/analytics/dashboard` | `ADMIN` | `[Backend 7.4 Planlı]` | Platform geneli komisyon (%10), hacim ve anomali metrikleri |

---

## 6. GraphQL Sözleşmesi (`/graphql` — `[Backend 6.9 Planlı — Henüz Aktif Değil]`)

Backend 6.9 henüz implemente edilmediği için frontend **DIP (`StadiumMapDataSource`)** üzerinden `NEXT_PUBLIC_ENABLE_GRAPHQL=false` (varsayılan: canlı REST `/api/v1/venues/{id}/seat-map` + `/api/v1/seats`) ile çalışır; Backend 6.9 yayınlandığında bayrak `true` yapılarak `/graphql` hattına geçilir. 50.000 koltuklu stadyumlarda over-fetching'i önlemek için blok seçildiğinde yalnızca ilgili bloğun krokisi ve koltukları çekilir:

```graphql
type Query {
  # block verilmezse özet blok listesi (Zoom 1 SVG); block verilirse sadece o bloğun sıra/koltuk koordinatları (Zoom 2 Canvas)
  venueSeatMap(venueId: ID!, block: String): VenueSeatMap

  # Zorunlu sayfalama (sunucu üst sınırı: size <= 500)
  eventSeats(
    eventId: ID!
    status: SeatStatus
    block: String
    page: Int = 0
    size: Int = 100
  ): SeatSummaryPage!
}
```
* **Hata Formatı:** `errors[].extensions` içinde `{ code, httpStatus }` ve `classification` (`FORBIDDEN`, `UNAUTHORIZED`, `NOT_FOUND`) taşır; stack trace asla sızdırılmaz.

---

## 7. Stadyum `seatCode` Deterministik Eşleştirme Sözleşmesi (KRİTİK)

Backend'deki `SeatGenerationServiceImpl.buildSeatsFromSections` şu kuralı uygular:
```text
seatCode = "{sectionCode}-{rowLabel}-{seatNumber}"
```
Örnek:
* `sectionCode`: `"KUZEY-101"` (Tribün + Blok kodu)
* `rowLabel`: `"A"` (veya `"R01"`)
* `seatNumber`: `1..30`
* Üretilen `seatCode`: **`KUZEY-101-A-1`**, **`KUZEY-101-A-2`**, ..., **`KUZEY-101-A-30`**

Frontend **Stadium Builder** aynı blok tanımından iki birebir uyumlu çıktı üretir:
1. **MongoDB (`PUT /api/v1/venues/{id}/seat-map`):** Görsel poligonlar + `(x, y)` koltuk koordinatları (`seatCode: "KUZEY-101-A-1"`).
2. **PostgreSQL (`POST /api/v1/seats/bulk`):** `sections: [{ sectionCode: "KUZEY-101", price: 750, rows: [{ rowLabel: "A", seatCount: 30 }] }]`.

Bu sayede hiçbir backend değişikliği gerekmeden MongoDB krokisindeki her koltuk PostgreSQL `seats` satırıyla **%100 deterministik** eşleşir.
