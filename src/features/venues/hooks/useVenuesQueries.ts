"use client";

import {
  keepPreviousData as keepPreviousQueryData,
  useQuery,
} from "@tanstack/react-query";
import type { ApiClientError } from "@/shared/api";
import type { NormalizedPageResponse, VenueResponseDto } from "@/shared/types";
import { venuesApi } from "../api/venuesApi";
import type { VenueFilterParams } from "../types/venueTypes";

/**
 * Stadyum sorguları için merkezi TanStack Query önbellek anahtar fabrikası.
 *
 * Neden merkezi key fabrikası?
 * - İleride stadyum oluşturma/güncelleme mutasyonlarında (`Aşama 6`) yalnızca
 *   `venuesQueryKeys.all` geçersiz kılınarak ilgili tüm liste ve detay sorguları
 *   tutarlı biçimde yenilenir.
 */
export const venuesQueryKeys = {
  all: ["venues"] as const,
  list: (params: VenueFilterParams = {}) => ["venues", "list", params] as const,
  detail: (venueId: string) => ["venues", "detail", venueId] as const,
};

export interface UseVenueQueryOptions {
  /** `false` ise sorgu otomatik çalıştırılmaz (örn. `venueId` henüz yoksa) */
  enabled?: boolean;
  /** Sayfa/filtre geçişlerinde önceki liste verisini ekranda tutarak sıçramayı önler */
  keepPreviousData?: boolean;
}

/**
 * Filtreli ve sayfalanmış stadyum listesini (`GET /api/v1/venues`) TanStack Query ile çeker.
 *
 * @param params İsteğe bağlı stadyum adı, şehir ve sayfalama parametreleri
 * @param options Sorgu kontrol seçenekleri
 */
export function useVenuesQuery(
  params: VenueFilterParams = {},
  options: UseVenueQueryOptions = {},
) {
  return useQuery<NormalizedPageResponse<VenueResponseDto>, ApiClientError>({
    queryKey: venuesQueryKeys.list(params),
    queryFn: ({ signal }) => venuesApi.getVenues(params, signal),
    enabled: options.enabled ?? true,
    placeholderData: options.keepPreviousData
      ? keepPreviousQueryData
      : undefined,
    staleTime: 60_000,
  });
}

/**
 * Tekil stadyum detayını (`GET /api/v1/venues/{id}`) getirir.
 *
 * - `venueId` boş, `null` veya `undefined` iken istek atılmaz (`enabled: false`).
 * - Backend Redis'te 10 dk cache'lediği için istemci `staleTime` 2 dk tutulur.
 *
 * @param venueId Stadyum UUID'si
 * @param options Sorgu kontrol seçenekleri
 */
export function useVenueDetailQuery(
  venueId: string | null | undefined,
  options: UseVenueQueryOptions = {},
) {
  const normalizedId = venueId?.trim() ?? "";

  return useQuery<VenueResponseDto, ApiClientError>({
    queryKey: venuesQueryKeys.detail(normalizedId),
    queryFn: ({ signal }) => venuesApi.getVenueById(normalizedId, signal),
    enabled: Boolean(normalizedId) && (options.enabled ?? true),
    staleTime: 120_000,
  });
}
