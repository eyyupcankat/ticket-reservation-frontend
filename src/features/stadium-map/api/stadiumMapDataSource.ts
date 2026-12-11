import {
  ApiClientError,
  graphqlClient,
  type GraphQlClient,
} from "@/shared/api";
import {
  normalizePageResponse,
  type NormalizedPageResponse,
  type PageResponse,
  type SeatResponseDto,
  type SeatStatus,
  type VenueSeatMapResponseDto,
} from "@/shared/types";
import { parseSeatCode } from "../lib/seatCodeParser";
import {
  parseVenueLayoutJson,
  type StadiumLayoutV1,
} from "../schemas/stadiumLayoutSchemas";
import { venueSeatMapApi, type VenueSeatMapApi } from "./venueSeatMapApi";

export interface VenueSeatMapData {
  venueId: string;
  layout: StadiumLayoutV1;
  rawLayoutJson: string;
  source: "v1" | "legacy";
}

export interface BlockSeatsQueryParams {
  eventId: string;
  block?: string;
  status?: SeatStatus;
  page?: number;
  size?: number;
  /** REST fallback'te tireli/boşluklu blok adlarını kesin ayırmak için bilinen `sectionCode` listesi */
  knownSectionCodes?: readonly string[];
}

/**
 * Dependency Inversion Principle (DIP) Stadyum Haritası Veri Kaynağı Arayüzü.
 *
 * Neden DIP kullanıyoruz?
 * - Backend 6.9 (`/graphql`) henüz aktif değildir; bugün `NEXT_PUBLIC_ENABLE_GRAPHQL=false`
 *   ile canlı Spring Boot REST uçlarından (`createRestStadiumMapDataSource`) besleniriz.
 * - Backend 6.9 yayınlandığında tek satır ortam değişkeni değişikliğiyle UI veya TanStack Query
 *   hook'larında hiçbir değişiklik yapmadan `createGraphQlStadiumMapDataSource`'a geçilir.
 */
export interface StadiumMapDataSource {
  readonly mode: "graphql" | "rest";
  getVenueSeatMap(
    venueId: string,
    block?: string,
    signal?: AbortSignal,
  ): Promise<VenueSeatMapData>;
  getEventSeats(
    params: BlockSeatsQueryParams,
    signal?: AbortSignal,
  ): Promise<NormalizedPageResponse<SeatResponseDto>>;
}

export interface RestDataSourceOptions {
  scanPageSize?: number;
  maxScanPages?: number;
}

const DEFAULT_SCAN_PAGE_SIZE = 1000;
const DEFAULT_MAX_SCAN_PAGES = 50;
const MAX_GRAPHQL_PAGE_SIZE = 500;

const VENUE_SEAT_MAP_QUERY = `
  query VenueSeatMap($venueId: ID!, $block: String) {
    venueSeatMap(venueId: $venueId, block: $block) {
      venueId
      layoutJson
    }
  }
`;

const EVENT_SEATS_QUERY = `
  query EventSeats($eventId: ID!, $status: SeatStatus, $block: String, $page: Int, $size: Int) {
    eventSeats(eventId: $eventId, status: $status, block: $block, page: $page, size: $size) {
      content {
        id
        eventId
        seatCode
        price
        status
        version
        lockedBy
        lockExpiresAt
      }
      pageNumber
      pageSize
      totalElements
      totalPages
      first
      last
    }
  }
`;

interface VenueSeatMapQueryResponse {
  venueSeatMap: VenueSeatMapResponseDto | null;
}

interface EventSeatsQueryResponse {
  eventSeats: PageResponse<SeatResponseDto>;
}

/**
 * `404` hatasının "mekan var ama henüz kroki yüklenmemiş" (`6001` / `VENUE_SEAT_MAP_NOT_FOUND`)
 * durumundan mı yoksa "mekan hiç yok" (`6000` / `VENUE_NOT_FOUND`) durumundan mı
 * kaynaklandığını kesin olarak ayırt eder.
 */
export function isSeatMapNotFoundError(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    (error.errorCode === "6001" ||
      error.errorCode === "VENUE_SEAT_MAP_NOT_FOUND")
  );
}

function parseAndValidateSeatMapPayload(
  venueId: string,
  rawLayoutJson: string,
  path: string,
): VenueSeatMapData {
  const parsed = parseVenueLayoutJson(rawLayoutJson);
  if (!parsed.ok) {
    throw new ApiClientError({
      status: 422,
      errorCode: "INVALID_SEAT_MAP_LAYOUT",
      rawMessage: parsed.issues[0] ?? parsed.error,
      path,
    });
  }

  return {
    venueId,
    layout: parsed.layout,
    rawLayoutJson,
    source: parsed.source,
  };
}

/**
 * Backend 6.9 `/graphql` sözleşmesi üzerinden yalnızca ilgili bloğu ve sayfalı koltukları çeken adaptör.
 */
export function createGraphQlStadiumMapDataSource(
  client: GraphQlClient = graphqlClient,
): StadiumMapDataSource {
  return {
    mode: "graphql",

    getVenueSeatMap: async (venueId, block, signal) => {
      const cleanVenueId = venueId.trim();
      const cleanBlock = block?.trim() || undefined;

      const data = await client.execute<VenueSeatMapQueryResponse>({
        query: VENUE_SEAT_MAP_QUERY,
        operationName: "VenueSeatMap",
        variables: {
          venueId: cleanVenueId,
          ...(cleanBlock ? { block: cleanBlock } : {}),
        },
        signal,
      });

      if (!data.venueSeatMap) {
        throw new ApiClientError({
          status: 404,
          errorCode: "VENUE_SEAT_MAP_NOT_FOUND",
          rawMessage: "Bu stadyum için henüz bir oturma krokisi tanımlanmamış.",
          path: "/graphql",
        });
      }

      return parseAndValidateSeatMapPayload(
        data.venueSeatMap.venueId,
        data.venueSeatMap.layoutJson,
        "/graphql",
      );
    },

    getEventSeats: async (params, signal) => {
      const cleanEventId = params.eventId.trim();
      const cleanBlock = params.block?.trim() || undefined;
      const page = Math.max(0, params.page ?? 0);
      const size = Math.min(MAX_GRAPHQL_PAGE_SIZE, Math.max(1, params.size ?? 100));

      const data = await client.execute<EventSeatsQueryResponse>({
        query: EVENT_SEATS_QUERY,
        operationName: "EventSeats",
        variables: {
          eventId: cleanEventId,
          page,
          size,
          ...(params.status ? { status: params.status } : {}),
          ...(cleanBlock ? { block: cleanBlock } : {}),
        },
        signal,
      });

      return normalizePageResponse(data.eventSeats);
    },
  };
}

/**
 * Canlı Spring Boot REST uçları (`GET /api/v1/venues/{id}/seat-map` + `GET /api/v1/seats`)
 * üzerinden çalışan adaptör.
 *
 * `GET /api/v1/seats` ucu henüz `block` query parametresi desteklemediği için `block`
 * verildiğinde `size=1000` (tavan `maxScanPages=50`) dilimleriyle sayfaları tarar ve
 * `parseSeatCode(..., knownSectionCodes)` ile yalnızca seçili bloğun koltuklarını süzer.
 */
export function createRestStadiumMapDataSource(
  api: VenueSeatMapApi = venueSeatMapApi,
  options: RestDataSourceOptions = {},
): StadiumMapDataSource {
  const scanPageSize = Math.max(1, options.scanPageSize ?? DEFAULT_SCAN_PAGE_SIZE);
  const maxScanPages = Math.max(1, options.maxScanPages ?? DEFAULT_MAX_SCAN_PAGES);

  return {
    mode: "rest",

    getVenueSeatMap: async (venueId, _block, signal) => {
      const cleanVenueId = venueId.trim();
      const response = await api.getVenueSeatMap(cleanVenueId, signal);
      return parseAndValidateSeatMapPayload(
        response.venueId,
        response.layoutJson,
        `/api/v1/venues/${encodeURIComponent(cleanVenueId)}/seat-map`,
      );
    },

    getEventSeats: async (params, signal) => {
      const cleanEventId = params.eventId.trim();
      const cleanBlock = params.block?.trim() ?? "";
      const requestedPage = Math.max(0, params.page ?? 0);
      const requestedSize = Math.max(1, params.size ?? (cleanBlock ? 500 : 100));

      if (!cleanBlock) {
        return api.getEventSeatsPage(
          {
            eventId: cleanEventId,
            status: params.status,
            page: requestedPage,
            size: requestedSize,
            sort: "seatCode,asc",
          },
          signal,
        );
      }

      const matchedSeats: SeatResponseDto[] = [];

      for (let scanPage = 0; scanPage < maxScanPages; scanPage += 1) {
        if (signal?.aborted) {
          throw new DOMException("The operation was aborted.", "AbortError");
        }

        const pageResult = await api.getEventSeatsPage(
          {
            eventId: cleanEventId,
            status: params.status,
            page: scanPage,
            size: scanPageSize,
            sort: "seatCode,asc",
          },
          signal,
        );

        for (const seat of pageResult.content) {
          const parsed = parseSeatCode(seat.seatCode, params.knownSectionCodes);
          if (parsed && parsed.sectionCode === cleanBlock) {
            matchedSeats.push(seat);
          }
        }

        if (pageResult.last || pageResult.content.length === 0) {
          break;
        }
      }

      const totalElements = matchedSeats.length;
      const totalPages =
        totalElements === 0 ? 0 : Math.ceil(totalElements / requestedSize);
      const start = requestedPage * requestedSize;
      const content = matchedSeats.slice(start, start + requestedSize);

      return normalizePageResponse({
        content,
        pageNumber: requestedPage,
        pageSize: requestedSize,
        totalElements,
        totalPages,
      });
    },
  };
}

/** `NEXT_PUBLIC_ENABLE_GRAPHQL=true` bayrağının aktif olup olmadığını döner. */
export function isGraphQlEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_GRAPHQL === "true";
}

/** Ortam bayrağına göre GraphQL veya canlı REST veri adaptörünü seçer. */
export function createDefaultStadiumMapDataSource(): StadiumMapDataSource {
  return isGraphQlEnabled()
    ? createGraphQlStadiumMapDataSource()
    : createRestStadiumMapDataSource();
}

/** Uygulama genelinde kullanılan aktif DIP stadyum haritası veri kaynağı. */
export const stadiumMapDataSource: StadiumMapDataSource =
  createDefaultStadiumMapDataSource();
