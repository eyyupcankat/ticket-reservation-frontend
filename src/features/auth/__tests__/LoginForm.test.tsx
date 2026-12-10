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
import type { AuthResponseDto, UserResponseDto } from "@/shared/types";
import { LoginForm } from "../components/LoginForm";
import { AUTH_ME_QUERY_KEY } from "../hooks/useAuth";
import { useAuthStore } from "../store/authStore";

const mockReplace = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
  useSearchParams: () => mockSearchParams,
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

const SAMPLE_AUTH_RESPONSE: AuthResponseDto = {
  accessToken: "fresh-access-jwt",
  refreshToken: "fresh-refresh-jwt",
  tokenType: "Bearer",
  expiresIn: 900_000,
  user: SAMPLE_USER,
};

function renderLoginForm(queryClient?: QueryClient) {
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
          <LoginForm />
        </ToastProvider>
      </QueryClientProvider>,
    ),
  };
}

describe("LoginForm (MSW & RTL Entegrasyon Testleri)", () => {
  beforeEach(() => {
    mockReplace.mockReset();
    mockSearchParams = new URLSearchParams();
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
    useAuthStore.getState().hydrateFromStorage();
  });

  afterEach(() => {
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });

  it("başarılı girişte tokenları kaydeder, ['auth','me'] cache'ini doldurur ve güvenli next yoluna yönlendirir", async () => {
    const user = userEvent.setup();
    mockSearchParams = new URLSearchParams("next=%2Ftickets");
    let capturedBody: unknown = null;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/login`, async ({ request }) => {
        capturedBody = await request.json();
        return HttpResponse.json(wrapControllerResponse(SAMPLE_AUTH_RESPONSE), {
          status: 200,
        });
      }),
    );

    const { queryClient } = renderLoginForm();

    await user.type(
      screen.getByLabelText(/E-posta/i),
      "  taraftar@superlig.test  ",
    );
    await user.type(screen.getByLabelText(/^Şifre\s*\*?$/i), "Password123!");
    await user.click(screen.getByRole("button", { name: "Giriş Yap" }));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/tickets");
    });

    expect(capturedBody).toEqual({
      email: "taraftar@superlig.test",
      password: "Password123!",
    });
    expect(defaultTokenStorage.getAccessToken()).toBe("fresh-access-jwt");
    expect(defaultTokenStorage.getRefreshToken()).toBe("fresh-refresh-jwt");
    expect(queryClient.getQueryData<UserResponseDto>(AUTH_ME_QUERY_KEY)).toEqual(
      SAMPLE_USER,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Hoş geldiniz, Ahmet Taraftar.",
    );
  });

  it("Open Redirect saldırısını engeller: harici next parametresinde '/' yoluna düşer", async () => {
    const user = userEvent.setup();
    mockSearchParams = new URLSearchParams("next=https://evil.example/phish");

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/login`, () =>
        HttpResponse.json(wrapControllerResponse(SAMPLE_AUTH_RESPONSE), {
          status: 200,
        }),
      ),
    );

    renderLoginForm();

    await user.type(screen.getByLabelText(/E-posta/i), "taraftar@superlig.test");
    await user.type(screen.getByLabelText(/^Şifre\s*\*?$/i), "Password123!");
    await user.click(screen.getByRole("button", { name: "Giriş Yap" }));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/");
    });
  });

  it("reason=session-expired parametresiyle gelindiğinde uyarı bandı gösterir ve şifre görünürlüğünü değiştirir", async () => {
    const user = userEvent.setup();
    mockSearchParams = new URLSearchParams("reason=session-expired");

    renderLoginForm();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Oturumunuzun Süresi Doldu",
    );

    const passwordInput = screen.getByLabelText(/^Şifre\s*\*?$/i);
    expect(passwordInput).toHaveAttribute("type", "password");

    await user.click(screen.getByRole("button", { name: "Şifreyi göster" }));
    expect(passwordInput).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: "Şifreyi gizle" }));
    expect(passwordInput).toHaveAttribute("type", "password");
  });

  it("401 hatalı kimlik bilgisinde ve 429 rate-limit yanıtında açık Türkçe Alert gösterir", async () => {
    const user = userEvent.setup();

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/login`, () =>
        HttpResponse.json(
          {
            status: 401,
            errorCode: "INVALID_CREDENTIALS",
            message: "Bad credentials",
            path: "/api/v1/auth/login",
            timestamp: "2026-12-10T20:30:00",
          },
          { status: 401 },
        ),
      ),
    );

    renderLoginForm();

    await user.type(screen.getByLabelText(/E-posta/i), "taraftar@superlig.test");
    await user.type(screen.getByLabelText(/^Şifre\s*\*?$/i), "WrongPass1");
    await user.click(screen.getByRole("button", { name: "Giriş Yap" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "E-posta veya şifre hatalı.",
    );

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/login`, () =>
        HttpResponse.json(
          {
            status: 429,
            errorCode: "RATE_LIMIT_EXCEEDED",
            message: "Too many login attempts",
            path: "/api/v1/auth/login",
            timestamp: "2026-12-10T20:30:05",
          },
          { status: 429 },
        ),
      ),
    );

    await user.click(screen.getByRole("button", { name: "Giriş Yap" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Çok fazla istek gönderdiniz.",
    );
  });

  it("istemci Zod doğrulama hatasında ağ çağrısı yapmaz ve 400 fieldErrors'ı inputa işler", async () => {
    const user = userEvent.setup();
    let loginCalls = 0;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/login`, () => {
        loginCalls += 1;
        return HttpResponse.json(
          {
            status: 400,
            errorCode: "VALIDATION_ERROR",
            message: {
              email: "Sunucu: E-posta doğrulaması geçersiz.",
            },
            path: "/api/v1/auth/login",
            timestamp: "2026-12-10T20:30:00",
          },
          { status: 400 },
        );
      }),
    );

    renderLoginForm();

    // Geçersiz form -> Zod engeller, ağa gitmez
    await user.type(screen.getByLabelText(/E-posta/i), "gecersiz");
    await user.click(screen.getByRole("button", { name: "Giriş Yap" }));

    expect(
      await screen.findByText("Geçerli bir e-posta adresi girin."),
    ).toBeInTheDocument();
    expect(loginCalls).toBe(0);

    // Geçerli format -> Backend 400 fieldErrors alanın altına işlenir
    await user.clear(screen.getByLabelText(/E-posta/i));
    await user.type(screen.getByLabelText(/E-posta/i), "taraftar@superlig.test");
    await user.type(screen.getByLabelText(/^Şifre\s*\*?$/i), "Password123!");
    await user.click(screen.getByRole("button", { name: "Giriş Yap" }));

    expect(
      await screen.findByText("Sunucu: E-posta doğrulaması geçersiz."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/E-posta/i)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("zaten oturumu açık kullanıcıyı güvenli next adresine yönlendirir", async () => {
    mockSearchParams = new URLSearchParams("next=%2Fprofile");

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, () =>
        HttpResponse.json(wrapControllerResponse(SAMPLE_USER), { status: 200 }),
      ),
    );

    useAuthStore.getState().markAuthenticated({
      accessToken: "existing-access",
      refreshToken: "existing-refresh",
    });

    renderLoginForm();

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/profile");
    });
  });

  it("başarılı giriş sonrası hassas alanları (e-posta, şifre ve şifre görünürlüğü) temizler", async () => {
    const user = userEvent.setup();

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/login`, () =>
        HttpResponse.json(wrapControllerResponse(SAMPLE_AUTH_RESPONSE), {
          status: 200,
        }),
      ),
    );

    renderLoginForm();

    const emailInput = screen.getByLabelText(/E-posta/i);
    const passwordInput = screen.getByLabelText(/^Şifre\s*\*?$/i);

    await user.type(emailInput, "taraftar@superlig.test");
    await user.type(passwordInput, "Password123!");
    await user.click(screen.getByRole("button", { name: "Şifreyi göster" }));
    expect(passwordInput).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: "Giriş Yap" }));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/");
    });

    expect(emailInput).toHaveValue("");
    expect(passwordInput).toHaveValue("");
    expect(passwordInput).toHaveAttribute("type", "password");
  });

  it("reason=password-changed ve reason=password-reset parametrelerinde kalıcı başarı Alert'ı gösterir", () => {
    mockSearchParams = new URLSearchParams("reason=password-changed");
    const firstRender = renderLoginForm();

    expect(screen.getByRole("status")).toHaveTextContent("Şifreniz Güncellendi");
    expect(screen.getByRole("status")).toHaveTextContent(
      "tüm cihazlardaki oturumlarınız sonlandırıldı",
    );

    firstRender.unmount();

    mockSearchParams = new URLSearchParams("reason=password-reset");
    renderLoginForm();

    expect(screen.getByRole("status")).toHaveTextContent("Şifreniz Sıfırlandı");
    expect(screen.getByRole("status")).toHaveTextContent(
      "tüm cihazlardaki oturumlarınız sonlandırıldı",
    );
  });
});
