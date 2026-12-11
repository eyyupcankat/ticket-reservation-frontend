"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from "@tanstack/react-query";
import { ApiClientError } from "@/shared/api";
import type {
  NormalizedPageResponse,
  SeatBulkCreateRequestDto,
  SeatBulkCreateResponseDto,
  SeatResponseDto,
  SeatStatus,
  VenueSeatMapResponseDto,
} from "@/shared/types";
import {
  stadiumMapDataSource,
  type StadiumMapDataSource,
  type VenueSeatMapData,
} from "../api/stadiumMapDataSource";
import { venueSeatMapApi, type VenueSeatMapApi } from "../api/venueSeatMapApi";

/** Zoom 2 canlı koltuk durumu yenileme aralığı (15 saniye). */
export const DEFAULT_BLOCK_SEATS_POLL_INTERVAL_MS = 15_000;

export const stadiumMapQueryKeys = {
  all: ["stadium-map"] as const,
  seatMap: (venueId: string) =>
    ["stadium-map", "venue-seat-map", venueId] as const,
  eventSeatsRoot: (eventId: string) =>
    ["stadium-map", "event-seats", eventId] as const,
  blockSeats: (
    eventId: string,
    blockCode: string,
    status?: SeatStatus,
    page?: number,
    size?: number,
  ) =>
    [
      "stadium-map",
      "event-seats",
      eventId,
      {
        blockCode,
        status: status ?? null,
        page: page ?? 0,
        size: size ?? 500,
      },
    ] as const,
};

export interface UseVenueSeatMapQueryOptions {
  block?: string;
  enabled?: boolean;
  dataSource?: StadiumMapDataSource;
}

export interface UseBlockSeatsQueryOptions {
  status?: SeatStatus;
  page?: number;
  size?: number;
  knownSectionCodes?: readonly string[];
  enabled?: boolean;
  /** `false` verilirse otomatik 15 sn polling kapatılır */
  poll?: boolean;
  refetchIntervalMs?: number;
  dataSource?: StadiumMapDataSource;
}

/**
 * Stadyum krokisini (`layoutJson`) DIP `StadiumMapDataSource` üzerinden çeker ve
 * Zod v4 (`parseVenueLayoutJson`) doğrulamasıyla birlikte önbelleğe alır.
 *
 * `4xx` istemci hatalarında (ör. `404` / `6001` kroki yok) ve `422` bozuk kroki
 * şemasında gereksiz tekrar deneme (`retry: false`) yapmaz.
 */
export function useVenueSeatMapQuery(
  venueId: string | null | undefined,
  options: UseVenueSeatMapQueryOptions = {},
): UseQueryResult<VenueSeatMapData, ApiClientError> {
  const normalizedVenueId = venueId?.trim() ?? "";
  const dataSource = options.dataSource ?? stadiumMapDataSource;

  return useQuery<VenueSeatMapData, ApiClientError>({
    queryKey: stadiumMapQueryKeys.seatMap(normalizedVenueId),
    queryFn: ({ signal }) =>
      dataSource.getVenueSeatMap(normalizedVenueId, options.block, signal),
    enabled: Boolean(normalizedVenueId) && (options.enabled ?? true),
    staleTime: 5 * 60_000,
    retry: (failureCount, error) => {
      if (
        error instanceof ApiClientError &&
        error.status >= 400 &&
        error.status < 500
      ) {
        return false;
      }
      return failureCount < 1;
    },
  });
}

/**
 * Yalnızca Zoom 2 görünümünde seçili bloğun canlı koltuk durumlarını (`AVAILABLE`/`LOCKED`/`SOLD`/`BLOCKED`)
 * çeker. Sekme arka plandayken gereksiz ağ yükü oluşturmamak için `refetchIntervalInBackground: false`
 * ile çalışır ve varsayılan olarak 15 saniyede bir tazeler.
 */
export function useBlockSeatsQuery(
  eventId: string | null | undefined,
  blockCode: string | null | undefined,
  options: UseBlockSeatsQueryOptions = {},
): UseQueryResult<NormalizedPageResponse<SeatResponseDto>, ApiClientError> {
  const normalizedEventId = eventId?.trim() ?? "";
  const normalizedBlockCode = blockCode?.trim() ?? "";
  const dataSource = options.dataSource ?? stadiumMapDataSource;
  const page = options.page ?? 0;
  const size = options.size ?? 500;
  const isActive =
    Boolean(normalizedEventId) &&
    Boolean(normalizedBlockCode) &&
    (options.enabled ?? true);

  const refetchInterval =
    options.poll === false
      ? false
      : (options.refetchIntervalMs ?? DEFAULT_BLOCK_SEATS_POLL_INTERVAL_MS);

  return useQuery<NormalizedPageResponse<SeatResponseDto>, ApiClientError>({
    queryKey: stadiumMapQueryKeys.blockSeats(
      normalizedEventId,
      normalizedBlockCode,
      options.status,
      page,
      size,
    ),
    queryFn: ({ signal }) =>
      dataSource.getEventSeats(
        {
          eventId: normalizedEventId,
          block: normalizedBlockCode,
          status: options.status,
          page,
          size,
          knownSectionCodes: options.knownSectionCodes,
        },
        signal,
      ),
    enabled: isActive,
    staleTime: 10_000,
    refetchInterval: isActive ? refetchInterval : false,
    refetchIntervalInBackground: false,
  });
}

/**
 * Stadium Builder üzerinden düzenlenen `layoutJson` verisini `PUT /api/v1/venues/{id}/seat-map`
 * ucuna kaydeder ve başarılı olduğunda ilgili stadyum kroki önbelleğini temizler.
 */
export function useSaveVenueSeatMapMutation(
  venueId: string,
  api: VenueSeatMapApi = venueSeatMapApi,
): UseMutationResult<VenueSeatMapResponseDto, ApiClientError, string> {
  const queryClient = useQueryClient();
  const normalizedVenueId = venueId.trim();

  return useMutation<VenueSeatMapResponseDto, ApiClientError, string>({
    mutationFn: (layoutJson) =>
      api.upsertVenueSeatMap(normalizedVenueId, layoutJson),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: stadiumMapQueryKeys.seatMap(normalizedVenueId),
      }),
  });
}

/**
 * Etkinlik için toplu koltuk üretimini (`POST /api/v1/seats/bulk`) tetikler;
 * başarı sonrasında hem blok koltuk önbelleğini hem de maç detayındaki müsait koltuk
 * sayacı önbelleğini (`["seats", "available-count", eventId]`) yeniler.
 */
export function useGenerateBulkSeatsMutation(
  api: VenueSeatMapApi = venueSeatMapApi,
): UseMutationResult<
  SeatBulkCreateResponseDto,
  ApiClientError,
  SeatBulkCreateRequestDto
> {
  const queryClient = useQueryClient();

  return useMutation<
    SeatBulkCreateResponseDto,
    ApiClientError,
    SeatBulkCreateRequestDto
  >({
    mutationFn: (payload) => api.generateBulkSeats(payload),
    onSuccess: (_data, variables) => {
      const cleanEventId = variables.eventId.trim();
      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: stadiumMapQueryKeys.eventSeatsRoot(cleanEventId),
        }),
        queryClient.invalidateQueries({
          queryKey: ["seats", "available-count", cleanEventId],
        }),
      ]);
    },
  });
}
