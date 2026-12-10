import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultTokenStorage, httpClient } from "@/shared/api";
import { ToastProvider } from "@/shared/components/ui";
import {
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import type { UserResponseDto } from "@/shared/types";
import { AuthProvider } from "../components/AuthProvider";
import { useAuth } from "../hooks/useAuth";
import { useAuthStore } from "../store/authStore";

const mockReplace = vi.fn();
let mockPathname = "/tickets";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => mockPathname,
}));

const SAMPLE_USER: UserResponseDto = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "taraftar@superlig.test",
  name: "Ahmet Taraftar",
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

function AuthProbe() {
  const { user, status } = useAuth();

  return (
    <div>
      <span data-testid="auth-status">{status}</span>
      <span data-testid="auth-user">{user ? user.name : "anon"}</span>
      <button
        type="button"
        onClick={() => {
          void httpClient.get("/api/v1/tickets").catch(() => {});
        }}
      >
        Korumalı İstek At
      </button>
    </div>
  );
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

describe("AuthProvider (Kök Hidrasyon & Global Auth Failure)", () => {
  beforeEach(() => {
    mockPathname = "/tickets";
    mockReplace.mockReset();
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
    httpClient.setAuthFailureHandler(undefined);
  });

  afterEach(() => {
    httpClient.setAuthFailureHandler(undefined);
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });

  it("mount anında defaultTokenStorage'dan oturumu hidrate eder ve /api/v1/auth/me verisini yükler", async () => {
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, () =>
        HttpResponse.json(wrapControllerResponse(SAMPLE_USER), { status: 200 }),
      ),
    );

    defaultTokenStorage.setTokens({
      accessToken: "persisted-access",
      refreshToken: "persisted-refresh",
    });

    const queryClient = createTestQueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <AuthProbe />
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("auth-status")).toHaveTextContent(
        "authenticated",
      );
    });
    expect(screen.getByTestId("auth-user")).toHaveTextContent(
      "Ahmet Taraftar",
    );
  });

  it("refresh başarısız olduğunda tokenları ve query cache'i temizler, Toast gösterir ve /login?reason=session-expired'a yönlendirir", async () => {
    const user = userEvent.setup();

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, () =>
        HttpResponse.json(wrapControllerResponse(SAMPLE_USER), { status: 200 }),
      ),
      http.get(`${TEST_API_BASE_URL}/api/v1/tickets`, () =>
        HttpResponse.json(
          {
            status: 401,
            errorCode: "UNAUTHORIZED",
            message: "Token süresi doldu.",
            path: "/api/v1/tickets",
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
            message: "Refresh token iptal edildi.",
            path: "/api/v1/auth/refresh",
            timestamp: "2026-12-10T20:00:00",
          },
          { status: 401 },
        ),
      ),
    );

    defaultTokenStorage.setTokens({
      accessToken: "valid-access",
      refreshToken: "revoked-refresh",
    });

    const queryClient = createTestQueryClient();
    queryClient.setQueryData(["private", "tickets"], [{ id: "t-1" }]);

    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <AuthProbe />
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("auth-status")).toHaveTextContent(
        "authenticated",
      );
    });

    await user.click(screen.getByRole("button", { name: "Korumalı İstek At" }));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/login?reason=session-expired");
    });

    expect(defaultTokenStorage.getAccessToken()).toBeNull();
    expect(defaultTokenStorage.getRefreshToken()).toBeNull();
    expect(useAuthStore.getState().hasSessionToken).toBe(false);
    expect(queryClient.getQueryData(["private", "tickets"])).toBeUndefined();
    expect(screen.getByRole("alert")).toHaveTextContent("Oturum Süresi Doldu");
  });

  it("kullanıcı zaten /login sayfasındaysa tekrar yönlendirme ve gereksiz Toast tetiklemez", async () => {
    const user = userEvent.setup();
    mockPathname = "/login";

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, () =>
        HttpResponse.json(wrapControllerResponse(SAMPLE_USER), { status: 200 }),
      ),
      http.get(`${TEST_API_BASE_URL}/api/v1/tickets`, () =>
        HttpResponse.json(
          {
            status: 401,
            errorCode: "UNAUTHORIZED",
            message: "Token süresi doldu.",
            path: "/api/v1/tickets",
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
            message: "Refresh token iptal edildi.",
            path: "/api/v1/auth/refresh",
            timestamp: "2026-12-10T20:00:00",
          },
          { status: 401 },
        ),
      ),
    );

    defaultTokenStorage.setTokens({
      accessToken: "valid-access",
      refreshToken: "revoked-refresh",
    });

    const queryClient = createTestQueryClient();

    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <AuthProbe />
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId("auth-status")).toHaveTextContent(
        "authenticated",
      );
    });

    await user.click(screen.getByRole("button", { name: "Korumalı İstek At" }));

    await waitFor(() => {
      expect(defaultTokenStorage.getAccessToken()).toBeNull();
    });

    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("unmount edildiğinde httpClient authFailureHandler kaydını temizler", async () => {
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/tickets`, () =>
        HttpResponse.json(
          {
            status: 401,
            errorCode: "UNAUTHORIZED",
            message: "Token süresi doldu.",
            path: "/api/v1/tickets",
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
            message: "Refresh başarısız.",
            path: "/api/v1/auth/refresh",
            timestamp: "2026-12-10T20:00:00",
          },
          { status: 401 },
        ),
      ),
    );

    const queryClient = createTestQueryClient();
    const { unmount } = render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <AuthProvider>
            <span>İçerik</span>
          </AuthProvider>
        </ToastProvider>
      </QueryClientProvider>,
    );

    unmount();

    defaultTokenStorage.setTokens({
      accessToken: "stale",
      refreshToken: "revoked",
    });
    await expect(httpClient.get("/api/v1/tickets")).rejects.toMatchObject({
      status: 401,
    });
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
