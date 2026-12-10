import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultTokenStorage } from "@/shared/api";
import { ToastProvider } from "@/shared/components/ui";
import {
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import { SecuritySessionsCard } from "../components/SecuritySessionsCard";
import { AUTH_ME_QUERY_KEY } from "../hooks/useAuth";
import { useAuthStore } from "../store/authStore";

const mockReplace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

function renderSecurityCard() {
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

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <SecuritySessionsCard />
        </ToastProvider>
      </QueryClientProvider>,
    ),
  };
}

describe("SecuritySessionsCard (MSW & RTL Entegrasyon Testleri)", () => {
  beforeEach(() => {
    mockReplace.mockReset();
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
    useAuthStore.getState().markAuthenticated({
      accessToken: "session-access-jwt",
      refreshToken: "session-refresh-jwt",
    });
  });

  afterEach(() => {
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });

  it("Bu Cihazdan Çıkış Yap tıklandığında { refreshToken } ile çıkış yapar ve /login'e yönlendirir", async () => {
    const user = userEvent.setup();
    let capturedBody: unknown = null;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/logout`, async ({ request }) => {
        capturedBody = await request.json();
        return HttpResponse.json(wrapControllerResponse(null, 200), {
          status: 200,
        });
      }),
    );

    renderSecurityCard();

    await user.click(
      screen.getByRole("button", { name: "Bu Cihazdan Çıkış Yap" }),
    );

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/login");
    });

    expect(capturedBody).toEqual({ refreshToken: "session-refresh-jwt" });
    expect(defaultTokenStorage.getAccessToken()).toBeNull();
    expect(defaultTokenStorage.getRefreshToken()).toBeNull();
  });

  it("Tüm Cihazlardan Çıkış Yap onay modalını açar ve Vazgeç ile ağ isteği atmadan kapatır", async () => {
    const user = userEvent.setup();
    let logoutAllCalls = 0;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/logout-all`, () => {
        logoutAllCalls += 1;
        return new HttpResponse(null, { status: 204 });
      }),
    );

    renderSecurityCard();

    await user.click(
      screen.getByRole("button", { name: "Tüm Cihazlardan Çıkış Yap" }),
    );

    expect(
      screen.getByRole("dialog", { name: "Tüm Cihazlardan Çıkış Yap" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Vazgeç" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(logoutAllCalls).toBe(0);
    expect(defaultTokenStorage.getAccessToken()).toBe("session-access-jwt");
  });

  it("onay modalında Tüm Oturumları Sonlandır tıklandığında logout-all çağrılır, oturum temizlenir ve /login'e yönlendirilir", async () => {
    const user = userEvent.setup();
    let resolveRequest!: () => void;
    const requestGate = new Promise<void>((resolve) => {
      resolveRequest = resolve;
    });

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/logout-all`, async () => {
        await requestGate;
        return HttpResponse.json(wrapControllerResponse(null, 200), {
          status: 200,
        });
      }),
    );

    const { queryClient } = renderSecurityCard();

    await user.click(
      screen.getByRole("button", { name: "Tüm Cihazlardan Çıkış Yap" }),
    );

    const confirmButton = screen.getByRole("button", {
      name: "Tüm Oturumları Sonlandır",
    });
    await user.click(confirmButton);

    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Oturumlar sonlandırılıyor..." }),
      ).toBeDisabled();
    });
    expect(screen.getByRole("button", { name: "Vazgeç" })).toBeDisabled();

    resolveRequest();

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/login");
    });

    expect(defaultTokenStorage.getAccessToken()).toBeNull();
    expect(defaultTokenStorage.getRefreshToken()).toBeNull();
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeUndefined();
  });

  it("logout-all 500 döndüğünde modal açık kalır, Türkçe hata Alert'i gösterir ve yeniden denemede başarıyla tamamlanır", async () => {
    const user = userEvent.setup();
    let attempt = 0;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/logout-all`, () => {
        attempt += 1;
        if (attempt === 1) {
          return HttpResponse.json(
            {
              status: 500,
              errorCode: "INTERNAL_SERVER_ERROR",
              message: "Oturumlar sonlandırılamadı.",
              path: "/api/v1/auth/logout-all",
              timestamp: "2026-12-10T20:00:00",
            },
            { status: 500 },
          );
        }

        return new HttpResponse(null, { status: 204 });
      }),
    );

    renderSecurityCard();

    await user.click(
      screen.getByRole("button", { name: "Tüm Cihazlardan Çıkış Yap" }),
    );

    await user.click(
      screen.getByRole("button", { name: "Tüm Oturumları Sonlandır" }),
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Tüm Cihazlardan Çıkış Yapılamadı");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(defaultTokenStorage.getAccessToken()).toBe("session-access-jwt");
    expect(mockReplace).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("button", { name: "Tüm Oturumları Sonlandır" }),
    );

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/login");
    });
    expect(defaultTokenStorage.getAccessToken()).toBeNull();
  });
});
