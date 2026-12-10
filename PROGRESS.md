# ⚽ Süper Lig High-Concurrency Ticket Reservation Frontend — Master Blueprint

Bu proje, `ticket-reservation-ecosystem` (Spring Boot + PostgreSQL + MongoDB + Redis + Kafka + GraphQL) backend ekosistemini tüketen **kurumsal seviye Süper Lig Maç Biletleme ve Stadyum Rezervasyon Frontend Uygulaması**dır.

---

## 1. Proje Paket Yapısı (Feature-Based Architecture / Frontend DDD)

```text
ticket-reservation-frontend/
├── AGENTS.md                         # AI & geliştirici mühendislik kuralları
├── PROGRESS.md                       # Ana yol haritası ve ilerleme takibi
├── .env.example                      # Herkese açık güvenli konfigürasyon şablonu (ASLA secret içermez)
├── docs/
│   ├── api-contract.md               # Backend REST + GraphQL + Error + SeatCode sözleşmesi
│   ├── design-system.md              # Süper Lig görsel tasarım sistemi, token'lar & gerçek stadyum lisansları
│   └── tasks/
│       ├── stage-01-foundation-and-api-core.md
│       ├── stage-01b-design-system-and-visual-identity.md
│       ├── stage-02-auth-and-security.md           (Sırası gelince oluşturulacak)
│       ├── stage-03-matches-and-venues.md          (Sırası gelince oluşturulacak)
│       ├── stage-04-stadium-map-and-builder.md     (Sırası gelince oluşturulacak)
│       ├── stage-05-checkout-and-tickets.md        (Sırası gelince oluşturulacak)
│       ├── stage-06-organizer-and-admin.md         (Sırası gelince oluşturulacak)
│       └── stage-07-e2e-and-production.md          (Sırası gelince oluşturulacak)
├── e2e/                              # Playwright Uçtan Uca (E2E) test senaryoları
└── src/
    ├── app/                          # Next.js App Router sayfa & layout yönlendirmesi (ince katman)
    │   ├── layout.tsx                # Global Providers (QueryClient, Auth, Toast)
    │   ├── page.tsx                  # Ana sayfa (Süper Lig vitrin & haftanın maçları)
    │   ├── (auth)/                   # /login, /register, /forgot-password, /reset-password
    │   ├── matches/                  # /matches, /matches/[id], /matches/[id]/seats
    │   ├── checkout/                 # /checkout/[seatId] (10 dk kilit & ödeme ekranı)
    │   ├── tickets/                  # /tickets, /tickets/[id] (Biletlerim, PDF/QR, İade)
    │   ├── profile/                  # /profile (Profil düzenleme, 2FA şifre değiştirme, logout-all)
    │   ├── organizer/                # /organizer/* (KYC, Stadyum Editörü, Maçlar, Turnike QR)
    │   └── admin/                    # /admin/* (Onay, Raporlar, Payout Freeze, Analitik Dashboard)
    ├── shared/                       # Tüm feature'larca paylaşılan saf altyapı
    │   ├── api/                      # HTTP Client, JWT Refresh Interceptor, GraphQL Client, ApiError parser
    │   ├── components/
    │   │   ├── ui/                   # Atomik UI bileşenleri (Button, Input, Modal, Badge, Spinner, Toast)
    │   │   └── layout/               # Navbar, Footer, RoleGuard, ErrorBoundary
    │   ├── hooks/                    # Genel amaçlı hook'lar (useCountdown, useDebounce)
    │   ├── lib/                      # Saf yardımcı fonksiyonlar (currency, date, uuid, seatCodeParser)
    │   ├── mocks/                    # MSW (Mock Service Worker) Node & Browser handler'ları
    │   └── types/                    # ControllerResponse<T>, PageResponse<T>, ApiError<T>, Enum'lar
    └── features/                     # Domain odaklı izole modüller (Backend Bounded Context karşılığı)
        ├── auth/                     # api, components, hooks, schemas, store, types, __tests__
        ├── matches/                  # Süper Lig fikstür, filtreleme, detay, şikayet (EventReport)
        ├── venues/                   # Stadyum listesi, detay ve CRUD
        ├── stadium-map/              # 2 kademeli SVG Stadyum + react-konva Blok + Stadium Builder
        ├── checkout/                 # Seat Lock (Hold), 10 dk sayaç, Idempotent satın alma
        ├── tickets/                  # Bilet listesi, PDF/QR indirme, asenkron iade takibi
        ├── organizer/                # Sub-Merchant KYC, maç/koltuk üretimi, turnike QR doğrulama
        └── admin/                    # Kullanıcı/etkinlik onayı, payout-freeze, platform analitiği
```

---

## 2. Veri Akışı, State ve Test Mimarisi

### A. State Ayrımı (Altın Kural)
* **Server State → TanStack Query (`@tanstack/react-query`):** Maçlar, stadyumlar, koltuk durumları, biletler, kullanıcı profili, analitikler. Önbellekleme (`staleTime`), arka plan yenileme (`refetch`), hata/yüklenme durumları ve mutasyon sonrası cache invalidation burada yönetilir.
* **Client / UI State → Local `useState` & Minimal `Zustand`:** Yalnızca uzak bileşenlerce paylaşılan istemci durumları (aktif auth session bellek durumu, stadyum haritasında seçili blok/zoom, sepet/aktif hold oturumu) Zustand'da tutulur; API yanıtları asla manuel olarak Zustand'a kopyalanmaz.
* **Form State → `react-hook-form` + `Zod`:** Tüm formlar ve MongoDB'den gelen `layoutJson` verisi runtime'da Zod şemasıyla doğrulanır.

### B. Stadyum Haritası 2 Kademeli (Drill-Down) Stratejisi
50.000 koltuğun tamamı aynı anda tarayıcı DOM'una basılmaz:
1. **Zoom 1 — Stadyum / Tribün / Blok Görünümü (SVG):** ~40-80 blok poligonundan oluşan hafif interaktif SVG harita.
2. **Zoom 2 — Blok İçi Koltuk Izgarası (`react-konva` Canvas, `ssr: false`):** Yalnızca tıklanan bloğun (~500-1.500) koltuğu GraphQL (`venueSeatMap(venueId, block)` + `eventSeats(eventId, block)`) üzerinden çekilir ve **`seatCode`** (`{sectionCode}-{rowLabel}-{seatNo}`, örn. `KUZEY-101-A-14`) üzerinden canlı `SeatStatus` ile eşleştirilerek 60 FPS akıcılıkla çizilir.

### C. Test Piramidi (Java/Spring Boot Karşılıklarıyla)
| Katman | Araç | Backend Karşılığı | Ne Test Edilir? |
| :--- | :--- | :--- | :--- |
| **Unit Test** | **Vitest** | JUnit 5 + Mockito | Saf utility'ler (`seatCodeParser`, geri sayım, para formatı), Zod şemaları, `ApiError` eşleyici |
| **Component & Integration** | **Vitest + React Testing Library + MSW** | `@WebMvcTest` + WireMock | Kullanıcı etkileşimleri, form hataları, 401 single-flight refresh, `Idempotency-Key` gönderimi, stadyum blok seçimi |
| **End-to-End (E2E)** | **Playwright** | Testcontainers Full Flow | Gerçek Chrome üzerinde baştan sona: Login → Maç Seç → Blok/Koltuk Kilitle → Öde → PDF İndir |

---

## 3. 🎒 CEBİMİZE KOYDUKLARIMIZ (Taviz Verilmeyecek Frontend Kuralları)

- [ ] **Strict TypeScript (`any` Yasağı) & Zod Doğrulama:** Backend sözleşmesindeki tüm DTO'lar `docs/api-contract.md` ile birebir tiplenecek; form ve harici JSON girdileri Zod ile doğrulanacak.
- [ ] **TDD & Sıfır Hata Kuralı:** Her yeni utility, API istemcisi, hook ve etkileşimli bileşen için Vitest/RTL/MSW testi yazılmadan ve `npm run typecheck && npm run lint && npm test` 0 hata ile geçmeden alt görev kapatılmayacak.
- [ ] **Server State vs. Client State İzolasyonu:** Backend verisi TanStack Query ile yönetilecek; UI bileşenleri içinde çıplak `fetch`/`axios` çağrısı yapılmayacak.
- [ ] **Fail-Secure Single-Flight Token Refresh:** Aynı anda patlayan birden fazla `401` isteği tek bir `/api/v1/auth/refresh` çağrısında kuyruklanacak; refresh başarısızsa oturum anında temizlenip `/login`'e yönlendirilecek.
- [ ] **Finansal Güvenlik & Çift Tıklama Koruması:** `POST /api/v1/tickets` ve `POST /api/v1/tickets/{id}/refund` çağrıları mutlaka benzersiz UUID v4 `Idempotency-Key` başlığıyla gönderilecek; işlem sürerken buton kilitlenecek; fiyat hesaplaması asla istemci tarafında otorite kabul edilmeyecek.
- [ ] **Zero Client-Side Secret:** Frontend kodunda ve `.env.example` / `.env.local` dosyalarında asla gizli anahtar/parola tutulmayacak.
- [ ] **2 Kademeli Stadyum Performansı & `seatCode` Tutarlılığı:** 50.000 koltuk tek seferde DOM'a basılmayacak; Stadium Builder çıktısı hem MongoDB `layoutJson` hem de `POST /api/v1/seats/bulk` (`sectionCode-rowLabel-seatNo`) formatıyla %100 uyumlu olacak.
- [ ] **Erişilebilirlik (a11y) & Açık Hata Geri Bildirimi:** Koltuk durumları yalnızca renkle değil ikon/etiketle de ayrıştırılacak; `409 Conflict`, `429 Too Many Requests` ve `503 Service Unavailable` yanıtları kullanıcıya anlaşılır Türkçe mesajlarla gösterilecek.
- [ ] **Tek Kaynak Tasarım Sistemi & Gerçek Stadyum Görselleri (Sıfır AI Slop):** Tüm renk token'ları, tipografi (`tabular-nums`), ikon seti (`lucide-react`) ve bileşen kuralları `docs/design-system.md` üzerinden yönetilecek; stadyumlar için asla AI-generated görsel kullanılmayacak, yalnızca gerçek ve açık lisanslı stadyum fotoğrafları (`public/images/stadiums/`) kullanılacak.

---

## 4. Mantıklı Uygulama Yol Haritası (Basitten Zora)

### 🎯 AŞAMA 1: Temel Altyapı, Mimari İskelet, API Çekirdeği & Test Kurulumu
* [x] **1.1 Next.js Proje Kurulumu & Lint/TypeScript Sertleştirme:** Next.js (App Router, TypeScript, Tailwind CSS), `strict: true`, ESLint, `.gitignore`, `.env.example` ve `typecheck` script'lerinin kurulması.
* [x] **1.2 Feature-Based Klasör İskeleti & Temel UI Bileşenleri:** `src/shared` ve `src/features` dizin yapısının açılması; erişilebilir atomik UI bileşenleri (`Button`, `Input`, `Badge`, `Card`, `Modal`, `Spinner`, `Alert`) ve testleri.
* [x] **1.3 Test Altyapısı (Vitest + React Testing Library + MSW):** `vitest.config.ts`, `jsdom` ortamı, `src/shared/mocks/` (MSW server & temel handler'lar) ve ilk duman (smoke) testinin yeşile geçirilmesi.
* [x] **1.4 Backend Sözleşme Tipleri & Merkezi Hata Eşleyici (`ApiError`):** `ControllerResponse<T>`, `PageResponse<T>`, `ApiError<T>`, tüm backend enum'ları ve `errorCode` → Türkçe kullanıcı mesajı eşleyici + birim testleri.
* [x] **1.5 HTTP İstemcisi, Single-Flight JWT Refresh & `Idempotency-Key` Altyapısı:** Merkezi `apiClient` (`ControllerResponse` unwrap, `Authorization: Bearer` enjeksiyonu, eşzamanlı 401'leri tek refresh çağrısında birleştirme, fail-secure logout, `Idempotency-Key` üretici) ve kapsamlı MSW testleri.
* [x] **1.6 Global Providers & Uygulama Kabuğu (App Shell):** `QueryClientProvider` (TanStack Query), `AuthProvider`, `ToastProvider`, responsive `Navbar` / `Footer` ve `ErrorBoundary` kurulumu + render testleri.

### 🎯 AŞAMA 1B: Süper Lig Görsel Tasarım Sistemi & UI Rafinasyonu
* [x] **1B.1 Tasarım Sözleşmesi (`docs/design-system.md`), Semantic Token'lar & Tipografi:** Sıfır AI-slop kuralları, Tailwind v4 `@theme` semantic renk token'ları (`globals.css` — stadyum koltuk durumları dahil) ve `Plus Jakarta Sans` + `JetBrains Mono` (`tabular-nums`) font eşleşmesi.
* [x] **1B.2 İkon & Atomik UI Yükseltmesi (`lucide-react` + `cva` + `tailwind-merge`):** `cn()` yardımcısının `clsx` + `tailwind-merge` ile güçlendirilmesi; atomik UI (`Button`, `Input`, `Badge`, `Card`, `Alert`, `Modal`, `ToastProvider`) ve `Navbar`/`Footer` bileşenlerinin tasarım sistemine ve SVG ikonlara yükseltilmesi + testlerin doğrulanması.
* [x] **1B.3 Gerçek Stadyum Görselleri & Maç Günü Ana Sayfa Kabuğu:** Açık lisanslı (Wikimedia Commons CC) gerçek Süper Lig stadyum fotoğraflarının `public/images/stadiums/` altına alınması + lisans kaydı, sıfır-slop maç günü vitrin ana sayfası ve canlı tarayıcı (`localhost:3000`) görsel doğrulaması.

### 🎯 AŞAMA 2: Kimlik Doğrulama, RBAC & 2FA Hesap Güvenliği
* [x] **2.1 Auth Store & Oturum Yönetimi:** Bellek/session yönetimi, `/api/v1/auth/me` oturum hidrasyonu, rol yardımcıları (`USER`, `ORGANIZER`, `ADMIN`) ve `RoleGuard` bileşeni + testleri.
* [ ] **2.2 Giriş (Login) & Kayıt (Register) Sayfaları:** `react-hook-form` + Zod doğrulama, Taraftar (`USER`) / Kulüp Organizatörü (`ORGANIZER`) kayıt seçimi, backend `401`/`409`/`429` hata eşlemeleri ve RTL + MSW testleri.
* [ ] **2.3 Tek Cihaz & Global Çıkış (`logout` & `logout-all`):** Mevcut cihazdan güvenli çıkış (`POST /api/v1/auth/logout` — `refreshToken` gövdesiyle) ve tüm cihazları sonlandırma (`POST /api/v1/auth/logout-all`) + testleri.
* [ ] **2.4 2FA OTP Korumalı Şifre Değiştirme & Sıfırlama (Backend 6.10 Sözleşmesi):** `/forgot-password`, `/reset-password` ve `/profile` şifre değiştirme akışları; 6 haneli OTP girişi, 60 sn yeniden gönderim sayacı, user-enumeration uyumlu mesajlar ve testleri.
* [ ] **2.5 Profil Yönetimi (`PUT /api/v1/users/{id}`):** İsim/telefon güncelleme, hesap askı (`isSuspended`) ve onay (`isVerified`) rozetlerinin gösterimi + testleri.

### 🎯 AŞAMA 3: Süper Lig Maç Keşfi, Stadyumlar & Topluluk Güvenliği
* [ ] **3.1 Ana Sayfa (Süper Lig Vitrin) & Haftanın Maçları:** Hero alanı, yaklaşan derbi/haftanın maçları kartları, `eventDetails.extraAttributes` (`homeTeam`, `awayTeam`, `matchWeek`, `league`) ayrıştırıcısı ve testleri.
* [ ] **3.2 Dinamik Maç Filtreleme & Sayfalama (`GET /api/v1/events`):** Takım/maç adı, stadyum, tarih aralığı, onaylı etkinlik filtresi, URL query-string senkronizasyonu (`?name=...&page=0`) ve `PageResponse` sayfalama bileşeni + testleri.
* [ ] **3.3 Maç Detay & Stadyum Bilgi Sayfası (`/matches/[id]`):** Maç takvimi, stadyum adresi/kapasitesi, kalan müsait koltuk sayısı (`GET /api/v1/seats/available-count`), kapı açılış saati ve kurallar (`guidelines`) gösterimi + testleri.
* [ ] **3.4 Topluluk Şikayet / Fraud Bildirimi (`POST /api/v1/events/{id}/reports`):** Doğrulanmış biletli kullanıcılar için şikayet modal'ı (`FAKE_EVENT`, `VENUE_MISMATCH`, `ORGANIZER_FRAUD`, `INAPPROPRIATE_CONTENT`), mükerrer şikayet (`409`) ve `SUSPENDED` uyarı bandı + testleri.

### 🎯 AŞAMA 4: İnteraktif Stadyum Haritası, GraphQL & Stadium Builder
* [ ] **4.1 Stadyum Şeması (Zod), `seatCode` Parser & Geometri Motoru:** MongoDB `layoutJson` için katı Zod şeması (`sections -> blocks -> rows -> seats`), `{sectionCode}-{rowLabel}-{seatNo}` üretim/ayrıştırma yardımcıları ve `POST /api/v1/seats/bulk` dönüştürücüsü + birim testleri.
* [ ] **4.2 GraphQL İstemcisi & Blok Bazlı Sorgu Hook'ları (Backend 6.9 Sözleşmesi):** `/graphql` istemcisi, `venueSeatMap(venueId, block)` ve sayfalanmış `eventSeats(eventId, block, status, page, size)` sorguları, GraphQL error extension (`FORBIDDEN`/`NOT_FOUND`) yönetimi + MSW GraphQL testleri.
* [ ] **4.3 Zoom 1 — İnteraktif Stadyum & Tribün Haritası (SVG):** Kuzey/Güney/Doğu/Batı tribünleri ve blok poligonlarının çizimi, blok hover önizlemesi (fiyat aralığı & müsaitlik), klavye erişilebilirliği + testleri.
* [ ] **4.4 Zoom 2 — Blok İçi Koltuk Seçim Motoru (`react-konva` Canvas):** `dynamic(..., { ssr: false })` izolasyonu, zoom/pan, 500-1.500 koltuğun `AVAILABLE`/`LOCKED`/`SOLD`/`BLOCKED` durumlarıyla (renk + desen/ikon) çizimi, periyodik tazeleme ve seçim özeti paneli + testleri.
* [ ] **4.5 Stadyum Editörü (Stadium Builder — Organizatör/Admin):** Tribün/blok oluşturma, poligon çizme veya hazır Süper Lig stadyum şablonu yükleme, sıra×koltuk otomatik üretici, canlı önizleme ve `PUT /api/v1/venues/{id}/seat-map` kaydı + testleri.

### 🎯 AŞAMA 5: 10 Dakika Kilit (Hold), Idempotent Ödeme & Biletlerim
* [ ] **5.1 Koltuk Kilitleme (`POST /api/v1/seats/{id}/lock`) & 10 Dakika Geri Sayım:** Koltuk kilitleme, `lockExpiresAt` tabanlı senkron geri sayım sayacı (`useCountdown`), `409 Conflict` (başkası kaptı) yönetimi ve vazgeçildiğinde `POST /api/v1/seats/{id}/unlock` + testleri.
* [ ] **5.2 Ödeme Ekranı & Idempotent Satın Alma (`POST /api/v1/tickets`):** Sipariş özeti (sunucu fiyatı), kart tokenize/test kartı akışı (`cardToken`), tekil UUID v4 `Idempotency-Key` başlığı, çift tık kilidi ve `409`/`429`/`503` fail-secure hata ekranları + testleri.
* [ ] **5.3 Biletlerim Listesi & Detay (`/tickets` & `/tickets/[id]`):** `GET /api/v1/tickets` dinamik statü filtreleme (`COMPLETED`, `USED`, `REFUND_PENDING`, `REFUNDED`), görsel bilet kartı ve QR kod önizlemesi + testleri.
* [ ] **5.4 PDF Bilet İndirme (`GET /api/v1/tickets/{id}/pdf`):** Ham `application/pdf` binary blob indirme (`GlobalResponseHandler` dışı akış), `TIER_2` Rate Limit (`429`) uyarısı ve `PENDING`/`CANCELLED` biletlerde buton koruması + testleri.
* [ ] **5.5 Asenkron İade Akışı (`POST /api/v1/tickets/{id}/refund`):** `202 Accepted` + `Idempotency-Key` ile iade başlatma, `REFUND_PENDING` bekleme göstergesi, kısa aralıklı durum sorgulama (`REFUNDED`/`REFUND_FAILED`) ve uygunluk kuralları (`PUBLISHED`/`CANCELLED`/`SUSPENDED`) + testleri.

### 🎯 AŞAMA 6: Kulüp (Organizatör) & Admin Yönetim Panelleri
* [ ] **6.1 Kulüp KYC Onboarding (`POST /api/v1/users/sub-merchant`):** Şahıs / Şahıs Şirketi / Sermaye Şirketi seçimi, TR IBAN (Mod-97) & TCKN/VKN çapraz Zod validasyonu, maskeli KVKK özetinin (`identityMasked`, `ibanMasked`) gösterimi ve `isPayoutFrozen` uyarı bandı + testleri.
* [ ] **6.2 Maç Oluşturma, Durum Yönetimi & Toplu Koltuk Üretimi:** Stadyum seçimi, Süper Lig maç meta verisi formu, `409 Conflict` mekan çakışması uyarısı, Stadium Builder krokisinden tek tıkla `POST /api/v1/seats/bulk` üretimi ve `DRAFT → PUBLISHED → CANCELLED` geçişleri + testleri.
* [ ] **6.3 Stadyum Turnike QR Doğrulama Ekranı (`POST /api/v1/tickets/validate-qr`):** Kamera/manuel QR hash okutma, anlık büyük Yeşil (Giriş Onaylandı `USED`) / Kırmızı (`TICKET_ALREADY_USED` / `EVENT_NOT_ACTIVE_FOR_ENTRY`) kapı geri bildirimi + testleri.
* [ ] **6.4 Admin Yönetim Paneli & Platform Analitiği:** Kullanıcı/etkinlik onaylama (`PATCH .../verify`), hesap askıya alma, fraud rapor inceleme, `PATCH /api/v1/users/{id}/payout-freeze` yönetimi ve Backend 7.4 analitik grafikleri (`/analytics/dashboard`, `/analytics/organizer`, `/events/{id}/analytics`) + testleri.

### 🎯 AŞAMA 7: Playwright E2E, Performans, Erişilebilirlik & Üretim Hazırlığı
* [ ] **7.1 Playwright E2E Test Paketi:** Gerçek tarayıcıda 4 kritik yolculuk (Kayıt/Giriş, Stadyum Blok/Koltuk Kilitleme + Satın Alma, PDF İndirme & İade, Organizatör Maç & Turnike QR) doğrulaması.
* [ ] **7.2 Performans, Bundle & Erişilebilirlik Denetimi:** Lighthouse / Core Web Vitals, `react-konva` lazy loading kontrolü, klavye navigasyonu ve kontrast kontrolleri.
* [ ] **7.3 Multi-Stage `Dockerfile` & GitHub Actions CI:** Next.js `standalone` üretim build'i ve otomatik `typecheck + lint + test + build` CI hattı.
