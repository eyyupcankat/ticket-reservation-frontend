import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import {
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import type { EventResponseDto, VenueResponseDto } from "@/shared/types";
import { HomeShowcaseView } from "../components/HomeShowcaseView";

vi.mock("next/image", () => ({
  default: ({
    src,
    alt,
    className,
  }: {
    src: string;
    alt: string;
    className?: string;
  }) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={className} />
  ),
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

const VENUE_CUSTOM: VenueResponseDto = {
  id: "44444444-4444-4444-8444-444444444444",
  name: "Anadolu Arena",
  city: "Konya",
  address: "Selçuklu Spor Kompleksi, Konya",
  capacity: 42000,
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
    venueName: "RAMS Park",
    venueAddress: "Huzur Mah. Metin Oktay Cad., Sarıyer/İstanbul",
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
      },
    },
    isVerified: true,
    status: "PUBLISHED",
    createdAt: "2026-12-01T10:00:00",
    updatedAt: "2026-12-01T10:00:00",
    ...overrides,
  };
}

function renderHomeShowcase() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <HomeShowcaseView />
    </QueryClientProvider>,
  );
}

describe("HomeShowcaseView (Canlı Ana Sayfa Vitrini RTL & MSW Testleri)", () => {
  it("canlı events, venues ve paralel available-count verilerini çeker; derbiyi Hero yapar, fiyatsız maçta 'Koltuk Seçiminde' ve özel stadyumda fallback kartı gösterir", async () => {
    const regularEvent = createEventFixture({
      id: "event-regular",
      venueId: VENUE_CUSTOM.id,
      venueName: VENUE_CUSTOM.name,
      venueAddress: VENUE_CUSTOM.address,
      name: "Konyaspor - Göztepe",
      date: "2027-03-13T16:00:00",
      eventDetails: {
        extraAttributes: {
          sport: "FOOTBALL",
          league: "Trendyol Süper Lig",
          season: "2026-2027",
          matchWeek: 24,
          homeTeam: "Konyaspor",
          awayTeam: "Göztepe",
          homeTeamCode: "KON",
          awayTeamCode: "GOZ",
          minPriceTry: 650,
        },
      },
    });
    const derbyEvent = createEventFixture({
      id: "event-derby",
      date: "2027-03-14T19:00:00",
    });

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events`, () =>
        HttpResponse.json(
          wrapControllerResponse({
            content: [regularEvent, derbyEvent],
            pageNumber: 0,
            pageSize: 6,
            totalElements: 2,
            totalPages: 1,
            first: true,
            last: true,
          }),
          { status: 200 },
        ),
      ),
      http.get(`${TEST_API_BASE_URL}/api/v1/venues`, () =>
        HttpResponse.json(
          wrapControllerResponse({
            content: [VENUE_RAMS, VENUE_CUSTOM],
            pageNumber: 0,
            pageSize: 4,
            totalElements: 2,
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
          if (eventId === "event-regular") {
            return HttpResponse.json(
              {
                status: 503,
                errorCode: "SERVICE_UNAVAILABLE",
                message: "Koltuk sayacı geçici olarak yanıt vermiyor.",
                path: "/api/v1/seats/available-count",
                timestamp: "2026-12-10T18:00:00",
              },
              { status: 503 },
            );
          }
          return HttpResponse.json(wrapControllerResponse(1840), {
            status: 200,
          });
        },
      ),
    );

    renderHomeShowcase();

    // Hero alanında derbi öncelikli seçilmiş olmalı ve minPriceTry null olduğu için sahte fiyat üretilmemeli
    const heroHeading = await screen.findByRole("heading", { level: 1 });
    expect(heroHeading).toHaveTextContent("Galatasaray");
    expect(heroHeading).toHaveTextContent("Fenerbahçe");
    expect(screen.getByText("Haftanın Derbisi")).toBeInTheDocument();
    expect(screen.getAllByText("Koltuk Seçiminde").length).toBeGreaterThan(0);

    // Derbi satırı canlı sayacı alırken, 503 veren satır zarifçe degrade olur
    await waitFor(() => {
      expect(screen.getByText("1.840 koltuk müsait")).toBeInTheDocument();
    });
    expect(screen.getByText("Tribünü İncele")).toBeInTheDocument();
    expect(screen.getByText("Koltuk durumu tribünde")).toBeInTheDocument();
    expect(screen.getByText("₺650")).toBeInTheDocument();

    // Stadyum vitrini: RAMS Park görseli + Anadolu Arena özel kartı ve /matches?venueName=... linki
    expect(
      await screen.findByRole("heading", { level: 3, name: "Anadolu Arena" }),
    ).toBeInTheDocument();
    const matchLinks = screen.getAllByRole("link", { name: "Maçları Gör" });
    expect(matchLinks[0]).toHaveAttribute(
      "href",
      `/matches?venueName=${encodeURIComponent(VENUE_RAMS.name)}`,
    );
    expect(matchLinks[1]).toHaveAttribute(
      "href",
      `/matches?venueName=${encodeURIComponent(VENUE_CUSTOM.name)}`,
    );
  });

  it("fail-secure EventStatus filtresi: DRAFT, SUSPENDED ve CANCELLED etkinlikleri ana sayfada gizler", async () => {
    const draftEvent = createEventFixture({
      id: "draft-1",
      name: "Taslak Takım A - Taslak Takım B",
      status: "DRAFT",
    });
    const suspendedEvent = createEventFixture({
      id: "suspended-1",
      name: "Askıdaki Takım A - Askıdaki Takım B",
      status: "SUSPENDED",
    });
    const cancelledEvent = createEventFixture({
      id: "cancelled-1",
      name: "İptal Takım A - İptal Takım B",
      status: "CANCELLED",
    });

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events`, () =>
        HttpResponse.json(
          wrapControllerResponse({
            content: [draftEvent, suspendedEvent, cancelledEvent],
            pageNumber: 0,
            pageSize: 6,
            totalElements: 3,
            totalPages: 1,
            first: true,
            last: true,
          }),
          { status: 200 },
        ),
      ),
    );

    renderHomeShowcase();

    await screen.findByText(
      "Yaklaşan yayında Süper Lig karşılaşması bulunmuyor",
    );
    expect(screen.queryByText(/Taslak Takım/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Askıdaki Takım/)).not.toBeInTheDocument();
    expect(screen.queryByText(/İptal Takım/)).not.toBeInTheDocument();
  });

  it("/api/v1/events 503 döndüğünde stadyum vitrini çalışmaya devam eder ve 'Tekrar Dene' fikstürü kurtarır", async () => {
    const user = userEvent.setup();
    let failEvents = true;

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/events`, () => {
        if (failEvents) {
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
            content: [createEventFixture()],
            pageNumber: 0,
            pageSize: 6,
            totalElements: 1,
            totalPages: 1,
            first: true,
            last: true,
          }),
          { status: 200 },
        );
      }),
    );

    renderHomeShowcase();

    // Events hatası görünürken stadyum bölümü bağımsız olarak render edilmelidir
    expect(
      await screen.findByText("Maç fikstürü yüklenemedi"),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { level: 3, name: "RAMS Park" }),
    ).toBeInTheDocument();

    failEvents = false;
    await user.click(screen.getByRole("button", { name: "Tekrar Dene" }));

    const heroHeading = await screen.findByRole("heading", { level: 1 });
    expect(heroHeading).toHaveTextContent("Galatasaray");
    expect(screen.queryByText("Maç fikstürü yüklenemedi")).not.toBeInTheDocument();
  });

  it("/api/v1/venues hata verdiğinde bağımsız hata uyarısı gösterir ve 'Tekrar Dene' ile stadyumları yükler", async () => {
    const user = userEvent.setup();
    let failVenues = true;

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/venues`, () => {
        if (failVenues) {
          return HttpResponse.json(
            {
              status: 503,
              errorCode: "SERVICE_UNAVAILABLE",
              message: "Stadyum servisi yanıt vermiyor.",
              path: "/api/v1/venues",
              timestamp: "2026-12-10T18:00:00",
            },
            { status: 503 },
          );
        }

        return HttpResponse.json(
          wrapControllerResponse({
            content: [VENUE_RAMS],
            pageNumber: 0,
            pageSize: 4,
            totalElements: 1,
            totalPages: 1,
            first: true,
            last: true,
          }),
          { status: 200 },
        );
      }),
    );

    renderHomeShowcase();

    expect(
      await screen.findByText("Stadyum listesi yüklenemedi"),
    ).toBeInTheDocument();
    expect(await screen.findByRole("heading", { level: 1 })).toHaveTextContent(
      "Galatasaray",
    );

    failVenues = false;
    await user.click(screen.getByRole("button", { name: "Tekrar Dene" }));

    expect(
      await screen.findByRole("heading", { name: "Süper Lig Stadyumları" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Stadyum listesi yüklenemedi"),
    ).not.toBeInTheDocument();
  });
});
