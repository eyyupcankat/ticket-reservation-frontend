# Aşama 1: Temel Altyapı, Mimari İskelet, API Çekirdeği & Test Kurulumu (Foundation, API Core & TDD Setup)

## 1. Amaç ve Kapsam
Bu aşama, frontend ekosisteminin **Spring Boot'taki Aşama 1 + Aşama 2.1 (Ortak Altyapı, Hata/Yanıt Zarfları, Test Kurulumu)** karşılığıdır. Hiçbir iş ekranı yazılmadan önce sağlam, tip-güvenli, test edilebilir ve fail-secure bir temel kurulur:

1. **Next.js (App Router) + Strict TypeScript + Tailwind CSS (1.1):** Proje WSL 2 CLI ile kurulur, `strict: true` ile `any` kaçakları derleme zamanında engellenir, `.env.example` ve `.gitignore` hazırlanır.
2. **Feature-Based Klasör İskeleti & Erişilebilir Atomik UI (1.2):** `src/shared/` ve `src/features/` ayrımı netleştirilir; tüm ekranlarda tekrar kullanılacak temel UI bileşenleri (`Button`, `Input`, `Badge`, `Card`, `Modal`, `Spinner`, `Alert`) erişilebilirlik (a11y) kurallarıyla kodlanıp test edilir.
3. **Vitest + React Testing Library + MSW Test Altyapısı (1.3):** Java'daki JUnit 5 + `@WebMvcTest` + WireMock üçlüsünün birebir frontend karşılığı kurulur; böylece backend çalışmıyorken bile ağ katmanı MSW ile gerçekçi biçimde test edilir.
4. **Backend Sözleşme Tipleri & Merkezi Hata Eşleyici (1.4):** `docs/api-contract.md` içindeki `ControllerResponse<T>`, `PageResponse<T>`, `ApiError<T>` ve tüm domain enum'ları TypeScript tiplerine dönüştürülür; backend `errorCode` değerlerini anlaşılır Türkçe mesajlara çeviren saf eşleyici yazılır.
5. **Merkezi HTTP İstemcisi, Single-Flight JWT Refresh & `Idempotency-Key` (1.5):** Tüm REST çağrılarının geçeceği tek kapı (`httpClient`) inşa edilir; paralel `401` isteklerinde yarış koşulunu önleyen **Single-Flight Refresh Queue**, binary PDF (`Blob`) desteği ve finansal uçlar için UUID v4 `Idempotency-Key` desteği MSW testleriyle doğrulanır.
6. **Global Providers & Uygulama Kabuğu (1.6):** TanStack Query (`QueryClientProvider`), Toast bildirim sistemi, `ErrorBoundary` ve Süper Lig temalı responsive `Navbar` / `Footer` iskeleti kurulur.

---

## 2. Alt Görevler (Sub-tasks)

### Görev 1.1: Next.js Proje Kurulumu, Strict TypeScript & Ortam Şablonu
- [x] 1. **WSL 2 Terminal ile Proje Başlatma & Git Kurulumu:**
  - `/home/eyyup/ticket-reservation-frontend` içinde Git reposunun başlatılması (`git init`, `main` dalı) ve `feat/stage-01-foundation` dalının açılması.
  - Next.js (App Router, TypeScript, Tailwind CSS, ESLint, `src/` dizini, `@/*` import alias) kurulumu.
- [x] 2. **Konfigürasyon Sertleştirme:**
  - `tsconfig.json`: `"strict": true`, `"noUncheckedIndexedAccess": true` (dizi erişimlerinde `undefined` güvenliği).
  - `package.json` script'leri:
    - `"typecheck": "tsc --noEmit"`
    - `"lint": "next lint"`
    - `"test": "vitest run"`
    - `"test:watch": "vitest"`
  - `.env.example` (ASLA secret içermez):
    ```env
    NEXT_PUBLIC_API_BASE_URL=http://localhost:8080
    NEXT_PUBLIC_GRAPHQL_URL=http://localhost:8080/graphql
    NEXT_PUBLIC_USE_MOCKS=false
    ```
  - `.gitignore` ve `.aiignore` kontrolü (`.env.local`, `.next/`, `node_modules/`, `coverage/`, `playwright-report/`).

---

### Görev 1.2: Feature-Based Klasör İskeleti & Atomik UI Bileşenleri (`src/shared/components/ui`)
- [ ] 1. **Dizin İskeleti:**
  - `src/shared/{api,components/ui,components/layout,hooks,lib,mocks,types}` ve `src/features/{auth,matches,venues,stadium-map,checkout,tickets,organizer,admin}` klasör yapısının oluşturulması.
- [ ] 2. **Atomik UI Bileşenleri (Erişilebilirlik & TSDoc ile):**
  - `Button`: `variant` (`primary`, `secondary`, `danger`, `ghost`), `size`, `isLoading` (yüklenirken otomatik `disabled` + `aria-busy="true"` — çift tık korumasına temel).
  - `Input`: `<label htmlFor>` bağlantısı, `error` prop'u geldiğinde `aria-invalid="true"` ve `role="alert"` hata metni.
  - `Badge`: `AVAILABLE` / `LOCKED` / `SOLD` / `SUSPENDED` / `VERIFIED` gibi statüler için renk + metin rozeti.
  - `Card`, `Spinner`, `Alert` (`info`, `success`, `warning`, `error`), `Modal` (`Escape` ile kapanma, `role="dialog"`, `aria-modal="true"`).
- [ ] 3. **TDD Test Paketi:**
  - `Button.test.tsx`: `isLoading=true` iken tıklamanın tetiklenmediği ve `aria-busy` doğrulaması.
  - `Input.test.tsx`: Label ile erişim (`getByLabelText`) ve hata mesajı (`role="alert"`) görünürlüğü.
  - `Modal.test.tsx`: Açık/kapalı durum ve `Escape` tuşuyla kapanma testi.

---

### Görev 1.3: Test Altyapısı (Vitest + React Testing Library + MSW)
- [ ] 1. **Bağımlılıklar & Yapılandırma:**
  - `vitest`, `@vitejs/plugin-react`, `jsdom`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `msw` kurulumu.
  - `vitest.config.ts`: `environment: 'jsdom'`, `@/*` path alias çözümü ve `setupFiles: ['./src/shared/mocks/vitest.setup.ts']`.
- [ ] 2. **MSW Sunucu Altyapısı (`src/shared/mocks/`):**
  - `handlers.ts`: Sağlık ve temel auth/event mock uçları (`ControllerResponse<T>` zarfıyla birebir uyumlu).
  - `server.ts`: `setupServer(...handlers)`.
  - `vitest.setup.ts`: `beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))`, `afterEach(() => server.resetHandlers())`, `afterAll(() => server.close())`.
  - *(Not: `onUnhandledRequest: 'error'` fail-secure ayarıdır; test sırasında beklenmedik/mock'lanmamış bir ağ isteği atılırsa testi anında kırar.)*
- [ ] 3. **Doğrulama:**
  - `npm test` komutunun Vitest + RTL + MSW ile 0 hata vererek çalıştığının doğrulanması.

---

### Görev 1.4: Backend Sözleşme Tipleri & Merkezi `ApiError` Eşleyici
- [ ] 1. **Sözleşme Tipleri (`src/shared/types/`):**
  - `api.ts`: `ControllerResponse<T>`, `PageResponse<T>`, `ApiError<T>`, `GraphQlErrorResponse`.
  - `domain.ts`: `Role`, `SubMerchantType`, `EventStatus`, `SeatStatus`, `TicketStatus`, `PayoutStatus`, `ReportReason`, `ReportStatus` ile `UserResponseDto`, `AuthResponseDto`, `VenueResponseDto`, `EventResponseDto`, `EventMetadataDto`, `SuperLigMatchAttributes`, `SeatResponseDto`, `TicketResponseDto`.
  - `PageResponse` normalizasyon yardımcısı (`normalizePageResponse` — Jackson'ın `isFirst`/`first` farkını güvenle normalize eder).
- [ ] 2. **Hata Sınıfı & Mesaj Eşleyici (`src/shared/api/apiError.ts`):**
  - `ApiClientError extends Error`: `status`, `errorCode`, `fieldErrors?`, `rawMessage`, `path`.
  - `mapApiErrorToUserMessage(error: ApiClientError): string`: Kritik backend kodlarının (`SEAT_ALREADY_LOCKED`, `TICKET_PURCHASE_IN_PROGRESS`, `ORGANIZER_KYC_REQUIRED`, `ORGANIZER_PAYOUT_FROZEN`, `VENUE_SCHEDULE_CONFLICT`, `IDEMPOTENCY_KEY_REQUIRED`, `IDEMPOTENCY_PAYLOAD_MISMATCH`, `TICKET_ALREADY_USED`, `EVENT_NOT_ACTIVE_FOR_ENTRY`, `PAYMENT_GATEWAY_UNAVAILABLE`, HTTP `429` Rate Limit ve `503` Redis/Gateway kesintisi) anlaşılır Türkçe mesajlara eşlenmesi; bilinmeyen kodlarda güvenli genel mesaj dönüşü.
- [ ] 3. **TDD Test Paketi:**
  - `apiError.test.ts`: Bilinen her `errorCode`, alan bazlı validasyon map'i (`400`), `429`, `503` ve bilinmeyen hata kodu fallback testleri.

---

### Görev 1.5: Merkezi HTTP İstemcisi, Single-Flight JWT Refresh & `Idempotency-Key`
- [ ] 1. **Token Depolama Arayüzü (DIP — `src/shared/api/tokenStorage.ts`):**
  - `TokenStorage` interface'i (`getAccessToken`, `getRefreshToken`, `setTokens`, `clearTokens`) ve varsayılan tarayıcı/bellek implementasyonu (testlerde kolayca izole edilebilir).
- [ ] 2. **Idempotency & Yardımcılar (`src/shared/lib/idempotency.ts`):**
  - `createIdempotencyKey(): string`: `crypto.randomUUID()` tabanlı benzersiz UUID v4 üretici.
- [ ] 3. **Merkezi HTTP İstemcisi (`src/shared/api/httpClient.ts`):**
  - `NEXT_PUBLIC_API_BASE_URL` tabanlı `fetch` sarmalayıcısı (ekstra ağır kütüphane bağımlılığı olmadan Next.js ile %100 uyumlu).
  - **Otomatik `ControllerResponse<T>` Unwrap:** `2xx` JSON yanıtlarından `.payload` alanını tip-güvenli çıkarır; `204 No Content` için `undefined`, `responseType: 'blob'` (PDF indirme) için ham `Blob` döner.
  - **Header Enjeksiyonu:** Oturum varsa `Authorization: Bearer <accessToken>`; `idempotencyKey` verildiyse `Idempotency-Key` başlığını ekler.
  - **Fail-Secure Single-Flight Refresh Queue:**
    - `401 Unauthorized` alındığında (ve istek `/auth/login`, `/auth/register`, `/auth/refresh` değilse):
      - Aktif bir refresh Promise'i yoksa **tek bir** `POST /api/v1/auth/refresh` başlatır; o sırada 401 alan diğer paralel istekler aynı Promise'i bekler.
      - Refresh başarılıysa yeni token kaydedilir ve bekleyen tüm istekler yeni `Bearer` token ile **en fazla 1 kez** yeniden denenir (sonsuz döngü koruması: `_retried` bayrağı).
      - Refresh başarısızsa (örneğin `logout-all` ile iptal edilmişse) `tokenStorage.clearTokens()` çağrılır, `onAuthFailure` tetiklenir ve fail-secure `ApiClientError(401)` fırlatılır.
  - **Standart Hata Dönüşümü:** `4xx`/`5xx` yanıtları JSON `ApiError<T>` olarak ayrıştırılıp `ApiClientError` fırlatılır; ağ kopması (TypeError / offline) durumunda anlamlı `NETWORK_ERROR` fırlatılır.
- [ ] 4. **TDD Test Paketi (`httpClient.test.ts` — MSW ile):**
  - `ControllerResponse<T>` unwrap (`200`, `201`, `202`), `204 No Content` ve `Blob` (`application/pdf`) testi.
  - `Authorization` ve `Idempotency-Key` başlıklarının doğru iletildiği testi.
  - **Eşzamanlı 3 adet `401` isteğinde `/api/v1/auth/refresh` ucunun tam olarak 1 kez çağrıldığı** (Single-Flight) ve 3 isteğin de başarıyla sonuçlandığı testi.
  - Refresh başarısız olduğunda token'ların temizlendiği ve `onAuthFailure` callback'inin çağrıldığı (fail-secure) testi.
  - Yeniden denenen istek tekrar `401` dönerse sonsuz döngüye girmeden hata fırlattığı testi.
  - `409 Conflict`, `429 Too Many Requests`, `503 Service Unavailable` ve ağ kesintisi hata ayrıştırma testleri.

---

### Görev 1.6: Global Providers & Uygulama Kabuğu (App Shell)
- [ ] 1. **TanStack Query & Toast Providers (`src/app/providers.tsx`):**
  - `'use client'` sınırında `QueryClient` konfigürasyonu (`retry`: `4xx` istemci hatalarında retry **yapma**, yalnızca ağ/`5xx` hatalarında max 1 retry; `staleTime: 30_000`).
  - Erişilebilir Toast bildirim sistemi (`role="status"` / `aria-live="polite"`).
- [ ] 2. **App Shell & Layout (`src/shared/components/layout/`):**
  - `Navbar`: Süper Lig markası, `Maçlar`, `Stadyumlar`, giriş durumuna göre `Biletlerim` / `Organizatör Paneli` / `Admin Paneli` / `Giriş Yap` bağlantıları, mobil menü.
  - `Footer` ve beklenmedik render çökmelerini yakalayan `ErrorBoundary`.
  - `src/app/layout.tsx` ve temiz ilk ana sayfa (`src/app/page.tsx`) bağlantısı.
- [ ] 3. **TDD Test Paketi:**
  - `Navbar.test.tsx`: Anonim kullanıcı, `USER`, `ORGANIZER` ve `ADMIN` rolleri için doğru navigasyon bağlantılarının göründüğü testi.
  - `ErrorBoundary.test.tsx`: Alt bileşen hata fırlattığında fallback UI + "Tekrar Dene" butonunun çalıştığı testi.

---

## 3. Katı TDD ve Definition of Done (Aşama 1)
Aşama 1'in tamamlanmış sayılması için aşağıdaki kriterlerin tümü sağlanmalıdır:
1. `tsconfig.json` `strict: true` aktif olmalı; projede tek bir `any` kullanımı bulunmamalıdır.
2. `.env.example` yalnızca herkese açık (`NEXT_PUBLIC_*`) anahtarları belgelemeli; kodda hiçbir secret veya hardcoded backend prod URL'i bulunmamalıdır.
3. Tüm atomik UI bileşenleri erişilebilirlik (label, `aria-busy`, `role="alert"`, `Escape` ile modal kapatma) testlerinden geçmelidir.
4. `httpClient` üzerinde `ControllerResponse<T>` unwrap, `Blob` (PDF) istisnası, `Idempotency-Key` enjeksiyonu, **Single-Flight 401 Refresh Queue** ve fail-secure oturum temizliği MSW testleriyle kanıtlanmalıdır.
5. `npm run typecheck && npm run lint && npm test` komut zinciri **0 hata, 0 başarısız test** ile tamamlanmalı ve `PROGRESS.md` üzerindeki 1.1–1.6 maddeleri `[x]` işaretlenmelidir.
