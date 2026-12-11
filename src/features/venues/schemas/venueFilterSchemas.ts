import { z } from "zod";
import type { VenueResponseDto } from "@/shared/types";
import type { VenueFilterParams } from "../types/venueTypes";

/** `/venues` stadyum rehberinde 3 sütunlu ızgara için sayfa başına kart sayısı */
export const VENUE_CATALOG_PAGE_SIZE = 9;

/** Varsayılan sıralama kuralı: stadyum adına göre alfabetik (A-Z) */
export const DEFAULT_VENUE_SORT = "name,asc" as const;

export const venueCatalogSortSchema = z.enum([
  "name,asc",
  "name,desc",
  "capacity,desc",
  "capacity,asc",
]);

export type VenueCatalogSort = z.infer<typeof venueCatalogSortSchema>;

/**
 * `/venues` sayfasının URL query-string Tek Gerçek Kaynak (SSOT) filtre durumu.
 * Alan adları Spring Boot `VenueSpecification.filterBy` ve `Pageable` sözleşmesiyle uyumludur.
 */
export interface VenueCatalogFilters {
  /** Stadyum adı kısmi arama (`LIKE %name%`) */
  name: string;
  /** Şehir filtresi (backend'de büyük/küçük harf duyarsız tam eşleşme) */
  city: string;
  /** Sıralama ifadesi (`name,asc` | `name,desc` | `capacity,desc` | `capacity,asc`) */
  sort: VenueCatalogSort;
  /** 0-tabanlı sayfa indeksi */
  page: number;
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
 * URL `searchParams` içeriğini güvenli ve deterministik `VenueCatalogFilters` durumuna ayrıştırır.
 *
 * Hata Dayanıklılığı & Geriye Dönük Uyum:
 * - Bozuk `page=-2` veya `page=abc` değerleri `0`'a, bilinmeyen `sort` değeri
 *   `"name,asc"`'ye indirgenir; uygulama asla çökmez.
 * - `name` yoksa eski `?q=` parametresini okur (`mapCatalogToShowcaseStadium` geriye dönük uyumu).
 */
export function parseVenueCatalogParams(
  searchParams: Pick<URLSearchParams, "get">,
): VenueCatalogFilters {
  const name = (searchParams.get("name") ?? searchParams.get("q"))?.trim() ?? "";
  const city = searchParams.get("city")?.trim() ?? "";

  const rawSort = searchParams.get("sort");
  const sortResult = venueCatalogSortSchema.safeParse(rawSort);
  const sort = sortResult.success ? sortResult.data : DEFAULT_VENUE_SORT;

  const page = parseNonNegativePageParam(searchParams.get("page"));

  return {
    name,
    city,
    sort,
    page,
  };
}

/**
 * Temiz URL stratejisi ile `VenueCatalogFilters` durumunu query string'e serileştirir.
 *
 * Kurallar:
 * - Varsayılan değerler (`page=0`, `sort=name,asc`, boş stringler) URL'ye yazılmaz.
 * - Aktif filtreler ve `page > 0` korunduğundan `F5` yenilemesinde arama durumu kaybolmaz.
 */
export function buildVenueCatalogQueryString(
  filters: VenueCatalogFilters,
): string {
  const params = new URLSearchParams();

  const trimmedName = filters.name.trim();
  const trimmedCity = filters.city.trim();

  if (trimmedName) {
    params.set("name", trimmedName);
  }
  if (trimmedCity) {
    params.set("city", trimmedCity);
  }
  if (filters.sort !== DEFAULT_VENUE_SORT) {
    params.set("sort", filters.sort);
  }
  if (filters.page > 0) {
    params.set("page", String(filters.page));
  }

  return params.toString();
}

/**
 * URL filtre durumunu Spring Boot `GET /api/v1/venues` parametrelerine dönüştürür.
 */
export function toVenueFilterParams(
  filters: VenueCatalogFilters,
): VenueFilterParams {
  return {
    name: filters.name.trim() || undefined,
    city: filters.city.trim() || undefined,
    page: filters.page,
    size: VENUE_CATALOG_PAGE_SIZE,
    sort: filters.sort,
  };
}

/**
 * Varsayılan sıralama dışında herhangi bir arama/filtre alanının aktif olup olmadığını döner.
 */
export function hasActiveVenueFilters(filters: VenueCatalogFilters): boolean {
  return Boolean(
    filters.name.trim() ||
      filters.city.trim() ||
      filters.sort !== DEFAULT_VENUE_SORT,
  );
}

/**
 * Canlı stadyum listesinden tekrarsız ve Türkçe alfabetik sıralı şehir seçenekleri üretir.
 * Backend `city` filtresi büyük/küçük harf duyarsız tam eşleşme yaptığı için aynı şehrin
 * farklı yazımlarını tekilleştirir.
 */
export function extractDistinctVenueCities(
  venues: readonly VenueResponseDto[],
): string[] {
  const seenLower = new Set<string>();
  const cities: string[] = [];

  for (const venue of venues) {
    const trimmedCity = venue.city.trim();
    if (!trimmedCity) {
      continue;
    }

    const key = trimmedCity.toLocaleLowerCase("tr-TR");
    if (!seenLower.has(key)) {
      seenLower.add(key);
      cities.push(trimmedCity);
    }
  }

  return cities.sort((a, b) => a.localeCompare(b, "tr-TR"));
}
