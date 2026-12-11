import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_MOCK_EVENT,
  DEFAULT_MOCK_VENUE,
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import type { EventResponseDto } from "@/shared/types";
import { MatchSeatsView } from "../components/MatchSeatsView";
import { createStadiumTemplate } from "../lib/stadiumTemplates";
import { useStadiumMapStore } from "../store/useStadiumMapStore";

const EVENT_ID = DEFAULT_MOCK_EVENT.id;
const VENUE_ID = DEFAULT_MOCK_VENUE.id;

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function renderWithQuery(eventId: string) {
  const client = createTestQueryClient();
  return render(
    <QueryClientProvider client={client}>
      <MatchSeatsView eventId={eventId} />
    </QueryClientProvider>,
  );
}

function registerStandardVenueHandlers(
  eventOverrides: Partial<EventResponseDto> = {},
) {
  const event: EventResponseDto = {
    ...DEFAULT_MOCK_EVENT,
    eventDetails: {
      ...DEFAULT_MOCK_EVENT.eventDetails,
      guidelines: [...DEFAULT_MOCK_EVENT.eventDetails.guidelines],
      extraAttributes: { ...DEFAULT_MOCK_EVENT.eventDetails.extraAttributes },
    },
    ...eventOverrides,
  };

  server.use(
    http.get(`${TEST_API_BASE_URL}/api/v1/events/${EVENT_ID}`, () =>
      HttpResponse.json(wrapControllerResponse(event)),
    ),
    http.get(`${TEST_API_BASE_URL}/api/v1/venues/${VENUE_ID}`, () =>
      HttpResponse.json(wrapControllerResponse(DEFAULT_MOCK_VENUE)),
    ),
    http.get(`${TEST_API_BASE_URL}/api/v1/seats/available-count`, () =>
      HttpResponse.json(wrapControllerResponse(12400)),
    ),
  );
}

describe("MatchSeatsView (/matches/[id]/seats Zoom 1 Kabuğu)", () => {
  beforeEach(() => {
    useStadiumMapStore.getState().resetForTests();
  });

  afterEach(() => {
    useStadiumMapStore.getState().resetForTests();
  });

  it("sunucudan krokiyi yükler, Zoom 1 SVG haritasında blok seçimini ve temizlemeyi çalıştırır", async () => {
    const user = userEvent.setup();
    const layoutJson = JSON.stringify(createStadiumTemplate("rams-park"));

    registerStandardVenueHandlers({ status: "PUBLISHED" });
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/venues/${VENUE_ID}/seat-map`, () =>
        HttpResponse.json(
          wrapControllerResponse({
            venueId: VENUE_ID,
            layoutJson,
          }),
        ),
      ),
    );

    renderWithQuery(EVENT_ID);

    const svgMap = await screen.findByRole("group", {
      name: "RAMS Park tribün ve blok haritası",
    });
    expect(screen.getByText("12.400")).toBeInTheDocument();

    const kuzeyPolygon = within(svgMap).getByRole("button", {
      name: /Kuzey Alt 101/i,
    });
    await user.click(kuzeyPolygon);

    expect(
      screen.getByText(/Seçili Blok: Kuzey Alt 101/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Zoom 2 Koltuk Izgarası \(Aşama 4\.4\)/i),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Blok Seçimini Temizle" }),
    );
    expect(
      screen.queryByText(/Seçili Blok: Kuzey Alt 101/i),
    ).not.toBeInTheDocument();
  });

  it("etkinlik PUBLISHED değilse (SUSPENDED) uyarı bandı gösterir ve blok seçimini kilitler", async () => {
    const user = userEvent.setup();
    const layoutJson = JSON.stringify(createStadiumTemplate("rams-park"));

    registerStandardVenueHandlers({ status: "SUSPENDED" });
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/venues/${VENUE_ID}/seat-map`, () =>
        HttpResponse.json(
          wrapControllerResponse({
            venueId: VENUE_ID,
            layoutJson,
          }),
        ),
      ),
    );

    renderWithQuery(EVENT_ID);

    await screen.findByText(
      /Karşılaşma güvenlik incelemesi nedeniyle askıya alındı/i,
    );

    const svgMap = screen.getByRole("group", {
      name: "RAMS Park tribün ve blok haritası",
    });
    const kuzeyPolygon = within(svgMap).getByRole("button", {
      name: /Kuzey Alt 101/i,
    });
    expect(kuzeyPolygon).toHaveAttribute("aria-disabled", "true");

    await user.click(kuzeyPolygon);
    expect(
      screen.queryByText(/Seçili Blok: Kuzey Alt 101/i),
    ).not.toBeInTheDocument();
  });

  it("404 (6001) kroki yok durumunda fail-secure boş durum ve salt-okunur şablon önizlemesi sunar", async () => {
    const user = userEvent.setup();

    registerStandardVenueHandlers({ status: "PUBLISHED" });
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/venues/${VENUE_ID}/seat-map`, () =>
        HttpResponse.json(
          {
            status: 404,
            errorCode: "6001",
            message: "Venue seat map not found",
            path: `/api/v1/venues/${VENUE_ID}/seat-map`,
            timestamp: "2026-12-11T10:00:00",
          },
          { status: 404 },
        ),
      ),
    );

    renderWithQuery(EVENT_ID);

    await screen.findByText(
      "Bu stadyum için henüz oturma krokisi tanımlanmamış",
    );

    await user.click(
      screen.getByRole("button", {
        name: "Stadyum Şablonunu Salt-Okunur İncele",
      }),
    );

    expect(
      screen.getByText("Salt-Okunur Şablon Önizlemesi"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: "RAMS Park tribün ve blok haritası" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Ülker Stadyumu" }));
    expect(
      screen.getByRole("group", {
        name: "Ülker Stadyumu tribün ve blok haritası",
      }),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: "Önizlemeyi Kapat" }),
    );
    await waitFor(() => {
      expect(
        screen.queryByText("Salt-Okunur Şablon Önizlemesi"),
      ).not.toBeInTheDocument();
    });
  });

  it("geçersiz UUID verildiğinde sunucuya istek atmadan Maç Bulunamadı ekranı gösterir", () => {
    renderWithQuery("gecersiz-id");
    expect(
      screen.getByRole("heading", { name: "Maç Bulunamadı" }),
    ).toBeInTheDocument();
  });
});
