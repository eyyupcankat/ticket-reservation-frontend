import { httpClient, type HttpClient } from "@/shared/api";
import {
  normalizePageResponse,
  type NormalizedPageResponse,
  type PageResponse,
  type VenueResponseDto,
} from "@/shared/types";
import type { VenueFilterParams } from "../types/venueTypes";

/**
 * Stadyum ve mekan (`venues`) API istemci sözleşmesi (DIP).
 *
 * Neden arayüz ve fabrika (`createVenuesApi`)?
 * - UI bileşenleri ve TanStack Query hook'ları ham `fetch` veya URL detayını bilmez;
 *   tüm çağrılar merkezi `httpClient` üzerinden `ControllerResponse<T>` zarfı açılarak yürütülür.
 * - Testlerde sahte `HttpClient` enjekte edilebilir; üretimde paylaşılan `httpClient` kullanılır.
 */
export interface VenuesApi {
  /** `GET /api/v1/venues` (Public) — Filtreli ve sayfalanmış stadyum listesini döner. */
  getVenues(
    params?: VenueFilterParams,
    signal?: AbortSignal,
  ): Promise<NormalizedPageResponse<VenueResponseDto>>;
  /** `GET /api/v1/venues/{id}` (Public) — Tekil stadyum detayını döner. */
  getVenueById(
    venueId: string,
    signal?: AbortSignal,
  ): Promise<VenueResponseDto>;
}

/**
 * Boş string filtre değerlerini (`""`, `"  "`) URL query string'inden temizler;
 * böylece backend `LIKE '%%'` veya gereksiz filtre parametresi almaz.
 */
function buildVenueQueryParams(params?: VenueFilterParams) {
  if (!params) {
    return undefined;
  }

  const trimmedName = params.name?.trim();
  const trimmedCity = params.city?.trim();
  const trimmedSort = params.sort?.trim();

  return {
    name: trimmedName ? trimmedName : undefined,
    city: trimmedCity ? trimmedCity : undefined,
    page: params.page,
    size: params.size,
    sort: trimmedSort ? trimmedSort : undefined,
  };
}

/**
 * `docs/api-contract.md` §5C ile uyumlu Venues API fabrikası.
 *
 * Güvenlik & Sayfalama Notları:
 * - `getVenues` ve `getVenueById` public okuma uçları olduğu için `skipAuth: true` ile
 *   çağrılır; oturumsuz ziyaretçide gereksiz `Authorization` başlığı veya `401` refresh
 *   döngüsü tetiklenmez.
 * - Sayfalı yanıtlar Jackson `first`/`isFirst` ve `last`/`isLast` farklarına karşı mutlaka
 *   `normalizePageResponse()` ile normalize edilir.
 */
export function createVenuesApi(client: HttpClient = httpClient): VenuesApi {
  return {
    getVenues: async (params?: VenueFilterParams, signal?: AbortSignal) => {
      const page = await client.get<PageResponse<VenueResponseDto>>(
        "/api/v1/venues",
        {
          query: buildVenueQueryParams(params),
          skipAuth: true,
          signal,
        },
      );
      return normalizePageResponse(page);
    },

    getVenueById: (venueId: string, signal?: AbortSignal) =>
      client.get<VenueResponseDto>(
        `/api/v1/venues/${encodeURIComponent(venueId)}`,
        {
          skipAuth: true,
          signal,
        },
      ),
  };
}

/** Uygulama genelinde kullanılan paylaşımlı Venues API istemcisi. */
export const venuesApi: VenuesApi = createVenuesApi();

export const { getVenues, getVenueById } = venuesApi;
