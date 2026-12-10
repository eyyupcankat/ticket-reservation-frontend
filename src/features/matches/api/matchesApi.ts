import { httpClient, type HttpClient } from "@/shared/api";
import {
  normalizePageResponse,
  type EventResponseDto,
  type NormalizedPageResponse,
  type PageResponse,
} from "@/shared/types";
import { parseAvailableSeatCount } from "../schemas/matchSchemas";
import type {
  CreateEventReportRequestDto,
  EventFilterParams,
  EventReportResponseDto,
} from "../types/matchTypes";

/**
 * Süper Lig maçları (`events`), müsait koltuk sayacı ve topluluk şikayet API sözleşmesi (DIP).
 *
 * Neden arayüz ve fabrika (`createMatchesApi`)?
 * - UI bileşenleri ve custom hook'lar ham `fetch` detayından izole edilir; tüm HTTP
 *   çağrıları `httpClient` üzerinden `ControllerResponse<T>` zarfı açılarak ve
 *   `ApiClientError` standardında yürütülür.
 */
export interface MatchesApi {
  /** `GET /api/v1/events` (Public) — Dinamik filtreli ve sayfalanmış maç listesini döner. */
  getEvents(
    params?: EventFilterParams,
    signal?: AbortSignal,
  ): Promise<NormalizedPageResponse<EventResponseDto>>;
  /** `GET /api/v1/events/{id}` (Public) — Tekil maç detayını döner. */
  getEventById(
    eventId: string,
    signal?: AbortSignal,
  ): Promise<EventResponseDto>;
  /** `GET /api/v1/seats/available-count?eventId=...` (Public) — Kalan müsait koltuk sayısını döner. */
  getAvailableSeatCount(
    eventId: string,
    signal?: AbortSignal,
  ): Promise<number>;
  /** `POST /api/v1/events/{id}/reports` (Authenticated: USER/ADMIN) — Topluluk şikayeti oluşturur. */
  createEventReport(
    eventId: string,
    payload: CreateEventReportRequestDto,
  ): Promise<EventReportResponseDto>;
}

function normalizeOptionalString(value?: string): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

/**
 * Boş string filtreleri URL query parametrelerinden ayıklar; böylece backend'e
 * anlamsız `?name=` veya `?venueName=` sorgu parametreleri gitmez.
 */
function buildEventQueryParams(params?: EventFilterParams) {
  if (!params) {
    return undefined;
  }

  return {
    name: normalizeOptionalString(params.name),
    venueName: normalizeOptionalString(params.venueName),
    startDateFrom: normalizeOptionalString(params.startDateFrom),
    startDateTo: normalizeOptionalString(params.startDateTo),
    status: params.status,
    userId: normalizeOptionalString(params.userId),
    isVerified: params.isVerified,
    includeCancelled: params.includeCancelled,
    page: params.page,
    size: params.size,
    sort: normalizeOptionalString(params.sort),
  };
}

/**
 * `docs/api-contract.md` §5D ve §5E ile birebir uyumlu Matches API fabrikası.
 *
 * Güvenlik & Doğrulama Kuralları:
 * - Public okuma uçlarında (`getEvents`, `getEventById`, `getAvailableSeatCount`)
 *   `skipAuth: true` kullanılır; ziyaretçi token taşımıyorken veya anonim gezerken
 *   gereksiz `Authorization` başlığı eklenmez.
 * - `createEventReport` korunan uçtur; `skipAuth` verilmez, `httpClient` otomatik olarak
 *   `Authorization: Bearer <token>` enjekte eder ve süresi dolmuş tokenda Single-Flight
 *   refresh akışını çalıştırır.
 */
export function createMatchesApi(client: HttpClient = httpClient): MatchesApi {
  return {
    getEvents: async (params?: EventFilterParams, signal?: AbortSignal) => {
      const page = await client.get<PageResponse<EventResponseDto>>(
        "/api/v1/events",
        {
          query: buildEventQueryParams(params),
          skipAuth: true,
          signal,
        },
      );
      return normalizePageResponse(page);
    },

    getEventById: (eventId: string, signal?: AbortSignal) =>
      client.get<EventResponseDto>(
        `/api/v1/events/${encodeURIComponent(eventId)}`,
        {
          skipAuth: true,
          signal,
        },
      ),

    getAvailableSeatCount: async (eventId: string, signal?: AbortSignal) => {
      const rawCount = await client.get<unknown>(
        "/api/v1/seats/available-count",
        {
          query: { eventId },
          skipAuth: true,
          signal,
        },
      );
      return parseAvailableSeatCount(rawCount);
    },

    createEventReport: (
      eventId: string,
      payload: CreateEventReportRequestDto,
    ) =>
      client.post<EventReportResponseDto>(
        `/api/v1/events/${encodeURIComponent(eventId)}/reports`,
        payload,
      ),
  };
}

/** Uygulama genelinde kullanılan paylaşımlı Matches API istemcisi. */
export const matchesApi: MatchesApi = createMatchesApi();

export const {
  getEvents,
  getEventById,
  getAvailableSeatCount,
  createEventReport,
} = matchesApi;
