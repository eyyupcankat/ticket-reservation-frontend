/**
 * Trendyol Süper Lig stadyum görsel kataloğu, kulüp renk şeridi eşleyici ve Türkçe sayısal formatlayıcılar.
 *
 * Mimari Rol (Single Source of Truth):
 * - Tüm stadyum fotoğrafları `public/images/stadiums/` altında barındırılan açık lisanslı
 *   (Wikimedia Commons CC) gerçek fotoğraflardır; asla AI-generated görsel kullanılmaz.
 * - Aşama 3'te canlı `/api/v1/venues` ve `/api/v1/events` yanıtları geldiğinde, `findStadiumVisual()`
 *   ve `getClubColors()` yardımcıları backend'den gelen mekan/takım adlarını bu deterministik
 *   kataloğa bağlayarak UI bileşenlerini değiştirmeden gerçek fotoğraflarla zenginleştirir.
 */

export interface ClubColorPair {
  /** Kulüp kısaltması (örn: "GS", "FB", "BJK", "TS") */
  code: string;
  /** Birincil kulüp rengi (3px kenar şeridinin üst yarısı) */
  primary: string;
  /** İkincil kulüp rengi (3px kenar şeridinin alt yarısı) */
  secondary: string;
}

export interface StadiumAttribution {
  author: string;
  license: string;
  sourceUrl: string;
}

export interface StadiumCatalogItem {
  slug: string;
  venueName: string;
  officialName: string;
  club: string;
  clubCode: string;
  city: string;
  district: string;
  capacity: number;
  /** `public/images/stadiums/` altındaki yerel fotoğraf yolu */
  imageSrc: string;
  /** Erişilebilir Türkçe `alt` metni */
  imageAlt: string;
  /** Backend `venueName` eşleştirmesi için bilinen arama anahtarları */
  aliases: readonly string[];
  attribution: StadiumAttribution;
}

const DEFAULT_CLUB_COLORS: ClubColorPair = {
  code: "SL",
  primary: "#C8102E",
  secondary: "#0A0D12",
};

/**
 * `docs/design-system.md` §2.5 kulüp renk şeridi referans tablosu.
 * Yalnızca 3px–4px kenar şeridi veya küçük kulüp belirtecinde kullanılır; asla kart zeminini boyamaz.
 */
export const CLUB_BRAND_PALETTE: Readonly<Record<string, ClubColorPair>> = {
  GS: { code: "GS", primary: "#A90432", secondary: "#FDB912" },
  FB: { code: "FB", primary: "#002D72", secondary: "#FFED00" },
  BJK: { code: "BJK", primary: "#111111", secondary: "#E5E7EB" },
  TS: { code: "TS", primary: "#7F1734", secondary: "#3B9ED8" },
  BFK: { code: "BFK", primary: "#F05A22", secondary: "#1B2A4A" },
  GOZ: { code: "GÖZ", primary: "#D71920", secondary: "#FFD100" },
  SAM: { code: "SAM", primary: "#C8102E", secondary: "#E5E7EB" },
  KON: { code: "KON", primary: "#007A3D", secondary: "#E5E7EB" },
};

/**
 * Wikimedia Commons CC lisanslı gerçek Süper Lig stadyum kataloğu.
 * Lisans ve kaynak bilgileri `docs/design-system.md` §7 ile birebir senkrondur.
 */
export const STADIUM_CATALOG: readonly StadiumCatalogItem[] = [
  {
    slug: "rams-park",
    venueName: "RAMS Park",
    officialName: "Ali Sami Yen Spor Kompleksi",
    club: "Galatasaray",
    clubCode: "GS",
    city: "İstanbul",
    district: "Sarıyer",
    capacity: 52600,
    imageSrc: "/images/stadiums/rams-park.jpg",
    imageAlt:
      "RAMS Park (Ali Sami Yen Spor Kompleksi) tribünleri ve gece projektörleri, İstanbul",
    aliases: ["rams park", "ali sami yen", "turk telekom"],
    attribution: {
      author: "Thorn Lightning",
      license: "CC BY 2.0 AT",
      sourceUrl:
        "https://commons.wikimedia.org/wiki/File:T%C3%BCrk_Telekom_Arena_in_Istanbul.jpg",
    },
  },
  {
    slug: "ulker-stadyumu",
    venueName: "Ülker Stadyumu",
    officialName: "Fenerbahçe Şükrü Saracoğlu Spor Kompleksi",
    club: "Fenerbahçe",
    clubCode: "FB",
    city: "İstanbul",
    district: "Kadıköy",
    capacity: 47834,
    imageSrc: "/images/stadiums/ulker-stadyumu.jpg",
    imageAlt:
      "Ülker Stadyumu Fenerbahçe Şükrü Saracoğlu Spor Kompleksi tribün görünümü, Kadıköy İstanbul",
    aliases: ["ulker stadyumu", "sukru saracoglu", "fenerbahce"],
    attribution: {
      author: "Anl55400",
      license: "CC BY-SA 4.0",
      sourceUrl: "https://commons.wikimedia.org/wiki/File:Sukrusaracoglu.jpg",
    },
  },
  {
    slug: "tupras-stadyumu",
    venueName: "Tüpraş Stadyumu",
    officialName: "Beşiktaş Park",
    club: "Beşiktaş",
    clubCode: "BJK",
    city: "İstanbul",
    district: "Beşiktaş",
    capacity: 42590,
    imageSrc: "/images/stadiums/tupras-stadyumu.jpg",
    imageAlt:
      "Tüpraş Stadyumu (Beşiktaş Park) Boğaz kıyısı dış cephe ve tribünleri, İstanbul",
    aliases: ["tupras stadyumu", "besiktas park", "vodafone park", "inonu"],
    attribution: {
      author: "Matt Growcoot",
      license: "CC BY-SA 4.0",
      sourceUrl: "https://commons.wikimedia.org/wiki/File:Vodafone_Park.jpg",
    },
  },
  {
    slug: "papara-park",
    venueName: "Papara Park",
    officialName: "Şenol Güneş Spor Kompleksi",
    club: "Trabzonspor",
    clubCode: "TS",
    city: "Trabzon",
    district: "Ortahisar",
    capacity: 40782,
    imageSrc: "/images/stadiums/papara-park.jpg",
    imageAlt:
      "Papara Park (Şenol Güneş Spor Kompleksi) stadyum atmosferi, Trabzon",
    aliases: ["papara park", "senol gunes", "akyazi", "medical park"],
    attribution: {
      author: "Myrat",
      license: "CC BY-SA 4.0",
      sourceUrl:
        "https://commons.wikimedia.org/wiki/File:%C5%9Eenol_G%C3%BCne%C5%9F_Stadium.jpg",
    },
  },
];

/**
 * Türkçe karakterleri (`ğ, ş, ı, İ, ö, ü, ç`) ASCII karşılıklarına normalize eder.
 * Backend'den gelen mekan veya takım adlarını büyük/küçük harf duyarsız eşleştirmek için kullanılır.
 */
function normalizeTurkishText(value: string): string {
  return value
    .replace(/İ/g, "i")
    .replace(/I/g, "i")
    .replace(/ı/g, "i")
    .toLowerCase()
    .replace(/ğ/g, "g")
    .replace(/ş/g, "s")
    .replace(/ö/g, "o")
    .replace(/ü/g, "u")
    .replace(/ç/g, "c")
    .trim();
}

const CLUB_NAME_TO_CODE: ReadonlyArray<{
  keyword: string;
  code: keyof typeof CLUB_BRAND_PALETTE;
}> = [
  { keyword: "galatasaray", code: "GS" },
  { keyword: "fenerbahce", code: "FB" },
  { keyword: "besiktas", code: "BJK" },
  { keyword: "trabzonspor", code: "TS" },
  { keyword: "basaksehir", code: "BFK" },
  { keyword: "goztepe", code: "GOZ" },
  { keyword: "samsunspor", code: "SAM" },
  { keyword: "konyaspor", code: "KON" },
];

/**
 * Takım kodu (`"GS"`, `"GÖZ"`) veya tam takım adı (`"Galatasaray"`) üzerinden
 * kulüp renk çiftini döner; eşleşme yoksa varsayılan Süper Lig Crimson/Obsidian çiftini verir.
 */
export function getClubColors(teamCodeOrName?: string | null): ClubColorPair {
  if (!teamCodeOrName) {
    return DEFAULT_CLUB_COLORS;
  }

  const normalizedUpper = normalizeTurkishText(teamCodeOrName).toUpperCase();
  const direct = CLUB_BRAND_PALETTE[normalizedUpper];
  if (direct) {
    return direct;
  }

  const normalized = normalizeTurkishText(teamCodeOrName);
  const byName = CLUB_NAME_TO_CODE.find(({ keyword }) =>
    normalized.includes(keyword),
  );
  if (byName) {
    return CLUB_BRAND_PALETTE[byName.code] ?? DEFAULT_CLUB_COLORS;
  }

  return DEFAULT_CLUB_COLORS;
}

/**
 * Backend'den gelen `venueName` değerini (`"RAMS Park"`, `"Şükrü Saracoğlu"`, `"Beşiktaş Park"` vb.)
 * yerel Wikimedia Commons stadyum fotoğraf kaydıyla eşleştirir.
 */
export function findStadiumVisual(
  venueName?: string | null,
): StadiumCatalogItem | undefined {
  if (!venueName) {
    return undefined;
  }

  const normalized = normalizeTurkishText(venueName);
  return STADIUM_CATALOG.find(
    (item) =>
      normalizeTurkishText(item.venueName) === normalized ||
      item.aliases.some((alias) => normalized.includes(alias)),
  );
}

/**
 * Türk Lirası bilet fiyatlarını sıfır ondalıkla `₺1.450` biçiminde formatlar.
 * Her zaman `tabular-data` sınıfı ile birlikte kullanılır.
 */
export function formatTryCurrency(amount: number): string {
  return `₺${new Intl.NumberFormat("tr-TR", {
    maximumFractionDigits: 0,
  }).format(amount)}`;
}

/**
 * Stadyum kapasitesi veya kalan koltuk sayısını Türkçe binlik ayraçla (`52.600`) formatlar.
 */
export function formatCountTr(value: number): string {
  return new Intl.NumberFormat("tr-TR", {
    maximumFractionDigits: 0,
  }).format(value);
}
