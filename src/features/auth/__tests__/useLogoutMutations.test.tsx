import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError, defaultTokenStorage } from "@/shared/api";
import { ToastProvider } from "@/shared/components/ui";
import {
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import { AUTH_ME_QUERY_KEY } from "../hooks/useAuth";
import { useLogout, useLogoutAll } from "../hooks/useAuthMutations";
import { useAuthStore } from "../store/authStore";

const mockReplace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

function createTestWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  queryClient.setQueryData(AUTH_ME_QUERY_KEY, {
    id: "11111111-1111-4111-8111-111111111111",
    email: "taraftar@superlig.test",
    name: "Ali Taraftar",
    role: "USER",
  });

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <ToastProvider>{children}</ToastProvider>
      </QueryClientProvider>
    );
  }

  return { queryClient, Wrapper };
}

describe("useLogout & useLogoutAll (MSW Entegrasyon Testleri)", () => {
  beforeEach(() => {
    mockReplace.mockReset();
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });

  afterEach(() => {
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });

  it("useLogout isteğini Authorization başlığı ve { refreshToken } gövdesiyle gönderir, yerel oturumu ve önbelleği temizleyip /login'e yönlendirir", async () => {
    let capturedAuth: string | null = null;
    let capturedBody: unknown = null;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/logout`, async ({ request }) => {
        capturedAuth = request.headers.get("Authorization");
        capturedBody = await request.json();
        return HttpResponse.json(wrapControllerResponse(null, 200), {
          status: 200,
        });
      }),
    );

    useAuthStore.getState().markAuthenticated({
      accessToken: "active-access-jwt",
      refreshToken: "active-refresh-jwt",
    });

    const { queryClient, Wrapper } = createTestWrapper();
    const { result } = renderHook(() => useLogout(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync();
    });

    expect(capturedAuth).toBe("Bearer active-access-jwt");
    expect(capturedBody).toEqual({ refreshToken: "active-refresh-jwt" });
    expect(defaultTokenStorage.getAccessToken()).toBeNull();
    expect(defaultTokenStorage.getRefreshToken()).toBeNull();
    expect(useAuthStore.getState().hasSessionToken).toBe(false);
    expect(useAuthStore.getState().suppressAuthRedirect).toBe(true);
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeUndefined();
    expect(mockReplace).toHaveBeenCalledWith("/login");
  });

  it("useLogout sunucu 500 hatasında bile yerel oturumu ve önbelleği fail-secure temizler", async () => {
    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/logout`, () =>
        HttpResponse.json(
          {
            status: 500,
            errorCode: "INTERNAL_SERVER_ERROR",
            message: "Sunucu hatası.",
            path: "/api/v1/auth/logout",
            timestamp: "2026-12-10T20:00:00",
          },
          { status: 500 },
        ),
      ),
    );

    useAuthStore.getState().markAuthenticated({
      accessToken: "active-access-jwt",
      refreshToken: "active-refresh-jwt",
    });

    const { queryClient, Wrapper } = createTestWrapper();
    const { result } = renderHook(() => useLogout(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync();
    });

    expect(defaultTokenStorage.getAccessToken()).toBeNull();
    expect(defaultTokenStorage.getRefreshToken()).toBeNull();
    expect(useAuthStore.getState().hasSessionToken).toBe(false);
    expect(useAuthStore.getState().suppressAuthRedirect).toBe(true);
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeUndefined();
    expect(mockReplace).toHaveBeenCalledWith("/login");
  });

  it("useLogout ağ kesintisinde bile yerel oturumu fail-secure temizler", async () => {
    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/logout`, () =>
        HttpResponse.error(),
      ),
    );

    useAuthStore.getState().markAuthenticated({
      accessToken: "active-access-jwt",
      refreshToken: "active-refresh-jwt",
    });

    const { queryClient, Wrapper } = createTestWrapper();
    const { result } = renderHook(() => useLogout(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync();
    });

    expect(defaultTokenStorage.getAccessToken()).toBeNull();
    expect(defaultTokenStorage.getRefreshToken()).toBeNull();
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeUndefined();
    expect(mockReplace).toHaveBeenCalledWith("/login");
  });

  it("useLogout refreshToken eksikse gereksiz API çağrısı yapmadan yerel oturumu temizler", async () => {
    let logoutCalls = 0;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/logout`, () => {
        logoutCalls += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    defaultTokenStorage.setTokens({
      accessToken: "only-access-jwt",
      refreshToken: "",
    });
    useAuthStore.getState().hydrateFromStorage();

    const { queryClient, Wrapper } = createTestWrapper();
    const { result } = renderHook(() => useLogout(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync();
    });

    expect(logoutCalls).toBe(0);
    expect(defaultTokenStorage.getAccessToken()).toBeNull();
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeUndefined();
    expect(mockReplace).toHaveBeenCalledWith("/login");
  });

  it("useLogoutAll başarıyla tamamlandığında tüm oturumları iptal eder, yerel veriyi temizler ve /login'e yönlendirir", async () => {
    let capturedAuth: string | null = null;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/logout-all`, ({ request }) => {
        capturedAuth = request.headers.get("Authorization");
        return new HttpResponse(null, { status: 204 });
      }),
    );

    useAuthStore.getState().markAuthenticated({
      accessToken: "active-access-jwt",
      refreshToken: "active-refresh-jwt",
    });

    const { queryClient, Wrapper } = createTestWrapper();
    const { result } = renderHook(() => useLogoutAll(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync();
    });

    expect(capturedAuth).toBe("Bearer active-access-jwt");
    expect(defaultTokenStorage.getAccessToken()).toBeNull();
    expect(defaultTokenStorage.getRefreshToken()).toBeNull();
    expect(useAuthStore.getState().hasSessionToken).toBe(false);
    expect(useAuthStore.getState().suppressAuthRedirect).toBe(true);
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeUndefined();
    expect(mockReplace).toHaveBeenCalledWith("/login");
  });

  it("useLogoutAll sunucu 500 hatasında yerel oturumu silmez, yönlendirmez ve ApiClientError fırlatır", async () => {
    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/logout-all`, () =>
        HttpResponse.json(
          {
            status: 500,
            errorCode: "INTERNAL_SERVER_ERROR",
            message: "Redis bağlantısı geçici olarak erişilemez.",
            path: "/api/v1/auth/logout-all",
            timestamp: "2026-12-10T20:00:00",
          },
          { status: 500 },
        ),
      ),
    );

    useAuthStore.getState().markAuthenticated({
      accessToken: "active-access-jwt",
      refreshToken: "active-refresh-jwt",
    });

    const { queryClient, Wrapper } = createTestWrapper();
    const { result } = renderHook(() => useLogoutAll(), { wrapper: Wrapper });

    let caughtError: unknown = null;
    await act(async () => {
      try {
        await result.current.mutateAsync();
      } catch (error: unknown) {
        caughtError = error;
      }
    });

    await waitFor(() => {
      expect(caughtError).toBeInstanceOf(ApiClientError);
    });

    expect(defaultTokenStorage.getAccessToken()).toBe("active-access-jwt");
    expect(defaultTokenStorage.getRefreshToken()).toBe("active-refresh-jwt");
    expect(useAuthStore.getState().hasSessionToken).toBe(true);
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeDefined();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("tarayıcı Offline (onlineManager=false) iken useLogout duraklamadan çalışır, oturumu fail-secure temizler ve /login'e yönlendirir", async () => {
    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/logout`, () =>
        HttpResponse.error(),
      ),
    );

    useAuthStore.getState().markAuthenticated({
      accessToken: "offline-access-jwt",
      refreshToken: "offline-refresh-jwt",
    });

    const { queryClient, Wrapper } = createTestWrapper();
    const { result } = renderHook(() => useLogout(), { wrapper: Wrapper });

    onlineManager.setOnline(false);
    try {
      await act(async () => {
        await result.current.mutateAsync();
      });
    } finally {
      onlineManager.setOnline(true);
    }

    expect(result.current.isPaused).toBe(false);
    expect(defaultTokenStorage.getAccessToken()).toBeNull();
    expect(defaultTokenStorage.getRefreshToken()).toBeNull();
    expect(useAuthStore.getState().hasSessionToken).toBe(false);
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeUndefined();
    expect(mockReplace).toHaveBeenCalledWith("/login");
  });

  it("tarayıcı Offline (onlineManager=false) iken useLogoutAll duraklamadan NETWORK_ERROR fırlatır ve yerel oturumu korur", async () => {
    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/logout-all`, () =>
        HttpResponse.error(),
      ),
    );

    useAuthStore.getState().markAuthenticated({
      accessToken: "offline-access-jwt",
      refreshToken: "offline-refresh-jwt",
    });

    const { queryClient, Wrapper } = createTestWrapper();
    const { result } = renderHook(() => useLogoutAll(), { wrapper: Wrapper });

    let caughtError: unknown = null;
    onlineManager.setOnline(false);
    try {
      await act(async () => {
        try {
          await result.current.mutateAsync();
        } catch (error: unknown) {
          caughtError = error;
        }
      });
    } finally {
      onlineManager.setOnline(true);
    }

    expect(result.current.isPaused).toBe(false);
    expect(caughtError).toMatchObject({
      name: "ApiClientError",
      status: 0,
      errorCode: "NETWORK_ERROR",
    });
    expect(defaultTokenStorage.getAccessToken()).toBe("offline-access-jwt");
    expect(defaultTokenStorage.getRefreshToken()).toBe("offline-refresh-jwt");
    expect(useAuthStore.getState().hasSessionToken).toBe(true);
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeDefined();
    expect(mockReplace).not.toHaveBeenCalled();
  });
});
