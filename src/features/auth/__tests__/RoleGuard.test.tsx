import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defaultTokenStorage } from "@/shared/api";
import {
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import type { Role, UserResponseDto } from "@/shared/types";
import { RoleGuard } from "../components/RoleGuard";
import { useAuthStore } from "../store/authStore";

const mockReplace = vi.fn();
let mockPathname = "/organizer/matches";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => mockPathname,
}));

function createTestUser(role: Role): UserResponseDto {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    email: `${role.toLowerCase()}@superlig.test`,
    name: `${role} Test`,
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

function renderWithQuery(ui: ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
  );
}

describe("RoleGuard (UX Rol Koruyucu)", () => {
  beforeEach(() => {
    mockPathname = "/organizer/matches";
    mockReplace.mockReset();
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });

  afterEach(() => {
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });

  it("hydrating durumunda Spinner gösterir ve korumalı içeriği gizler", () => {
    renderWithQuery(
      <RoleGuard allowedRoles={["ORGANIZER", "ADMIN"]}>
        <p>Gizli Organizatör Paneli</p>
      </RoleGuard>,
    );

    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(
      screen.getByText("Oturum bilgileri doğrulanıyor...", { selector: "p" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Gizli Organizatör Paneli"),
    ).not.toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("anonim kullanıcıyı Open Redirect korumalı ?next=... ile /login adresine yönlendirir", async () => {
    useAuthStore.getState().hydrateFromStorage();

    renderWithQuery(
      <RoleGuard allowedRoles={["ORGANIZER"]}>
        <p>Gizli Organizatör Paneli</p>
      </RoleGuard>,
    );

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith(
        "/login?next=%2Forganizer%2Fmatches",
      );
    });
    expect(
      screen.queryByText("Gizli Organizatör Paneli"),
    ).not.toBeInTheDocument();
  });

  it("yetkisiz rolde açık Türkçe 403 erişim reddi kartı gösterir ve içeriği gizler", async () => {
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, () =>
        HttpResponse.json(wrapControllerResponse(createTestUser("USER")), {
          status: 200,
        }),
      ),
    );

    useAuthStore.getState().markAuthenticated({
      accessToken: "user-access",
      refreshToken: "user-refresh",
    });

    renderWithQuery(
      <RoleGuard allowedRoles={["ORGANIZER", "ADMIN"]}>
        <p>Gizli Organizatör Paneli</p>
      </RoleGuard>,
    );

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Erişim Yetkiniz Bulunmuyor");
    expect(screen.getByRole("link", { name: "Ana Sayfaya Dön" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("link", { name: "Maçları İncele" })).toHaveAttribute(
      "href",
      "/matches",
    );
    expect(
      screen.queryByText("Gizli Organizatör Paneli"),
    ).not.toBeInTheDocument();
  });

  it("izin verilen rolde korumalı içeriği render eder", async () => {
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, () =>
        HttpResponse.json(wrapControllerResponse(createTestUser("ORGANIZER")), {
          status: 200,
        }),
      ),
    );

    useAuthStore.getState().markAuthenticated({
      accessToken: "organizer-access",
      refreshToken: "organizer-refresh",
    });

    renderWithQuery(
      <RoleGuard allowedRoles={["ORGANIZER", "ADMIN"]}>
        <p>Gizli Organizatör Paneli</p>
      </RoleGuard>,
    );

    expect(
      await screen.findByText("Gizli Organizatör Paneli"),
    ).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("allowedRoles verilmediğinde oturum açmış her rolün içeriğe erişmesine izin verir", async () => {
    mockPathname = "/profile";

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/auth/me`, () =>
        HttpResponse.json(wrapControllerResponse(createTestUser("USER")), {
          status: 200,
        }),
      ),
    );

    useAuthStore.getState().markAuthenticated({
      accessToken: "user-access",
      refreshToken: "user-refresh",
    });

    renderWithQuery(
      <RoleGuard>
        <p>Kullanıcı Profil İçeriği</p>
      </RoleGuard>,
    );

    expect(
      await screen.findByText("Kullanıcı Profil İçeriği"),
    ).toBeInTheDocument();
  });

  it("kasıtlı çıkış sırasında (suppressAuthRedirect=true) ?next=... yarış yönlendirmesini tetiklemez", async () => {
    mockPathname = "/profile";
    useAuthStore.getState().clearSession({ suppressRedirect: true });

    renderWithQuery(
      <RoleGuard>
        <p>Kullanıcı Profil İçeriği</p>
      </RoleGuard>,
    );

    await waitFor(() => {
      expect(
        screen.getByText("Giriş sayfasına yönlendiriliyorsunuz...", {
          selector: "p",
        }),
      ).toBeInTheDocument();
    });

    expect(mockReplace).not.toHaveBeenCalled();
  });
});
