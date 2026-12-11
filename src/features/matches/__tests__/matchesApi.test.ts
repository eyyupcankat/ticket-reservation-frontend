import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import {
  ApiClientError,
  createHttpClient,
  createMemoryTokenStorage,
} from "@/shared/api";
import {
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import type { EventResponseDto } from "@/shared/types";
import { createMatchesApi } from "../api/matchesApi";

const SAMPLE_EVENT: EventResponseDto = {
  id: "11111111-1111-4111-8111-111111111111",
  userId: "22222222-2222-4222-8222-222222222222",
  venueId: "33333333-3333-4333-8333-333333333333",
  venueName: "RAMS Park",
  venueAddress: "Huzur Mah. Metin Oktay Cad., Sarıyer/İstanbul",
  name: "Galatasaray - Fenerbahçe",
  date: "2027-03-14T19:00:00",
  endDate: "2027-03-14T21:00:00",
  eventDetails: {
    doorsOpenTime: "17:00",
    extraAttributes: {
      sport: "FOOTBALL",
      league: "Trendyol Süper Lig",
      season: "2026-2027",
      matchWeek: 24,
      homeTeam: "Galatasaray",
      awayTeam: "Fenerbahçe",
      homeTeamCode: "GS",
      awayTeamCode: "FB",
    },
  },
  isVerified: true,
  status: "PUBLISHED",
  createdAt: "2026-12-01T10:00:00",
  updatedAt: "2026-12-01T10:00:00",
};

describe("matchesApi (MSW Sözleşme Testleri)", () => {
  it("public maç ve koltuk sayacı uçlarına Authorization eklemez, query parametrelerini temizler ve PageResponse'u normalize eder", async () => {
    let capturedEventsUrl = "";
    let capturedEventsAuth: string | null = "unexpected";
    let capturedSeatCountAuth: string | null = "unexpected";
    let capturedSeatCountEventId: string | null = null;

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events`, ({ request }) => {
        capturedEventsUrl = request.url;
        capturedEventsAuth = request.headers.get("Authorization");
        return HttpResponse.json(
          wrapControllerResponse({
            content: [SAMPLE_EVENT],
            pageNumber: 0,
            pageSize: 6,
            totalElements: 1,
            totalPages: 1,
            isFirst: true,
            isLast: true,
          }),
          { status: 200 },
        );
      }),
      http.get(
        `${TEST_API_BASE_URL}/api/v1/seats/available-count`,
        ({ request }) => {
          const url = new URL(request.url);
          capturedSeatCountEventId = url.searchParams.get("eventId");
          capturedSeatCountAuth = request.headers.get("Authorization");
          return HttpResponse.json(
            wrapControllerResponse({ availableCount: 1520 }),
            { status: 200 },
          );
        },
      ),
    );

    const client = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage({
        accessToken: "active-user-jwt",
        refreshToken: "active-refresh-jwt",
      }),
    });
    const api = createMatchesApi(client);

    const page = await api.getEvents({
      name: "  ",
      venueName: "RAMS Park",
      startDateFrom: "2027-03-10T00:00:00",
      startDateTo: "2027-03-20T23:59:59",
      isVerified: true,
      page: 0,
      size: 6,
      sort: "date,asc",
    });
    const availableCount = await api.getAvailableSeatCount(SAMPLE_EVENT.id);

    const parsedUrl = new URL(capturedEventsUrl);
    expect(parsedUrl.searchParams.get("name")).toBeNull();
    expect(parsedUrl.searchParams.get("venueName")).toBe("RAMS Park");
    expect(parsedUrl.searchParams.get("startDateFrom")).toBe(
      "2027-03-10T00:00:00",
    );
    expect(parsedUrl.searchParams.get("startDateTo")).toBe(
      "2027-03-20T23:59:59",
    );
    expect(parsedUrl.searchParams.get("isVerified")).toBe("true");
    expect(parsedUrl.searchParams.get("size")).toBe("6");
    expect(parsedUrl.searchParams.get("sort")).toBe("date,asc");
    expect(capturedEventsAuth).toBeNull();
    expect(capturedSeatCountAuth).toBeNull();
    expect(capturedSeatCountEventId).toBe(SAMPLE_EVENT.id);
    expect(page.first).toBe(true);
    expect(page.last).toBe(true);
    expect(page.content).toHaveLength(1);
    expect(availableCount).toBe(1520);
  });

  it("getEventById detay döner ve 404 durumunda ApiClientError fırlatır", async () => {
    server.use(
      http.get(
        `${TEST_API_BASE_URL}/api/v1/events/${SAMPLE_EVENT.id}`,
        () =>
          HttpResponse.json(wrapControllerResponse(SAMPLE_EVENT), {
            status: 200,
          }),
      ),
      http.get(`${TEST_API_BASE_URL}/api/v1/events/missing-id`, () =>
        HttpResponse.json(
          {
            status: 404,
            errorCode: "EVENT_NOT_FOUND",
            message: "Etkinlik bulunamadı.",
            path: "/api/v1/events/missing-id",
            timestamp: "2026-12-10T18:00:00",
          },
          { status: 404 },
        ),
      ),
    );

    const client = createHttpClient({ baseUrl: TEST_API_BASE_URL });
    const api = createMatchesApi(client);

    const detail = await api.getEventById(SAMPLE_EVENT.id);
    expect(detail.id).toBe(SAMPLE_EVENT.id);

    await expect(api.getEventById("missing-id")).rejects.toMatchObject({
      status: 404,
      errorCode: "EVENT_NOT_FOUND",
    });
  });

  it("createEventReport başarılı 201 yanıtında verifiedBuyer dahil DTO döner ve 409 Conflict ('8000') hatasını iletir", async () => {
    let capturedAuth: string | null = null;
    let capturedBody: unknown = null;
    let callCount = 0;

    server.use(
      http.post(
        `${TEST_API_BASE_URL}/api/v1/events/${SAMPLE_EVENT.id}/reports`,
        async ({ request }) => {
          callCount += 1;
          capturedAuth = request.headers.get("Authorization");
          capturedBody = await request.json();

          if (callCount === 1) {
            return HttpResponse.json(
              wrapControllerResponse(
                {
                  id: "77777777-7777-4777-8777-777777777777",
                  eventId: SAMPLE_EVENT.id,
                  reporterId: "44444444-4444-4444-8444-444444444444",
                  reason: "FAKE_EVENT",
                  description:
                    "Bilet satış bilgileri kulüp duyurusu ile uyuşmuyor.",
                  status: "PENDING",
                  verifiedBuyer: true,
                  createdAt: "2026-12-11T10:05:00",
                  updatedAt: "2026-12-11T10:05:00",
                },
                201,
              ),
              { status: 201 },
            );
          }

          return HttpResponse.json(
            {
              status: 409,
              errorCode: "8000",
              message: `You have already reported event with id '${SAMPLE_EVENT.id}'.`,
              path: `/api/v1/events/${SAMPLE_EVENT.id}/reports`,
              timestamp: "2026-12-11T10:06:00",
            },
            { status: 409 },
          );
        },
      ),
    );

    const client = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage({
        accessToken: "fan-access-jwt",
        refreshToken: "fan-refresh-jwt",
      }),
    });
    const api = createMatchesApi(client);

    const created = await api.createEventReport(SAMPLE_EVENT.id, {
      reason: "FAKE_EVENT",
      description: "Bilet satış bilgileri kulüp duyurusu ile uyuşmuyor.",
    });

    expect(created.verifiedBuyer).toBe(true);
    expect(created.status).toBe("PENDING");
    expect(capturedAuth).toBe("Bearer fan-access-jwt");
    expect(capturedBody).toEqual({
      reason: "FAKE_EVENT",
      description: "Bilet satış bilgileri kulüp duyurusu ile uyuşmuyor.",
    });

    let caught: unknown;
    try {
      await api.createEventReport(SAMPLE_EVENT.id, {
        reason: "FAKE_EVENT",
        description: "Bilet satış bilgileri kulüp duyurusu ile uyuşmuyor.",
      });
    } catch (error: unknown) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiClientError);
    expect((caught as ApiClientError).status).toBe(409);
    expect((caught as ApiClientError).errorCode).toBe("8000");
  });
});
