"use client";

import {
  keepPreviousData as keepPreviousQueryData,
  useQueries,
  useQuery,
} from "@tanstack/react-query";
import { useMemo } from "react";
import type { ApiClientError } from "@/shared/api";
import type { EventResponseDto, NormalizedPageResponse } from "@/shared/types";
import { matchesApi } from "../api/matchesApi";
import type { EventFilterParams } from "../types/matchTypes";

/**
 * Maç ve koltuk müsaitlik sorguları için merkezi TanStack Query önbellek anahtarları.
 *
 * Neden merkezi key fabrikası?
 * - Görev 3.4'te şikayet mutasyonu sonrası `["events", "detail", id]` veya Görev 5'te
 *   koltuk kilitleme sonrası `["seats", "available-count", eventId]` önbelleğini tek
 *   yerden invalidation ile güncellemek için deterministik anahtar yapısı sağlar.
 */
export const matchesQueryKeys = {
  all: ["events"] as const,
  list: (filters: EventFilterParams = {}) => ["events", filters] as const,
  detail: (eventId: string) => ["events", "detail", eventId] as const,
  availableSeatCount: (eventId: string) =>
    ["seats", "available-count", eventId] as const,
};

export interface UseMatchQueryOptions {
  /** `false` ise sorgu otomatik çalıştırılmaz */
  enabled?: boolean;
  /** Sayfa/filtre geçişlerinde önceki liste verisini ekranda tutarak sıçramayı önler */
  keepPreviousData?: boolean;
}

/**
 * Filtreli ve sayfalanmış Süper Lig maç listesini (`GET /api/v1/events`) çeker.
 *
 * @param filters Arama, stadyum, tarih, onay ve sayfalama parametreleri
 * @param options Sorgu kontrol seçenekleri
 */
export function useEventsQuery(
  filters: EventFilterParams = {},
  options: UseMatchQueryOptions = {},
) {
  return useQuery<NormalizedPageResponse<EventResponseDto>, ApiClientError>({
    queryKey: matchesQueryKeys.list(filters),
    queryFn: ({ signal }) => matchesApi.getEvents(filters, signal),
    enabled: options.enabled ?? true,
    placeholderData: options.keepPreviousData
      ? keepPreviousQueryData
      : undefined,
    staleTime: 30_000,
  });
}

/**
 * Tekil maç detayını (`GET /api/v1/events/{id}`) getirir.
 *
 * - `eventId` boşsa istek atılmaz.
 * - Backend Redis'te 5 dk cache'lediği için `staleTime` 60 sn olarak ayarlanır.
 *
 * @param eventId Etkinlik UUID'si
 * @param options Sorgu kontrol seçenekleri
 */
export function useEventDetailQuery(
  eventId: string | null | undefined,
  options: UseMatchQueryOptions = {},
) {
  const normalizedId = eventId?.trim() ?? "";

  return useQuery<EventResponseDto, ApiClientError>({
    queryKey: matchesQueryKeys.detail(normalizedId),
    queryFn: ({ signal }) => matchesApi.getEventById(normalizedId, signal),
    enabled: Boolean(normalizedId) && (options.enabled ?? true),
    staleTime: 60_000,
  });
}

/**
 * Tekil maç için canlı kalan müsait koltuk sayısını (`GET /api/v1/seats/available-count`) çeker.
 *
 * @param eventId Etkinlik UUID'si
 * @param options Sorgu kontrol seçenekleri
 */
export function useAvailableSeatCountQuery(
  eventId: string | null | undefined,
  options: UseMatchQueryOptions = {},
) {
  const normalizedId = eventId?.trim() ?? "";

  return useQuery<number, ApiClientError>({
    queryKey: matchesQueryKeys.availableSeatCount(normalizedId),
    queryFn: ({ signal }) =>
      matchesApi.getAvailableSeatCount(normalizedId, signal),
    enabled: Boolean(normalizedId) && (options.enabled ?? true),
    staleTime: 15_000,
  });
}

export interface AvailableSeatCountsResult {
  /** Her `eventId` için çözülmüş müsait koltuk sayısı (`yükleniyor` veya `hata` anında `null`) */
  countsByEventId: Record<string, number | null>;
  /** Herhangi bir vitrin maçının koltuk sayacı halen yükleniyorsa `true` */
  isAnyLoading: boolean;
}

/**
 * Ana sayfa vitrinindeki görünür maçlar için (en fazla 6 maç) paralel
 * `GET /api/v1/seats/available-count` sorguları çalıştırır.
 *
 * Hata Dayanıklılığı (Graceful Degradation):
 * - Bir maçın koltuk sayacı `503` veya ağ hatası verirse `countsByEventId[eventId]` değeri
 *   `null` olarak döner; diğer maçlar ve ana sayfa vitrini kesintisiz çalışmaya devam eder.
 *
 * @param eventIds Koltuk sayısı sorgulanacak yayındaki maç ID listesi
 */
export function useAvailableSeatCountsQuery(
  eventIds: readonly string[],
): AvailableSeatCountsResult {
  const uniqueIds = useMemo(
    () =>
      Array.from(
        new Set(eventIds.map((id) => id.trim()).filter((id) => id.length > 0)),
      ),
    [eventIds],
  );

  const queries = useQueries({
    queries: uniqueIds.map((eventId) => ({
      queryKey: matchesQueryKeys.availableSeatCount(eventId),
      queryFn: ({ signal }: { signal: AbortSignal }) =>
        matchesApi.getAvailableSeatCount(eventId, signal),
      staleTime: 15_000,
    })),
  });

  const countsByEventId: Record<string, number | null> = {};
  let isAnyLoading = false;

  uniqueIds.forEach((eventId, index) => {
    const queryResult = queries[index];
    if (!queryResult) {
      countsByEventId[eventId] = null;
      return;
    }

    if (queryResult.isPending) {
      isAnyLoading = true;
    }

    countsByEventId[eventId] =
      queryResult.isSuccess && typeof queryResult.data === "number"
        ? queryResult.data
        : null;
  });

  return {
    countsByEventId,
    isAnyLoading,
  };
}
