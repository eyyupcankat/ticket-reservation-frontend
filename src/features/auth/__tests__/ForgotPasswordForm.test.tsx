import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { defaultTokenStorage } from "@/shared/api";
import { ToastProvider } from "@/shared/components/ui";
import { clearCooldownStorage } from "@/shared/hooks";
import {
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import type { UserResponseDto } from "@/shared/types";
import { ForgotPasswordForm } from "../components/ForgotPasswordForm";
import { AUTH_ME_QUERY_KEY } from "../hooks/useAuth";
import {
  FORGOT_PASSWORD_COOLDOWN_KEY,
  readPendingResetEmail,
} from "../lib/passwordResetStorage";
import { useAuthStore } from "../store/authStore";

const SAMPLE_USER: UserResponseDto = {
  id: "11111111-1111-4111-8111-111111111111",
  email: "taraftar@superlig.test",
  name: "Ahmet Taraftar",
  phoneNumber: "+905551234567",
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

function renderForgotPasswordForm(queryClient?: QueryClient) {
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
          <ForgotPasswordForm />
        </ToastProvider>
      </QueryClientProvider>,
    ),
  };
}

describe("ForgotPasswordForm (MSW & RTL Entegrasyon Testleri)", () => {
  beforeEach(() => {
    window.sessionStorage.clear();
    clearCooldownStorage(FORGOT_PASSWORD_COOLDOWN_KEY);
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
    useAuthStore.getState().hydrateFromStorage();
  });

  afterEach(() => {
    window.sessionStorage.clear();
    clearCooldownStorage(FORGOT_PASSWORD_COOLDOWN_KEY);
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });

  it("user-enumeration uyumlu nötr başarı mesajı gösterir, e-postayı sessionStorage'a kaydeder ve 60 sn sayaç başlatır", async () => {
    const user = userEvent.setup();
    let capturedBody: unknown = null;

    server.use(
      http.post(
        `${TEST_API_BASE_URL}/api/v1/auth/forgot-password`,
        async ({ request }) => {
          capturedBody = await request.json();
          return HttpResponse.json(wrapControllerResponse(null, 200), {
            status: 200,
          });
        },
      ),
    );

    renderForgotPasswordForm();

    await user.type(
      screen.getByLabelText(/E-posta/i),
      "  bilinmeyen@superlig.test  ",
    );
    await user.click(
      screen.getByRole("button", { name: "Doğrulama Kodu Gönder" }),
    );

    const statusBox = await screen.findByRole("status");
    expect(statusBox).toHaveTextContent(
      "Eğer bu e-posta adresine kayıtlı bir hesap varsa 6 haneli doğrulama kodu gönderilmiştir.",
    );

    expect(capturedBody).toEqual({ email: "bilinmeyen@superlig.test" });
    expect(readPendingResetEmail()).toBe("bilinmeyen@superlig.test");

    const resetLink = screen.getByRole("link", {
      name: "Doğrulama Koduyla Şifreyi Sıfırla",
    });
    expect(resetLink).toHaveAttribute("href", "/reset-password");

    const resendButton = screen.getByRole("button", {
      name: /Tekrar gönder/i,
    });
    expect(resendButton).toBeDisabled();
    expect(resendButton).toHaveTextContent(/60 sn|59 sn/);
  });

  it("429 rate-limit veya OTP_COOLDOWN_ACTIVE yanıtında açık Türkçe hata Alert'i gösterir", async () => {
    const user = userEvent.setup();

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/forgot-password`, () =>
        HttpResponse.json(
          {
            status: 429,
            errorCode: "OTP_COOLDOWN_ACTIVE",
            message: "Cooldown active",
            path: "/api/v1/auth/forgot-password",
            timestamp: "2026-12-10T22:00:00",
          },
          { status: 429 },
        ),
      ),
    );

    renderForgotPasswordForm();

    await user.type(screen.getByLabelText(/E-posta/i), "taraftar@superlig.test");
    await user.click(
      screen.getByRole("button", { name: "Doğrulama Kodu Gönder" }),
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Doğrulama Kodu Gönderilemedi");
    expect(alert).toHaveTextContent("bekleme süresinin dolmasını bekleyin");
  });

  it("istemci Zod doğrulama hatasında ağ çağrısı yapmaz", async () => {
    const user = userEvent.setup();
    let apiCalls = 0;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/forgot-password`, () => {
        apiCalls += 1;
        return new HttpResponse(null, { status: 200 });
      }),
    );

    renderForgotPasswordForm();

    await user.type(screen.getByLabelText(/E-posta/i), "gecersiz");
    await user.click(
      screen.getByRole("button", { name: "Doğrulama Kodu Gönder" }),
    );

    expect(
      await screen.findByText("Geçerli bir e-posta adresi girin."),
    ).toBeInTheDocument();
    expect(apiCalls).toBe(0);
  });

  it("oturum açık kullanıcıyı yönlendirmez ve /profile güvenlik bağlantısı sunar", async () => {
    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, () =>
        HttpResponse.json(wrapControllerResponse(SAMPLE_USER), { status: 200 }),
      ),
    );

    useAuthStore.getState().markAuthenticated({
      accessToken: "valid-access",
      refreshToken: "valid-refresh",
    });
    queryClient.setQueryData(AUTH_ME_QUERY_KEY, SAMPLE_USER);

    renderForgotPasswordForm(queryClient);

    await waitFor(() => {
      expect(screen.getByText("Oturumunuz Şu Anda Açık")).toBeInTheDocument();
    });

    expect(
      screen.getByRole("link", { name: "Profil Güvenlik" }),
    ).toHaveAttribute("href", "/profile");
  });

  it("404 (uç henüz aktif değil) ve 500 (e-posta servisi hatası) yanıtlarında genel mesaj yerine bağlama özel mesaj gösterir ve cooldown başlatmaz", async () => {
    const user = userEvent.setup();

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/forgot-password`, () =>
        HttpResponse.json(
          {
            status: 404,
            errorCode: "HTTP_404",
            message: "No static resource api/v1/auth/forgot-password",
            path: "/api/v1/auth/forgot-password",
            timestamp: "2026-12-10T22:50:00",
          },
          { status: 404 },
        ),
      ),
    );

    renderForgotPasswordForm();

    await user.type(screen.getByLabelText(/E-posta/i), "test1@gmail.com");
    await user.click(
      screen.getByRole("button", { name: "Doğrulama Kodu Gönder" }),
    );

    const notFoundAlert = await screen.findByRole("alert");
    expect(notFoundAlert).toHaveTextContent(
      "2FA e-posta doğrulama servisi sunucuda henüz aktif değil.",
    );
    expect(window.sessionStorage.getItem(FORGOT_PASSWORD_COOLDOWN_KEY)).toBeNull();

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/forgot-password`, () =>
        HttpResponse.json(
          {
            status: 500,
            errorCode: "INTERNAL_SERVER_ERROR",
            message: "Mail server connection failed",
            path: "/api/v1/auth/forgot-password",
            timestamp: "2026-12-10T22:50:05",
          },
          { status: 500 },
        ),
      ),
    );

    await user.click(
      screen.getByRole("button", { name: "Doğrulama Kodu Gönder" }),
    );

    const serverErrorAlert = await screen.findByRole("alert");
    expect(serverErrorAlert).toHaveTextContent(
      "Doğrulama e-postası gönderilemedi.",
    );
    expect(serverErrorAlert).toHaveTextContent(
      "Sunucu e-posta servisi henüz yapılandırılmamış",
    );
    expect(window.sessionStorage.getItem(FORGOT_PASSWORD_COOLDOWN_KEY)).toBeNull();
  });
});
