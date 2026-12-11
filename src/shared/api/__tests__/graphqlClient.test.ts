import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { TEST_API_BASE_URL, wrapControllerResponse } from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import { ApiClientError, mapApiErrorToUserMessage } from "../apiError";
import { GraphQlClientError, createGraphQlClient } from "../graphqlClient";
import { createHttpClient } from "../httpClient";
import { createRefreshCoordinator } from "../refreshCoordinator";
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

describe("graphqlClient (MSW Entegrasyon Testleri)", () => {
  it("başarılı sorguda Authorization başlığı, variables ve operationName ile data döndürür", async () => {
    let capturedAuth: string | null = null;
    let capturedBody: Record<string, unknown> | null = null;

    server.use(
      http.post(`${TEST_API_BASE_URL}/graphql`, async ({ request }) => {
        capturedAuth = request.headers.get("Authorization");
        capturedBody = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({
          data: {
            venueSeatMap: {
              venueId: "venue-1",
              layoutJson: "{}",
            },
          },
        });
      }),
    );

    const tokenStorage = createMemoryTokenStorage({
      accessToken: "valid-jwt-access",
      refreshToken: "valid-jwt-refresh",
    });
    const client = createGraphQlClient({
      endpoint: `${TEST_API_BASE_URL}/graphql`,
      tokenStorage,
    });

    const data = await client.execute<{
      venueSeatMap: { venueId: string; layoutJson: string };
    }>({
      query: "query VenueSeatMap($venueId: ID!) { venueSeatMap(venueId: $venueId) { venueId layoutJson } }",
      operationName: "VenueSeatMap",
      variables: { venueId: "venue-1" },
    });

    expect(capturedAuth).toBe("Bearer valid-jwt-access");
    expect(capturedBody).toMatchObject({
      operationName: "VenueSeatMap",
      variables: { venueId: "venue-1" },
    });
    expect(data.venueSeatMap.venueId).toBe("venue-1");
  });

  it("errors[].extensions (FORBIDDEN / NOT_FOUND) ayrıştırır ve ekstra yığın izi alanlarını temizler", async () => {
    server.use(
      http.post(`${TEST_API_BASE_URL}/graphql`, () =>
        HttpResponse.json(
          {
            data: null,
            errors: [
              {
                message: "Bu mekana erişim yetkiniz yok.",
                path: ["venueSeatMap"],
                extensions: {
                  code: "FORBIDDEN",
                  httpStatus: 403,
                  classification: "FORBIDDEN",
                  stackTrace: "org.springframework.security.AccessDeniedException",
                },
              },
            ],
          },
          { status: 200 },
        ),
      ),
    );

    const client = createGraphQlClient({
      endpoint: `${TEST_API_BASE_URL}/graphql`,
      tokenStorage: createMemoryTokenStorage(),
    });

    let caughtError: unknown = null;
    try {
      await client.execute({ query: "{ venueSeatMap(venueId: \"v1\") { venueId } }" });
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(GraphQlClientError);
    expect(caughtError).toBeInstanceOf(ApiClientError);

    const gqlError = caughtError as GraphQlClientError;
    expect(gqlError.status).toBe(403);
    expect(gqlError.errorCode).toBe("FORBIDDEN");
    expect(gqlError.classification).toBe("FORBIDDEN");
    expect(gqlError.extensions).toEqual({
      code: "FORBIDDEN",
      httpStatus: 403,
      classification: "FORBIDDEN",
    });
    expect(mapApiErrorToUserMessage(gqlError)).toBe(
      "Bu işlemi gerçekleştirmek için yetkiniz bulunmuyor.",
    );

    server.use(
      http.post(`${TEST_API_BASE_URL}/graphql`, () =>
        HttpResponse.json({
          data: null,
          errors: [
            {
              message: "Kroki bulunamadı",
              extensions: {
                code: "VENUE_SEAT_MAP_NOT_FOUND",
                classification: "NOT_FOUND",
              },
            },
          ],
        }),
      ),
    );

    await expect(
      client.execute({ query: "{ venueSeatMap(venueId: \"missing\") { venueId } }" }),
    ).rejects.toMatchObject({
      status: 404,
      errorCode: "VENUE_SEAT_MAP_NOT_FOUND",
      classification: "NOT_FOUND",
    });
  });

  it("HTTP 200 içinde UNAUTHORIZED extension geldiğinde token yenileyip sorguyu 1 kez tekrar dener", async () => {
    let graphqlAttempts = 0;
    let refreshCalls = 0;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/refresh`, () => {
        refreshCalls += 1;
        return HttpResponse.json(
          wrapControllerResponse({
            accessToken: "fresh-access",
            refreshToken: "fresh-refresh",
            tokenType: "Bearer",
            expiresIn: 900000,
            user: SAMPLE_USER,
          }),
        );
      }),
      http.post(`${TEST_API_BASE_URL}/graphql`, ({ request }) => {
        graphqlAttempts += 1;
        const auth = request.headers.get("Authorization");
        if (auth === "Bearer expired-access") {
          return HttpResponse.json({
            data: null,
            errors: [
              {
                message: "Token expired",
                extensions: { classification: "UNAUTHORIZED" },
              },
            ],
          });
        }
        return HttpResponse.json({ data: { ping: "pong" } });
      }),
    );

    const tokenStorage = createMemoryTokenStorage({
      accessToken: "expired-access",
      refreshToken: "valid-refresh",
    });
    const client = createGraphQlClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage,
    });

    const result = await client.execute<{ ping: string }>({
      query: "{ ping }",
    });

    expect(result).toEqual({ ping: "pong" });
    expect(graphqlAttempts).toBe(2);
    expect(refreshCalls).toBe(1);
    expect(tokenStorage.getAccessToken()).toBe("fresh-access");
  });

  it("eşzamanlı REST ve GraphQL 401 hatalarını ortak refreshCoordinator üzerinden TEK refresh çağrısında birleştirir", async () => {
    let refreshCalls = 0;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/refresh`, async () => {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return HttpResponse.json(
          wrapControllerResponse({
            accessToken: "shared-fresh-access",
            refreshToken: "shared-fresh-refresh",
            tokenType: "Bearer",
            expiresIn: 900000,
            user: SAMPLE_USER,
          }),
        );
      }),
      http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, ({ request }) => {
        if (request.headers.get("Authorization") === "Bearer expired-access") {
          return HttpResponse.json(
            {
              status: 401,
              errorCode: "UNAUTHORIZED",
              message: "Expired",
              path: "/api/v1/auth/me",
              timestamp: "2026-12-11T10:00:00",
            },
            { status: 401 },
          );
        }
        return HttpResponse.json(wrapControllerResponse(SAMPLE_USER));
      }),
      http.post(`${TEST_API_BASE_URL}/graphql`, ({ request }) => {
        if (request.headers.get("Authorization") === "Bearer expired-access") {
          return HttpResponse.json({ message: "Unauthorized" }, { status: 401 });
        }
        return HttpResponse.json({ data: { ok: true } });
      }),
    );

    const tokenStorage = createMemoryTokenStorage({
      accessToken: "expired-access",
      refreshToken: "valid-refresh",
    });
    const coordinator = createRefreshCoordinator({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage,
    });
    const rest = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage,
      refreshCoordinator: coordinator,
    });
    const gql = createGraphQlClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage,
      refreshCoordinator: coordinator,
    });

    const [me, gqlData] = await Promise.all([
      rest.get<typeof SAMPLE_USER>("/api/v1/auth/me"),
      gql.execute<{ ok: boolean }>({ query: "{ ok }" }),
    ]);

    expect(refreshCalls).toBe(1);
    expect(me.email).toBe(SAMPLE_USER.email);
    expect(gqlData.ok).toBe(true);
  });

  it("refresh başarısız olduğunda fail-secure olarak tokenları temizler ve onAuthFailure kancasını tetikler", async () => {
    const onAuthFailure = vi.fn();

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/refresh`, () =>
        HttpResponse.json(
          {
            status: 401,
            errorCode: "INVALID_REFRESH_TOKEN",
            message: "Refresh invalid",
            path: "/api/v1/auth/refresh",
            timestamp: "2026-12-11T10:00:00",
          },
          { status: 401 },
        ),
      ),
      http.post(`${TEST_API_BASE_URL}/graphql`, () =>
        HttpResponse.json({ message: "Unauthorized" }, { status: 401 }),
      ),
    );

    const tokenStorage = createMemoryTokenStorage({
      accessToken: "expired-access",
      refreshToken: "revoked-refresh",
    });
    const client = createGraphQlClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage,
      onAuthFailure,
    });

    await expect(client.execute({ query: "{ ok }" })).rejects.toMatchObject({
      status: 401,
    });
    expect(onAuthFailure).toHaveBeenCalledTimes(1);
    expect(tokenStorage.getAccessToken()).toBeNull();
    expect(tokenStorage.getRefreshToken()).toBeNull();
  });

  it("ağ kopmasında ApiClientError(NETWORK_ERROR) üretir", async () => {
    server.use(
      http.post(`${TEST_API_BASE_URL}/graphql`, () => HttpResponse.error()),
    );

    const client = createGraphQlClient({
      endpoint: `${TEST_API_BASE_URL}/graphql`,
      tokenStorage: createMemoryTokenStorage(),
    });

    await expect(client.execute({ query: "{ ok }" })).rejects.toMatchObject({
      status: 0,
      errorCode: "NETWORK_ERROR",
    });
  });
});
