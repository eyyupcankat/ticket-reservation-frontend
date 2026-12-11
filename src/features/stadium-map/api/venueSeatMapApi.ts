import { httpClient, type HttpClient } from "@/shared/api";
import {
  normalizePageResponse,
  type NormalizedPageResponse,
  type PageResponse,
  type SeatBulkCreateRequestDto,
  type SeatBulkCreateResponseDto,
  type SeatResponseDto,
  type SeatStatus,
  type VenueSeatMapRequestDto,
  type VenueSeatMapResponseDto,
} from "@/shared/types";

export interface EventSeatsQueryParams {
  eventId: string;
  status?: SeatStatus;
  page?: number;
  size?: number;
  sort?: string;
}

export interface VenueSeatMapApi {
  /** MongoDB üzerinde kayıtlı stadyum oturma krokisini getirir (Public) */
  getVenueSeatMap(
    venueId: string,
    signal?: AbortSignal,
  ): Promise<VenueSeatMapResponseDto>;
  /** Stadyum krokisini oluşturur veya günceller (`200 OK`, `ADMIN` veya Venue Owner) */
  upsertVenueSeatMap(
    venueId: string,
    layoutJson: string,
  ): Promise<VenueSeatMapResponseDto>;
  /** Stadyum krokisini MongoDB'den siler (`204 No Content`, `ADMIN` veya Venue Owner) */
  deleteVenueSeatMap(venueId: string): Promise<void>;
  /** PostgreSQL `seats` tablosuna toplu koltuk üretir (`201 Created`, `ADMIN` veya Organizer) */
  generateBulkSeats(
    payload: SeatBulkCreateRequestDto,
  ): Promise<SeatBulkCreateResponseDto>;
  /** `GET /api/v1/seats` sayfalanmış koltuk listesini getirir (Public, maks `size=2000`) */
  getEventSeatsPage(
    params: EventSeatsQueryParams,
    signal?: AbortSignal,
  ): Promise<NormalizedPageResponse<SeatResponseDto>>;
}

/**
 * Stadyum krokisi (MongoDB) ve etkinlik koltukları (PostgreSQL) REST istemcisi fabrikası.
 * Spring Boot `VenueSeatMapController` ve `SeatController` uçlarıyla birebir eşleşir.
 */
export function createVenueSeatMapApi(
  client: HttpClient = httpClient,
): VenueSeatMapApi {
  return {
    getVenueSeatMap: (venueId, signal) =>
      client.get<VenueSeatMapResponseDto>(
        `/api/v1/venues/${encodeURIComponent(venueId.trim())}/seat-map`,
        { skipAuth: true, signal },
      ),

    upsertVenueSeatMap: (venueId, layoutJson) => {
      const body: VenueSeatMapRequestDto = { layoutJson };
      return client.put<VenueSeatMapResponseDto>(
        `/api/v1/venues/${encodeURIComponent(venueId.trim())}/seat-map`,
        body,
      );
    },

    deleteVenueSeatMap: (venueId) =>
      client.delete<void>(
        `/api/v1/venues/${encodeURIComponent(venueId.trim())}/seat-map`,
      ),

    generateBulkSeats: (payload) =>
      client.post<SeatBulkCreateResponseDto>("/api/v1/seats/bulk", payload),

    getEventSeatsPage: async (params, signal) => {
      const page = await client.get<PageResponse<SeatResponseDto>>(
        "/api/v1/seats",
        {
          skipAuth: true,
          signal,
          query: {
            eventId: params.eventId.trim(),
            status: params.status,
            page: params.page ?? 0,
            size: params.size ?? 20,
            sort: params.sort?.trim() || undefined,
          },
        },
      );
      return normalizePageResponse(page);
    },
  };
}

/** Uygulama genelinde kullanılan varsayılan stadyum kroki & koltuk REST istemcisi. */
export const venueSeatMapApi: VenueSeatMapApi = createVenueSeatMapApi();

export const {
  getVenueSeatMap,
  upsertVenueSeatMap,
  deleteVenueSeatMap,
  generateBulkSeats,
  getEventSeatsPage,
} = venueSeatMapApi;
