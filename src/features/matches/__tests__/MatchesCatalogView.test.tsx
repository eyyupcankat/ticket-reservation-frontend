import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useMemo, useSyncExternalStore } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import type { EventResponseDto, VenueResponseDto } from "@/shared/types";
import { MatchesCatalogView } from "../components/MatchesCatalogView";

const navHarness = vi.hoisted(() => {
  let currentUrl = "/matches";
  const listeners = new Set<() => void>();

  const replaceSpy = vi.fn((nextUrl: string) => {
    currentUrl = nextUrl;
    for (const listener of listeners) {
      listener();
    }
  });

  const pushSpy = vi.fn((nextUrl: string) => {
    currentUrl = nextUrl;
    for (const listener of listeners) {
      listener();
    }
  });

  return {
    getUrl: () => currentUrl,
    setInitialUrl: (url: string) => {
      currentUrl = url;
      listeners.clear();
      replaceSpy.mockClear();
      pushSpy.mockClear();
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    replaceSpy,
    pushSpy,
  };
});

vi.mock("next/navigation", () => ({
  usePathname: () => {
    const url = useSyncExternalStore(
      navHarness.subscribe,
      navHarness.getUrl,
      navHarness.getUrl,
    );
    return url.split("?")[0] || "/matches";
  },
  useSearchParams: () => {
    const url = useSyncExternalStore(
      navHarness.subscribe,
      navHarness.getUrl,
      navHarness.getUrl,
    );
    return useMemo(() => {
      const queryIndex = url.indexOf("?");
      return new URLSearchParams(
        queryIndex >= 0 ? url.slice(queryIndex + 1) : "",
      );
    }, [url]);
  },
  useRouter: () => ({
    replace: navHarness.replaceSpy,
    push: navHarness.pushSpy,
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
    prefetch: vi.fn(),
  }),
}));

const VENUE_RAMS: VenueResponseDto = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "RAMS Park",
  city: "İstanbul",
  address: "Huzur Mah. Metin Oktay Cad., Sarıyer/İstanbul",
  capacity: 52600,
  createdAt: "2026-12-01T10:00:00",
  updatedAt: "2026-12-01T10:00:00",
};

const VENUE_PAPARA: VenueResponseDto = {
  id: "44444444-4444-4444-8444-444444444444",
  name: "Papara Park",
  city: "Trabzon",
  address: "Akyazı Spor Kompleksi, Ortahisar/Trabzon",
  capacity: 40782,
  createdAt: "2026-12-01T10:00:00",
  updatedAt: "2026-12-01T10:00:00",
};

function createEventFixture(
  overrides: Partial<EventResponseDto> = {},
): EventResponseDto {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    userId: "22222222-2222-4222-8222-222222222222",
    venueId: VENUE_RAMS.id,
    venueName: VENUE_RAMS.name,
    venueAddress: VENUE_RAMS.address,
    name: "Galatasaray - Fenerbahçe",
    date: "2027-03-14T19:00:00",
    endDate: "2027-03-14T21:00:00",
    eventDetails: {
      doorsOpenTime: "17:00",
      extraAttributes: {
        sport: "FOOTBALL",
        league: "Trendyol Süper Lig",
        season: "2026-2027",
        matchWeek: 24,
        homeTeam: "Galatasaray",
        awayTeam: "Fenerbahçe",
        homeTeamCode: "GS",
        awayTeamCode: "FB",
        minPriceTry: 1200,
      },
    },
    isVerified: true,
    status: "PUBLISHED",
    createdAt: "2026-12-01T10:00:00",
    updatedAt: "2026-12-01T10:00:00",
    ...overrides,
  };
}

function renderCatalog(initialUrl = "/matches") {
  navHarness.setInitialUrl(initialUrl);

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MatchesCatalogView />
    </QueryClientProvider>,
  );
}

describe("MatchesCatalogView (/matches Dinamik Filtreleme & URL Senkronizasyonu)", () => {
  beforeEach(() => {
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/venues`, () =>
        HttpResponse.json(
          wrapControllerResponse({
            content: [VENUE_RAMS, VENUE_PAPARA],
            pageNumber: 0,
            pageSize: 100,
            totalElements: 2,
            totalPages: 1,
            first: true,
            last: true,
          }),
          { status: 200 },
        ),
      ),
    );
  });

  it("URL parametrelerinden (F5 hidrasyonu) başlangıç filtrelerini yükler ve backend EventFilterRequestDto parametrelerini gönderir", async () => {
    const capturedQueries: URLSearchParams[] = [];

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events`, ({ request }) => {
        capturedQueries.push(new URL(request.url).searchParams);
        return HttpResponse.json(
          wrapControllerResponse({
            content: [createEventFixture()],
            pageNumber: 1,
            pageSize: 10,
            totalElements: 11,
            totalPages: 2,
            first: false,
            last: true,
          }),
          { status: 200 },
        );
      }),
    );

    renderCatalog(
      `/matches?name=Galatasaray&venueName=${encodeURIComponent(VENUE_RAMS.name)}&startDateFrom=2027-03-10&startDateTo=2027-03-20&isVerified=true&sort=date,desc&page=1`,
    );

    expect(
      screen.getByLabelText("Takım veya Maç Ara"),
    ).toHaveValue("Galatasaray");
    expect(screen.getByLabelText("Başlangıç Tarihi")).toHaveValue("2027-03-10");
    expect(screen.getByLabelText("Bitiş Tarihi")).toHaveValue("2027-03-20");
    expect(screen.getByLabelText("Yalnızca Onaylı Maçlar")).toBeChecked();
    expect(screen.getByLabelText("Sıralama")).toHaveValue("date,desc");

    await waitFor(() => {
      expect(screen.getByLabelText("Stadyum")).toHaveValue(VENUE_RAMS.name);
    });

    await waitFor(() => {
      expect(capturedQueries.length).toBeGreaterThan(0);
    });

    const query = capturedQueries[0];
    expect(query?.get("name")).toBe("Galatasaray");
    expect(query?.get("venueName")).toBe(VENUE_RAMS.name);
    expect(query?.get("startDateFrom")).toBe("2027-03-10T00:00:00");
    expect(query?.get("startDateTo")).toBe("2027-03-20T23:59:59");
    expect(query?.get("isVerified")).toBe("true");
    expect(query?.get("sort")).toBe("date,desc");
    expect(query?.get("page")).toBe("1");
    expect(query?.get("size")).toBe("10");
    expect(screen.getByText("Toplam 11 maç")).toBeInTheDocument();
  });

  it("debounced takım aramasında URL'yi günceller ve sayfayı 0'a sıfırlar", async () => {
    const user = userEvent.setup();
    const capturedQueries: URLSearchParams[] = [];

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events`, ({ request }) => {
        const params = new URL(request.url).searchParams;
        capturedQueries.push(params);
        const searchName = params.get("name");
        const content =
          searchName === "Derbi"
            ? [createEventFixture({ id: "derbi-1", name: "Galatasaray - Fenerbahçe" })]
            : [createEventFixture()];

        return HttpResponse.json(
          wrapControllerResponse({
            content,
            pageNumber: Number(params.get("page") ?? "0"),
            pageSize: 10,
            totalElements: 25,
            totalPages: 3,
            first: params.get("page") === "0",
            last: false,
          }),
          { status: 200 },
        );
      }),
    );

    renderCatalog("/matches?page=2");

    const searchInput = screen.getByLabelText("Takım veya Maç Ara");
    await user.type(searchInput, "Derbi");

    await waitFor(
      () => {
        expect(navHarness.getUrl()).toBe("/matches?name=Derbi");
      },
      { timeout: 1500 },
    );

    await waitFor(() => {
      const lastQuery = capturedQueries[capturedQueries.length - 1];
      expect(lastQuery?.get("name")).toBe("Derbi");
      expect(lastQuery?.get("page")).toBe("0");
      expect(lastQuery?.get("size")).toBe("10");
    });
  });

  it("stadyum (venueName), tarih aralığı (startDateFrom/startDateTo) ve onaylı filtresi seçimlerinde URL + API parametrelerini günceller", async () => {
    const user = userEvent.setup();
    const capturedQueries: URLSearchParams[] = [];

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events`, ({ request }) => {
        capturedQueries.push(new URL(request.url).searchParams);
        return HttpResponse.json(
          wrapControllerResponse({
            content: [
              createEventFixture({
                id: "ts-1",
                venueId: VENUE_PAPARA.id,
                venueName: VENUE_PAPARA.name,
                venueAddress: VENUE_PAPARA.address,
                name: "Trabzonspor - Beşiktaş",
                eventDetails: {
                  extraAttributes: {
                    sport: "FOOTBALL",
                    league: "Trendyol Süper Lig",
                    matchWeek: 25,
                    homeTeam: "Trabzonspor",
                    awayTeam: "Beşiktaş",
                    homeTeamCode: "TS",
                    awayTeamCode: "BJK",
                  },
                },
              }),
            ],
            pageNumber: 0,
            pageSize: 10,
            totalElements: 1,
            totalPages: 1,
            first: true,
            last: true,
          }),
          { status: 200 },
        );
      }),
    );

    renderCatalog("/matches");

    await waitFor(() => {
      expect(
        screen.getByRole("option", { name: "Papara Park (Trabzon)" }),
      ).toBeInTheDocument();
    });

    await user.selectOptions(screen.getByLabelText("Stadyum"), VENUE_PAPARA.name);
    fireEvent.change(screen.getByLabelText("Başlangıç Tarihi"), {
      target: { value: "2027-03-10" },
    });
    fireEvent.change(screen.getByLabelText("Bitiş Tarihi"), {
      target: { value: "2027-03-20" },
    });
    await user.click(screen.getByLabelText("Yalnızca Onaylı Maçlar"));
    await user.selectOptions(screen.getByLabelText("Sıralama"), "date,desc");

    await waitFor(() => {
      expect(navHarness.getUrl()).toContain("venueName=Papara+Park");
      expect(navHarness.getUrl()).toContain("startDateFrom=2027-03-10");
      expect(navHarness.getUrl()).toContain("startDateTo=2027-03-20");
      expect(navHarness.getUrl()).toContain("isVerified=true");
      expect(navHarness.getUrl()).toContain("sort=date%2Cdesc");
    });

    await waitFor(() => {
      const lastQuery = capturedQueries[capturedQueries.length - 1];
      expect(lastQuery?.get("venueName")).toBe(VENUE_PAPARA.name);
      expect(lastQuery?.get("startDateFrom")).toBe("2027-03-10T00:00:00");
      expect(lastQuery?.get("startDateTo")).toBe("2027-03-20T23:59:59");
      expect(lastQuery?.get("isVerified")).toBe("true");
      expect(lastQuery?.get("sort")).toBe("date,desc");
    });
  });

  it("klavyeden tarih yazarken oluşan ara yıl değerinde (0002-03-10) URL/API tetiklemez; ters aralıkta uyarı verir", async () => {
    let apiCallCount = 0;

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events`, () => {
        apiCallCount += 1;
        return HttpResponse.json(
          wrapControllerResponse({
            content: [createEventFixture()],
            pageNumber: 0,
            pageSize: 10,
            totalElements: 1,
            totalPages: 1,
            first: true,
            last: true,
          }),
          { status: 200 },
        );
      }),
    );

    renderCatalog("/matches");

    await screen.findByText("Galatasaray");
    const callsBeforeDateChanges = apiCallCount;

    // Tarayıcı klavye girişi ara değeri (yıl < 1900)
    fireEvent.change(screen.getByLabelText("Başlangıç Tarihi"), {
      target: { value: "0002-03-10" },
    });
    expect(navHarness.getUrl()).toBe("/matches");
    expect(apiCallCount).toBe(callsBeforeDateChanges);

    fireEvent.change(screen.getByLabelText("Başlangıç Tarihi"), {
      target: { value: "2027-03-25" },
    });
    fireEvent.change(screen.getByLabelText("Bitiş Tarihi"), {
      target: { value: "2027-03-10" },
    });

    expect(
      await screen.findByText("Başlangıç tarihi bitiş tarihinden sonra olamaz."),
    ).toBeInTheDocument();
  });

  it("PUBLISHED dışı maçları durum rozeti ve Detaylar aksiyonuyla gösterir; available-count'u yalnızca PUBLISHED için çağırır", async () => {
    const availableCountIds: string[] = [];

    const publishedMatch = createEventFixture({
      id: "pub-1",
      name: "Galatasaray - Fenerbahçe",
      status: "PUBLISHED",
    });
    const suspendedMatch = createEventFixture({
      id: "susp-1",
      name: "Beşiktaş - Konyaspor",
      status: "SUSPENDED",
      isVerified: false,
      eventDetails: {
        extraAttributes: {
          sport: "FOOTBALL",
          league: "Trendyol Süper Lig",
          matchWeek: 24,
          homeTeam: "Beşiktaş",
          awayTeam: "Konyaspor",
          homeTeamCode: "BJK",
          awayTeamCode: "KON",
        },
      },
    });
    const cancelledMatch = createEventFixture({
      id: "canc-1",
      name: "Samsunspor - Göztepe",
      status: "CANCELLED",
      isVerified: true,
      eventDetails: {
        extraAttributes: {
          sport: "FOOTBALL",
          league: "Trendyol Süper Lig",
          matchWeek: 24,
          homeTeam: "Samsunspor",
          awayTeam: "Göztepe",
          homeTeamCode: "SAM",
          awayTeamCode: "GOZ",
        },
      },
    });

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events`, () =>
        HttpResponse.json(
          wrapControllerResponse({
            content: [publishedMatch, suspendedMatch, cancelledMatch],
            pageNumber: 0,
            pageSize: 10,
            totalElements: 3,
            totalPages: 1,
            first: true,
            last: true,
          }),
          { status: 200 },
        ),
      ),
      http.get(
        `${TEST_API_BASE_URL}/api/v1/seats/available-count`,
        ({ request }) => {
          const eventId = new URL(request.url).searchParams.get("eventId");
          if (eventId) {
            availableCountIds.push(eventId);
          }
          return HttpResponse.json(wrapControllerResponse(1840), {
            status: 200,
          });
        },
      ),
    );

    renderCatalog("/matches");

    await waitFor(() => {
      expect(screen.getByText("1.840 koltuk müsait")).toBeInTheDocument();
    });

    expect(screen.getByText("Askıya Alındı")).toBeInTheDocument();
    expect(screen.getByText("İptal Edildi")).toBeInTheDocument();
    expect(screen.getByText("Bilet satışı askıya alındı")).toBeInTheDocument();
    expect(screen.getByText("Karşılaşma iptal edildi")).toBeInTheDocument();

    expect(
      screen.getByRole("link", {
        name: "Galatasaray - Fenerbahçe için bilet seç",
      }),
    ).toHaveAttribute("href", "/matches/pub-1");
    expect(
      screen.getByRole("link", {
        name: "Beşiktaş - Konyaspor maç detaylarını gör",
      }),
    ).toHaveAttribute("href", "/matches/susp-1");
    expect(
      screen.getByRole("link", {
        name: "Samsunspor - Göztepe maç detaylarını gör",
      }),
    ).toHaveAttribute("href", "/matches/canc-1");

    expect(availableCountIds).toEqual(["pub-1"]);
  });

  it("sayfa geçişi yapar ve 'Filtreleri Temizle' ile URL ve girdileri sıfırlar", async () => {
    const user = userEvent.setup();

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events`, ({ request }) => {
        const page = Number(
          new URL(request.url).searchParams.get("page") ?? "0",
        );

        return HttpResponse.json(
          wrapControllerResponse({
            content: [
              createEventFixture({
                id: `event-page-${page}`,
                name:
                  page === 1
                    ? "Trabzonspor - Samsunspor"
                    : "Galatasaray - Fenerbahçe",
                eventDetails: {
                  extraAttributes: {
                    sport: "FOOTBALL",
                    league: "Trendyol Süper Lig",
                    matchWeek: 24,
                    homeTeam: page === 1 ? "Trabzonspor" : "Galatasaray",
                    awayTeam: page === 1 ? "Samsunspor" : "Fenerbahçe",
                  },
                },
              }),
            ],
            pageNumber: page,
            pageSize: 10,
            totalElements: 15,
            totalPages: 2,
            first: page === 0,
            last: page === 1,
          }),
          { status: 200 },
        );
      }),
    );

    renderCatalog("/matches?isVerified=true");

    await screen.findByText("Galatasaray");
    await user.click(screen.getByRole("button", { name: "Sayfa 2" }));

    await waitFor(() => {
      expect(navHarness.getUrl()).toBe("/matches?isVerified=true&page=1");
    });

    await screen.findByText("Trabzonspor");
    expect(screen.getByRole("button", { name: "Sayfa 2" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await user.click(
      screen.getByRole("button", { name: "Filtreleri Temizle" }),
    );

    await waitFor(() => {
      expect(navHarness.getUrl()).toBe("/matches");
    });
    expect(screen.getByLabelText("Yalnızca Onaylı Maçlar")).not.toBeChecked();
  });

  it("boş sonuç ve 503 Service Unavailable hatasında anlaşılır geri bildirim ve kurtarma sunar", async () => {
    const user = userEvent.setup();
    let mode: "error" | "empty" = "error";

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events`, () => {
        if (mode === "error") {
          return HttpResponse.json(
            {
              status: 503,
              errorCode: "SERVICE_UNAVAILABLE",
              message: "Maç servisi geçici olarak bakımda.",
              path: "/api/v1/events",
              timestamp: "2026-12-10T18:00:00",
            },
            { status: 503 },
          );
        }

        return HttpResponse.json(
          wrapControllerResponse({
            content: [],
            pageNumber: 0,
            pageSize: 10,
            totalElements: 0,
            totalPages: 0,
            first: true,
            last: true,
          }),
          { status: 200 },
        );
      }),
    );

    renderCatalog("/matches?name=YokBoyleTakim");

    expect(
      await screen.findByText("Maç listesi yüklenemedi"),
    ).toBeInTheDocument();

    mode = "empty";
    await user.click(screen.getByRole("button", { name: "Tekrar Dene" }));

    expect(
      await screen.findByText("Seçili kriterlere uygun maç bulunamadı"),
    ).toBeInTheDocument();
  });
});
