import { http, HttpResponse } from "msw";

/**
 * Test ortamı varsayılan backend taban URL'si (`.env.example` ile birebir uyumlu).
 */
export const TEST_API_BASE_URL = "http://localhost:8080";

/**
 * Backend'deki `GlobalResponseHandler` tarafından üretilen `ControllerResponse<T>` zarfını
 * MSW yanıtlarında birebir simüle eden yardımcı fonksiyon.
 *
 * @param payload Gerçek DTO veya sayfalanmış yanıt gövdesi
 * @param status HTTP durum kodu (varsayılan: 200)
 */
export function wrapControllerResponse<T>(payload: T, status = 200) {
  return {
    status,
    payload,
    timestamp: Date.now(),
  };
}

export const DEFAULT_MOCK_VENUE = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "RAMS Park",
  city: "İstanbul",
  address: "Huzur Mah. Metin Oktay Cad., Sarıyer/İstanbul",
  capacity: 52600,
  createdAt: "2026-12-01T10:00:00",
  updatedAt: "2026-12-01T10:00:00",
} as const;

export const DEFAULT_MOCK_EVENT = {
  id: "11111111-1111-4111-8111-111111111111",
  userId: "22222222-2222-4222-8222-222222222222",
  venueId: DEFAULT_MOCK_VENUE.id,
  venueName: DEFAULT_MOCK_VENUE.name,
  venueAddress: DEFAULT_MOCK_VENUE.address,
  name: "Galatasaray - Fenerbahçe",
  date: "2027-03-14T19:00:00",
  endDate: "2027-03-14T21:00:00",
  eventDetails: {
    doorsOpenTime: "17:00",
    guidelines: ["Passolig veya QR bilet zorunludur."],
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
} as const;

/**
 * Tüm Vitest entegrasyon/bileşen testleri için varsayılan MSW (Mock Service Worker) handler'ları.
 *
 * Mimari Not (WireMock Karşılığı):
 * - Her yanıt `docs/api-contract.md` sözleşmesindeki `ControllerResponse<T>` veya `ApiError<T>`
 *   formatına %100 sadıktır.
 * - `/api/v1/auth/me` varsayılan olarak fail-secure `401 Unauthorized` döner; oturum açmış
 *   senaryolar kendi testinde `server.use(...)` ile geçici olarak override edilir.
 */
export const handlers = [
  http.get(`${TEST_API_BASE_URL}/api/v1/health`, () => {
    return HttpResponse.json(
      wrapControllerResponse({
        status: "UP",
        service: "ticket-reservation-ecosystem",
      }),
      { status: 200 },
    );
  }),

  http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, () => {
    return HttpResponse.json(
      {
        status: 401,
        errorCode: "UNAUTHORIZED",
        message: "Kimlik doğrulaması gerekiyor.",
        path: "/api/v1/auth/me",
        timestamp: "2026-12-10T16:00:00",
      },
      { status: 401 },
    );
  }),

  http.get(`${TEST_API_BASE_URL}/api/v1/events`, () => {
    return HttpResponse.json(
      wrapControllerResponse({
        content: [DEFAULT_MOCK_EVENT],
        pageNumber: 0,
        pageSize: 20,
        totalElements: 1,
        totalPages: 1,
        first: true,
        last: true,
      }),
      { status: 200 },
    );
  }),

  http.get(`${TEST_API_BASE_URL}/api/v1/events/:id`, ({ params }) => {
    if (params.id === DEFAULT_MOCK_EVENT.id) {
      return HttpResponse.json(wrapControllerResponse(DEFAULT_MOCK_EVENT), {
        status: 200,
      });
    }

    return HttpResponse.json(
      {
        status: 404,
        errorCode: "EVENT_NOT_FOUND",
        message: "Etkinlik bulunamadı.",
        path: `/api/v1/events/${String(params.id)}`,
        timestamp: "2026-12-10T16:00:00",
      },
      { status: 404 },
    );
  }),

  http.get(`${TEST_API_BASE_URL}/api/v1/venues`, () => {
    return HttpResponse.json(
      wrapControllerResponse({
        content: [DEFAULT_MOCK_VENUE],
        pageNumber: 0,
        pageSize: 10,
        totalElements: 1,
        totalPages: 1,
        first: true,
        last: true,
      }),
      { status: 200 },
    );
  }),

  http.get(`${TEST_API_BASE_URL}/api/v1/venues/:id`, ({ params }) => {
    if (params.id === DEFAULT_MOCK_VENUE.id) {
      return HttpResponse.json(wrapControllerResponse(DEFAULT_MOCK_VENUE), {
        status: 200,
      });
    }

    return HttpResponse.json(
      {
        status: 404,
        errorCode: "VENUE_NOT_FOUND",
        message: "Stadyum bulunamadı.",
        path: `/api/v1/venues/${String(params.id)}`,
        timestamp: "2026-12-10T16:00:00",
      },
      { status: 404 },
    );
  }),

  http.get(`${TEST_API_BASE_URL}/api/v1/seats/available-count`, () => {
    return HttpResponse.json(wrapControllerResponse(1840), { status: 200 });
  }),

  http.post(
    `${TEST_API_BASE_URL}/api/v1/events/:id/reports`,
    async ({ params, request }) => {
      const authHeader = request.headers.get("Authorization");
      if (!authHeader) {
        return HttpResponse.json(
          {
            status: 401,
            errorCode: "1006",
            message: "Full authentication is required to access this resource.",
            path: `/api/v1/events/${String(params.id)}/reports`,
            timestamp: "2026-12-11T10:00:00",
          },
          { status: 401 },
        );
      }

      const body = (await request.json()) as {
        reason?: string;
        description?: string | null;
      };

      return HttpResponse.json(
        wrapControllerResponse(
          {
            id: "77777777-7777-4777-8777-777777777777",
            eventId: String(params.id),
            reporterId: "44444444-4444-4444-8444-444444444444",
            reason: body.reason ?? "FAKE_EVENT",
            description: body.description ?? null,
            status: "PENDING",
            verifiedBuyer: true,
            createdAt: "2026-12-11T10:05:00",
            updatedAt: "2026-12-11T10:05:00",
          },
          201,
        ),
        { status: 201 },
      );
    },
  ),
];
