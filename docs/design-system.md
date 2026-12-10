# Süper Lig Bilet — Görsel Tasarım Sistemi (Design System)

> **Tek Gerçek Kaynak (Single Source of Truth):** Bu belge; Aşama 1B'den Aşama 7'ye kadar inşa edilecek tüm arayüz bileşenleri, stadyum haritası katmanları, ödeme/bilet ekranları ve yönetim panelleri için bağlayıcı görsel sözleşmedir. Tüm CSS token'ları [`src/app/globals.css`](../src/app/globals.css) dosyasında birebir tanımlıdır.

---

## 1. Tasarım Kimliği: "Matchday Editorial"

Uygulamanın görsel dili, yüksek trafikli bir **Trendyol Süper Lig maç günü biletleme ve stadyum rezervasyon platformu** gerçekliğine dayanır:

- **Koyu Antrasit / Kömür Maç Günü Çerçevesi (`#0A0D12`):** Üst navigasyon çubuğu, maç günü vitrin (hero) şeritleri, canlı skor/geri sayım bantları ve 2 kademeli stadyum haritası çevresi koyu antrasit yüzeyde konumlanır.
- **Yüksek Kontrastlı Gündüz Yüzeyleri (`#F6F7F9` & `#FFFFFF`):** Fikstür listeleri, koltuk fiyat tabloları, 10 dakikalık ödeme formları, dijital bilet koçanları ve KYC/Admin tabloları ferah açık yüzeyler üzerinde ince `1px` çerçevelerle sunulur.
- **Bilinçli Tek Tema Kararı (`color-scheme: light`):** Bilet satın alma, fiyat okuma ve 50.000 koltukluk stadyum haritasında durum ayrımı (müsait/kilitli/satıldı) için öngörülebilir WCAG AA/AAA kontrastı zorunludur. Bu nedenle işletim sistemi koyu tema ayarıyla renklerin rastgele ters çevrilmesi (`prefers-color-scheme: dark`) devre dışı bırakılmış; koyu antrasit başlık/vitrin + açık okuma yüzeyinden oluşan tek tutarlı palet sabitlenmiştir.

### Taviz Verilmeyecek Kurallar (Sıfır AI-Slop)
1. **Gerçek Stadyum Fotoğrafları:** Stadyumlar için **ASLA** AI-generated (yapay zekâ üretimi) görsel kullanılmaz. Yalnızca Wikimedia Commons üzerinden açık lisanslı (CC-BY / CC-BY-SA / CC0 / Public Domain) gerçek Süper Lig stadyum fotoğrafları `public/images/stadiums/` altında yerel olarak barındırılır ve Bölüm 7'deki lisans tablosuna işlenir.
2. **Sıfır Jenerik Şablon:** Mor/neon yeşil gradient arka planlar, yüzen cam (glassmorphism) baloncuklar, içi boş 3'lü pazarlama kartları ve dekoratif yapay rozetler kullanılmaz.
3. **Sıfır Ham Unicode UI İkonu:** Arayüz kontrollerinde ham Unicode sembolleri (`✕`, `☰`, `●`, `◷`, `✓`, `▲`) kullanılmaz; tüm ikonlar `lucide-react` SVG setinden seçilir.
4. **Sadece Renkle Bilgi Verme Yasağı (a11y):** Koltuk ve bilet durumları renk token'ına ek olarak mutlaka **ikon, desen veya açık Türkçe metin etiketi** ile ayrıştırılır.

---

## 2. Semantik Renk Sistemi & Tailwind v4 Token Sözleşmesi

Tüm bileşenler ham hex kodu veya keyfi Tailwind renk tonu (`zinc-500`, `emerald-600`) yerine aşağıdaki **semantik token'ları** kullanır.

### 2.1 Yüzeyler, Çerçeveler ve Metinler (Surfaces, Lines & Ink)

| Semantik Rol | CSS Değişkeni | Tailwind v4 Sınıfı | Hex | Kullanım Alanı |
| :--- | :--- | :--- | :--- | :--- |
| **Maç Günü Üst Bar / Hero** | `--surface-matchday` | `bg-matchday` | `#0A0D12` | Navbar, maç günü hero şeridi, harita çerçevesi |
| **Koyu Yükseltilmiş Yüzey** | `--surface-matchday-elevated` | `bg-matchday-elevated` | `#141923` | Koyu üst bardaki dropdown, sekme ve metrik kutuları |
| **Koyu Yüzey Çerçevesi** | `--surface-matchday-border` | `border-matchday-border` | `#242C3A` | Koyu antrasit panellerdeki `1px` ayırıcı çizgiler |
| **Ana Sayfa Zemini** | `--surface-canvas` | `bg-canvas` | `#F6F7F9` | `<body>` ve ana içerik arka planı |
| **Kart / Form Yüzeyi** | `--surface-card` | `bg-surface` | `#FFFFFF` | Kartlar, modallar, input alanları, bilet koçanları |
| **İkincil / Yumuşak Yüzey** | `--surface-subtle` | `bg-surface-subtle` | `#EEF1F5` | Tablo başlıkları, pasif input, nötr rozet zemini |
| **Varsayılan Çerçeve** | `--line-default` | `border-line` | `#DFE4EC` | Kart, liste satırı ve bölüm ayırıcı `1px` çizgi |
| **Vurgulu / Input Çerçevesi** | `--line-strong` | `border-line-strong` | `#C4CDD9` | Form girişleri, hover durumu ve ayırıcı çizgiler |
| **Birincil Metin** | `--ink-primary` | `text-ink` | `#0F141C` | Başlıklar, ana gövde metni (beyazda >17:1 kontrast) |
| **İkincil Metin** | `--ink-secondary` | `text-ink-secondary` | `#475467` | Alt açıklamalar, stadyum/tarih meta bilgisi (>7.5:1) |
| **Soluk / Yardımcı Metin** | `--ink-muted` | `text-ink-muted` | `#667085` | İpucu metni, placeholder, alt bilgi (AA ≥ 4.5:1) |
| **Ters (Koyu Zemin) Metin** | `--ink-inverse` | `text-ink-inverse` | `#F8FAFC` | `#0A0D12` zemin üzerindeki birincil başlık ve linkler |
| **Ters Soluk Metin** | `--ink-inverse-muted` | `text-ink-inverse-muted` | `#98A2B3` | `#0A0D12` zemin üzerindeki alt bilgi ve pasif linkler |

### 2.2 Marka Vurgusu ("Süper Lig Crimson" — Tribün Kırmızısı)

Birincil aksiyonlar (`Bilet Al`, `Koltuğu Kilitle`, `Ödemeyi Tamamla`) ve aktif navigasyon göstergeleri için kullanılır. `#C8102E` üzerinde `#FFFFFF` metin **~6.0:1** kontrast oranıyla WCAG AA+ gereksinimini aşar.

| Semantik Rol | CSS Değişkeni | Tailwind v4 Sınıfı | Hex | Kullanım |
| :--- | :--- | :--- | :--- | :--- |
| **Ana Marka** | `--brand-primary` | `bg-brand` / `text-brand` | `#C8102E` | Primary CTA buton, aktif sekme alt çizgisi |
| **Hover** | `--brand-hover` | `hover:bg-brand-hover` | `#A50D25` | Primary CTA hover durumu |
| **Active / Basılı** | `--brand-active` | `active:bg-brand-active` | `#8A0B1F` | Primary CTA basılı durumu |
| **Yumuşak Zemin** | `--brand-soft` | `bg-brand-soft` | `#FDF2F4` | Derbi vurgusu, seçili filtre rozeti zemini |
| **Marka Çerçevesi** | `--brand-border` | `border-brand-border` | `#F6C8D0` | Marka vurgulu uyarı/etiket kenarlığı |
| **Marka Koyu Metin** | `--brand-ink` | `text-brand-ink` | `#8F0D22` | `bg-brand-soft` üzerindeki yüksek kontrast metin |
| **Odak Halkası** | `--ring-focus` | `ring-focus` | `#C8102E` | Klavye `focus-visible` halkası (açık zeminlerde) |

### 2.3 Stadyum Koltuk Durumu Token'ları (`SeatStatus` + UI `SELECTED`)

Backend [`SeatStatus`](../src/shared/types/domain.ts) enum'u (`AVAILABLE`, `LOCKED`, `SOLD`, `BLOCKED`) ve frontend seçim durumu (`SELECTED`) ile %100 uyumludur. Hem SVG/Konva harita motorunda hem de rozet/lejant bileşenlerinde aynı token'lar kullanılır.

| Durum | Türkçe Etiket | Ana Dolgu (`bg-*`) | Yumuşak Zemin (`*-soft`) | Kenarlık (`*-border`) | Koyu Metin (`*-ink`) | Renk Dışı Gösterge (a11y) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **`AVAILABLE`** | Müsait | `#16A34A` (`seat-available`) | `#DCFCE7` | `#86EFAC` | `#14532D` | Açık daire / `CircleCheck` ikonu |
| **`SELECTED`** | Seçili | `#1D4ED8` (`seat-selected`) | `#DBEAFE` | `#93C5FD` | `#1E3A8A` | `Check` ikonu + kalın dış halka (renk körlüğü güvenli mavi) |
| **`LOCKED`** | Kilitli (10 dk) | `#D97706` (`seat-locked`) | `#FEF3C7` | `#FCD34D` | `#78350F` | `Clock` / `Lock` ikonu + çapraz çizgi deseni |
| **`SOLD`** | Satıldı | `#94A3B8` (`seat-sold`) | `#F1F5F9` | `#CBD5E1` | `#475569` | `X` işareti (müsait koltukları gölgelemeyen nötr arduvaz) |
| **`BLOCKED`** | Kapalı / Tampon | `#475569` (`seat-blocked`) | `#E2E8F0` | `#94A3B8` | `#1E293B` | `Ban` ikonu + tarama deseni (deplasman/güvenlik tamponu) |

### 2.4 Sistem & Domain Geri Bildirim Token'ları

| Semantik Durum | CSS Prefix | Dolgu / Vurgu | Yumuşak Zemin | Kenarlık | Metin | Backend Domain Karşılıkları |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **Success** | `--status-success` | `#15803D` | `#ECFDF3` | `#A7F3D0` | `#14532D` | `PUBLISHED`, `COMPLETED`, `USED`, `APPROVED`, Turnike QR Onay, Doğrulanmış (`isVerified`) |
| **Warning** | `--status-warning` | `#B45309` | `#FFFBEB` | `#FDE68A` | `#78350F` | `PENDING`, `REFUND_PENDING`, `HELD`, `DRAFT`, 10 dk kilit son 2 dk uyarısı, `429 Rate Limit` |
| **Danger** | `--status-danger` | `#B91C1C` | `#FEF2F2` | `#FECACA` | `#7F1D1D` | `CANCELLED`, `SUSPENDED`, `REFUND_FAILED`, `FROZEN` (`isPayoutFrozen`), `409 Conflict`, Turnike QR Red |
| **Info** | `--status-info` | `#1D4ED8` | `#EFF6FF` | `#BFDBFE` | `#1E3A8A` | `REFUNDED`, Hafta/Lig bilgisi, Sistem duyuruları, `503` bakım bildirimi |

### 2.5 Kulüp Renk Şeridi (Club Accent Stripe) Kuralları

Süper Lig kulüp renkleri maç satırlarında taraftarın eşleşmeyi milisaniyeler içinde tanımasını sağlar; ancak **asla tüm kart arka planını boyamak için kullanılmaz**.

- **Kullanım Biçimi:** Fikstür satırında veya takım etiketinde yalnızca `3px`–`4px` genişliğinde dikey kenar şeridi ya da `10px × 10px` iki renkli kulüp belirteci (split swatch) olarak kullanılır.
- **Referans Kulüp Çiftleri (Maç Kartı & Fikstür Önizleme):**
  - Galatasaray (`GS`): `#A90432` / `#FDB912`
  - Fenerbahçe (`FB`): `#002D72` / `#FFED00`
  - Beşiktaş (`BJK`): `#111111` / `#E5E7EB`
  - Trabzonspor (`TS`): `#7F1734` / `#3B9ED8`
  - RAMS Başakşehir (`BFK`): `#F05A22` / `#1B2A4A`
  - Göztepe (`GÖZ`): `#D71920` / `#FFD100`
  - Samsunspor (`SAM`): `#C8102E` / `#F8FAFC`
  - Konyaspor (`KON`): `#007A3D` / `#F8FAFC`

---

## 3. Tipografi Sistemi (`Plus Jakarta Sans` + `JetBrains Mono`)

Fontlar [`src/app/layout.tsx`](../src/app/layout.tsx) içinde `next/font/google` ile derleme zamanında (build-time) otomatik self-host edilir; tarayıcı çalışma anında Google sunucularına dış istek atmaz.

- **Birincil Arayüz & Başlık Fontu (`--font-sans`):** `Plus Jakarta Sans` (Variable Font, `subsets: ["latin", "latin-ext"]`).
- **Sayısal Veri & Kod Fontu (`--font-mono`):** `JetBrains Mono` (Variable Font, `subsets: ["latin", "latin-ext"]`).
- **Neden `latin-ext` Zorunlu?** Türkçe karakterlerin (`ğ, Ğ, ş, Ş, ı, İ, ö, Ö, ü, Ü, ç, Ç`) sistem fontuna düşüp satır içi ağırlık/hizalama bozulması yaratmaması için her iki fontta da `latin-ext` alt kümesi yüklenir.
- **`tabular-nums` Zorunluluğu (`tabular-data` yardımcı sınıfı):** Fiyat (`₺1.250,00`), 10 dakikalık kilit geri sayımı (`09:42`), maç başlama saati (`19:00`), `seatCode` (`KUZEY-101-A-14`) ve kapasite/kalan koltuk sayaçları her zaman `tabular-data` (`font-mono tabular-nums`) ile çizilir. Böylece geri sayım saniyede bir değişirken veya fikstür sütunları alt alta sıralanırken rakamlar asla yatayda titremez (sıfır jitter).

### Tipografi Ölçeği

| Rol | Tailwind Sınıfları | Font | Kullanım |
| :--- | :--- | :--- | :--- |
| **Hero Display** | `text-3xl sm:text-4xl lg:text-[42px] font-bold tracking-tight leading-[1.12]` | `font-sans` | Ana sayfa derbi / maç günü vitrin başlığı |
| **Sayfa Başlığı (H1)** | `text-2xl sm:text-3xl font-bold tracking-tight leading-tight` | `font-sans` | `/matches`, `/tickets`, `/organizer` sayfa başlıkları |
| **Bölüm Başlığı (H2)** | `text-lg sm:text-xl font-semibold tracking-tight` | `font-sans` | Haftanın Maçları, Stadyumlar, Sipariş Özeti |
| **Kart Başlığı (H3)** | `text-base font-semibold leading-snug` | `font-sans` | Maç kartı, stadyum kartı, modal başlığı |
| **Gövde Metni** | `text-sm sm:text-[15px] leading-relaxed text-ink` | `font-sans` | Açıklamalar, kurallar (`guidelines`), uyarılar |
| **Meta / Etiket** | `text-xs font-medium tracking-wide text-ink-secondary` | `font-sans` | Form etiketleri, tarih/stadyum alt bilgisi |
| **Büyük Sayısal Veri** | `tabular-data text-xl sm:text-2xl font-semibold tracking-tight` | `font-mono` | Checkout geri sayım (`09:42`), toplam tutar (`₺2.500`) |
| **Satır İçi Sayısal Veri** | `tabular-data text-sm font-medium` | `font-mono` | Maç saati (`20:00`), başlangıç fiyatı (`₺850`) |
| **Koltuk / Bilet Kodu** | `tabular-data text-xs font-semibold uppercase tracking-wider` | `font-mono` | `KUZEY-101-A-14`, `TKT-89F2A`, `TR** **** 4821` |

---

## 4. Yerleşim, Boşluk, Köşe Yarıçapı ve Yükselti

- **Konteyner Genişliği:** `mx-auto max-w-7xl px-4 sm:px-6 lg:px-8` (1280px tavan genişlik).
- **Çerçeve Öncelikli Hiyerarşi (Border-First):** Ağır bulanık gölgeler yerine keskin `1px solid var(--line-default)` çerçeveler kullanılır. Gölge yalnızca modal, dropdown ve toast gibi yüzen katmanlarda (`shadow-lg`) tercih edilir.
- **Köşe Yarıçapı Ölçeği:**
  - `rounded-md` (`6px`): Rozetler (`Badge`), koltuk hücreleri, küçük etiketler, form girişleri (`Input`).
  - `rounded-lg` (`8px`): Butonlar (`Button`), uyarı kutuları (`Alert`), navigasyon bağlantıları.
  - `rounded-xl` (`12px`): Kartlar (`Card`), fikstür listesi konteyneri, diyaloglar (`Modal`).
  - `rounded-2xl` (`16px`): Ana sayfa maç günü vitrin (Hero) kabuğu.

---

## 5. İkonografi (`lucide-react`) ve Erişilebilirlik (a11y)

- **İkon Kütüphanesi:** Yalnızca `lucide-react` kullanılır. Varsayılan çizgi kalınlığı `strokeWidth={1.75}` olarak sabitlenir.
- **Boyut Ölçeği:**
  - `14px` (`size-3.5`): Rozet (`Badge`) içi durum ikonları, küçük meta ikonları.
  - `16px` (`size-4`): Buton içi ikonlar, input önek/sonek ikonları, navigasyon öğeleri.
  - `20px` (`size-5`): Uyarı (`Alert`), toast, modal kapatma, mobil menü tetikleyicisi.
  - `24px+`: Boş durum (empty state) veya turnike QR onay/red büyük geri bildirim ikonları.
- **Erişilebilirlik Kuralları:**
  - Dekoratif ikonlara mutlaka `aria-hidden="true"` eklenir.
  - Yalnızca ikondan oluşan butonlarda (ör. modal kapatma, mobil menü) mutlaka Türkçe `aria-label` bulunur.
  - Tüm etkileşimli öğelerde görünür odak halkası (`focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2`) zorunludur; koyu antrasit yüzeylerde `focus-visible:ring-white focus-visible:ring-offset-matchday` kullanılır.

---

## 6. Temel Bileşen & Ekran Desenleri

| Bileşen / Desen | Tasarım Kuralı |
| :--- | :--- |
| **`Navbar`** | `bg-matchday` (`#0A0D12`), alt kenarda `border-b border-matchday-border`, aktif bağlantıda `brand` (`#C8102E`) alt çizgi göstergesi, mobil çekmecede `lucide-react` `Menu` / `X` ikonları. |
| **`Button`** | `cva` ile yönetilen `primary` (`bg-brand`), `secondary` (`bg-surface border-line-strong`), `ghost`, `danger` (`bg-status-danger`) ve `matchday` (koyu zemin üzeri) varyantları. `isLoading` anında `Loader2` (`animate-spin`) + tıklama kilidi. |
| **`Badge`** | `SeatStatus`, `EventStatus`, `TicketStatus` ve `PayoutStatus` için doğrudan semantik token'lar ve `size-3.5` ikon desteği. |
| **Fikstür Satırı (Match Row)** | Sol kenarda kulüp renk şeridi, `tabular-data` maç tarihi/saati, ev sahibi – deplasman eşleşmesi, stadyum adı, kalan koltuk doluluk çubuğu, başlangıç fiyatı (`₺`) ve `Bilet Seç` aksiyonu. |
| **10 dk Hold Sayacı** | Checkout ekranı üst bandında `bg-matchday` veya son 2 dakikada `bg-status-warning-soft` + `tabular-data` (`09:42`) geri sayım. |
| **Dijital Bilet Koçanı** | Sol bölümde maç/stadyum/koltuk (`seatCode` monospace), sağ bölümde kesik çizgili (perforated) ayırıcı ile QR kod alanı. |

---

## 7. Gerçek Stadyum Görselleri & Açık Lisans Kaydı (`public/images/stadiums/`)

> **Kesin Kural:** Bu projede hiçbir stadyum fotoğrafı yapay zekâ ile üretilmez. Aşağıdaki 4 Süper Lig stadyumunun açık lisanslı gerçek fotoğrafları Wikimedia Commons üzerinden doğrulanarak `public/images/stadiums/` altına yerelleştirilmiştir.

| Yerel Dosya | Stadyum | Kulüp / Şehir | Kaynak (Wikimedia Commons) | Yazar / Atıf | Lisans | Durum |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `public/images/stadiums/rams-park.jpg` | RAMS Park (Ali Sami Yen Spor Kompleksi) | Galatasaray — İstanbul | [File:Türk Telekom Arena in Istanbul.jpg](https://commons.wikimedia.org/wiki/File:T%C3%BCrk_Telekom_Arena_in_Istanbul.jpg) | Thorn Lightning | CC BY 2.0 AT | Yerelleştirildi (1B.3) |
| `public/images/stadiums/ulker-stadyumu.jpg` | Ülker Stadyumu (Fenerbahçe Şükrü Saracoğlu) | Fenerbahçe — İstanbul | [File:Sukrusaracoglu.jpg](https://commons.wikimedia.org/wiki/File:Sukrusaracoglu.jpg) | Anl55400 | CC BY-SA 4.0 | Yerelleştirildi (1B.3) |
| `public/images/stadiums/tupras-stadyumu.jpg` | Tüpraş Stadyumu (Beşiktaş Park) | Beşiktaş — İstanbul | [File:Vodafone Park.jpg](https://commons.wikimedia.org/wiki/File:Vodafone_Park.jpg) | Matt Growcoot | CC BY-SA 4.0 | Yerelleştirildi (1B.3) |
| `public/images/stadiums/papara-park.jpg` | Papara Park (Şenol Güneş Spor Kompleksi) | Trabzonspor — Trabzon | [File:Şenol Güneş Stadium.jpg](https://commons.wikimedia.org/wiki/File:%C5%9Eenol_G%C3%BCne%C5%9F_Stadium.jpg) | Myrat | CC BY-SA 4.0 | Yerelleştirildi (1B.3) |
