import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  ApiClientError,
  GraphQlClientError,
  createGraphQlClient,
  createHttpClient,
  createMemoryTokenStorage,
} from "@/shared/api";
import { TEST_API_BASE_URL, wrapControllerResponse } from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import type { SeatBulkCreateRequestDto, SeatResponseDto } from "@/shared/types";
import {
  createGraphQlStadiumMapDataSource,
  createRestStadiumMapDataSource,
  isSeatMapNotFoundError,
} from "../api/stadiumMapDataSource";
import { createVenueSeatMapApi } from "../api/venueSeatMapApi";
import {
  stadiumMapQueryKeys,
  useBlockSeatsQuery,
  useGenerateBulkSeatsMutation,
  useSaveVenueSeatMapMutation,
  useVenueSeatMapQuery,
} from "../hooks/useStadiumMapQueries";
import { createStadiumTemplate } from "../lib/stadiumTemplates";
import { createStadiumMapStore } from "../store/useStadiumMapStore";

const VENUE_ID = "33333333-3333-4333-8333-333333333333";
const EVENT_ID = "11111111-1111-4111-8111-111111111111";

const SAMPLE_V1_JSON = JSON.stringify({
  version: 1,
  venueName: "RAMS Park",
  viewBox: { width: 1000, height: 700 },
  pitch: { x: 260, y: 220, width: 480, height: 260 },
  stands: [{ id: "KUZEY", label: "Kuzey Tribünü" }],
  blocks: [
    {
      stand: "KUZEY",
      sectionCode: "KUZEY-101",
      displayName: "Kuzey Alt 101",
      polygon: [
        [220, 100],
        [320, 100],
        [320, 170],
        [220, 170],
      ],
      defaultPrice: 950,
      isGeneralAdmission: false,
      rows: [{ rowLabel: "A", seatCount: 20 }],
    },
  ],
});

function makeSeat(id: string, seatCode: string, status: SeatResponseDto["status"] = "AVAILABLE"): SeatResponseDto {
  return {
    id,
    eventId: EVENT_ID,
    seatCode,
    price: 950,
    status,
    version: 1,
    lockedBy: null,
    lockExpiresAt: null,
  };
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function createQueryWrapper(queryClient: QueryClient) {
  return function QueryWrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client: queryClient }, children);
  };
}

describe("StadiumMapDataSource (GraphQL & REST Fallback)", () => {
  it("GraphQL DataSource geçerli ve legacy krokiyi Zod ile doğrular, size<=500 sınırlar ve FORBIDDEN extension fırlatır", async () => {
    let capturedEventSeatsSize: unknown = null;

    server.use(
      http.post(`${TEST_API_BASE_URL}/graphql`, async ({ request }) => {
        const body = (await request.json()) as {
          operationName?: string;
          variables?: Record<string, unknown>;
        };

        if (body.operationName === "VenueSeatMap") {
          return HttpResponse.json({
            data: {
              venueSeatMap: {
                venueId: VENUE_ID,
                layoutJson: SAMPLE_V1_JSON,
              },
            },
          });
        }

        if (body.operationName === "EventSeats") {
          capturedEventSeatsSize = body.variables?.size;
          return HttpResponse.json({
            data: {
              eventSeats: {
                content: [makeSeat("s-1", "KUZEY-101-A-1")],
                pageNumber: 0,
                pageSize: 500,
                totalElements: 1,
                totalPages: 1,
                first: true,
                last: true,
              },
            },
          });
        }

        return HttpResponse.json({ data: null }, { status: 400 });
      }),
    );

    const gqlClient = createGraphQlClient({
      endpoint: `${TEST_API_BASE_URL}/graphql`,
      tokenStorage: createMemoryTokenStorage({ accessToken: "jwt-1", refreshToken: "ref-1" }),
    });
    const dataSource = createGraphQlStadiumMapDataSource(gqlClient);

    expect(dataSource.mode).toBe("graphql");

    const mapData = await dataSource.getVenueSeatMap(VENUE_ID, "KUZEY-101");
    expect(mapData.source).toBe("v1");
    expect(mapData.layout.blocks[0]?.sectionCode).toBe("KUZEY-101");

    const seatsPage = await dataSource.getEventSeats({
      eventId: EVENT_ID,
      block: "KUZEY-101",
      size: 1200,
    });
    expect(capturedEventSeatsSize).toBe(500);
    expect(seatsPage.content).toHaveLength(1);

    // venueSeatMap === null -> 404 VENUE_SEAT_MAP_NOT_FOUND
    server.use(
      http.post(`${TEST_API_BASE_URL}/graphql`, () =>
        HttpResponse.json({ data: { venueSeatMap: null } }),
      ),
    );
    let missingError: unknown = null;
    try {
      await dataSource.getVenueSeatMap(VENUE_ID);
    } catch (err) {
      missingError = err;
    }
    expect(isSeatMapNotFoundError(missingError)).toBe(true);

    // Bozuk layoutJson -> 422 INVALID_SEAT_MAP_LAYOUT
    server.use(
      http.post(`${TEST_API_BASE_URL}/graphql`, () =>
        HttpResponse.json({
          data: { venueSeatMap: { venueId: VENUE_ID, layoutJson: "{bozuk" } },
        }),
      ),
    );
    await expect(dataSource.getVenueSeatMap(VENUE_ID)).rejects.toMatchObject({
      status: 422,
      errorCode: "INVALID_SEAT_MAP_LAYOUT",
    });

    // FORBIDDEN GraphQL extension -> GraphQlClientError(403)
    server.use(
      http.post(`${TEST_API_BASE_URL}/graphql`, () =>
        HttpResponse.json({
          data: null,
          errors: [
            {
              message: "Forbidden",
              extensions: { classification: "FORBIDDEN" },
            },
          ],
        }),
      ),
    );
    await expect(
      dataSource.getEventSeats({ eventId: EVENT_ID, block: "KUZEY-101" }),
    ).rejects.toBeInstanceOf(GraphQlClientError);
  });

  it("REST Fallback 6001 (kroki yok) ile 6000 (mekan yok) ayrımını korur ve legacy JSON'u okur", async () => {
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/venues/${VENUE_ID}/seat-map`, () =>
        HttpResponse.json(
          wrapControllerResponse({
            venueId: VENUE_ID,
            layoutJson: JSON.stringify({
              venueName: "Zorlu PSM",
              sections: [{ name: "Main Floor", rows: 2, seatsPerRow: 10 }],
            }),
          }),
        ),
      ),
    );

    const restClient = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage(),
    });
    const api = createVenueSeatMapApi(restClient);
    const dataSource = createRestStadiumMapDataSource(api);

    const legacyResult = await dataSource.getVenueSeatMap(VENUE_ID);
    expect(legacyResult.source).toBe("legacy");
    expect(legacyResult.layout.blocks[0]?.sectionCode).toBe("Main Floor");

    // 404 + 6001 -> isSeatMapNotFoundError === true
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/venues/${VENUE_ID}/seat-map`, () =>
        HttpResponse.json(
          {
            status: 404,
            errorCode: "6001",
            message: "Seat map not found",
            path: `/api/v1/venues/${VENUE_ID}/seat-map`,
            timestamp: "2026-12-11T10:00:00",
          },
          { status: 404 },
        ),
      ),
    );
    let err6001: unknown = null;
    try {
      await dataSource.getVenueSeatMap(VENUE_ID);
    } catch (err) {
      err6001 = err;
    }
    expect(err6001).toBeInstanceOf(ApiClientError);
    expect(isSeatMapNotFoundError(err6001)).toBe(true);

    // 404 + 6000 (VENUE_NOT_FOUND) -> isSeatMapNotFoundError === false
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/venues/${VENUE_ID}/seat-map`, () =>
        HttpResponse.json(
          {
            status: 404,
            errorCode: "6000",
            message: "Venue not found",
            path: `/api/v1/venues/${VENUE_ID}/seat-map`,
            timestamp: "2026-12-11T10:00:00",
          },
          { status: 404 },
        ),
      ),
    );
    let err6000: unknown = null;
    try {
      await dataSource.getVenueSeatMap(VENUE_ID);
    } catch (err) {
      err6000 = err;
    }
    expect(err6000).toBeInstanceOf(ApiClientError);
    expect(isSeatMapNotFoundError(err6000)).toBe(false);
  });

  it("REST Fallback block verildiğinde sayfaları tarayıp parseSeatCode ile bloğu filtreler ve AbortSignal ile iptal olur", async () => {
    const requestedPages: number[] = [];

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/seats`, ({ request }) => {
        const url = new URL(request.url);
        const page = Number(url.searchParams.get("page") ?? "0");
        requestedPages.push(page);

        if (page === 0) {
          return HttpResponse.json(
            wrapControllerResponse({
              content: [
                makeSeat("1", "KUZEY-101-A-1"),
                makeSeat("2", "GUNEY-GA-1"),
              ],
              pageNumber: 0,
              pageSize: 2,
              totalElements: 4,
              totalPages: 2,
              first: true,
              last: false,
            }),
          );
        }

        return HttpResponse.json(
          wrapControllerResponse({
            content: [
              makeSeat("3", "KUZEY-101-A-2", "LOCKED"),
              makeSeat("4", "VIP-101-A-1", "SOLD"),
            ],
            pageNumber: 1,
            pageSize: 2,
            totalElements: 4,
            totalPages: 2,
            first: false,
            last: true,
          }),
        );
      }),
    );

    const restClient = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage(),
    });
    const dataSource = createRestStadiumMapDataSource(
      createVenueSeatMapApi(restClient),
      { scanPageSize: 2, maxScanPages: 10 },
    );

    const blockPage = await dataSource.getEventSeats({
      eventId: EVENT_ID,
      block: "KUZEY-101",
      knownSectionCodes: ["KUZEY-101", "GUNEY-GA", "VIP-101"],
      page: 0,
      size: 10,
    });

    expect(requestedPages).toEqual([0, 1]);
    expect(blockPage.totalElements).toBe(2);
    expect(blockPage.content.map((s) => s.seatCode)).toEqual([
      "KUZEY-101-A-1",
      "KUZEY-101-A-2",
    ]);

    // Önceden iptal edilmiş AbortSignal doğrudan AbortError fırlatır
    const controller = new AbortController();
    controller.abort();
    await expect(
      dataSource.getEventSeats(
        { eventId: EVENT_ID, block: "KUZEY-101" },
        controller.signal,
      ),
    ).rejects.toMatchObject({ name: "AbortError" });
  });
});

describe("useStadiumMapStore (Zustand)", () => {
  it("farklı bloğa geçerken seçili koltuğu, zoom ve pan durumunu sıfırlar", () => {
    const store = createStadiumMapStore();

    store.getState().selectBlock("KUZEY-101");
    store.getState().selectSeat({ id: "seat-1", seatCode: "KUZEY-101-A-1" });
    store.getState().zoomIn();
    store.getState().zoomIn();
    store.getState().setPanOffset({ x: 120, y: -40 });

    expect(store.getState().zoomLevel).toBe(1.5);
    expect(store.getState().panOffset).toEqual({ x: 120, y: -40 });

    // Aynı bloğu tekrar seçmek aktif seçimi/kamerayı bozmaz
    store.getState().selectBlock("  KUZEY-101  ");
    expect(store.getState().selectedSeatId).toBe("seat-1");
    expect(store.getState().zoomLevel).toBe(1.5);

    // Farklı bloğa geçişte sıfırlama
    store.getState().selectBlock("DOGU-102");
    expect(store.getState().selectedBlockCode).toBe("DOGU-102");
    expect(store.getState().selectedSeatId).toBeNull();
    expect(store.getState().selectedSeatCode).toBeNull();
    expect(store.getState().zoomLevel).toBe(1);
    expect(store.getState().panOffset).toEqual({ x: 0, y: 0 });

    // Zoom sınırları [0.5, 3.0]
    store.getState().setZoomLevel(10);
    expect(store.getState().zoomLevel).toBe(3);
    store.getState().setZoomLevel(0.1);
    expect(store.getState().zoomLevel).toBe(0.5);

    store.getState().resetSelection();
    expect(store.getState().selectedBlockCode).toBeNull();
  });
});

describe("useStadiumMapQueries (TanStack Query + MSW)", () => {
  it("useVenueSeatMapQuery ve useBlockSeatsQuery veriyi yükler ve mutasyonlar ilgili cache anahtarlarını invalidate eder", async () => {
    const sampleLayout = createStadiumTemplate("papara-park");
    const sampleJson = JSON.stringify(sampleLayout);

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/venues/${VENUE_ID}/seat-map`, () =>
        HttpResponse.json(
          wrapControllerResponse({
            venueId: VENUE_ID,
            layoutJson: sampleJson,
          }),
        ),
      ),
      http.put(`${TEST_API_BASE_URL}/api/v1/venues/${VENUE_ID}/seat-map`, () =>
        HttpResponse.json(
          wrapControllerResponse({
            venueId: VENUE_ID,
            layoutJson: sampleJson,
          }),
        ),
      ),
      http.get(`${TEST_API_BASE_URL}/api/v1/seats`, () =>
        HttpResponse.json(
          wrapControllerResponse({
            content: [makeSeat("s-1", "KUZEY-101-A-1")],
            pageNumber: 0,
            pageSize: 500,
            totalElements: 1,
            totalPages: 1,
            first: true,
            last: true,
          }),
        ),
      ),
      http.post(`${TEST_API_BASE_URL}/api/v1/seats/bulk`, () =>
        HttpResponse.json(
          wrapControllerResponse(
            {
              eventId: EVENT_ID,
              generatedCount: 40500,
              message: "Koltuklar oluşturuldu",
            },
            201,
          ),
          { status: 201 },
        ),
      ),
    );

    const restClient = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage({
        accessToken: "org-token",
        refreshToken: "org-refresh",
      }),
    });
    const api = createVenueSeatMapApi(restClient);
    const dataSource = createRestStadiumMapDataSource(api);

    const queryClient = createTestQueryClient();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const wrapper = createQueryWrapper(queryClient);

    const { result: mapResult } = renderHook(
      () => useVenueSeatMapQuery(VENUE_ID, { dataSource }),
      { wrapper },
    );

    await waitFor(() => expect(mapResult.current.isSuccess).toBe(true));
    expect(mapResult.current.data?.layout.venueName).toBe("Papara Park");

    const { result: seatsResult } = renderHook(
      () =>
        useBlockSeatsQuery(EVENT_ID, "KUZEY-101", {
          dataSource,
          poll: false,
        }),
      { wrapper },
    );

    await waitFor(() => expect(seatsResult.current.isSuccess).toBe(true));
    expect(seatsResult.current.data?.content[0]?.seatCode).toBe("KUZEY-101-A-1");

    const { result: saveMutation } = renderHook(
      () => useSaveVenueSeatMapMutation(VENUE_ID, api),
      { wrapper },
    );

    await act(async () => {
      await saveMutation.current.mutateAsync(sampleJson);
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: stadiumMapQueryKeys.seatMap(VENUE_ID),
    });

    const { result: bulkMutation } = renderHook(
      () => useGenerateBulkSeatsMutation(api),
      { wrapper },
    );

    const bulkPayload: SeatBulkCreateRequestDto = {
      eventId: EVENT_ID,
      sections: [{ sectionCode: "KUZEY-101", price: 750, rowCount: 2, seatsPerRow: 10 }],
    };

    await act(async () => {
      await bulkMutation.current.mutateAsync(bulkPayload);
    });

    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: stadiumMapQueryKeys.eventSeatsRoot(EVENT_ID),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: ["seats", "available-count", EVENT_ID],
    });
  });
});
