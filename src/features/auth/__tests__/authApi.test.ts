import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { createHttpClient, createMemoryTokenStorage } from "@/shared/api";
import {
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import type { AuthResponseDto, UserResponseDto } from "@/shared/types";
import { createAuthApi } from "../api/authApi";

const SAMPLE_USER: UserResponseDto = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "taraftar@superlig.test",
  name: "Taraftar Test",
  phoneNumber: "+905551112233",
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

const SAMPLE_AUTH_RESPONSE: AuthResponseDto = {
  accessToken: "access-token-1",
  refreshToken: "refresh-token-1",
  tokenType: "Bearer",
  expiresIn: 900_000,
  user: SAMPLE_USER,
};

describe("authApi (MSW Sözleşme Testleri)", () => {
  it("public auth uçlarına (login, register, forgot-password, reset-password) Authorization eklemez", async () => {
    const authHeaders: Array<string | null> = [];

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/login`, ({ request }) => {
        authHeaders.push(request.headers.get("Authorization"));
        return HttpResponse.json(wrapControllerResponse(SAMPLE_AUTH_RESPONSE), {
          status: 200,
        });
      }),
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/register`, ({ request }) => {
        authHeaders.push(request.headers.get("Authorization"));
        return HttpResponse.json(
          wrapControllerResponse(SAMPLE_AUTH_RESPONSE, 201),
          { status: 201 },
        );
      }),
      http.post(
        `${TEST_API_BASE_URL}/api/v1/auth/forgot-password`,
        ({ request }) => {
          authHeaders.push(request.headers.get("Authorization"));
          return HttpResponse.json(wrapControllerResponse({ sent: true }), {
            status: 200,
          });
        },
      ),
      http.post(
        `${TEST_API_BASE_URL}/api/v1/auth/reset-password`,
        ({ request }) => {
          authHeaders.push(request.headers.get("Authorization"));
          return new HttpResponse(null, { status: 204 });
        },
      ),
    );

    const client = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage({
        accessToken: "stale-access",
        refreshToken: "stale-refresh",
      }),
    });
    const api = createAuthApi(client);

    const loginRes = await api.login({
      email: "taraftar@superlig.test",
      password: "Password123!",
    });
    const registerRes = await api.register({
      name: "Taraftar Test",
      email: "taraftar@superlig.test",
      password: "Password123!",
      role: "USER",
    });
    await api.forgotPassword({ email: "taraftar@superlig.test" });
    await api.resetPassword({
      email: "taraftar@superlig.test",
      otpCode: "123456",
      newPassword: "NewPassword123!",
    });

    expect(loginRes).toEqual(SAMPLE_AUTH_RESPONSE);
    expect(registerRes).toEqual(SAMPLE_AUTH_RESPONSE);
    expect(authHeaders).toEqual([null, null, null, null]);
  });

  it("korumalı auth ve profil uçlarına Authorization ekler ve sözleşmeye göre çözer", async () => {
    const capturedCalls: Array<{
      method: string;
      path: string;
      auth: string | null;
      body: unknown;
    }> = [];

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, ({ request }) => {
        capturedCalls.push({
          method: request.method,
          path: "/api/v1/auth/me",
          auth: request.headers.get("Authorization"),
          body: null,
        });
        return HttpResponse.json(wrapControllerResponse(SAMPLE_USER), {
          status: 200,
        });
      }),
      http.post(
        `${TEST_API_BASE_URL}/api/v1/auth/logout`,
        async ({ request }) => {
          capturedCalls.push({
            method: request.method,
            path: "/api/v1/auth/logout",
            auth: request.headers.get("Authorization"),
            body: await request.json(),
          });
          return new HttpResponse(null, { status: 204 });
        },
      ),
      http.post(
        `${TEST_API_BASE_URL}/api/v1/auth/logout-all`,
        ({ request }) => {
          capturedCalls.push({
            method: request.method,
            path: "/api/v1/auth/logout-all",
            auth: request.headers.get("Authorization"),
            body: null,
          });
          return new HttpResponse(null, { status: 204 });
        },
      ),
      http.post(
        `${TEST_API_BASE_URL}/api/v1/auth/change-password/otp`,
        ({ request }) => {
          capturedCalls.push({
            method: request.method,
            path: "/api/v1/auth/change-password/otp",
            auth: request.headers.get("Authorization"),
            body: null,
          });
          return HttpResponse.json(wrapControllerResponse({ sent: true }), {
            status: 200,
          });
        },
      ),
      http.patch(
        `${TEST_API_BASE_URL}/api/v1/auth/change-password`,
        async ({ request }) => {
          capturedCalls.push({
            method: request.method,
            path: "/api/v1/auth/change-password",
            auth: request.headers.get("Authorization"),
            body: await request.json(),
          });
          return new HttpResponse(null, { status: 204 });
        },
      ),
      http.put(
        `${TEST_API_BASE_URL}/api/v1/users/${SAMPLE_USER.id}`,
        async ({ request }) => {
          const body = (await request.json()) as {
            name: string;
            phoneNumber?: string | null;
          };
          capturedCalls.push({
            method: request.method,
            path: `/api/v1/users/${SAMPLE_USER.id}`,
            auth: request.headers.get("Authorization"),
            body,
          });
          return HttpResponse.json(
            wrapControllerResponse({
              ...SAMPLE_USER,
              name: body.name,
              phoneNumber: body.phoneNumber ?? null,
            }),
            { status: 200 },
          );
        },
      ),
    );

    const client = createHttpClient({
      baseUrl: TEST_API_BASE_URL,
      tokenStorage: createMemoryTokenStorage({
        accessToken: "valid-access-jwt",
        refreshToken: "valid-refresh-jwt",
      }),
    });
    const api = createAuthApi(client);

    const me = await api.getMe();
    await api.logout({ refreshToken: "valid-refresh-jwt" });
    await api.logoutAll();
    await api.requestChangePasswordOtp();
    await api.changePassword({
      currentPassword: "OldPassword1!",
      newPassword: "NewPassword1!",
      otpCode: "654321",
    });
    const updatedUser = await api.updateUserProfile(SAMPLE_USER.id, {
      name: "Güncel Ad",
      phoneNumber: "+905559998877",
    });

    expect(me).toEqual(SAMPLE_USER);
    expect(updatedUser.name).toBe("Güncel Ad");
    expect(updatedUser.phoneNumber).toBe("+905559998877");
    expect(capturedCalls).toHaveLength(6);
    for (const call of capturedCalls) {
      expect(call.auth).toBe("Bearer valid-access-jwt");
    }
    expect(capturedCalls[1]?.body).toEqual({
      refreshToken: "valid-refresh-jwt",
    });
    expect(capturedCalls[4]?.method).toBe("PATCH");
  });
});
