import { z } from "zod";
import type { EventFilterParams } from "../types/matchTypes";

/** `/matches` kataloğu sayfa başına maç sayısı (sayfa içi paralel koltuk sayacı bütçesiyle dengeli) */
export const MATCH_CATALOG_PAGE_SIZE = 10;

/** Varsayılan sıralama kuralı: en yakın maçtan başlayarak artan tarih */
export const DEFAULT_MATCH_SORT = "date,asc" as const;

export const matchCatalogSortSchema = z.enum(["date,asc", "date,desc"]);

export type MatchCatalogSort = z.infer<typeof matchCatalogSortSchema>;

/**
 * `/matches` sayfasının URL query-string Tek Gerçek Kaynak (SSOT) filtre durumu.
 * Alan adları backend `EventFilterRequestDto` sözleşmesiyle birebir uyumludur.
 */
export interface MatchCatalogFilters {
  name: string;
  /** Backend `EventFilterRequestDto.venueName` ile birebir eşleşen stadyum/mekan adı */
  venueName: string;
  /** `"YYYY-MM-DD"` biçiminde başlangıç tarihi veya boş string */
  startDateFrom: string;
  /** `"YYYY-MM-DD"` biçiminde bitiş tarihi veya boş string */
  startDateTo: string;
  /** Yalnızca admin onaylı (`isVerified: true`) maçları filtrele */
  isVerified: boolean;
  sort: MatchCatalogSort;
  /** 0-tabanlı sayfa indeksi */
  page: number;
}

const DATE_INPUT_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MIN_FILTER_YEAR = 1900;
const MAX_FILTER_YEAR = 2199;

function isValidCalendarDate(dateStr: string): boolean {
  if (!DATE_INPUT_REGEX.test(dateStr)) {
    return false;
  }

  const [yearStr, monthStr, dayStr] = dateStr.split("-");
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < MIN_FILTER_YEAR ||
    year > MAX_FILTER_YEAR
  ) {
    return false;
  }

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return (
    utcDate.getUTCFullYear() === year &&
    utcDate.getUTCMonth() === month - 1 &&
    utcDate.getUTCDate() === day
  );
}

/**
 * `<input type="date">` ve URL query parametreleri için güvenli tarih şeması (`""` veya geçerli `YYYY-MM-DD`).
 * Yıl aralığı (`1900–2199`) sınırı sayesinde tarayıcıda klavyeden tarih girerken oluşan
 * ara değerler (`0002-03-10` vb.) geçerli kabul edilmez.
 */
export const isoDateInputSchema = z
  .string()
  .trim()
  .refine((value) => value === "" || isValidCalendarDate(value), {
    message: "Geçerli bir tarih seçin (YYYY-AA-GG).",
  });

/**
 * Tarih aralığı çapraz doğrulama şeması (Jakarta Bean Validation çapraz alan kuralının frontend karşılığı).
 * Başlangıç tarihi bitiş tarihinden büyükse hata üretir; böylece sunucuya geçersiz aralık gitmez.
 */
export const matchDateRangeSchema = z
  .object({
    startDateFrom: isoDateInputSchema,
    startDateTo: isoDateInputSchema,
  })
  .refine(
    ({ startDateFrom, startDateTo }) =>
      !startDateFrom || !startDateTo || startDateFrom <= startDateTo,
    {
      message: "Başlangıç tarihi bitiş tarihinden sonra olamaz.",
      path: ["startDateFrom"],
    },
  );

/**
 * URL'den gelen `startDateFrom` / `startDateTo` parametresini (`2027-03-14` veya `2027-03-14T00:00:00`)
 * güvenli `YYYY-MM-DD` input formatına indirger; geçersizse `""` döner.
 */
function normalizeUrlDateParam(rawValue: string | null): string {
  if (!rawValue) {
    return "";
  }

  const candidate = rawValue.trim().slice(0, 10);
  const parsed = isoDateInputSchema.safeParse(candidate);
  return parsed.success ? parsed.data : "";
}

function parseNonNegativePageParam(rawPage: string | null): number {
  if (!rawPage) {
    return 0;
  }

  const trimmed = rawPage.trim();
  if (!/^\d+$/.test(trimmed)) {
    return 0;
  }

  const parsed = Number(trimmed);
  return Number.isSafeInteger(parsed) && parsed >= 0 ? parsed : 0;
}

/**
 * URL `searchParams` içeriğini güvenli ve deterministik `MatchCatalogFilters` durumuna ayrıştırır.
 *
 * Hata Dayanıklılığı:
 * - Bozuk `page=-3` veya `page=abc` değerleri `0`'a, bilinmeyen `sort` değeri `"date,asc"`'ye,
 *   geçersiz tarih değerleri `""`'ye indirgenir; uygulama asla çökmez.
 * - Geriye dönük kısa URL uyumu için `startDateFrom`/`startDateTo` yoksa sırasıyla `fromDate`/`toDate` okunur.
 */
export function parseMatchCatalogParams(
  searchParams: Pick<URLSearchParams, "get">,
): MatchCatalogFilters {
  const name = searchParams.get("name")?.trim() ?? "";
  const venueName = searchParams.get("venueName")?.trim() ?? "";
  const startDateFrom = normalizeUrlDateParam(
    searchParams.get("startDateFrom") ?? searchParams.get("fromDate"),
  );
  const startDateTo = normalizeUrlDateParam(
    searchParams.get("startDateTo") ?? searchParams.get("toDate"),
  );
  const isVerified = searchParams.get("isVerified") === "true";

  const rawSort = searchParams.get("sort");
  const sortResult = matchCatalogSortSchema.safeParse(rawSort);
  const sort = sortResult.success ? sortResult.data : DEFAULT_MATCH_SORT;

  const page = parseNonNegativePageParam(searchParams.get("page"));

  return {
    name,
    venueName,
    startDateFrom,
    startDateTo,
    isVerified,
    sort,
    page,
  };
}

/**
 * Seçili tarih aralığını Zod ile doğrular; geçerliyse `null`, hatalıysa ilk Türkçe hata mesajını döner.
 */
export function validateMatchDateRange(
  startDateFrom: string,
  startDateTo: string,
): string | null {
  const result = matchDateRangeSchema.safeParse({ startDateFrom, startDateTo });
  if (result.success) {
    return null;
  }
  return result.error.issues[0]?.message ?? "Geçersiz tarih aralığı.";
}

/**
 * Temiz URL stratejisi ile `MatchCatalogFilters` durumunu query string'e serileştirir.
 *
 * Kurallar:
 * - Varsayılan değerler (`page=0`, `sort=date,asc`, `isVerified=false`, boş stringler)
 *   URL kalabalığı yaratmamak için query string'e yazılmaz.
 * - Aktif filtreler veya `page > 0` korunduğundan `F5` yenileme ve link paylaşımı %100 çalışır.
 */
export function buildMatchCatalogQueryString(
  filters: MatchCatalogFilters,
): string {
  const params = new URLSearchParams();

  const trimmedName = filters.name.trim();
  const trimmedVenueName = filters.venueName.trim();

  if (trimmedName) {
    params.set("name", trimmedName);
  }
  if (trimmedVenueName) {
    params.set("venueName", trimmedVenueName);
  }
  if (filters.startDateFrom) {
    params.set("startDateFrom", filters.startDateFrom);
  }
  if (filters.startDateTo) {
    params.set("startDateTo", filters.startDateTo);
  }
  if (filters.isVerified) {
    params.set("isVerified", "true");
  }
  if (filters.sort !== DEFAULT_MATCH_SORT) {
    params.set("sort", filters.sort);
  }
  if (filters.page > 0) {
    params.set("page", String(filters.page));
  }

  return params.toString();
}

/**
 * URL filtre durumunu Spring Boot `GET /api/v1/events` (`EventFilterRequestDto` + `Pageable`)
 * parametrelerine dönüştürür.
 *
 * Tarih Sınır Dönüşümü:
 * - URL'de temiz `YYYY-MM-DD` tutulan tarihler backend'in `LocalDateTime` sözleşmesine
 *   uyması için gün başı (`T00:00:00`) ve gün sonu (`T23:59:59`) olarak genişletilir.
 */
export function toEventFilterParams(
  filters: MatchCatalogFilters,
): EventFilterParams {
  return {
    name: filters.name.trim() || undefined,
    venueName: filters.venueName.trim() || undefined,
    startDateFrom: filters.startDateFrom
      ? `${filters.startDateFrom}T00:00:00`
      : undefined,
    startDateTo: filters.startDateTo
      ? `${filters.startDateTo}T23:59:59`
      : undefined,
    isVerified: filters.isVerified ? true : undefined,
    page: filters.page,
    size: MATCH_CATALOG_PAGE_SIZE,
    sort: filters.sort,
  };
}

/**
 * Varsayılan sıralama dışında veya herhangi bir arama/filtre alanının aktif olup olmadığını döner.
 */
export function hasActiveMatchFilters(filters: MatchCatalogFilters): boolean {
  return Boolean(
    filters.name.trim() ||
      filters.venueName.trim() ||
      filters.startDateFrom ||
      filters.startDateTo ||
      filters.isVerified ||
      filters.sort !== DEFAULT_MATCH_SORT,
  );
}
