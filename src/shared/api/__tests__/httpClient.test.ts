import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { createIdempotencyKey } from "@/shared/lib/idempotency";
import { TEST_API_BASE_URL, wrapControllerResponse } from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import { ApiClientError } from "../apiError";
import { createHttpClient } from "../httpClient";
import { createMemoryTokenStorage } from "../tokenStorage";

const SAMPLE_USER = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "taraftar@superlig.test",
  name: "Taraftar Test",
  phoneNumber: null,
  role: "USER",
  isVerified: true,
  isSuspended: false,
  subMerchantType: null,
  identityMasked: null,
  ibanMasked: null,
  isPayoutFrozen: false,
  createdAt: "2026-12-01T10:00:00",
  updatedAt: "2026-12-01T10:00:00",
};

describe("httpClient (MSW Entegrasyon Testleri)", () => {
  it("200, 201 ve 202 yanıtlarından ControllerResponse<T>.payload alanını otomatik açar", async () => {
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/test-200`, () =>
        HttpResponse.json(wrapControllerResponse({ ok: true }, 200), {
          status: 200,
        }),
      ),
      http.post(`${TEST_API_BASE_URL}/api/v1/tickets`, () =>
        HttpResponse.json(
          wrapControllerResponse({ id: "ticket-1", status: "COMPLETED" }, 201),
          { status: 201 },
        ),
      ),
      http.post(`${TEST_API_BASE_URL}/api/v1/tickets/ticket-1/refund`, () =>
        HttpResponse.json(
          wrapControllerResponse({ id: "ticket-1", status: "REFUND_PENDING" }, 202),
          { status: 202 },
        ),
      ),
    );

    const client = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage(),
    });

    const res200 = await client.get<{ ok: boolean }>("/api/v1/test-200");
    const res201 = await client.post<{ id: string; status: string }>(
      "/api/v1/tickets",
      { seatId: "seat-1" },
    );
    const res202 = await client.post<{ id: string; status: string }>(
      "/api/v1/tickets/ticket-1/refund",
      { reason: "Maç ertelendi" },
    );

    expect(res200).toEqual({ ok: true });
    expect(res201).toEqual({ id: "ticket-1", status: "COMPLETED" });
    expect(res202).toEqual({ id: "ticket-1", status: "REFUND_PENDING" });
  });

  it("204 No Content yanıtında undefined döner", async () => {
    server.use(
      http.delete(
        `${TEST_API_BASE_URL}/api/v1/venues/venue-1/seat-map`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    );

    const client = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage(),
    });

    const result = await client.delete("/api/v1/venues/venue-1/seat-map");
    expect(result).toBeUndefined();
  });

  it("getBlob ile ham application/pdf yanıtını JSON zarfı aramadan Blob olarak döner", async () => {
    const pdfBytes = new TextEncoder().encode("%PDF-1.4\n%SuperLigTicket");

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/tickets/ticket-1/pdf`, () => {
        return new HttpResponse(pdfBytes, {
          status: 200,
          headers: { "Content-Type": "application/pdf" },
        });
      }),
    );

    const client = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage({
        accessToken: "valid-access",
        refreshToken: "valid-refresh",
      }),
    });

    const blob = await client.getBlob("/api/v1/tickets/ticket-1/pdf");
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe("application/pdf");
    expect(blob.size).toBe(pdfBytes.byteLength);
  });

  it("Authorization, Idempotency-Key başlıklarını ve temiz query parametrelerini doğru iletir", async () => {
    let capturedAuth: string | null = null;
    let capturedIdempotencyKey: string | null = null;
    let capturedUrl = "";

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/tickets`, ({ request }) => {
        capturedAuth = request.headers.get("Authorization");
        capturedIdempotencyKey = request.headers.get("Idempotency-Key");
        capturedUrl = request.url;

        return HttpResponse.json(
          wrapControllerResponse({ ticketId: "t-1" }, 201),
          { status: 201 },
        );
      }),
    );

    const idempotencyKey = createIdempotencyKey();
    const client = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage({
        accessToken: "jwt-access-123",
        refreshToken: "jwt-refresh-123",
      }),
    });

    await client.post(
      "/api/v1/tickets",
      { seatId: "s-1" },
      {
        idempotencyKey,
        query: {
          eventId: "e-1",
          page: 0,
          ignoredNull: null,
          ignoredUndefined: undefined,
        },
      },
    );

    expect(capturedAuth).toBe("Bearer jwt-access-123");
    expect(capturedIdempotencyKey).toBe(idempotencyKey);
    expect(capturedUrl).toBe(
      `${TEST_API_BASE_URL}/api/v1/tickets?eventId=e-1&page=0`,
    );
  });

  it("eşzamanlı 3 adet 401 isteğinde /api/v1/auth/refresh ucunu tam olarak 1 kez çağırır (Single-Flight) ve 3 isteği de başarıyla tamamlar", async () => {
    let refreshCallCount = 0;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/refresh`, async ({ request }) => {
        refreshCallCount += 1;
        const body = (await request.json()) as { refreshToken: string };
        expect(body.refreshToken).toBe("old-refresh-token");

        // Paralel 401'lerin aynı in-flight Promise'e denk gelmesini gerçekçi biçimde simüle et
        await new Promise((resolve) => setTimeout(resolve, 25));

        return HttpResponse.json(
          wrapControllerResponse({
            accessToken: "fresh-access-token",
            refreshToken: "fresh-refresh-token",
            tokenType: "Bearer",
            expiresIn: 900_000,
            user: SAMPLE_USER,
          }),
          { status: 200 },
        );
      }),
      http.get(`${TEST_API_BASE_URL}/api/v1/protected/:resource`, ({ request, params }) => {
        if (request.headers.get("Authorization") !== "Bearer fresh-access-token") {
          return HttpResponse.json(
            {
              status: 401,
              errorCode: "UNAUTHORIZED",
              message: "Token süresi doldu.",
              path: `/api/v1/protected/${String(params.resource)}`,
              timestamp: "2026-12-10T17:20:00",
            },
            { status: 401 },
          );
        }

        return HttpResponse.json(
          wrapControllerResponse({ resource: String(params.resource) }),
          { status: 200 },
        );
      }),
    );

    const tokenStorage = createMemoryTokenStorage({
      accessToken: "expired-access-token",
      refreshToken: "old-refresh-token",
    });
    const onAuthFailure = vi.fn();

    const client = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage,
      onAuthFailure,
    });

    const [resA, resB, resC] = await Promise.all([
      client.get<{ resource: string }>("/api/v1/protected/matches"),
      client.get<{ resource: string }>("/api/v1/protected/tickets"),
      client.get<{ resource: string }>("/api/v1/protected/profile"),
    ]);

    expect(refreshCallCount).toBe(1);
    expect(onAuthFailure).not.toHaveBeenCalled();
    expect(tokenStorage.getAccessToken()).toBe("fresh-access-token");
    expect(tokenStorage.getRefreshToken()).toBe("fresh-refresh-token");
    expect(resA).toEqual({ resource: "matches" });
    expect(resB).toEqual({ resource: "tickets" });
    expect(resC).toEqual({ resource: "profile" });
  });

  it("refresh başarısız olduğunda token'ları temizler, onAuthFailure çağırır ve 401 fırlatır (Fail-Secure)", async () => {
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/tickets`, () =>
        HttpResponse.json(
          {
            status: 401,
            errorCode: "UNAUTHORIZED",
            message: "Access token geçersiz.",
            path: "/api/v1/tickets",
            timestamp: "2026-12-10T17:20:00",
          },
          { status: 401 },
        ),
      ),
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/refresh`, () =>
        HttpResponse.json(
          {
            status: 401,
            errorCode: "UNAUTHORIZED",
            message: "Refresh token iptal edildi (logout-all).",
            path: "/api/v1/auth/refresh",
            timestamp: "2026-12-10T17:20:00",
          },
          { status: 401 },
        ),
      ),
    );

    const tokenStorage = createMemoryTokenStorage({
      accessToken: "expired-access",
      refreshToken: "revoked-refresh",
    });
    const onAuthFailure = vi.fn();

    const client = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage,
      onAuthFailure,
    });

    await expect(client.get("/api/v1/tickets")).rejects.toMatchObject({
      name: "ApiClientError",
      status: 401,
      errorCode: "UNAUTHORIZED",
    });

    expect(tokenStorage.getAccessToken()).toBeNull();
    expect(tokenStorage.getRefreshToken()).toBeNull();
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
  });

  it("yeniden denenen istek tekrar 401 dönerse sonsuz döngüye girmeden hata fırlatır", async () => {
    let refreshCallCount = 0;
    let endpointCallCount = 0;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/refresh`, () => {
        refreshCallCount += 1;
        return HttpResponse.json(
          wrapControllerResponse({
            accessToken: "new-but-rejected-token",
            refreshToken: "new-refresh-token",
            tokenType: "Bearer",
            expiresIn: 900_000,
            user: SAMPLE_USER,
          }),
          { status: 200 },
        );
      }),
      http.get(`${TEST_API_BASE_URL}/api/v1/always-401`, () => {
        endpointCallCount += 1;
        return HttpResponse.json(
          {
            status: 401,
            errorCode: "UNAUTHORIZED",
            message: "Yetkisiz erişim.",
            path: "/api/v1/always-401",
            timestamp: "2026-12-10T17:20:00",
          },
          { status: 401 },
        );
      }),
    );

    const client = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage({
        accessToken: "old-token",
        refreshToken: "valid-refresh",
      }),
    });

    await expect(client.get("/api/v1/always-401")).rejects.toBeInstanceOf(
      ApiClientError,
    );

    expect(refreshCallCount).toBe(1);
    expect(endpointCallCount).toBe(2);
  });

  it("/api/v1/auth/login 401 döndüğünde otomatik refresh tetiklemez", async () => {
    let refreshCallCount = 0;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/login`, () =>
        HttpResponse.json(
          {
            status: 401,
            errorCode: "INVALID_CREDENTIALS",
            message: "E-posta veya şifre hatalı.",
            path: "/api/v1/auth/login",
            timestamp: "2026-12-10T17:20:00",
          },
          { status: 401 },
        ),
      ),
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/refresh`, () => {
        refreshCallCount += 1;
        return HttpResponse.json({}, { status: 500 });
      }),
    );

    const client = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage({
        accessToken: "existing-access",
        refreshToken: "existing-refresh",
      }),
    });

    await expect(
      client.post("/api/v1/auth/login", { email: "a@b.com", password: "wrong" }),
    ).rejects.toMatchObject({
      status: 401,
      errorCode: "INVALID_CREDENTIALS",
    });

    expect(refreshCallCount).toBe(0);
  });

  it("/api/v1/auth/logout 401 döndüğünde otomatik refresh ve onAuthFailure tetiklemez", async () => {
    let refreshCallCount = 0;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/logout`, () =>
        HttpResponse.json(
          {
            status: 401,
            errorCode: "UNAUTHORIZED",
            message: "Access token süresi dolmuş.",
            path: "/api/v1/auth/logout",
            timestamp: "2026-12-10T17:20:00",
          },
          { status: 401 },
        ),
      ),
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/refresh`, () => {
        refreshCallCount += 1;
        return HttpResponse.json({}, { status: 500 });
      }),
    );

    const onAuthFailure = vi.fn();
    const client = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage({
        accessToken: "expired-access",
        refreshToken: "existing-refresh",
      }),
      onAuthFailure,
    });

    await expect(
      client.post("/api/v1/auth/logout", { refreshToken: "existing-refresh" }),
    ).rejects.toMatchObject({
      status: 401,
      errorCode: "UNAUTHORIZED",
    });

    expect(refreshCallCount).toBe(0);
    expect(onAuthFailure).not.toHaveBeenCalled();
  });

  it("409 Conflict, 429 Too Many Requests, 503 Service Unavailable ve ağ kesintilerini ApiClientError olarak ayrıştırır", async () => {
    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/seats/seat-1/lock`, () =>
        HttpResponse.json(
          {
            status: 409,
            errorCode: "SEAT_ALREADY_LOCKED",
            message: "Seat is already locked",
            path: "/api/v1/seats/seat-1/lock",
            timestamp: "2026-12-10T17:20:00",
          },
          { status: 409 },
        ),
      ),
      http.get(`${TEST_API_BASE_URL}/api/v1/tickets/t-1/pdf`, () =>
        HttpResponse.json(
          {
            status: 429,
            errorCode: "RATE_LIMIT_EXCEEDED",
            message: "Too many PDF downloads",
            path: "/api/v1/tickets/t-1/pdf",
            timestamp: "2026-12-10T17:20:00",
          },
          { status: 429 },
        ),
      ),
      http.post(`${TEST_API_BASE_URL}/api/v1/tickets`, () =>
        HttpResponse.json(
          {
            status: 503,
            errorCode: "PAYMENT_GATEWAY_UNAVAILABLE",
            message: "Iyzico timeout",
            path: "/api/v1/tickets",
            timestamp: "2026-12-10T17:20:00",
          },
          { status: 503 },
        ),
      ),
      http.get(`${TEST_API_BASE_URL}/api/v1/offline`, () =>
        HttpResponse.error(),
      ),
    );

    const client = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage(),
    });

    await expect(
      client.post("/api/v1/seats/seat-1/lock"),
    ).rejects.toMatchObject({
      status: 409,
      errorCode: "SEAT_ALREADY_LOCKED",
    });

    await expect(
      client.getBlob("/api/v1/tickets/t-1/pdf"),
    ).rejects.toMatchObject({
      status: 429,
      errorCode: "RATE_LIMIT_EXCEEDED",
    });

    await expect(
      client.post("/api/v1/tickets", { seatId: "seat-1" }),
    ).rejects.toMatchObject({
      status: 503,
      errorCode: "PAYMENT_GATEWAY_UNAVAILABLE",
    });

    await expect(client.get("/api/v1/offline")).rejects.toMatchObject({
      status: 0,
      errorCode: "NETWORK_ERROR",
    });
  });
});
