import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useMemo, useSyncExternalStore } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  TEST_API_BASE_URL,
  wrapControllerResponse,
} from "@/shared/mocks/handlers";
import { server } from "@/shared/mocks/server";
import type { VenueResponseDto } from "@/shared/types";
import { VenuesCatalogView } from "../components/VenuesCatalogView";

const navHarness = vi.hoisted(() => {
  let currentUrl = "/venues";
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
    return url.split("?")[0] || "/venues";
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

const VENUE_CUSTOM: VenueResponseDto = {
  id: "55555555-5555-4555-8555-555555555555",
  name: "Anadolu Arena",
  city: "Konya",
  address: "Selçuklu Spor Vadisi, Konya",
  capacity: null,
  createdAt: "2026-12-01T10:00:00",
  updatedAt: "2026-12-01T10:00:00",
};

function renderCatalog(initialUrl = "/venues") {
  navHarness.setInitialUrl(initialUrl);
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <VenuesCatalogView />
    </QueryClientProvider>,
  );
}

describe("VenuesCatalogView (/venues Stadyum Rehberi)", () => {
  beforeEach(() => {
    server.resetHandlers();
  });

  it("canlı stadyumları fotoğraf/editorial fallback, adres, kapasite ve /matches?venueName linkiyle listeler", async () => {
    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/venues`, () => {
        return HttpResponse.json(
          wrapControllerResponse({
            content: [VENUE_RAMS, VENUE_PAPARA, VENUE_CUSTOM],
            pageNumber: 0,
            pageSize: 9,
            totalElements: 3,
            totalPages: 1,
            first: true,
            last: true,
          }),
          { status: 200 },
        );
      }),
    );

    renderCatalog("/venues");

    expect(
      await screen.findByRole("heading", { level: 2, name: "RAMS Park" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Papara Park" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 2, name: "Anadolu Arena" }),
    ).toBeInTheDocument();

    expect(screen.getByText("Toplam 3 stadyum")).toBeInTheDocument();
    expect(
      screen.getByText("Huzur Mah. Metin Oktay Cad., Sarıyer/İstanbul"),
    ).toBeInTheDocument();
    expect(screen.getByText("52.600")).toBeInTheDocument();
    expect(screen.getByText("Kapasite belirtilmedi")).toBeInTheDocument();

    // Eşleşen 2 stadyum gerçek fotoğraf taşırken özel stadyumda sahte img yer almaz
    expect(screen.getAllByRole("img")).toHaveLength(2);
    expect(
      screen.getByRole("link", { name: /Thorn Lightning/ }),
    ).toHaveAttribute(
      "href",
      "https://commons.wikimedia.org/wiki/File:T%C3%BCrk_Telekom_Arena_in_Istanbul.jpg",
    );

    const matchLinks = screen.getAllByRole("link", {
      name: "Bu Stadyumdaki Maçlar",
    });
    expect(matchLinks[0]).toHaveAttribute(
      "href",
      `/matches?venueName=${encodeURIComponent("RAMS Park")}`,
    );
  });

  it("URL parametrelerinden başlangıç filtrelerini yükler ve bilinmeyen şehri select içinde korur", async () => {
    const requestedUrls: string[] = [];

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/venues`, ({ request }) => {
        requestedUrls.push(request.url);
        const url = new URL(request.url);
        const city = url.searchParams.get("city");
        const size = url.searchParams.get("size");

        // Şehir seçenekleri sorgusu (size=100)
        if (size === "100") {
          return HttpResponse.json(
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
          );
        }

        const filtered =
          city === "İzmir" ? [] : [VENUE_RAMS, VENUE_PAPARA];
        return HttpResponse.json(
          wrapControllerResponse({
            content: filtered,
            pageNumber: 0,
            pageSize: 9,
            totalElements: filtered.length,
            totalPages: filtered.length > 0 ? 1 : 0,
            first: true,
            last: true,
          }),
          { status: 200 },
        );
      }),
    );

    renderCatalog("/venues?name=G%C3%B6ztepe&city=%C4%B0zmir&sort=capacity,desc");

    expect(
      await screen.findByText("Seçili kriterlere uygun stadyum bulunamadı"),
    ).toBeInTheDocument();

    expect(screen.getByLabelText("Stadyum Ara")).toHaveValue("Göztepe");
    expect(screen.getByLabelText("Şehir")).toHaveValue("İzmir");
    expect(screen.getByLabelText("Sıralama")).toHaveValue("capacity,desc");

    expect(
      requestedUrls.some((rawUrl) => {
        const u = new URL(rawUrl);
        return (
          u.searchParams.get("name") === "Göztepe" &&
          u.searchParams.get("city") === "İzmir" &&
          u.searchParams.get("sort") === "capacity,desc" &&
          u.searchParams.get("size") === "9"
        );
      }),
    ).toBe(true);
  });

  it("debounced stadyum arama, şehir seçimi, sıralama, sayfalama ve Filtreleri Temizle akışlarını URL ile senkronize yürütür", async () => {
    const user = userEvent.setup();
    const allVenues = [VENUE_RAMS, VENUE_PAPARA, VENUE_CUSTOM];

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/venues`, ({ request }) => {
        const url = new URL(request.url);
        const size = Number(url.searchParams.get("size") ?? "9");
        const page = Number(url.searchParams.get("page") ?? "0");
        const name = (url.searchParams.get("name") ?? "").toLowerCase();
        const city = (url.searchParams.get("city") ?? "").toLowerCase();
        const sort = url.searchParams.get("sort") ?? "name,asc";

        if (size === 100) {
          return HttpResponse.json(
            wrapControllerResponse({
              content: allVenues,
              pageNumber: 0,
              pageSize: 100,
              totalElements: allVenues.length,
              totalPages: 1,
              first: true,
              last: true,
            }),
            { status: 200 },
          );
        }

        const filtered = allVenues.filter((venue) => {
          if (name && !venue.name.toLowerCase().includes(name)) {
            return false;
          }
          if (city && venue.city.toLowerCase() !== city) {
            return false;
          }
          return true;
        });

        const sorted = [...filtered].sort((a, b) => {
          if (sort === "capacity,desc") {
            return (b.capacity ?? 0) - (a.capacity ?? 0);
          }
          return a.name.localeCompare(b.name, "tr-TR");
        });

        // Sayfalama testi için name="" & city="" iken totalPages: 2 simüle et
        const isUnfiltered = !name && !city;
        const responseContent =
          isUnfiltered && page === 1
            ? [VENUE_CUSTOM]
            : isUnfiltered
              ? [VENUE_RAMS, VENUE_PAPARA]
              : sorted;

        return HttpResponse.json(
          wrapControllerResponse({
            content: responseContent,
            pageNumber: page,
            pageSize: size,
            totalElements: isUnfiltered ? 11 : sorted.length,
            totalPages: isUnfiltered ? 2 : sorted.length > 0 ? 1 : 0,
            first: page === 0,
            last: isUnfiltered ? page === 1 : true,
          }),
          { status: 200 },
        );
      }),
    );

    renderCatalog("/venues");

    expect(
      await screen.findByRole("heading", { level: 2, name: "RAMS Park" }),
    ).toBeInTheDocument();

    // 1. Sayfalama: Sayfa 2'ye geçiş (`page=1`)
    const paginationNav = screen.getByRole("navigation", { name: "Sayfalama" });
    await user.click(
      within(paginationNav).getByRole("button", { name: "Sayfa 2" }),
    );
    await waitFor(() => {
      expect(navHarness.getUrl()).toContain("page=1");
    });
    expect(
      await screen.findByRole("heading", { level: 2, name: "Anadolu Arena" }),
    ).toBeInTheDocument();

    // 2. Şehir seçimi: page=0'a sıfırlar ve exact-match Trabzon filtreler
    await user.selectOptions(screen.getByLabelText("Şehir"), "Trabzon");
    await waitFor(() => {
      expect(navHarness.getUrl()).toContain("city=Trabzon");
      expect(navHarness.getUrl()).not.toContain("page=1");
    });
    expect(
      await screen.findByRole("heading", { level: 2, name: "Papara Park" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 2, name: "RAMS Park" }),
    ).not.toBeInTheDocument();

    // 3. Sıralama değişimi
    await user.selectOptions(screen.getByLabelText("Sıralama"), "capacity,desc");
    await waitFor(() => {
      expect(navHarness.getUrl()).toContain("sort=capacity%2Cdesc");
    });

    // 4. Debounced arama
    await user.type(screen.getByLabelText("Stadyum Ara"), "Olmayan");
    await waitFor(
      () => {
        expect(navHarness.getUrl()).toContain("name=Olmayan");
      },
      { timeout: 1500 },
    );
    expect(
      await screen.findByText("Seçili kriterlere uygun stadyum bulunamadı"),
    ).toBeInTheDocument();

    // 5. Temizle
    await user.click(screen.getByRole("button", { name: /Filtreleri Temizle/ }));
    await waitFor(() => {
      expect(navHarness.getUrl()).toBe("/venues");
    });
    expect(
      await screen.findByRole("heading", { level: 2, name: "RAMS Park" }),
    ).toBeInTheDocument();
  });

  it("503 sunucu hatasında kullanıcı dostu Alert gösterir ve Tekrar Dene ile toparlanır", async () => {
    const user = userEvent.setup();
    let shouldFail = true;

    server.use(
      http.get(`${TEST_API_BASE_URL}/api/v1/venues`, ({ request }) => {
        const size = new URL(request.url).searchParams.get("size");
        if (shouldFail && size !== "100") {
          return HttpResponse.json(
            {
              status: 503,
              errorCode: "SERVICE_UNAVAILABLE",
              message: "Veritabanı bağlantısı geçici olarak kullanılamıyor.",
              path: "/api/v1/venues",
              timestamp: "2026-12-10T16:00:00",
            },
            { status: 503 },
          );
        }

        return HttpResponse.json(
          wrapControllerResponse({
            content: [VENUE_RAMS],
            pageNumber: 0,
            pageSize: size === "100" ? 100 : 9,
            totalElements: 1,
            totalPages: 1,
            first: true,
            last: true,
          }),
          { status: 200 },
        );
      }),
    );

    renderCatalog("/venues");

    expect(
      await screen.findByText("Stadyum listesi yüklenemedi"),
    ).toBeInTheDocument();

    shouldFail = false;
    await user.click(screen.getByRole("button", { name: /Tekrar Dene/ }));

    expect(
      await screen.findByRole("heading", { level: 2, name: "RAMS Park" }),
    ).toBeInTheDocument();
  });
});
