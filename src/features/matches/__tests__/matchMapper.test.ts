import { describe, expect, it } from "vitest";
import type { EventResponseDto, VenueResponseDto } from "@/shared/types";
import {
  buildFixtureSubtitle,
  deriveDemandLevel,
  extractCityFromAddress,
  formatMatchDateShort,
  formatMatchTime,
  mapEventToShowcaseMatch,
  selectFeaturedShowcaseMatch,
} from "../lib/matchMapper";

const SAMPLE_VENUE: VenueResponseDto = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "RAMS Park",
  city: "İstanbul",
  address: "Huzur Mah. Metin Oktay Cad., Sarıyer/İstanbul",
  capacity: 52600,
  createdAt: "2026-12-01T10:00:00",
  updatedAt: "2026-12-01T10:00:00",
};

function createEventDto(
  overrides: Partial<EventResponseDto> = {},
): EventResponseDto {
  return {
    id: "11111111-1111-4111-8111-111111111111",
    userId: "22222222-2222-4222-8222-222222222222",
    venueId: SAMPLE_VENUE.id,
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

describe("matchMapper", () => {
  it("EventResponseDto + VenueResponseDto + availableSeats verisini ShowcaseMatchItem modeline dönüştürür", () => {
    const mapped = mapEventToShowcaseMatch(createEventDto(), {
      availableSeats: 1840,
      venue: SAMPLE_VENUE,
    });

    expect(mapped.id).toBe("11111111-1111-4111-8111-111111111111");
    expect(mapped.homeTeam).toBe("Galatasaray");
    expect(mapped.awayTeam).toBe("Fenerbahçe");
    expect(mapped.homeTeamCode).toBe("GS");
    expect(mapped.awayTeamCode).toBe("FB");
    expect(mapped.venueName).toBe("RAMS Park");
    expect(mapped.city).toBe("İstanbul");
    expect(mapped.totalCapacity).toBe(52600);
    expect(mapped.availableSeats).toBe(1840);
    expect(mapped.demandLevel).toBe("high-demand");
    expect(mapped.minPriceTry).toBeNull();
    expect(mapped.doorsOpenTime).toBe("17:00");
    expect(mapped.kickoffTime).toBe("19:00");
    expect(mapped.dateLabel).toMatch(/14\s+Mar/);
    expect(mapped.isDerby).toBe(true);
  });

  it("availableSeats ve capacity sınır değerlerine göre doğru demandLevel üretir", () => {
    expect(deriveDemandLevel(null, 50000)).toBe("unknown");
    expect(deriveDemandLevel(0, 50000)).toBe("sold-out");
    expect(deriveDemandLevel(2000, 50000)).toBe("high-demand"); // %4
    expect(deriveDemandLevel(6000, 50000)).toBe("low"); // %12
    expect(deriveDemandLevel(15000, 50000)).toBe("available"); // %30
    expect(deriveDemandLevel(300, null)).toBe("high-demand");
    expect(deriveDemandLevel(1200, null)).toBe("low");
    expect(deriveDemandLevel(4500, null)).toBe("available");
  });

  it("geçersiz tarih, eksik venue ve bilinmeyen adreslerde çökmeden güvenli değerler döner", () => {
    expect(formatMatchDateShort("not-a-date")).toBe("Tarih belirlenecek");
    expect(formatMatchTime("not-a-date")).toBe("--:--");
    expect(extractCityFromAddress("Sarıyer/İstanbul")).toBe("İstanbul");
    expect(extractCityFromAddress("Atatürk Cad., Trabzon")).toBe("Trabzon");
    expect(extractCityFromAddress(null)).toBeNull();

    const minimal = mapEventToShowcaseMatch(
      createEventDto({
        venueId: null,
        venueName: null,
        venueAddress: null,
        date: "invalid-date",
        eventDetails: null,
      }),
    );
    expect(minimal.venueName).toBe("Stadyum Belirtilmedi");
    expect(minimal.city).toBe("Türkiye");
    expect(minimal.availableSeats).toBeNull();
    expect(minimal.demandLevel).toBe("unknown");
    expect(minimal.doorsOpenTime).toBeNull();
  });

  it("Hero seçiminde derbiyi öne alır ve dinamik fikstür alt başlığı oluşturur", () => {
    const regularMatch = mapEventToShowcaseMatch(
      createEventDto({
        id: "regular-1",
        name: "Fenerbahçe - Göztepe",
        eventDetails: {
          extraAttributes: {
            sport: "FOOTBALL",
            league: "Trendyol Süper Lig",
            season: "2026-2027",
            matchWeek: 24,
            homeTeam: "Fenerbahçe",
            awayTeam: "Göztepe",
            homeTeamCode: "FB",
            awayTeamCode: "GOZ",
          },
        },
      }),
    );
    const derbyMatch = mapEventToShowcaseMatch(
      createEventDto({ id: "derby-1" }),
    );

    expect(selectFeaturedShowcaseMatch([regularMatch, derbyMatch])?.id).toBe(
      "derby-1",
    );
    expect(selectFeaturedShowcaseMatch([regularMatch])?.id).toBe("regular-1");
    expect(buildFixtureSubtitle([regularMatch, derbyMatch])).toBe(
      "Trendyol Süper Lig · 2026-2027 · 24. Hafta karşılaşmaları",
    );
  });
});
