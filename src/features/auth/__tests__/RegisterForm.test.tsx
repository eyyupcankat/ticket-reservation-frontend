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
import { RegisterForm } from "../components/RegisterForm";
import { AUTH_ME_QUERY_KEY } from "../hooks/useAuth";
import { useAuthStore } from "../store/authStore";

const mockReplace = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
  useSearchParams: () => mockSearchParams,
}));

function createAuthResponse(
  role: "USER" | "ORGANIZER",
  name: string,
): AuthResponseDto {
  const user: UserResponseDto = {
    id: "22222222-2222-4222-8222-222222222222",
    email: "yeni@superlig.test",
    name,
    phoneNumber: "+905551234567",
    role,
    isVerified: false,
    isSuspended: false,
    subMerchantType: null,
    identityMasked: null,
    ibanMasked: null,
    isPayoutFrozen: false,
    createdAt: "2026-12-10T20:30:00",
    updatedAt: "2026-12-10T20:30:00",
  };

  return {
    accessToken: "reg-access-jwt",
    refreshToken: "reg-refresh-jwt",
    tokenType: "Bearer",
    expiresIn: 900_000,
    user,
  };
}

function renderRegisterForm() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <RegisterForm />
        </ToastProvider>
      </QueryClientProvider>,
    ),
  };
}

describe("RegisterForm (MSW & RTL Entegrasyon Testleri)", () => {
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

  it("yalnızca USER ve ORGANIZER rolü sunar; ADMIN seçeneği asla görünmez", () => {
    renderRegisterForm();

    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(2);
    expect(
      screen.getByRole("radio", { name: /Taraftar/i }),
    ).toBeChecked();
    expect(
      screen.getByRole("radio", { name: /Kulüp Organizatörü/i }),
    ).not.toBeChecked();
    expect(screen.queryByRole("radio", { name: /ADMIN/i })).not.toBeInTheDocument();
  });

  it("Kulüp Organizatörü (ORGANIZER) seçimi ve normalize telefonla kaydı tamamlayıp cache'i günceller", async () => {
    const user = userEvent.setup();
    let capturedBody: unknown = null;

    server.use(
      http.post(
        `${TEST_API_BASE_URL}/api/v1/auth/register`,
        async ({ request }) => {
          capturedBody = await request.json();
          return HttpResponse.json(
            wrapControllerResponse(
              createAuthResponse("ORGANIZER", "Galatasaray Etkinlik"),
              201,
            ),
            { status: 201 },
          );
        },
      ),
    );

    const { queryClient } = renderRegisterForm();

    await user.click(
      screen.getByRole("radio", { name: /Kulüp Organizatörü/i }),
    );
    await user.type(screen.getByLabelText(/Ad Soyad/i), "Galatasaray Etkinlik");
    await user.type(screen.getByLabelText(/E-posta/i), "yeni@superlig.test");
    await user.type(
      screen.getByLabelText(/Telefon Numarası/i),
      "+90 (555) 123-45-67",
    );
    await user.type(
      screen.getByLabelText(/^Şifre\s*\*?$/i, { selector: "input" }),
      "Password123",
    );
    await user.type(
      screen.getByLabelText(/^Şifre Tekrarı\s*\*?$/i, { selector: "input" }),
      "Password123",
    );
    await user.click(screen.getByRole("button", { name: "Hesap Oluştur" }));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/");
    });

    expect(capturedBody).toEqual({
      name: "Galatasaray Etkinlik",
      email: "yeni@superlig.test",
      phoneNumber: "+905551234567",
      password: "Password123",
      role: "ORGANIZER",
    });
    expect(defaultTokenStorage.getAccessToken()).toBe("reg-access-jwt");
    expect(
      queryClient.getQueryData<UserResponseDto>(AUTH_ME_QUERY_KEY)?.role,
    ).toBe("ORGANIZER");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Hoş geldiniz, Galatasaray Etkinlik.",
    );
  });

  it("409 Conflict e-posta çakışmasında e-posta alanını ve uyarı bandını işaretler", async () => {
    const user = userEvent.setup();

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/register`, () =>
        HttpResponse.json(
          {
            status: 409,
            errorCode: "EMAIL_ALREADY_EXISTS",
            message: "Email already exists",
            path: "/api/v1/auth/register",
            timestamp: "2026-12-10T20:30:00",
          },
          { status: 409 },
        ),
      ),
    );

    renderRegisterForm();

    await user.type(screen.getByLabelText(/Ad Soyad/i), "Mehmet Demir");
    await user.type(screen.getByLabelText(/E-posta/i), "kayitli@superlig.test");
    await user.type(
      screen.getByLabelText(/^Şifre\s*\*?$/i, { selector: "input" }),
      "Password123",
    );
    await user.type(
      screen.getByLabelText(/^Şifre Tekrarı\s*\*?$/i, { selector: "input" }),
      "Password123",
    );
    await user.click(screen.getByRole("button", { name: "Hesap Oluştur" }));

    expect(
      await screen.findByText("Bu e-posta adresi zaten kayıtlı."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/E-posta/i)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    expect(
      screen.getByText(
        "Bu e-posta adresi ile kayıtlı bir hesap zaten bulunuyor.",
      ),
    ).toBeInTheDocument();
  });

  it("400 fieldErrors sunucu hatalarını alanlara bağlar ve Zod eşleşmeyen şifrede ağ çağrısını engeller", async () => {
    const user = userEvent.setup();
    let registerCalls = 0;

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/register`, () => {
        registerCalls += 1;
        return HttpResponse.json(
          {
            status: 400,
            errorCode: "VALIDATION_ERROR",
            message: {
              name: "Sunucu: Ad soyad geçersiz karakter içeriyor.",
            },
            path: "/api/v1/auth/register",
            timestamp: "2026-12-10T20:30:00",
          },
          { status: 400 },
        );
      }),
    );

    renderRegisterForm();

    await user.type(screen.getByLabelText(/Ad Soyad/i), "Ayşe Kaya");
    await user.type(screen.getByLabelText(/E-posta/i), "ayse@superlig.test");
    await user.type(
      screen.getByLabelText(/^Şifre\s*\*?$/i, { selector: "input" }),
      "Password123",
    );
    await user.type(
      screen.getByLabelText(/^Şifre Tekrarı\s*\*?$/i, { selector: "input" }),
      "Farkli123",
    );
    await user.click(screen.getByRole("button", { name: "Hesap Oluştur" }));

    expect(await screen.findByText("Şifreler eşleşmiyor.")).toBeInTheDocument();
    expect(registerCalls).toBe(0);

    const confirmPasswordInput = screen.getByLabelText(
      /^Şifre Tekrarı\s*\*?$/i,
      { selector: "input" },
    );
    await user.clear(confirmPasswordInput);
    await user.type(confirmPasswordInput, "Password123");
    await user.click(screen.getByRole("button", { name: "Hesap Oluştur" }));

    expect(
      await screen.findByText("Sunucu: Ad soyad geçersiz karakter içeriyor."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Ad Soyad/i)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("başarılı kayıt sonrası Ad Soyad, E-posta, Şifre ve Şifre Tekrarı alanlarını temizler", async () => {
    const user = userEvent.setup();

    server.use(
      http.post(`${TEST_API_BASE_URL}/api/v1/auth/register`, () =>
        HttpResponse.json(
          wrapControllerResponse(
            createAuthResponse("USER", "Ali Taraftar"),
            201,
          ),
          { status: 201 },
        ),
      ),
    );

    renderRegisterForm();

    const nameInput = screen.getByLabelText(/Ad Soyad/i);
    const emailInput = screen.getByLabelText(/E-posta/i);
    const passwordInput = screen.getByLabelText(/^Şifre\s*\*?$/i, {
      selector: "input",
    });
    const confirmPasswordInput = screen.getByLabelText(
      /^Şifre Tekrarı\s*\*?$/i,
      { selector: "input" },
    );

    await user.type(nameInput, "Ali Taraftar");
    await user.type(emailInput, "yeni@superlig.test");
    await user.type(passwordInput, "Password123");
    await user.type(confirmPasswordInput, "Password123");
    await user.click(screen.getByRole("button", { name: "Hesap Oluştur" }));

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith("/");
    });

    expect(nameInput).toHaveValue("");
    expect(emailInput).toHaveValue("");
    expect(passwordInput).toHaveValue("");
    expect(confirmPasswordInput).toHaveValue("");
  });
});
