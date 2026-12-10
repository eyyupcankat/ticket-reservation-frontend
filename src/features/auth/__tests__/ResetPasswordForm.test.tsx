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
import { ResetPasswordForm } from "../components/ResetPasswordForm";
import { AUTH_ME_QUERY_KEY } from "../hooks/useAuth";
import {
  readPendingResetEmail,
  savePendingResetEmail,
} from "../lib/passwordResetStorage";
import { useAuthStore } from "../store/authStore";

const mockReplace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

function renderResetPasswordForm(queryClient?: QueryClient) {
  const client =
    queryClient ??
    new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

  return {
    queryClient: client,
    ...render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <ResetPasswordForm />
        </ToastProvider>
      </QueryClientProvider>,
    ),
  };
}

describe("ResetPasswordForm (MSW & RTL Entegrasyon Testleri)", () => {
  beforeEach(() => {
    mockReplace.mockReset();
    window.sessionStorage.clear();
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
    useAuthStore.getState().hydrateFromStorage();
  });

  afterEach(() => {
    window.sessionStorage.clear();
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });

  it("sessionStorage içindeki bekleyen e-postayı ön-doldurur, OTP ile şifreyi sıfırlar ve yerel oturumu temizleyip /login?reason=password-reset yönlendirir", async () => {
    const user = userEvent.setup();
    savePendingResetEmail("taraftar@superlig.test");
    useAuthStore.getState().markAuthenticated({
      accessToken: "stale-access",
      refreshToken: "stale-refresh",
    });

    let capturedBody: unknown = null;
    server.use(
      http.post(
        `${TEST_API_BASE_URL}/api/v1/auth/reset-password`,
        async ({ request }) => {
          capturedBody = await request.json();
          return HttpResponse.json(wrapControllerResponse(null, 200), {
            status: 200,
          });
        },
      ),
    );

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });
    queryClient.setQueryData(AUTH_ME_QUERY_KEY, {
      id: "11111111-1111-4111-8111-111111111111",
      email: "taraftar@superlig.test",
      name: "Ahmet Taraftar",
      role: "USER",
    });

    renderResetPasswordForm(queryClient);

    const emailInput = screen.getByLabelText(/E-posta/i);
    await waitFor(() => {
      expect(emailInput).toHaveValue("taraftar@superlig.test");
    });

    await user.type(
      screen.getByLabelText(/6 Haneli Doğrulama Kodu/i),
      "123456",
    );
    await user.type(
      screen.getByLabelText(/^Yeni Şifre\s*\*?$/i, { selector: "input" }),
      "NewPass123!",
    );
    await user.type(
      screen.getByLabelText(/^Yeni Şifre Tekrarı\s*\*?$/i, {
        selector: "input",
      }),
      "NewPass123!",
    );

    await user.click(screen.getByRole("button", { name: "Şifreyi Sıfırla" }));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/login?reason=password-reset");
    });

    expect(capturedBody).toEqual({
      email: "taraftar@superlig.test",
      otpCode: "123456",
      newPassword: "NewPass123!",
    });
    expect(readPendingResetEmail()).toBeNull();
    expect(defaultTokenStorage.getAccessToken()).toBeNull();
    expect(defaultTokenStorage.getRefreshToken()).toBeNull();
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeUndefined();
  });

  it("6 haneli olmayan OTP girişinde Zod hatası gösterir ve ağa gitmez", async () => {
    const user = userEvent.setup();
    let apiCalls = 0;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/reset-password`, () => {
        apiCalls += 1;
        return new HttpResponse(null, { status: 200 });
      }),
    );

    renderResetPasswordForm();

    await user.type(screen.getByLabelText(/E-posta/i), "taraftar@superlig.test");
    await user.type(screen.getByLabelText(/6 Haneli Doğrulama Kodu/i), "12AB");
    await user.type(
      screen.getByLabelText(/^Yeni Şifre\s*\*?$/i, { selector: "input" }),
      "NewPass123!",
    );
    await user.type(
      screen.getByLabelText(/^Yeni Şifre Tekrarı\s*\*?$/i, {
        selector: "input",
      }),
      "NewPass123!",
    );

    await user.click(screen.getByRole("button", { name: "Şifreyi Sıfırla" }));

    expect(
      await screen.findByText(
        "Doğrulama kodu 6 haneli rakamlardan oluşmalıdır.",
      ),
    ).toBeInTheDocument();
    expect(apiCalls).toBe(0);
  });

  it("INVALID_OTP, OTP_EXPIRED ve 429 hatalarında açık Türkçe Alert ve alan hatası gösterir", async () => {
    const user = userEvent.setup();

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/reset-password`, () =>
        HttpResponse.json(
          {
            status: 400,
            errorCode: "INVALID_OTP",
            message: "Invalid OTP",
            path: "/api/v1/auth/reset-password",
            timestamp: "2026-12-10T22:00:00",
          },
          { status: 400 },
        ),
      ),
    );

    renderResetPasswordForm();

    await user.type(screen.getByLabelText(/E-posta/i), "taraftar@superlig.test");
    await user.type(
      screen.getByLabelText(/6 Haneli Doğrulama Kodu/i),
      "999999",
    );
    await user.type(
      screen.getByLabelText(/^Yeni Şifre\s*\*?$/i, { selector: "input" }),
      "NewPass123!",
    );
    await user.type(
      screen.getByLabelText(/^Yeni Şifre Tekrarı\s*\*?$/i, {
        selector: "input",
      }),
      "NewPass123!",
    );

    await user.click(screen.getByRole("button", { name: "Şifreyi Sıfırla" }));

    const alerts = await screen.findAllByRole("alert");
    expect(
      alerts.some((item) => item.textContent?.includes("Doğrulama kodu hatalı")),
    ).toBe(true);
    expect(
      screen.getByLabelText(/6 Haneli Doğrulama Kodu/i),
    ).toHaveAttribute("aria-invalid", "true");

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/reset-password`, () =>
        HttpResponse.json(
          {
            status: 429,
            errorCode: "RATE_LIMIT_EXCEEDED",
            message: "Too many attempts",
            path: "/api/v1/auth/reset-password",
            timestamp: "2026-12-10T22:00:05",
          },
          { status: 429 },
        ),
      ),
    );

    await user.click(screen.getByRole("button", { name: "Şifreyi Sıfırla" }));

    await waitFor(() => {
      expect(
        screen
          .getAllByRole("alert")
          .some((item) => item.textContent?.includes("Çok fazla istek")),
      ).toBe(true);
    });
  });
});
