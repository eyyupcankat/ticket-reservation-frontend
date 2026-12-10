# Aşama 1B: Süper Lig Görsel Tasarım Sistemi & UI Rafinasyonu (Design System & Visual Identity)

## 1. Amaç ve Kapsam
Aşama 1 ile kurulan sağlam teknik çekirdeğin (Strict TypeScript, `httpClient`, Single-Flight JWT Refresh, TanStack Query, Vitest + MSW) üzerine **tek gerçek kaynak (Single Source of Truth) görsel tasarım sistemi** oturtulur. Böylece Aşama 2–6 arasında inşa edilecek tüm iş ekranları (Login/2FA, Maç Fikstürü, Stadyum Haritası, 10 dk Checkout, Dijital Bilet Koçanı, Turnike QR, Admin Paneli) tutarlı, yüksek kontrastlı ve gerçek bir **Trendyol Süper Lig maç biletleme ürünü** görünümünde çıkar.

### Taviz Verilmeyecek Görsel Kurallar (Anti-Slop İlkeleri)
1. **Gerçek Stadyum Fotoğrafları (ASLA AI-Generated Stadyum Yok):** RAMS Park, Ülker Stadyumu, Tüpraş Stadyumu, Papara Park gibi gerçek stadyumlar için yalnızca açık lisanslı (Wikimedia Commons CC) gerçek fotoğraflar `public/images/stadiums/` altında barındırılır ve kaynak/lisans bilgileri `docs/design-system.md` içine kaydedilir.
2. **Sıfır Jenerik AI Şablonu:** Mor/yeşil neon gradient'ler, içi boş 3'lü pazarlama kartları ve ham Unicode ikonlar (`✕`, `☰`, `●`, `◷`) kullanılmaz.
3. **Süper Lig "Matchday Editorial" Estetiği:** Koyu antrasit/kömür (`#0A0D12`) üst bar ve maç günü vitrin şeritleri, ferah yüksek kontrastlı açık yüzeyler (`#F6F7F9` / `#FFFFFF`), ince `1px` çerçeveler ve stadyum koltuk durumlarıyla %100 uyumlu semantik renk token'ları.
4. **Sayısal Hizalama (`tabular-nums`):** Fiyat (`₺1.250`), geri sayım (`09:42`), maç saati (`19:00`) ve `seatCode` (`KUZEY-101-A-14`) metinleri her zaman monospace + `tabular-nums` ile çizilir.

---

## 2. Alt Görevler (Sub-tasks)

### Görev 1B.1: Tasarım Sözleşmesi (`docs/design-system.md`), Semantic Token'lar & Tipografi
- [ ] 1. **Branch & Paket Kurulumu (WSL 2 Terminal):**
  - `feat/stage-01b-design-system` dalının açılması.
  - `lucide-react`, `clsx`, `tailwind-merge`, `class-variance-authority` paketlerinin üretim bağımlılığı olarak kurulması.
- [ ] 2. **Tasarım Sözleşmesi (`docs/design-system.md`):**
  - Renk paleti & semantik roller (yüzeyler, marka vurgusu, koltuk durum token'ları: `available`, `selected`, `locked`, `sold`, `blocked`).
  - Tipografi ölçeği (`Plus Jakarta Sans` + `JetBrains Mono`), boşluk/köşe yarıçapı kuralları, kulüp renk şeridi kullanımı ve gerçek stadyum görselleri lisans tablosu.
- [ ] 3. **Tailwind v4 `@theme` & Font Yapılandırması:**
  - `src/app/globals.css` içine semantik CSS değişkenleri ve `@theme inline` token eşlemelerinin eklenmesi.
  - `src/app/layout.tsx` içinde `Plus Jakarta Sans` + `JetBrains Mono` (`next/font/google`) bağlanması.

---

### Görev 1B.2: İkon & Atomik UI Yükseltmesi (`src/shared/components/`)
- [ ] 1. **`cn()` Güçlendirmesi (`src/shared/lib/cn.ts`):**
  - `clsx` + `tailwind-merge` ile çakışan Tailwind sınıflarını güvenle çözen `cn()` implementasyonu + birim testi (`cn.test.ts`).
- [ ] 2. **Atomik UI & Layout Rafinasyonu (`lucide-react` + `cva` + Semantic Tokens):**
  - `Button`, `Input`, `Badge`, `Card`, `Alert`, `Modal`, `Spinner`, `ToastProvider`: Ham Unicode karakterlerin `lucide-react` SVG ikonlarıyla değiştirilmesi; `cva` ve semantik token'larla keskin, tutarlı görsel stil.
  - `Navbar` & `Footer`: Koyu antrasit "Matchday" üst bar, keskin aktif sekme göstergesi, `lucide-react` ikonlu mobil menü ve temiz alt bilgi çubuğu.
- [ ] 3. **TDD Doğrulama:**
  - Mevcut tüm 58 testin + yeni `cn.test.ts` testlerinin 0 hata ve erişilebilirlik regresyonu olmadan yeşil geçmesi.

---

### Görev 1B.3: Gerçek Stadyum Görselleri & Maç Günü Ana Sayfa Kabuğu
- [ ] 1. **Gerçek Süper Lig Stadyum Fotoğrafları (`public/images/stadiums/`):**
  - Wikimedia Commons üzerinden açık lisanslı (CC-BY / CC-BY-SA / Public Domain) gerçek Süper Lig stadyum fotoğraflarının doğrulanıp yerelleştirilmesi (RAMS Park, Ülker Stadyumu, Tüpraş Stadyumu, Papara Park) ve `docs/design-system.md` lisans tablosuna eklenmesi.
- [ ] 2. **Sıfır-Slop Maç Günü Ana Sayfa (`src/app/page.tsx`):**
  - Jenerik 3'lü pazarlama kartlarının kaldırılması.
  - Gerçek stadyum fotoğraflı derbi/maç günü hero alanı, gerçekçi Süper Lig haftanın fikstür satırları önizlemesi (kulüp renk şeridi, `tabular-nums` saat/fiyat, koltuk doluluk göstergesi) ve gerçek fotoğraflı stadyum kartları (Aşama 3'te canlı `/api/v1/events` ve `/api/v1/venues` verisine doğrudan bağlanacak temiz bileşen yapısıyla).
- [ ] 3. **Canlı Tarayıcı Görsel Doğrulama & Finalizasyon:**
  - `npm run typecheck && npm run lint && npm test && npm run build` 0 hata doğrulaması.
  - `localhost:3000` üzerinde görsel kalite/kontrast/mobil kırılım kontrolü ve `feat/stage-01b-design-system` → `main` merge.

---

## 3. Katı TDD ve Definition of Done (Aşama 1B)
1. Projede tek bir AI-generated stadyum görseli veya ham Unicode UI ikonu (`✕`, `☰`, `●`, `◷`) kalmamalıdır.
2. Tüm stadyum fotoğrafları `public/images/stadiums/` altında yerel olarak bulunmalı ve kaynak/lisans bilgileri `docs/design-system.md` içinde belgelenmelidir.
3. Tüm renkler ve koltuk statüleri `globals.css` semantik token'ları ile tutarlı olmalıdır.
4. `npm run typecheck && npm run lint && npm test && npm run build` **0 hata, 0 uyarı, 0 başarısız test** ile geçmeli ve `PROGRESS.md` içindeki `1B.1 – 1B.3` maddeleri `[x]` işaretlenmelidir.
