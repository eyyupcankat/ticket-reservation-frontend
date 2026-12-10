import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { defaultTokenStorage } from "@/shared/api";
import {
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import type { Role, UserResponseDto } from "@/shared/types";
import { useAuth } from "../hooks/useAuth";
import { useAuthStore } from "../store/authStore";

function createTestUser(role: Role): UserResponseDto {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    email: `${role.toLowerCase()}@superlig.test`,
    name: `${role} Kullanıcı`,
    phoneNumber: null,
    role,
    isVerified: true,
    isSuspended: false,
    subMerchantType: role === "ORGANIZER" ? "PERSONAL" : null,
    identityMasked: null,
    ibanMasked: null,
    isPayoutFrozen: false,
    createdAt: "2026-12-01T10:00:00",
    updatedAt: "2026-12-01T10:00:00",
  };
}

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  };
}

describe("useAuth (TanStack Query Oturum Hidrasyonu & Fail-Secure RBAC)", () => {
  beforeEach(() => {
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });

  afterEach(() => {
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });

  it("token yokken /api/v1/auth/me çağrısı yapmadan unauthenticated ve tüm rol yardımcıları false döner", () => {
    let meCalls = 0;
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, () => {
        meCalls += 1;
        return HttpResponse.json({}, { status: 401 });
      }),
    );

    useAuthStore.getState().hydrateFromStorage();

    const { result } = renderHook(() => useAuth(), {
      wrapper: createWrapper(),
    });

    expect(result.current.status).toBe("unauthenticated");
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.isHydrating).toBe(false);
    expect(result.current.user).toBeNull();
    expect(result.current.hasRole(["USER"])).toBe(false);
    expect(result.current.isOrganizerOrAdmin).toBe(false);
    expect(result.current.isAdmin).toBe(false);
    expect(meCalls).toBe(0);
  });

  it.each<{
    role: Role;
    expectedOrganizerOrAdmin: boolean;
    expectedAdmin: boolean;
  }>([
    { role: "USER", expectedOrganizerOrAdmin: false, expectedAdmin: false },
    { role: "ORGANIZER", expectedOrganizerOrAdmin: true, expectedAdmin: false },
    { role: "ADMIN", expectedOrganizerOrAdmin: true, expectedAdmin: true },
  ])(
    "$role rolü için /api/v1/auth/me hidrasyonunu ve rol yardımcılarını doğru hesaplar",
    async ({ role, expectedOrganizerOrAdmin, expectedAdmin }) => {
      server.use(
        http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, () =>
          HttpResponse.json(wrapControllerResponse(createTestUser(role)), {
            status: 200,
          }),
        ),
      );

      useAuthStore.getState().markAuthenticated({
        accessToken: "valid-access",
        refreshToken: "valid-refresh",
      });

      const { result } = renderHook(() => useAuth(), {
        wrapper: createWrapper(),
      });

      await waitFor(() => {
        expect(result.current.status).toBe("authenticated");
      });

      expect(result.current.isAuthenticated).toBe(true);
      expect(result.current.user?.role).toBe(role);
      expect(result.current.hasRole([role])).toBe(true);
      expect(result.current.isOrganizerOrAdmin).toBe(expectedOrganizerOrAdmin);
      expect(result.current.isAdmin).toBe(expectedAdmin);
    },
  );

  it("/api/v1/auth/me 401 (ve refresh 401) döndüğünde tokenları fail-secure temizler ve varsayılan rol atamaz", async () => {
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, () =>
        HttpResponse.json(
          {
            status: 401,
            errorCode: "UNAUTHORIZED",
            message: "Geçersiz token.",
            path: "/api/v1/auth/me",
            timestamp: "2026-12-10T20:00:00",
          },
          { status: 401 },
        ),
      ),
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/refresh`, () =>
        HttpResponse.json(
          {
            status: 401,
            errorCode: "UNAUTHORIZED",
            message: "Refresh token geçersiz.",
            path: "/api/v1/auth/refresh",
            timestamp: "2026-12-10T20:00:00",
          },
          { status: 401 },
        ),
      ),
    );

    useAuthStore.getState().markAuthenticated({
      accessToken: "expired-access",
      refreshToken: "revoked-refresh",
    });

    const { result } = renderHook(() => useAuth(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.status).toBe("unauthenticated");
    });

    expect(result.current.user).toBeNull();
    expect(result.current.hasRole(["USER", "ORGANIZER", "ADMIN"])).toBe(false);
    expect(defaultTokenStorage.getAccessToken()).toBeNull();
    expect(defaultTokenStorage.getRefreshToken()).toBeNull();
    expect(useAuthStore.getState().hasSessionToken).toBe(false);
  });

  it("/api/v1/auth/me geçici 503 hatası döndüğünde user=null (fail-secure) verir ancak tokenları silmez", async () => {
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, () =>
        HttpResponse.json(
          {
            status: 503,
            errorCode: "SERVICE_UNAVAILABLE",
            message: "Geçici bakım.",
            path: "/api/v1/auth/me",
            timestamp: "2026-12-10T20:00:00",
          },
          { status: 503 },
        ),
      ),
    );

    useAuthStore.getState().markAuthenticated({
      accessToken: "valid-access",
      refreshToken: "valid-refresh",
    });

    const { result } = renderHook(() => useAuth(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.error?.status).toBe(503);
    });

    expect(result.current.status).toBe("unauthenticated");
    expect(result.current.user).toBeNull();
    expect(result.current.hasRole(["USER"])).toBe(false);
    expect(defaultTokenStorage.getAccessToken()).toBe("valid-access");
    expect(defaultTokenStorage.getRefreshToken()).toBe("valid-refresh");
  });
});
