# Aşama 2: Kimlik Doğrulama, RBAC & 2FA Hesap Güvenliği (Auth & Security)

## 1. Amaç ve Kapsam
Aşama 1'de kurulan `httpClient` (Single-Flight JWT Refresh), `defaultTokenStorage` ve Aşama 1B'de tamamlanan **Matchday Editorial** tasarım sistemi üzerine; tüm kimlik doğrulama, rol tabanlı erişim (RBAC), tek/çoklu cihaz oturum sonlandırma, 2FA OTP korumalı şifre yönetimi ve profil düzenleme akışları inşa edilir.

### Taviz Verilmeyecek Güvenlik & Mimari İlkeleri
1. **Server State vs. Client State Ayrımı:**
   - Aktif kullanıcı profili (`UserResponseDto`, `GET /api/v1/auth/me`) **TanStack Query** (`queryKey: ["auth", "me"]`) tarafından yönetilir; API yanıtı asla manuel olarak Zustand'a kopyalanmaz.
   - **Zustand (`useAuthStore`)** yalnızca minimal istemci oturum durumunu (`status: "hydrating" | "authenticated" | "unauthenticated"`) ve token depolama köprüsünü tutar.
2. **Fail-Secure Auth & Rol Güvenliği:**
   - `user` eksikse veya `/api/v1/auth/me` hata/401 dönerse **asla** varsayılan rol (`USER`/`ADMIN`) atanmaz; oturum temizlenir.
   - `httpClient.setAuthFailureHandler(...)` `AuthProvider` içinde bağlanır: Single-Flight refresh başarısız olduğunda token'lar temizlenir, TanStack Query önbelleği sıfırlanır ve kullanıcı `/login?reason=session-expired` ekranına yönlendirilir.
   - `RoleGuard` bir **UX korumasıdır**; gerçek yetkilendirme Spring Boot backend tarafından zorunlu kılınır (`403 Forbidden` daima açık Türkçe geri bildirimle işlenir).
3. **Open Redirect Koruması:**
   - `?next=...` yönlendirme parametresi yalnızca `/` ile başlayan ve `//` ile başlamayan güvenli dahili yolları kabul eder; harici URL'ler reddedilip `/` yoluna düşülür.
4. **User-Enumeration Koruması (Backend 6.10 Sözleşmesi):**
   - `POST /api/v1/auth/forgot-password` her e-posta için sabit nötr mesaj gösterir (*"Eğer bu e-posta adresine kayıtlı bir hesap varsa doğrulama kodu gönderilmiştir."*).
5. **Sıfır `any` & Zod Doğrulama:**
   - Tüm formlar `react-hook-form` + `@hookform/resolvers/zod` + `zod` ile doğrulanır; backend `400` `fieldErrors` haritası doğrudan ilgili input alanına (`setError`) işlenir.
6. **Tasarım Sistemi Tutarlılığı (`docs/design-system.md`):**
   - Yalnızca semantik Tailwind v4 token'ları, `lucide-react` ikonları ve OTP/sayaç alanlarında `Input numeric` (`tabular-data`) kullanılır.

---

## 2. Alt Görevler (Sub-tasks)

### Görev 2.1: Paket Kurulumu, Auth Store, Oturum Hidrasyonu & `RoleGuard`
- [x] 1. **Branch & Paket Kurulumu (WSL 2 Terminal):**
  - `feat/stage-02-auth-security` dalının açılması.
  - `zustand`, `zod`, `react-hook-form`, `@hookform/resolvers` paketlerinin kurulması.
- [x] 2. **Auth API & Query/Store Katmanı (`src/features/auth/`):**
  - `src/features/auth/api/authApi.ts`: `getMe()`, `login()`, `register()`, `logout()`, `logoutAll()`, `requestChangePasswordOtp()`, `changePassword()`, `forgotPassword()`, `resetPassword()`, `updateUserProfile()` — tümü `httpClient` üzerinden (`skipAuth: true` yalnızca public uçlarda).
  - `src/features/auth/store/authStore.ts`: Minimal Zustand istemci durum store'u (`hasSessionToken`, `markAuthenticated`, `clearSession`).
  - `src/features/auth/hooks/useAuth.ts`: TanStack Query (`["auth", "me"]`) + token hidrasyonu + fail-secure rol yardımcıları (`hasRole`, `isOrganizerOrAdmin`, `isAdmin`).
- [x] 3. **`AuthProvider` & `Navbar` Entegrasyonu + `RoleGuard`:**
  - `src/features/auth/components/AuthProvider.tsx`: Uygulama kökünde `httpClient.setAuthFailureHandler` kaydı, oturum düşmesinde query temizliği + `/login?reason=session-expired` yönlendirmesi + Toast bildirimi.
  - `src/app/providers.tsx` & `src/app/layout.tsx`: `Navbar`'ın aktif oturum kullanıcısını (`useAuth`) canlı okuması (layout Server Component kalacak şekilde ince `AppNavbar` Client sarmalayıcısı).
  - `src/features/auth/components/RoleGuard.tsx`: İzin verilen roller (`allowedRoles`), hidrasyon anında `Spinner`, anonim kullanıcıda `/login?next=...` yönlendirmesi, yetkisiz rolde açık Türkçe `403` erişim reddi kartı.
- [x] 4. **TDD Doğrulama (`Vitest + RTL + MSW`):**
  - `authStore`, `useAuth` (`/api/v1/auth/me` hidrasyonu + fail-secure 401), `RoleGuard` (anonim, yetkisiz rol, izinli rol, `hydrating`) testleri.

---

### Görev 2.2: Giriş (`Login`) & Kayıt (`Register`) Sayfaları
- [x] 1. **Zod Şemaları (`src/features/auth/schemas/authSchemas.ts`):**
  - `loginSchema`: e-posta + şifre doğrulaması.
  - `registerSchema`: ad soyad, e-posta, opsiyonel telefon, güçlü şifre + şifre tekrarı, hesap türü (`USER` Taraftar / `ORGANIZER` Kulüp Organizatörü — `ADMIN` asla seçilemez!).
- [x] 2. **Auth Sayfa Kabuğu & Formlar (`src/app/(auth)/`):**
  - `src/app/(auth)/layout.tsx`: Matchday Editorial odaklı güvenli kimlik doğrulama yerleşimi.
  - `src/app/(auth)/login/page.tsx` + `LoginForm`: şifre göster/gizle (`Input rightSlot`), `isPending` çift tık kilidi, `401` / `429` / `session-expired` açık `Alert` geri bildirimi, başarılı girişte Open Redirect korumalı `next` veya `/` yönlendirmesi.
  - `src/app/(auth)/register/page.tsx` + `RegisterForm`: `USER` / `ORGANIZER` kart seçimi, `409 Conflict` (e-posta kayıtlı) ve `400` alan hatalarının inputlara eşlenmesi.
- [x] 3. **TDD Doğrulama (`Vitest + RTL + MSW`):**
  - `authSchemas.test.ts`, `LoginForm.test.tsx` (başarılı giriş, 401 hata, 429 rate limit, Open Redirect koruması, Zod validasyon), `RegisterForm.test.tsx` (`USER`/`ORGANIZER` seçimi, `409` e-posta çakışması).

---

### Görev 2.3: Tek Cihaz & Global Çıkış (`logout` & `logout-all`)
- [x] 1. **Çıkış Mutasyon Hook'ları (`useLogout`, `useLogoutAll`):**
  - `useLogout`: `POST /api/v1/auth/logout` çağrısına aktif `refreshToken` gövdesini gönderir; backend hata verse dahi (ağ kopması/süresi dolmuş token) `finally` aşamasında yerel token'ları ve query cache'i fail-secure temizler.
  - `useLogoutAll`: `POST /api/v1/auth/logout-all` ile tüm cihazlardaki oturumları sonlandırır, yerel oturumu temizler ve `/login`'e yönlendirir.
- [x] 2. **UI Entegrasyonu:**
  - `Navbar` kullanıcı menüsünde güvenli "Çıkış Yap" aksiyonu.
  - `/profile` Güvenlik bölümünde onay `Modal`'lı "Tüm Cihazlardan Çıkış Yap" aksiyonu.
- [x] 3. **TDD Doğrulama (`Vitest + RTL + MSW`):**
  - `logout` isteğinin `{ refreshToken }` gövdesiyle gittiği, sunucu hatasında bile yerel oturumun temizlendiği ve `logout-all` onay modalı akışı testleri.

---

### Görev 2.4: 2FA OTP Korumalı Şifre Değiştirme & Sıfırlama (Backend 6.10 Sözleşmesi)
- [x] 1. **Ortak Geri Sayım Hook'u (`src/shared/hooks/useCooldown.ts`):**
  - 60 saniyelik OTP yeniden gönderim sayacı (`tabular-data` uyumlu, sızıntısız timer temizliği) + birim testi (`useCooldown.test.ts`).
- [x] 2. **Zod Şemaları & Sayfalar:**
  - `/forgot-password`: E-posta girişi → `POST /api/v1/auth/forgot-password` → user-enumeration uyumlu nötr başarı ekranı + `/reset-password` geçişi.
  - `/reset-password`: E-posta, 6 haneli `numeric` OTP kodu (`Input numeric`), yeni şifre + onay → `POST /api/v1/auth/reset-password` → global oturum iptali bilgisiyle `/login` yönlendirmesi.
  - `/profile` içi **2FA Şifre Değiştirme Kartı**: Adım 1 (`POST /api/v1/auth/change-password/otp` + 60 sn cooldown), Adım 2 (`PATCH /api/v1/auth/change-password` — `{ currentPassword, newPassword, otpCode }`), başarıda yerel oturumun temizlenip `/login`'e yönlendirilmesi.
- [x] 3. **TDD Doğrulama (`Vitest + RTL + MSW`):**
  - Cooldown geri sayımı, 6 haneli OTP validasyonu, user-enumeration mesajı, hatalı/süresi dolmuş OTP ve `429` rate limit senaryoları.

---

### Görev 2.5: Profil Yönetimi (`PUT /api/v1/users/{id}`)
- [x] 1. **Profil Sayfası (`/profile` — `RoleGuard` ile korumalı):**
  - Hesap durum rozetleri (`Badge`): Rol (`USER` / `ORGANIZER` / `ADMIN`), Onay durumu (`isVerified`), Hesap Askı (`isSuspended` → açık `Alert variant="error"` uyarı bandı), Hakediş Dondurma (`isPayoutFrozen` → açık uyarı).
  - İsim ve telefon numarası düzenleme formu (`react-hook-form` + Zod) → `PUT /api/v1/users/{id}` → başarıda `["auth", "me"]` cache güncellemesi ve başarı `Toast`.
  - Organizatör ise maskeli KVKK özeti (`identityMasked`, `ibanMasked`) salt-okunur önizlemesi.
- [x] 2. **TDD Doğrulama & Aşama 2 Finalizasyonu:**
  - Profil formu güncelleme, `isSuspended`/`isVerified`/`isPayoutFrozen` rozet/uyarı render testleri.
  - `npm run typecheck && npm run lint && npm test && npm run build` 0 hata + canlı Chrome doğrulaması + `feat/stage-02-auth-security` → `main` merge.

---

## 3. Katı TDD ve Definition of Done (Aşama 2)
1. Tüm kimlik doğrulama ve profil formları `react-hook-form` + `Zod` ile doğrulanmalı, sıfır `any` içermelidir.
2. Open Redirect koruması olmadan `?next=...` yönlendirmesi yapılmamalıdır (yalnızca `/` ile başlayan, `//` ile başlamayan güvenli dahili yollar).
3. `logout` ve `onAuthFailure` akışları %100 fail-secure çalışmalıdır (token + TanStack Query cache temizliği).
4. `npm run typecheck && npm run lint && npm test && npm run build` **0 hata, 0 uyarı, 0 başarısız test** ile geçmeli ve `PROGRESS.md` içindeki `2.1 – 2.5` maddeleri `[x]` işaretlenmelidir.
