import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAuthStore } from "@/features/auth";
import { defaultTokenStorage } from "@/shared/api";
import { ToastProvider } from "@/shared/components/ui";
import {
  DEFAULT_MOCK_EVENT,
  DEFAULT_MOCK_VENUE,
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import type { EventResponseDto } from "@/shared/types";
import { MatchDetailView } from "../components/MatchDetailView";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    replace: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

const VALID_EVENT_ID = DEFAULT_MOCK_EVENT.id;

function createEventFixture(
  overrides: Partial<EventResponseDto> = {},
): EventResponseDto {
  return {
    ...DEFAULT_MOCK_EVENT,
    eventDetails: {
      ageRestriction: 7,
      doorsOpenTime: "17:00",
      guidelines: [
        "Passolig veya QR bilet zorunludur.",
        "Stadyuma yanıcı ve kesici madde alınmaz.",
      ],
      extraAttributes: {
        sport: "FOOTBALL",
        league: "Trendyol Süper Lig",
        season: "2026-2027",
        matchWeek: 24,
        homeTeam: "Galatasaray",
        awayTeam: "Fenerbahçe",
        homeTeamCode: "GS",
        awayTeamCode: "FB",
        minPriceTry: 1450,
        isDerby: true,
      },
    },
    ...overrides,
  };
}

function renderMatchDetail(eventId: string) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <MatchDetailView eventId={eventId} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe("MatchDetailView (/matches/[id] Maç Detay & Stadyum Bilgisi)", () => {
  beforeEach(() => {
    mockPush.mockReset();
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
    useAuthStore.getState().hydrateFromStorage();
  });

  afterEach(() => {
    defaultTokenStorage.clearTokens();
    useAuthStore.getState().resetForTests();
  });
  it("PUBLISHED maçta stadyum detayı, kapı açılışı, kurallar, canlı koltuk sayacı ve aktif /seats CTA'sını gösterir", async () => {
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events/${VALID_EVENT_ID}`, () => {
        return HttpResponse.json(
          wrapControllerResponse(createEventFixture()),
          { status: 200 },
        );
      }),
      http.get(
        `${TEST_API_BASE_URL}/api/v1/venues/${DEFAULT_MOCK_VENUE.id}`,
        () => {
          return HttpResponse.json(wrapControllerResponse(DEFAULT_MOCK_VENUE), {
            status: 200,
          });
        },
      ),
      http.get(`${TEST_API_BASE_URL}/api/v1/seats/available-count`, () => {
        return HttpResponse.json(wrapControllerResponse(1840), { status: 200 });
      }),
    );

    renderMatchDetail(VALID_EVENT_ID);

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: /Galatasaray.*Fenerbahçe/,
      }),
    ).toBeInTheDocument();

    expect(screen.getByText("Resmi Onaylı")).toBeInTheDocument();
    expect(screen.getByText("Derbi")).toBeInTheDocument();
    expect(
      screen.getByText("Trendyol Süper Lig · 2026-2027 · 24. Hafta"),
    ).toBeInTheDocument();

    expect(
      screen.getByText("Huzur Mah. Metin Oktay Cad., Sarıyer/İstanbul"),
    ).toBeInTheDocument();
    expect(screen.getByText("52.600")).toBeInTheDocument();
    expect(screen.getByText("17:00")).toBeInTheDocument();
    expect(screen.getByText("21:00")).toBeInTheDocument();

    // Giriş kuralları & yaş sınırı
    expect(screen.getByText("7 yaş ve üzeri")).toBeInTheDocument();
    expect(
      screen.getByText("Passolig veya QR bilet zorunludur."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Stadyuma yanıcı ve kesici madde alınmaz."),
    ).toBeInTheDocument();

    // Canlı müsait koltuk sayacı & doluluk progressbar
    expect(await screen.findByText("1.840")).toBeInTheDocument();
    expect(
      screen.getByRole("progressbar", { name: "Tribün doluluk oranı" }),
    ).toHaveAttribute("aria-valuenow", "97");
    expect(screen.getByText("₺1.450")).toBeInTheDocument();

    const ctaLink = screen.getByRole("link", {
      name: "Tribünden Koltuk Seç",
    });
    expect(ctaLink).toHaveAttribute("href", `/matches/${VALID_EVENT_ID}/seats`);
  });

  it("PUBLISHED maçta kalan koltuk 0 ise 'Biletler Tükendi' butonu kilitlenir ve link verilmez", async () => {
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events/${VALID_EVENT_ID}`, () => {
        return HttpResponse.json(
          wrapControllerResponse(createEventFixture()),
          { status: 200 },
        );
      }),
      http.get(`${TEST_API_BASE_URL}/api/v1/seats/available-count`, () => {
        return HttpResponse.json(wrapControllerResponse(0), { status: 200 });
      }),
    );

    renderMatchDetail(VALID_EVENT_ID);

    const soldOutButton = await screen.findByRole("button", {
      name: "Biletler Tükendi",
    });
    expect(soldOutButton).toBeDisabled();
    expect(
      screen.queryByRole("link", { name: "Tribünden Koltuk Seç" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Tükendi")).toBeInTheDocument();
  });

  it.each([
    {
      status: "SUSPENDED" as const,
      bannerTitle: "Karşılaşma güvenlik incelemesi nedeniyle askıya alındı",
    },
    {
      status: "CANCELLED" as const,
      bannerTitle: "Karşılaşma iptal edildi",
    },
    {
      status: "COMPLETED" as const,
      bannerTitle: "Karşılaşma tamamlandı",
    },
    {
      status: "DRAFT" as const,
      bannerTitle: "Karşılaşma henüz satışa açılmadı",
    },
  ])(
    "$status durumundaki maçta üst uyarı bandı gösterir, koltuk seçimini kilitler ve available-count isteği atmaz",
    async ({ status, bannerTitle }) => {
      let availableCountCalled = false;

      server.use(
        http.get(`${TEST_API_BASE_URL}/api/v1/events/${VALID_EVENT_ID}`, () => {
          return HttpResponse.json(
            wrapControllerResponse(createEventFixture({ status })),
            { status: 200 },
          );
        }),
        http.get(`${TEST_API_BASE_URL}/api/v1/seats/available-count`, () => {
          availableCountCalled = true;
          return HttpResponse.json(wrapControllerResponse(500), { status: 200 });
        }),
      );

      renderMatchDetail(VALID_EVENT_ID);

      expect(await screen.findByText(bannerTitle)).toBeInTheDocument();
      const lockedButton = screen.getByRole("button", {
        name: "Koltuk Seçimi Kapalı",
      });
      expect(lockedButton).toBeDisabled();
      expect(
        screen.queryByRole("link", { name: "Tribünden Koltuk Seç" }),
      ).not.toBeInTheDocument();
      expect(availableCountCalled).toBe(false);

      if (status === "SUSPENDED") {
        expect(
          screen.queryByRole("button", { name: "Bildirimi kapat" }),
        ).not.toBeInTheDocument();
      }

      if (status === "DRAFT") {
        expect(
          screen.queryByRole("button", { name: "Etkinliği Bildir" }),
        ).not.toBeInTheDocument();
      } else {
        expect(
          screen.getByRole("button", { name: "Etkinliği Bildir" }),
        ).toBeEnabled();
      }
    },
  );

  it("geçersiz UUID paramında backend isteği atmadan doğrudan 'Maç Bulunamadı' ekranını gösterir", async () => {
    let eventApiCalled = false;

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events/:id`, () => {
        eventApiCalled = true;
        return HttpResponse.json(wrapControllerResponse(createEventFixture()), {
          status: 200,
        });
      }),
    );

    renderMatchDetail("gecersiz-id");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Maç Bulunamadı" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Tüm Maçlara Dön" }),
    ).toHaveAttribute("href", "/matches");
    expect(eventApiCalled).toBe(false);
  });

  it("backend 404 Not Found döndüğünde 'Maç Bulunamadı' ekranını gösterir", async () => {
    const missingId = "99999999-9999-4999-8999-999999999999";

    renderMatchDetail(missingId);

    expect(
      await screen.findByRole("heading", { level: 1, name: "Maç Bulunamadı" }),
    ).toBeInTheDocument();
  });

  it("stadyum veya koltuk sayacı 503 döndüğünde maç detayını çökertmeden graceful degradation ve Yenile aksiyonu sunar", async () => {
    const user = userEvent.setup();
    let seatFail = true;

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events/${VALID_EVENT_ID}`, () => {
        return HttpResponse.json(
          wrapControllerResponse(
            createEventFixture({
              eventDetails: {
                extraAttributes: {
                  sport: "FOOTBALL",
                  league: "Trendyol Süper Lig",
                  matchWeek: 24,
                  homeTeam: "Galatasaray",
                  awayTeam: "Fenerbahçe",
                },
              },
            }),
          ),
          { status: 200 },
        );
      }),
      http.get(
        `${TEST_API_BASE_URL}/api/v1/venues/${DEFAULT_MOCK_VENUE.id}`,
        () => {
          return HttpResponse.json(
            {
              status: 503,
              errorCode: "SERVICE_UNAVAILABLE",
              message: "Stadyum servisi geçici olarak kapalı.",
              path: `/api/v1/venues/${DEFAULT_MOCK_VENUE.id}`,
              timestamp: "2026-12-10T16:00:00",
            },
            { status: 503 },
          );
        },
      ),
      http.get(`${TEST_API_BASE_URL}/api/v1/seats/available-count`, () => {
        if (seatFail) {
          return HttpResponse.json(
            {
              status: 503,
              errorCode: "SERVICE_UNAVAILABLE",
              message: "Koltuk sayacı geçici olarak kullanılamıyor.",
              path: "/api/v1/seats/available-count",
              timestamp: "2026-12-10T16:00:00",
            },
            { status: 503 },
          );
        }
        return HttpResponse.json(wrapControllerResponse(640), { status: 200 });
      }),
    );

    renderMatchDetail(VALID_EVENT_ID);

    expect(
      await screen.findByRole("heading", {
        level: 1,
        name: /Galatasaray.*Fenerbahçe/,
      }),
    ).toBeInTheDocument();

    // Kurallar & yaş sınırı fallback metinleri
    expect(screen.getByText("Tüm yaş gruplarına açık")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Bu karşılaşma için özel giriş kuralı belirtilmedi; standart stadyum ve bilet kontrol kuralları geçerlidir.",
      ),
    ).toBeInTheDocument();

    // Venue 503 aldığında event üzerindeki adres & katalog kapasitesi korunur
    expect(
      await screen.findByText(
        /Ayrıntılı stadyum kaydı şu anda güncellenemedi/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Huzur Mah. Metin Oktay Cad., Sarıyer/İstanbul"),
    ).toBeInTheDocument();

    // Koltuk sayacı 503 uyarısı + Yenile ile toparlanma
    expect(
      await screen.findByText("Anlık müsait koltuk bilgisi alınamadı"),
    ).toBeInTheDocument();

    seatFail = false;
    await user.click(screen.getByRole("button", { name: /Yenile/ }));

    expect(await screen.findByText("640")).toBeInTheDocument();
  });

  it("ana maç sorgusu 503 verdiğinde 'Tekrar Dene' butonuyla toparlanır", async () => {
    const user = userEvent.setup();
    let shouldFail = true;

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events/${VALID_EVENT_ID}`, () => {
        if (shouldFail) {
          return HttpResponse.json(
            {
              status: 503,
              errorCode: "SERVICE_UNAVAILABLE",
              message: "Servis geçici olarak kapalı.",
              path: `/api/v1/events/${VALID_EVENT_ID}`,
              timestamp: "2026-12-10T16:00:00",
            },
            { status: 503 },
          );
        }

        return HttpResponse.json(
          wrapControllerResponse(createEventFixture()),
          { status: 200 },
        );
      }),
    );

    renderMatchDetail(VALID_EVENT_ID);

    expect(
      await screen.findByText("Maç detayları yüklenemedi"),
    ).toBeInTheDocument();

    shouldFail = false;
    await user.click(screen.getByRole("button", { name: /Tekrar Dene/ }));

    await waitFor(() => {
      expect(
        screen.getByRole("heading", {
          level: 1,
          name: /Galatasaray.*Fenerbahçe/,
        }),
      ).toBeInTheDocument();
    });
  });
});
