import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultTokenStorage } from "@/shared/api";
import { ToastProvider } from "@/shared/components/ui";
import { clearCooldownStorage } from "@/shared/hooks";
import {
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import type { UserResponseDto } from "@/shared/types";
import { ChangePasswordCard } from "../components/ChangePasswordCard";
import { AUTH_ME_QUERY_KEY } from "../hooks/useAuth";
import { getChangePasswordCooldownKey } from "../lib/passwordResetStorage";
import { useAuthStore } from "../store/authStore";

const mockReplace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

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

const COOLDOWN_KEY = getChangePasswordCooldownKey(SAMPLE_USER.id);

function renderChangePasswordCard(queryClient?: QueryClient) {
  const client =
    queryClient ??
    new QueryClient({
      defaultOptions: {
        queries: { retry: false },
        mutations: { retry: false },
      },
    });

  client.setQueryData(AUTH_ME_QUERY_KEY, SAMPLE_USER);

  return {
    queryClient: client,
    ...render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <ChangePasswordCard />
        </ToastProvider>
      </QueryClientProvider>,
    ),
  };
}

describe("ChangePasswordCard (2FA OTP Progresif Şifre Değiştirme Testleri)", () => {
  beforeEach(() => {
    mockReplace.mockReset();
    window.sessionStorage.clear();
    clearCooldownStorage(COOLDOWN_KEY);
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
    useAuthStore.getState().markAuthenticated({
      accessToken: "session-access-jwt",
      refreshToken: "session-refresh-jwt",
    });
  });

  afterEach(() => {
    window.sessionStorage.clear();
    clearCooldownStorage(COOLDOWN_KEY);
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });

  it("Adım 1 -> Adım 2: OTP isteği sonrası form açılır, 60 sn sayaç başlar ve PATCH sonrası oturum temizlenip /login?reason=password-changed yönlendirilir", async () => {
    const user = userEvent.setup();
    let otpRequests = 0;
    let capturedPatchBody: unknown = null;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/change-password/otp`, () => {
        otpRequests += 1;
        return HttpResponse.json(wrapControllerResponse(null, 200), {
          status: 200,
        });
      }),
      http.patch(
        `${TEST_API_BASE_URL}/api/v1/auth/change-password`,
        async ({ request }) => {
          capturedPatchBody = await request.json();
          return HttpResponse.json(wrapControllerResponse(null, 200), {
            status: 200,
          });
        },
      ),
    );

    const { queryClient } = renderChangePasswordCard();

    // Başlangıçta yalnızca Adım 1 görünür
    expect(
      screen.queryByLabelText(/^Mevcut Şifre\s*\*?$/i, { selector: "input" }),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Doğrulama Kodu Gönder" }),
    );

    expect(
      await screen.findByLabelText(/^Mevcut Şifre\s*\*?$/i, {
        selector: "input",
      }),
    ).toBeInTheDocument();
    expect(otpRequests).toBe(1);

    const resendButton = screen.getByRole("button", {
      name: /Tekrar gönder/i,
    });
    expect(resendButton).toBeDisabled();
    expect(resendButton).toHaveTextContent(/60 sn|59 sn/);

    await user.type(
      screen.getByLabelText(/^Mevcut Şifre\s*\*?$/i, { selector: "input" }),
      "OldPass123!",
    );
    await user.type(
      screen.getByLabelText(/6 Haneli Doğrulama Kodu/i),
      "654321",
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

    await user.click(screen.getByRole("button", { name: "Şifreyi Güncelle" }));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/login?reason=password-changed");
    });

    expect(capturedPatchBody).toEqual({
      currentPassword: "OldPass123!",
      newPassword: "NewPass123!",
      otpCode: "654321",
    });
    expect(defaultTokenStorage.getAccessToken()).toBeNull();
    expect(defaultTokenStorage.getRefreshToken()).toBeNull();
    expect(queryClient.getQueryData(AUTH_ME_QUERY_KEY)).toBeUndefined();
  });

  it("F5 yenilemesinde aktif cooldown sürüyorsa Adım 2 formunu açık tutar ve kalan saniyeyi korur", () => {
    window.sessionStorage.setItem(
      COOLDOWN_KEY,
      String(Date.now() + 25_000),
    );

    renderChangePasswordCard();

    expect(
      screen.getByLabelText(/^Mevcut Şifre\s*\*?$/i, { selector: "input" }),
    ).toBeInTheDocument();
    const resendButton = screen.getByRole("button", {
      name: /Tekrar gönder/i,
    });
    expect(resendButton).toBeDisabled();
    expect(resendButton).toHaveTextContent(/25 sn|24 sn/);
  });

  it("yeni şifre mevcut şifreyle aynıysa Zod engeller; INVALID_CURRENT_PASSWORD ve OTP_EXPIRED hatalarını ilgili alanlara işler", async () => {
    const user = userEvent.setup();
    window.sessionStorage.setItem(
      COOLDOWN_KEY,
      String(Date.now() + 30_000),
    );

    let patchCalls = 0;
    server.use(
      http.patch(`${TEST_API_BASE_URL}/api/v1/auth/change-password`, () => {
        patchCalls += 1;
        if (patchCalls === 1) {
          return HttpResponse.json(
            {
              status: 400,
              errorCode: "INVALID_CURRENT_PASSWORD",
              message: "Invalid current password",
              path: "/api/v1/auth/change-password",
              timestamp: "2026-12-10T22:00:00",
            },
            { status: 400 },
          );
        }

        return HttpResponse.json(
          {
            status: 400,
            errorCode: "OTP_EXPIRED",
            message: "OTP expired",
            path: "/api/v1/auth/change-password",
            timestamp: "2026-12-10T22:00:05",
          },
          { status: 400 },
        );
      }),
    );

    renderChangePasswordCard();

    await user.type(
      screen.getByLabelText(/^Mevcut Şifre\s*\*?$/i, { selector: "input" }),
      "SamePass123!",
    );
    await user.type(
      screen.getByLabelText(/6 Haneli Doğrulama Kodu/i),
      "123456",
    );
    await user.type(
      screen.getByLabelText(/^Yeni Şifre\s*\*?$/i, { selector: "input" }),
      "SamePass123!",
    );
    await user.type(
      screen.getByLabelText(/^Yeni Şifre Tekrarı\s*\*?$/i, {
        selector: "input",
      }),
      "SamePass123!",
    );
    await user.click(screen.getByRole("button", { name: "Şifreyi Güncelle" }));

    expect(
      await screen.findByText("Yeni şifre mevcut şifrenizden farklı olmalıdır."),
    ).toBeInTheDocument();
    expect(patchCalls).toBe(0);

    // Farklı yeni şifre ile gönder -> Backend INVALID_CURRENT_PASSWORD döner
    const newPasswordInput = screen.getByLabelText(/^Yeni Şifre\s*\*?$/i, {
      selector: "input",
    });
    const confirmNewPasswordInput = screen.getByLabelText(
      /^Yeni Şifre Tekrarı\s*\*?$/i,
      { selector: "input" },
    );
    await user.clear(newPasswordInput);
    await user.clear(confirmNewPasswordInput);
    await user.type(newPasswordInput, "NewPass123!");
    await user.type(confirmNewPasswordInput, "NewPass123!");
    await user.click(screen.getByRole("button", { name: "Şifreyi Güncelle" }));

    await waitFor(() => {
      expect(
        screen.getByLabelText(/^Mevcut Şifre\s*\*?$/i, { selector: "input" }),
      ).toHaveAttribute("aria-invalid", "true");
    });

    // İkinci deneme -> Backend OTP_EXPIRED döner
    await user.click(screen.getByRole("button", { name: "Şifreyi Güncelle" }));

    await waitFor(() => {
      expect(
        screen.getByLabelText(/6 Haneli Doğrulama Kodu/i),
      ).toHaveAttribute("aria-invalid", "true");
    });
    expect(
      screen
        .getAllByRole("alert")
        .some((item) =>
          item.textContent?.includes("Doğrulama kodunun süresi dolmuş"),
        ),
    ).toBe(true);
  });

  it("OTP isteğinde 429 döndüğünde açık Türkçe Alert gösterir", async () => {
    const user = userEvent.setup();

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/change-password/otp`, () =>
        HttpResponse.json(
          {
            status: 429,
            errorCode: "RATE_LIMIT_EXCEEDED",
            message: "Too many OTP requests",
            path: "/api/v1/auth/change-password/otp",
            timestamp: "2026-12-10T22:00:00",
          },
          { status: 429 },
        ),
      ),
    );

    renderChangePasswordCard();

    await user.click(
      screen.getByRole("button", { name: "Doğrulama Kodu Gönder" }),
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Çok fazla istek gönderdiniz.");
  });

  it("OTP isteğinde 404 veya 500 döndüğünde genel hata yerine bağlama özel e-posta/servis mesajı gösterir", async () => {
    const user = userEvent.setup();
    let attempt = 0;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/change-password/otp`, () => {
        attempt += 1;
        if (attempt === 1) {
          return HttpResponse.json(
            {
              status: 404,
              errorCode: "HTTP_404",
              message: "Not Found",
              path: "/api/v1/auth/change-password/otp",
              timestamp: "2026-12-10T22:50:00",
            },
            { status: 404 },
          );
        }

        return HttpResponse.json(
          {
            status: 500,
            errorCode: "INTERNAL_SERVER_ERROR",
            message: "MailSender bean not configured",
            path: "/api/v1/auth/change-password/otp",
            timestamp: "2026-12-10T22:50:05",
          },
          { status: 500 },
        );
      }),
    );

    renderChangePasswordCard();

    await user.click(
      screen.getByRole("button", { name: "Doğrulama Kodu Gönder" }),
    );

    const firstAlert = await screen.findByRole("alert");
    expect(firstAlert).toHaveTextContent(
      "2FA e-posta doğrulama servisi sunucuda henüz aktif değil.",
    );

    await user.click(
      screen.getByRole("button", { name: "Doğrulama Kodu Gönder" }),
    );

    const secondAlert = await screen.findByRole("alert");
    expect(secondAlert).toHaveTextContent("Doğrulama e-postası gönderilemedi.");
    expect(secondAlert).toHaveTextContent(
      "Sunucu e-posta servisi henüz yapılandırılmamış",
    );
  });
});
