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
import type { UserResponseDto } from "@/shared/types";
import { ProfileView } from "../components/ProfileView";
import { AUTH_ME_QUERY_KEY } from "../hooks/useAuth";
import { useAuthStore } from "../store/authStore";

const mockReplace = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
}));

function createUserFixture(
  overrides: Partial<UserResponseDto> = {},
): UserResponseDto {
  return {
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
    ...overrides,
  };
}

function renderProfileView(userFixture: UserResponseDto | null) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  if (userFixture) {
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, () =>
        HttpResponse.json(wrapControllerResponse(userFixture), { status: 200 }),
      ),
    );
    useAuthStore.getState().markAuthenticated({
      accessToken: "session-access-jwt",
      refreshToken: "session-refresh-jwt",
    });
    queryClient.setQueryData(AUTH_ME_QUERY_KEY, userFixture);
  } else {
    useAuthStore.getState().hydrateFromStorage();
  }

  return {
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <ProfileView />
        </ToastProvider>
      </QueryClientProvider>,
    ),
  };
}

describe("ProfileView & Profil Yönetimi (PUT /api/v1/users/{id} RTL & MSW Testleri)", () => {
  beforeEach(() => {
    mockReplace.mockReset();
    window.sessionStorage.clear();
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });

  afterEach(() => {
    window.sessionStorage.clear();
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });

  it("isim ve formatlı telefon güncellemesinde PUT /api/v1/users/{id} gönderir, cache'i günceller ve Toast gösterir", async () => {
    const user = userEvent.setup();
    const initialUser = createUserFixture();
    let capturedBody: unknown = null;

    server.use(
      http.put(
        `${TEST_API_BASE_URL}/api/v1/users/${initialUser.id}`,
        async ({ request }) => {
          capturedBody = await request.json();
          const updated: UserResponseDto = {
            ...initialUser,
            name: "Mehmet Yıldız",
            phoneNumber: "+905321112233",
            updatedAt: "2026-12-10T23:10:00",
          };
          return HttpResponse.json(wrapControllerResponse(updated), {
            status: 200,
          });
        },
      ),
    );

    const { queryClient } = renderProfileView(initialUser);

    const nameInput = screen.getByLabelText(/^Ad Soyad/i, {
      selector: "input",
    });
    const phoneInput = screen.getByLabelText(/^Telefon Numarası/i, {
      selector: "input",
    });
    const emailInput = screen.getByLabelText(/^E-posta Adresi/i, {
      selector: "input",
    });
    const saveButton = screen.getByRole("button", {
      name: "Değişiklikleri Kaydet",
    });
    const resetButton = screen.getByRole("button", {
      name: "Değişiklikleri Geri Al",
    });

    expect(emailInput).toBeDisabled();
    expect(emailInput).toHaveValue(initialUser.email);
    expect(saveButton).toBeDisabled();
    expect(resetButton).toBeDisabled();

    await user.clear(nameInput);
    await user.type(nameInput, "Mehmet Yıldız");
    await user.clear(phoneInput);
    await user.type(phoneInput, "+90 (532) 111-22-33");

    expect(saveButton).toBeEnabled();
    expect(resetButton).toBeEnabled();

    await user.click(saveButton);

    await waitFor(() => {
      expect(screen.getByText("Profil Güncellendi")).toBeInTheDocument();
    });

    expect(capturedBody).toEqual({
      name: "Mehmet Yıldız",
      phoneNumber: "+905321112233",
    });

    const cachedUser = queryClient.getQueryData<UserResponseDto>(
      AUTH_ME_QUERY_KEY,
    );
    expect(cachedUser?.name).toBe("Mehmet Yıldız");
    expect(cachedUser?.phoneNumber).toBe("+905321112233");

    await waitFor(() => {
      expect(saveButton).toBeDisabled();
    });
  });

  it("telefon numarasını silip kaydedince phoneNumber: null gönderir; Değişiklikleri Geri Al ağ isteği atmadan formu sıfırlar", async () => {
    const user = userEvent.setup();
    const initialUser = createUserFixture();
    let putCalls = 0;
    let capturedBody: unknown = null;

    server.use(
      http.put(
        `${TEST_API_BASE_URL}/api/v1/users/${initialUser.id}`,
        async ({ request }) => {
          putCalls += 1;
          capturedBody = await request.json();
          return HttpResponse.json(
            wrapControllerResponse({
              ...initialUser,
              phoneNumber: null,
              updatedAt: "2026-12-10T23:12:00",
            }),
            { status: 200 },
          );
        },
      ),
    );

    renderProfileView(initialUser);

    const nameInput = screen.getByLabelText(/^Ad Soyad/i, {
      selector: "input",
    });
    const phoneInput = screen.getByLabelText(/^Telefon Numarası/i, {
      selector: "input",
    });

    await user.clear(nameInput);
    await user.type(nameInput, "Geçici İsim");
    await user.click(
      screen.getByRole("button", { name: "Değişiklikleri Geri Al" }),
    );

    expect(nameInput).toHaveValue("Ahmet Taraftar");
    expect(putCalls).toBe(0);

    await user.clear(phoneInput);
    await user.click(
      screen.getByRole("button", { name: "Değişiklikleri Kaydet" }),
    );

    await waitFor(() => {
      expect(putCalls).toBe(1);
    });

    expect(capturedBody).toEqual({
      name: "Ahmet Taraftar",
      phoneNumber: null,
    });
    expect(phoneInput).toHaveValue("");
  });

  it("istemci Zod hatasında istek atmaz; backend 400 fieldErrors ve 429 rate limit yanıtlarını açıkça gösterir", async () => {
    const user = userEvent.setup();
    const initialUser = createUserFixture();
    let putCalls = 0;

    server.use(
      http.put(`${TEST_API_BASE_URL}/api/v1/users/${initialUser.id}`, () => {
        putCalls += 1;
        if (putCalls === 1) {
          return HttpResponse.json(
            {
              status: 400,
              errorCode: "VALIDATION_ERROR",
              message: {
                phoneNumber: "Telefon numarası sunucu formatıyla uyuşmuyor.",
              },
              path: `/api/v1/users/${initialUser.id}`,
              timestamp: "2026-12-10T23:15:00",
            },
            { status: 400 },
          );
        }

        return HttpResponse.json(
          {
            status: 429,
            errorCode: "RATE_LIMIT_EXCEEDED",
            message: "Too many requests",
            path: `/api/v1/users/${initialUser.id}`,
            timestamp: "2026-12-10T23:15:10",
          },
          { status: 429 },
        );
      }),
    );

    renderProfileView(initialUser);

    const nameInput = screen.getByLabelText(/^Ad Soyad/i, {
      selector: "input",
    });
    const phoneInput = screen.getByLabelText(/^Telefon Numarası/i, {
      selector: "input",
    });

    await user.clear(nameInput);
    await user.type(nameInput, "A");
    await user.click(
      screen.getByRole("button", { name: "Değişiklikleri Kaydet" }),
    );

    expect(
      await screen.findByText("Ad soyad en az 2 karakter olmalıdır."),
    ).toBeInTheDocument();
    expect(putCalls).toBe(0);

    await user.clear(nameInput);
    await user.type(nameInput, "Ahmet Taraftar");
    await user.clear(phoneInput);
    await user.type(phoneInput, "+905559998877");
    await user.click(
      screen.getByRole("button", { name: "Değişiklikleri Kaydet" }),
    );

    await waitFor(() => {
      expect(phoneInput).toHaveAttribute("aria-invalid", "true");
    });
    expect(
      screen.getByText("Telefon numarası sunucu formatıyla uyuşmuyor."),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Değişiklikleri Kaydet" }),
    );

    await waitFor(() => {
      expect(
        screen.getByText(/Çok fazla istek gönderdiniz/i),
      ).toBeInTheDocument();
    });
  });

  it("isVerified durumuna göre Onaylı Hesap veya Onay Bekliyor rozetini gösterir", () => {
    const { unmount } = renderProfileView(
      createUserFixture({ isVerified: true }),
    );
    expect(screen.getByText("Onaylı Hesap")).toBeInTheDocument();
    unmount();

    renderProfileView(createUserFixture({ isVerified: false }));
    expect(screen.getByText("Onay Bekliyor")).toBeInTheDocument();
  });

  it("askıya alınmış hesapta (isSuspended: true) uyarı bandı + rozet gösterir, formu kilitler ancak çıkışı açık tutar", () => {
    renderProfileView(createUserFixture({ isSuspended: true }));

    expect(screen.getByText("Hesabınız Askıya Alındı")).toBeInTheDocument();
    expect(screen.getByText("Hesap Askıda")).toBeInTheDocument();
    expect(
      screen.getByLabelText(/^Ad Soyad/i, { selector: "input" }),
    ).toBeDisabled();
    expect(
      screen.getByLabelText(/^Telefon Numarası/i, { selector: "input" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Değişiklikleri Kaydet" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Bu Cihazdan Çıkış Yap" }),
    ).toBeEnabled();
  });

  it("KYC verisi ve hakediş dondurma bayrağı olan ORGANIZER hesabında maskeli KVKK özetini ve uyarıyı gösterir", () => {
    renderProfileView(
      createUserFixture({
        role: "ORGANIZER",
        subMerchantType: "PRIVATE_COMPANY",
        identityMasked: "123******89",
        ibanMasked: "TR12 **** **** **** **89 01",
        isPayoutFrozen: true,
      }),
    );

    expect(
      screen.getByText("Hakediş Ödemeleriniz Donduruldu"),
    ).toBeInTheDocument();
    expect(screen.getByText("Kulüp KYC & KVKK Özeti")).toBeInTheDocument();
    expect(screen.getByText("Şahıs Şirketi")).toBeInTheDocument();
    expect(screen.getByText("123******89")).toBeInTheDocument();
    expect(
      screen.getByText("TR12 **** **** **** **89 01"),
    ).toBeInTheDocument();
    expect(screen.getAllByText("Hakediş Donduruldu").length).toBeGreaterThan(0);
  });

  it("KYC tamamlamamış ORGANIZER hesabında KYC Bekleniyor rozeti gösterir; USER hesabında KYC kartını gizler", () => {
    const { unmount } = renderProfileView(
      createUserFixture({
        role: "ORGANIZER",
        subMerchantType: null,
        identityMasked: null,
        ibanMasked: null,
      }),
    );

    expect(screen.getByText("Kulüp KYC & KVKK Özeti")).toBeInTheDocument();
    expect(screen.getByText("KYC Bekleniyor")).toBeInTheDocument();
    unmount();

    renderProfileView(createUserFixture({ role: "USER" }));
    expect(
      screen.queryByText("Kulüp KYC & KVKK Özeti"),
    ).not.toBeInTheDocument();
  });

  it("oturum doğrulanmamışsa (user=null) fail-secure olarak hiçbir içerik render etmez", () => {
    const { container } = renderProfileView(null);
    expect(container.querySelector("section")).toBeNull();
    expect(
      screen.queryByRole("heading", { name: "Profil ve Hesap Güvenliği" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Hesap Bilgileri")).not.toBeInTheDocument();
  });
});
