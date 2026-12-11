# Aşama 3: Süper Lig Maç Keşfi, Stadyumlar & Topluluk Güvenliği (Matches & Venues)

## 1. Amaç ve Kapsam
Aşama 1B'de **Matchday Editorial** tasarım sistemiyle kurulan statik vitrin bileşenleri (`MatchdayHero`, `FixtureRowList`, `StadiumShowcaseGrid`, `stadiumCatalog`) ile Aşama 2'de tamamlanan kimlik doğrulama/oturum altyapısı üzerine; Spring Boot backend'in canlı `GET /api/v1/events`, `GET /api/v1/venues`, `GET /api/v1/seats/available-count` ve `POST /api/v1/events/{id}/reports` uç noktaları inşa edilir.

Bu aşamanın sonunda taraftarlar ana sayfada canlı Süper Lig maçlarını görür, `/matches` üzerinden URL ile senkronize dinamik filtreleme ve sayfalama yapar, `/venues` üzerinden stadyum kataloğunu inceler, `/matches/[id]` sayfasında maç/stadyum detayları ile canlı koltuk müsaitliğini kontrol eder ve biletli kullanıcılar topluluk güvenliği için fraud/şikayet bildirimi gönderebilir.

### Taviz Verilmeyecek Mimari & Güvenlik İlkeleri
1. **Server State vs. Client/URL State Ayrımı:**
   - Maç listesi (`["events", filters]`), maç detayı (`["events", "detail", id]`), stadyum listesi/detayı (`["venues", ...]`) ve kalan müsait koltuk sayısı (`["seats", "available-count", eventId]`) **TanStack Query** tarafından yönetilir; UI bileşenleri içinde çıplak `fetch`/`axios` çağrısı yapılmaz ve API verisi manuel olarak Zustand/`useState` içine kopyalanmaz.
   - `/matches` ve `/venues` üzerindeki aktif filtreler ve sayfa numarası yalnızca **URL Query String (`searchParams`)** üzerinden Tek Gerçek Kaynak (SSOT) olarak yönetilir; böylece `F5` yenilemesinde veya link paylaşımında arama durumu korunur.
2. **Harici Meta Veri (`extraAttributes`) İçin Katı Zod Ayrıştırması (`any` Yasağı):**
   - Backend'den gelen `eventDetails.extraAttributes` alanı `Record<string, unknown>` tipindedir (`docs/api-contract.md`). Tüketilmeden önce `superLigMatchAttributesSchema` (Zod) ile doğrulanır; eksik veya kısmi meta veri gelirse uygulama çökmez, `EventResponseDto.name` (`"Ev Sahibi - Deplasman"`) üzerinden güvenli fallback ayrıştırıcı devreye girer.
3. **Sayfalama Uyumluluğu (`normalizePageResponse`):**
   - Spring Data `Page<T>` yanıtları Jackson serileştirmesine göre `first`/`isFirst` ve `last`/`isLast` dönebildiği için tüm listeleme ekranları mutlaka `src/shared/types/api.ts` içindeki `normalizePageResponse()` yardımcısını kullanır.
4. **Fail-Secure Etkinlik Durumu Yönetimi (`EventStatus`):**
   - Yalnızca `status === "PUBLISHED"` olan maçlarda tribün/koltuk seçimi aksiyonu aktiftir.
   - `SUSPENDED` (topluluk şikayetiyle otomatik veya yönetici tarafından askıya alınmış), `CANCELLED`, `COMPLETED` veya `DRAFT` maçlarda bilet/koltuk seçimi aksiyonu kilitlenir ve sayfa tepesinde açık Türkçe `Alert` bandı gösterilir.
5. **Topluluk Şikayet Güvenliği (`POST /api/v1/events/{id}/reports`):**
   - Yalnızca oturum açmış `USER` veya `ADMIN` kullanıcılar şikayet formu gönderebilir; anonim kullanıcılar `/login?next=/matches/[id]` üzerinden girişe yönlendirilir.
   - Backend'den dönen `403 Forbidden` (doğrulanmış bilet bulunmaması), `409 Conflict` (aynı etkinlik için mükerrer şikayet), `429 Too Many Requests` ve `503 Service Unavailable` yanıtları `ApiClientError` üzerinden anlaşılır Türkçe geri bildirimlerle sunulur; `isPending` sırasında çift tıklama engellenir.
6. **Tasarım Sistemi & Gerçek Stadyum Görselleri (`docs/design-system.md`):**
   - Yalnızca semantik Tailwind v4 token'ları, `lucide-react` ikonları (`strokeWidth={1.75}`), sayısal alanlarda `tabular-data` ve `findStadiumVisual()` üzerinden Wikimedia Commons CC lisanslı gerçek stadyum fotoğrafları kullanılır.

---

## 2. Alt Görevler (Sub-tasks)

### Görev 3.1: Branch Kurulumu, Events/Venues API Katmanı, `extraAttributes` Zod Ayrıştırıcısı & Canlı Ana Sayfa Vitrini (`/`)
- [x] 1. **Branch & Bounded Context İskeleti (WSL 2 Terminal):**
  - Temiz `main` dalı üzerinden `feat/stage-03-matches-venues` dalının açılması.
  - Feature sınırlarının (`src/features/matches/` ve `src/features/venues/`) yalnızca kendi `index.ts` public API'leri üzerinden dışa açılması.
- [x] 2. **`extraAttributes` Zod Şeması, Mapper & DTO Tipleri:**
  - `src/features/matches/types/matchTypes.ts`: `EventFilterParams`, `AvailableSeatCountResponse` (sayı veya DTO uyumu), `CreateEventReportRequestDto`, `EventReportResponseDto`.
  - `src/features/matches/schemas/matchSchemas.ts`: `superLigMatchAttributesSchema`, `eventMetadataSchema` ve güvenli `parseMatchAttributes(event)` yardımcısı (eksik meta veride `"Ev - Deplasman"` başlık ayrıştırma fallback'i dahil).
  - `src/features/matches/lib/matchMapper.ts`: `EventResponseDto` + opsiyonel `availableSeats` & `VenueResponseDto` verisini mevcut `ShowcaseMatchItem` görünüm modeline dönüştüren `mapEventToShowcaseMatch()`, Türkçe tarih/saat formatlayıcıları ve doluluk/derbi türeticileri.
- [x] 3. **API İstemcileri & TanStack Query Hook'ları:**
  - `src/features/matches/api/matchesApi.ts`: `getEvents(params, signal)`, `getEventById(eventId, signal)`, `getAvailableSeatCount(eventId, signal)`, `createEventReport(eventId, payload)` — tümü `httpClient` üzerinden (`skipAuth: true` yalnızca public okuma uçlarında).
  - `src/features/venues/api/venuesApi.ts`: `getVenues(params, signal)`, `getVenueById(venueId, signal)`.
  - `src/features/matches/hooks/useMatchesQueries.ts`: `useEventsQuery`, `useEventDetailQuery`, `useAvailableSeatCountQuery`.
  - `src/features/venues/hooks/useVenuesQueries.ts`: `useVenuesQuery`, `useVenueDetailQuery`.
- [x] 4. **Canlı Ana Sayfa Vitrini (`HomeShowcaseView`):**
  - `src/app/page.tsx` içinde statik `SHOWCASE_MATCHES` yerine canlı `GET /api/v1/events` (yaklaşan onaylı/yayındaki maçlar) ve `GET /api/v1/venues` verisini bağlayan istemci vitrin orkestratörü; mevcut `MatchdayHero`, `FixtureRowList` ve `StadiumShowcaseGrid` görsel kalitesini koruyarak yüklenme durumu, boş fikstür durumu ve `503`/ağ hatasında "Tekrar Dene" aksiyonu sunma.
- [x] 5. **TDD Doğrulama (`Vitest + RTL + MSW`):**
  - `matchSchemas.test.ts`, `matchMapper.test.ts`, `matchesApi.test.ts`, `HomeShowcaseView.test.tsx`.

---

### Görev 3.2: Dinamik Maç Filtreleme, URL Senkronizasyonu & Sayfalama (`/matches`)
- [x] 1. **Paylaşılan Altyapı Bileşen & Hook'ları (`src/shared/`):**
  - `src/shared/hooks/useDebounce.ts` + `src/shared/hooks/__tests__/useDebounce.test.ts` (arama girdilerinde gereksiz API trafiğini önleme).
  - `src/shared/components/ui/Pagination.tsx` + `Pagination.test.tsx`: `NormalizedPageResponse` uyumlu, `<nav aria-label="Sayfalama">`, `aria-current="page"`, `tabular-data` sayfa numaraları ve önceki/sonraki erişilebilir kontroller.
- [x] 2. **Maç Kataloğu Sayfası (`src/app/matches/page.tsx` & `MatchesCatalogView`):**
  - Filtre çubuğu: takım/maç adı arama girişi (`name`, debounced), stadyum seçimi (`venueName` — `useVenuesQuery` seçeneklerinden), tarih aralığı (`startDateFrom`, `startDateTo`), `"Yalnızca Onaylı Maçlar"` (`isVerified`) ve sıralama (`sort=date,asc` / `date,desc`).
  - URL Query-String Senkronizasyonu: `?name=...&venueName=...&startDateFrom=...&startDateTo=...&isVerified=true&page=0` parametrelerinin `useSearchParams` + `router.replace` ile iki yönlü senkronize edilmesi (`F5` kalıcılığı, filtre değişiminde `page=0` sıfırlaması ve `"Filtreleri Temizle"` butonu).
  - Sonuç listesi: `FixtureRowList` veya eşlenik erişilebilir fikstür satırları, toplam sonuç sayısı (`totalElements`), boş sonuç ekranı ve hata/yeniden dene durumu.
- [x] 3. **TDD Doğrulama (`Vitest + RTL + MSW`):**
  - `useDebounce.test.ts`, `Pagination.test.tsx`, `MatchesCatalogView.test.tsx` (URL parametrelerinden ilk yükleme, debounced arama, stadyum/tarih/onay filtresi, sayfa değişimi, boş sonuç ve `503` hata senaryoları).

---

### Görev 3.3: Maç Detay (`/matches/[id]`) & Stadyum Rehberi (`/venues`) Sayfaları
- [x] 1. **Maç Detay Sayfası (`src/app/matches/[id]/page.tsx` & `MatchDetailView`):**
  - Gerçek stadyum görselli editorial üst başlık (`findStadiumVisual`), kulüp renk şeritleri, hafta/sezon/lig bilgisi, `EventStatus` ve `isVerified` rozetleri.
  - Maç takvimi & kapı bilgisi: başlangıç/bitiş saati (`tabular-data`), `doorsOpenTime`, stadyum adı, adresi ve kapasitesi (`useVenueDetailQuery`).
  - Canlı müsait koltuk sayacı (`useAvailableSeatCountQuery` — `GET /api/v1/seats/available-count?eventId=...`) + doluluk çubuğu.
  - `eventDetails.ageRestriction` ve `eventDetails.guidelines` stadyum giriş kuralları listesi.
  - Aksiyon alanı: `PUBLISHED` maçlar için `/matches/[id]/seats` ("Tribünden Koltuk Seç") CTA bağlantısı; `CANCELLED`/`COMPLETED`/`DRAFT`/`SUSPENDED` durumlarında kilitli buton + açık durum açıklaması; `404 Not Found` durumunda "Maç Bulunamadı" geri dönüş ekranı.
- [x] 2. **Stadyum Rehberi Sayfası (`src/app/venues/page.tsx` & `VenuesCatalogView`):**
  - Navbar'daki `/venues` bağlantısını karşılayan canlı stadyum dizini (`GET /api/v1/venues`).
  - Şehir ve stadyum adı filtresi (URL senkronize), sayfalama (`Pagination`), Wikimedia Commons gerçek stadyum fotoğrafları (`findStadiumVisual`), kapasite (`tabular-data`) / adres bilgileri ve `"Bu Stadyumdaki Maçlar"` (`/matches?venueName=...`) yönlendirmesi.
- [x] 3. **TDD Doğrulama (`Vitest + RTL + MSW`):**
  - `MatchDetailView.test.tsx` (`PUBLISHED`, `SUSPENDED`, `CANCELLED`, `404`, kurallar ve canlı koltuk sayacı) ve `VenuesCatalogView.test.tsx`.

---

### Görev 3.4: Topluluk Şikayet / Fraud Bildirimi (`POST /api/v1/events/{id}/reports`) & `SUSPENDED` Uyarı Bandı
- [ ] 1. **Şikayet Şeması & Mutasyon Hook'u:**
  - `src/features/matches/schemas/matchSchemas.ts` içine `eventReportSchema`: `reason` (`FAKE_EVENT` | `VENUE_MISMATCH` | `ORGANIZER_FRAUD` | `INAPPROPRIATE_CONTENT`) + `description` (zorunlu, trim, min 10 / max 1000 karakter).
  - `useCreateEventReportMutation`: `POST /api/v1/events/{id}/reports` çağrısı, başarıda `Toast` bildirimi ve `["events", "detail", id]` önbelleğinin invalidation'ı (5 doğrulanmış şikayette backend etkinliği otomatik `SUSPENDED` durumuna çekebilir).
- [ ] 2. **`EventReportModal` & `SUSPENDED` Uyarı Bandı Entegrasyonu:**
  - `src/features/matches/components/EventReportModal.tsx`: `/matches/[id]` detayında `"Etkinliği Bildir"` aksiyonu. Oturum açmamış ziyaretçide `/login?next=/matches/[id]` yönlendirmesi; `USER`/`ADMIN` oturumunda `Modal` içinde `ReportReason` Türkçe etiket seçimi + açıklama formu + `isPending` çift tık kilidi.
  - Hata eşlemeleri: `409 Conflict` (mükerrer şikayet), `403 Forbidden` (bu etkinlik için doğrulanmış biletiniz bulunmuyor), `429 Too Many Requests` ve alan bazlı `400` hatalarının açık `Alert` / input hatası olarak gösterimi.
  - `MatchDetailView` tepesinde `event.status === "SUSPENDED"` iken kapatılamayan kırmızı `Alert variant="error"` uyarı bandı + koltuk seçim aksiyonunun kilitlenmesi.
- [ ] 3. **TDD Doğrulama & Aşama 3 Finalizasyonu:**
  - `EventReportModal.test.tsx` (anonim yönlendirme, başarılı bildirim, `403`, `409`, `429`, Zod doğrulama, `SUSPENDED` uyarı bandı).
  - `npm run typecheck && npm run lint && npm test && npm run build` 0 hata + canlı Chrome doğrulaması + `PROGRESS.md` `3.1 – 3.4` işaretlemesi + `feat/stage-03-matches-venues` → `main` merge.

---

## 3. Katı TDD ve Definition of Done (Aşama 3)
1. Tüm API DTO'ları `docs/api-contract.md` ile birebir uyumlu olmalı, sıfır `any` kullanılmalıdır.
2. `eventDetails.extraAttributes` ve tüm filtre/şikayet formları `Zod` ile doğrulanmalı; eksik meta veride uygulama çökmeden güvenli fallback üretmelidir.
3. Sayfalı yanıtların tamamı `normalizePageResponse` üzerinden işlenmeli; `/matches` filtre ve sayfa durumu URL query-string ile senkronize olmalıdır.
4. `SUSPENDED`, `CANCELLED`, `COMPLETED` ve `DRAFT` etkinliklerde bilet/koltuk seçimi aksiyonu kilitli kalmalıdır.
5. `npm run typecheck && npm run lint && npm test && npm run build` **0 hata, 0 uyarı, 0 başarısız test** ile geçmeli, canlı Chrome doğrulaması tamamlanmalı ve `PROGRESS.md` içindeki `3.1 – 3.4` maddeleri `[x]` işaretlenmelidir.
