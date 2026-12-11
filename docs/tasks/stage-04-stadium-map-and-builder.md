# Aşama 4: İnteraktif Stadyum Haritası, GraphQL & Stadium Builder (`stadium-map`)

## 1. Amaç ve Kapsam
Bu aşamada taraftarların Trendyol Süper Lig maçları için **50.000+ koltukluk stadyumlarda tarayıcıyı dondurmadan** tribün/blok seçip (`Zoom 1 — SVG`) yalnızca seçilen bloğun koltuk ızgarasında (`Zoom 2 — react-konva Canvas`) canlı koltuk durumlarını görüntüleyebilmesi; kulüp organizatörlerinin ise (`/organizer/venues/[id]/builder`) stadyum krokisi tasarlayıp hem MongoDB (`PUT /api/v1/venues/{id}/seat-map`) hem de PostgreSQL (`POST /api/v1/seats/bulk`) ile %100 deterministik uyumlu `seatCode` üretmesi sağlanır.

### Gerçek Backend İncelemesinden Gelen Kritik Sözleşme Bulguları
1. **Backend 6.9 (`/graphql`) Henüz Kodlanmadı:** `ticket-reservation-ecosystem` üzerinde `/graphql` uç noktası şu an aktif değildir (yalnızca planlıdır). Bu nedenle veri erişimi **Dependency Inversion Principle (DIP)** ile `StadiumMapDataSource` arayüzü arkasına alınır:
   - `graphQlStadiumMapClient`: `POST /graphql` (`venueSeatMap`, `eventSeats`) sözleşmesini eksiksiz uygular ve MSW GraphQL testleriyle doğrulanır.
   - `restStadiumMapClient`: Canlı Spring Boot backend ile hemen çalışabilmek için `GET /api/v1/venues/{id}/seat-map` + `GET /api/v1/seats?eventId=...&page=...&size=500` (istemci tarafında blok/prefix ayrıştırması) üzerinden çalışır.
   - Seçim `.env.example` içindeki `NEXT_PUBLIC_ENABLE_GRAPHQL=false` bayrağıyla yönetilir; Backend 6.9 tamamlandığında tek satır bayrak değişikliğiyle sıfır UI refactor ile GraphQL'e geçilir.
2. **`VenueSeatMapResponseDto` & `PUT` Durum Kodu:** Backend JSON yanıtı yalnızca `{ venueId, layoutJson }` döner (`_id` dışarı verilmez, bu yüzden frontend tipinde `id?: string` opsiyoneldir); `PUT /api/v1/venues/{id}/seat-map` oluşturma ve güncellemede `200 OK` döner; kroki yoksa `GET` `404` (`errorCode: "6001"` / `VENUE_SEAT_MAP_NOT_FOUND`) döner.
3. **`layoutJson` Geriye Dönük Uyumluluk (`DataInitializer`):** Backend şu an MongoDB'deki `layoutJson` üzerinde şema doğrulaması yapmamakta ve geliştirme seed'i `{ venueName, sections: [{ name, rows, seatsPerRow }] }` gibi sade bir yapı da içerebilmektedir. Frontend Zod ayrıştırıcısı hem zengin v1 geometri şemasını hem de bu sade/legacy yapıyı deterministik olarak okuyabilmelidir.
4. **PostgreSQL `seat_code` Sınırı & Biçimleri:** `seats.seat_code` sütunu `VARCHAR(50)` ile sınırlıdır. `SeatGenerationServiceImpl` şu biçimleri üretir:
   - Sıralı blok (`rows` veya `rowCount > 0`): `{sectionCode}-{rowLabel}-{seatNumber}` (ör. `KUZEY-101-A-14`, `1..26 -> A..Z`, `27 -> AA`)
   - Sırasız/Genel Giriş (`rowCount == 0 | null`): `{sectionCode}-{seatNumber}` (ör. `GA-12`)
   - Düz mod: `{prefix}-{seatNumber}` (ör. `SEAT-1`)
   - `sectionCode` içinde tire (`-`) bulunabildiği için `parseSeatCode()` ayrıştırıcısı mutlaka **sağdan sola** ayrıştırma yapmalıdır.

### Taviz Verilmeyecek Mimari & Güvenlik İlkeleri
1. **2 Kademeli Drill-Down Performansı:** 50.000 koltuk asla aynı anda DOM'a basılmaz. `Zoom 1` ~40–80 blok poligonundan oluşan hafif SVG haritadır; `Zoom 2` yalnızca tıklanan bloğun (~500–1.500) koltuğunu `dynamic(..., { ssr: false })` ile izole edilmiş `react-konva` `<Stage>`/`<Layer>` üzerinde çizer.
2. **Server State vs. Client/UI State İzolasyonu:** `venueSeatMap`, `eventSeats` ve `venue` verileri **TanStack Query**'de tutulur; aktif seçili blok (`selectedBlockCode`), seçili koltuk (`selectedSeatId`), canvas zoom/pan ve Stadium Builder taslak durumu minimal Zustand (`useStadiumMapStore`) veya yerel React state'inde yönetilir.
3. **Erişilebilirlik (a11y — Renk Dışı Gösterge Zorunluluğu):** `docs/design-system.md` §2.3 token'ları (`seat-available`, `seat-selected`, `seat-locked`, `seat-sold`, `seat-blocked`) yalnızca renkle değil şekil/desen/ikon ve açık Türkçe etiketlerle ayrıştırılır; `Zoom 1` blokları klavyeyle (`Tab` / `Enter` / `Space`) seçilebilir ve yanında erişilebilir blok listesi sunulur.
4. **Fail-Secure Etkinlik & Yetki Koruması:** `/matches/[id]/seats` sayfasında `event.status !== "PUBLISHED"` ise koltuk seçimi tamamen kilitlenir; `/organizer/venues/[id]/builder` sayfası `RoleGuard` (`["ORGANIZER", "ADMIN"]`) ile korunur ve sunucudan gelen `403` (mekan sahibi değil) / `404` (`6000`) yanıtlarını açık Türkçe uyarı ile yönetir.

---

## 2. Alt Görevler (Sub-tasks)

### Görev 4.1: Branch Kurulumu, Paketler, `stadiumLayoutSchema` (Zod) & `seatCode` Geometri Motoru
- [x] 1. **Branch & Canvas Altyapısı:**
  - Güncel `main` dalı üzerinden `feat/stage-04-stadium-map-builder` dalının açılması.
  - `konva` ve `react-konva` paketlerinin kurulması (Next.js App Router + React 19 ile uyumlu sürüm ve `typecheck` doğrulaması).
- [x] 2. **Zod Şemaları & Legacy Adaptörü (`src/features/stadium-map/schemas/stadiumLayoutSchemas.ts`):**
  - `stadiumLayoutSchema` (v1 geometri şeması): `version: z.literal(1)`, `venueName`, `viewBox` (`width`, `height`), `pitch` koordinatları, `stands` (`KUZEY` | `GUNEY` | `DOGU` | `BATI` | `VIP` | `MISAFIR`) ve `blocks` (`sectionCode`, `displayName`, `stand`, `polygon` noktaları `[x, y][]`, `defaultPrice`, `rows`: `{ rowLabel, seatCount, priceOverride? }[]`, opsiyonel `isGeneralAdmission`).
  - `legacyVenueLayoutSchema` + `parseVenueLayoutJson(rawJson)` ayrıştırıcısı: `DataInitializer` biçimini (`{ venueName, sections: [{ name, rows, seatsPerRow }] }`) deterministik ızgara koordinatlarına dönüştürerek bozuk/eski JSON'larda sıfır çökme sağlar.
- [x] 3. **Deterministik `seatCode` & Toplu Koltuk Dönüştürücüsü (`src/features/stadium-map/lib/`):**
  - `seatCodeParser.ts`: `indexToRowLabel(1 -> "A", 26 -> "Z", 27 -> "AA")`, `buildSeatCode(sectionCode, rowLabel, seatNumber)`, `parseSeatCode(seatCode)` (sağdan sola ayrıştırma: `"KUZEY-101-A-14"` → `{ sectionCode: "KUZEY-101", rowLabel: "A", seatNumber: 14 }`), ve PostgreSQL `VARCHAR(50)` uzunluk doğrulayıcısı (`isValidSeatCodeLength`).
  - `layoutGeometry.ts`: Blok içi koltuk `(x, y)` koordinat üretici, blok bazlı toplam koltuk/fiyat aralığı hesaplayıcı ve `layoutToBulkSeatsRequest(eventId, layout)` (`POST /api/v1/seats/bulk` `SeatBulkCreateRequestDto` dönüştürücüsü).
  - `stadiumTemplates.ts`: Süper Lig hazır stadyum şablonları (Klasik 4 Tribünlü Süper Lig Stadyumu, Kompakt Arena vb.).
- [x] 4. **TDD Doğrulama (`Vitest`):**
  - `seatCodeParser.test.ts`, `stadiumLayoutSchemas.test.ts`, `layoutGeometry.test.ts` (`<= 50` karakter sınırı, sağdan sola tireli blok kodu, legacy `DataInitializer` uyumu ve `bulk` DTO dönüşümü).

---

### Görev 4.2: GraphQL İstemcisi, DIP Veri Adaptörü (`StadiumMapDataSource`) & SeatMap API/Hook Katmanı
- [x] 1. **Paylaşılan GraphQL İstemcisi (`src/shared/api/graphqlClient.ts`):**
  - `GraphQlClientError`: `errors[].extensions` (`code`, `httpStatus`, `classification`: `FORBIDDEN`, `UNAUTHORIZED`, `NOT_FOUND`, `BAD_REQUEST`) ayrıştırması; stack trace sızdırmayan fail-secure hata eşlemesi.
  - `httpClient` token deposu ve `Authorization: Bearer <token>` + `401` Single-Flight Refresh entegrasyonu.
- [x] 2. **DIP Veri Kaynağı & REST SeatMap İstemcisi (`src/features/stadium-map/api/`):**
  - `venueSeatMapApi.ts`: `getVenueSeatMap(venueId, signal)`, `upsertVenueSeatMap(venueId, layoutJson)`, `deleteVenueSeatMap(venueId)`, `generateBulkSeats(payload)` (`POST /api/v1/seats/bulk`), `getEventSeatsPage(params, signal)` (`GET /api/v1/seats`).
  - `stadiumMapDataSource.ts`: `StadiumMapDataSource` arayüzü + `createGraphQlStadiumMapDataSource()` (`venueSeatMap(venueId, block)` & `eventSeats(eventId, status, block, page, size)`) + `createRestStadiumMapDataSource()` (canlı REST uçları üzerinden tüm koltuk sayfalarını çekip `parseSeatCode` ile blok bazında filtreleme).
- [x] 3. **TanStack Query Hook'ları & Zustand UI Store:**
  - `useStadiumMapQueries.ts`: `useVenueSeatMapQuery(venueId)`, `useBlockSeatsQuery(eventId, blockCode)` (canlı koltuk durumları + 15 sn polling), `useSaveVenueSeatMapMutation(venueId)`, `useGenerateBulkSeatsMutation()`.
  - `useStadiumMapStore.ts`: `selectedBlockCode`, `selectedSeatId`, `zoomLevel`, `panOffset`, `resetSelection()`.
- [x] 4. **TDD Doğrulama (`Vitest + MSW`):**
  - `graphqlClient.test.ts` (başarılı sorgu, `FORBIDDEN` / `NOT_FOUND` extension hataları, ağ kopması) ve `stadiumMapDataSource.test.ts` (GraphQL + REST fallback + MSW entegrasyon testleri).

---

### Görev 4.3: Zoom 1 — İnteraktif Stadyum & Tribün Haritası (`SVG`)
- [x] 1. **SVG Stadyum Haritası (`src/features/stadium-map/components/StadiumOverviewSvg.tsx`):**
  - Ortada saha çizgileri (`pitch`) ve etrafında Kuzey/Güney/Doğu/Batı tribün blok poligonları.
  - Her blok poligonu için hover/focus önizleme kartı (blok adı, fiyat aralığı `tabular-data`, kalan koltuk / toplam kapasite, doluluk durumu).
  - Tam klavye erişilebilirliği (`role="button"`, `tabIndex={0}`, `Enter`/`Space` ile blok seçimi, `aria-label`) + ekran okuyucular ve mobil kullanıcılar için eşlenik erişilebilir blok seçim listesi.
- [x] 2. **TDD Doğrulama (`Vitest + RTL`):**
  - `StadiumOverviewSvg.test.tsx` (blok tıklama, klavye Enter/Space seçimi, hover/focus önizleme bilgisi, sıfır müsaitlikte blok durumu).

---

### Görev 4.4: Zoom 2 — Blok İçi Koltuk Seçim Motoru (`react-konva` Canvas) & `/matches/[id]/seats` Sayfası
- [ ] 1. **Canvas İzolasyonu & Koltuk Motoru:**
  - `BlockSeatCanvas.tsx` (`react-konva` `<Stage>`, `<Layer>`, `<Circle>`/`<Rect>` + `AVAILABLE`/`SELECTED`/`LOCKED`/`SOLD`/`BLOCKED` renk + ikon/desen ayrımı, zoom in/out/reset ve sürükle-kaydır kontrolleri).
  - `BlockSeatCanvasDynamic.tsx`: `next/dynamic(() => import("./BlockSeatCanvas"), { ssr: false, loading: ... })` sarmalayıcısı (SSR `window`/`HTMLCanvasElement` hatalarını ve ana paket şişmesini önler).
- [ ] 2. **Koltuk Seçim Sayfası (`src/app/matches/[id]/seats/page.tsx` & `MatchSeatsView.tsx`):**
  - Maç detayı (`useEventDetailQuery`), stadyum krokisi (`useVenueSeatMapQuery`), `Zoom 1 ↔ Zoom 2` geçişi, erişilebilir Lejant (`docs/design-system.md` §2.3), sağ tarafta Seçili Koltuk Özeti paneli (`seatCode` `tabular-data`, sunucu fiyatı, Aşama 5.1 `"Koltuğu Kilitle ve Ödemeye Geç"` geçiş yuvası).
  - Fail-secure kontroller: `event.status !== "PUBLISHED"` durumunda seçim kilidi + uyarı bandı; `404 VENUE_SEAT_MAP_NOT_FOUND` durumunda açıklayıcı boş durum ekranı.
- [ ] 3. **TDD Doğrulama (`Vitest + RTL + MSW`):**
  - `MatchSeatsView.test.tsx` (`react-konva` jsdom mock veya katman testi ile Zoom 1 → Zoom 2 geçişi, koltuk seçimi, `LOCKED`/`SOLD` seçilemezlik, `SUSPENDED` kilidi, `404` kroki yok durumu) + canlı tarayıcı QA.

---

### Görev 4.5: Stadyum Editörü (Stadium Builder — Organizatör/Admin) & Aşama 4 Finalizasyonu
- [ ] 1. **Builder Store & Form Şemaları (`src/features/stadium-map/`):**
  - `builderSchemas.ts`: Yeni blok ekleme (`sectionCode`, `stand`, `rowCount`, `seatsPerRow`, `defaultPrice`), `seatCode` `<= 50` karakter kontrolü ve `venue.capacity` aşım uyarısı.
  - `StadiumBuilderView.tsx` & `src/app/organizer/venues/[id]/builder/page.tsx`: `RoleGuard` (`["ORGANIZER", "ADMIN"]`), hazır Süper Lig şablonu yükleme, blok ekleme/düzenleme/silme, canlı SVG önizleme + blok içi sıra/koltuk önizlemesi, `PUT /api/v1/venues/{id}/seat-map` kaydetme (`200 OK`, `403`/`404` hata yönetimi) ve opsiyonel `POST /api/v1/seats/bulk` JSON önizleme/dışa aktarım paneli.
- [ ] 2. **TDD Doğrulama & Aşama 4 Finalizasyonu:**
  - `StadiumBuilderView.test.tsx` (`RoleGuard` yetki sınırı, şablon yükleme, blok üretme, `<= 50` karakter doğrulaması, `PUT .../seat-map` `200`/`403` akışları).
  - `npm run typecheck && npm run lint && npm test && npm run build` 0 hata + canlı Chrome QA + `PROGRESS.md` `4.1 – 4.5` işaretlemesi + `feat/stage-04-stadium-map-builder` → `main` merge.

---

## 3. Katı TDD ve Definition of Done (Aşama 4)
1. 50.000 koltuk asla DOM'a basılmaz; `react-konva` yalnızca seçili tek bloğu (`ssr: false`) çizer.
2. `layoutJson` (v1 + legacy `DataInitializer`) mutlaka Zod ile doğrulanır; sıfır `any` kuralı korunur.
3. `seatCode` üretimi (`{sectionCode}-{rowLabel}-{seatNumber}` / `{sectionCode}-{seatNumber}`) ve `<= 50` karakter sınırı `SeatGenerationServiceImpl` ile %100 uyumlu olmalıdır.
4. `StadiumMapDataSource` üzerinden hem GraphQL (`/graphql`) hem canlı REST fallback (`/api/v1/venues/{id}/seat-map` + `/api/v1/seats`) test edilmelidir.
5. `npm run typecheck && npm run lint && npm test && npm run build` **0 hata, 0 uyarı, 0 başarısız test** ile geçmeli, canlı Chrome QA tamamlanmalı ve `PROGRESS.md` içindeki `4.1 – 4.5` maddeleri `[x]` işaretlenmelidir.
