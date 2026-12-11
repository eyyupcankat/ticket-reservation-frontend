import { describe, expect, it } from "vitest";
import type { VenueResponseDto } from "@/shared/types";
import {
  buildVenueCatalogQueryString,
  DEFAULT_VENUE_SORT,
  extractDistinctVenueCities,
  hasActiveVenueFilters,
  parseVenueCatalogParams,
  toVenueFilterParams,
  VENUE_CATALOG_PAGE_SIZE,
} from "../schemas/venueFilterSchemas";

function createVenueStub(city: string, id = "v-1"): VenueResponseDto {
  return {
    id,
    name: "Test Stadyumu",
    city,
    address: "Adres",
    capacity: 30000,
    createdAt: "2026-12-01T10:00:00",
    updatedAt: "2026-12-01T10:00:00",
  };
}

describe("venueFilterSchemas (URL Query SSOT & Şehir Ayrıştırıcısı)", () => {
  it("boş URL parametrelerinden güvenli varsayılan filtre durumunu üretir", () => {
    const parsed = parseVenueCatalogParams(new URLSearchParams());

    expect(parsed).toEqual({
      name: "",
      city: "",
      sort: DEFAULT_VENUE_SORT,
      page: 0,
    });
    expect(hasActiveVenueFilters(parsed)).toBe(false);
  });

  it("geçerli name, city, sort, page ve geriye dönük q parametrelerini ayrıştırır", () => {
    const parsed = parseVenueCatalogParams(
      new URLSearchParams(
        "name=RAMS&city=%C4%B0stanbul&sort=capacity,desc&page=2",
      ),
    );

    expect(parsed).toEqual({
      name: "RAMS",
      city: "İstanbul",
      sort: "capacity,desc",
      page: 2,
    });
    expect(hasActiveVenueFilters(parsed)).toBe(true);

    const legacyQ = parseVenueCatalogParams(
      new URLSearchParams("q=Papara+Park"),
    );
    expect(legacyQ.name).toBe("Papara Park");
  });

  it("bozuk page ve bilinmeyen sort değerlerini çökmeden güvenli varsayılana indirger", () => {
    const parsed = parseVenueCatalogParams(
      new URLSearchParams("page=-4&sort=invalid,asc"),
    );

    expect(parsed.page).toBe(0);
    expect(parsed.sort).toBe("name,asc");

    const nonNumericPage = parseVenueCatalogParams(
      new URLSearchParams("page=abc"),
    );
    expect(nonNumericPage.page).toBe(0);
  });

  it("buildVenueCatalogQueryString varsayılan değerleri URL'ye yazmaz, aktif filtreleri korur", () => {
    expect(
      buildVenueCatalogQueryString({
        name: "",
        city: "",
        sort: "name,asc",
        page: 0,
      }),
    ).toBe("");

    expect(
      buildVenueCatalogQueryString({
        name: "  Ülker ",
        city: "İstanbul",
        sort: "capacity,desc",
        page: 1,
      }),
    ).toBe("name=%C3%9Clker&city=%C4%B0stanbul&sort=capacity%2Cdesc&page=1");
  });

  it("toVenueFilterParams backend GET /api/v1/venues sözleşmesine dönüştürür", () => {
    const dto = toVenueFilterParams({
      name: "Papara",
      city: "Trabzon",
      sort: "name,desc",
      page: 1,
    });

    expect(dto).toEqual({
      name: "Papara",
      city: "Trabzon",
      page: 1,
      size: VENUE_CATALOG_PAGE_SIZE,
      sort: "name,desc",
    });
  });

  it("extractDistinctVenueCities şehirleri büyük/küçük harf duyarsız tekilleştirip Türkçe sıralar", () => {
    const cities = extractDistinctVenueCities([
      createVenueStub("Trabzon", "1"),
      createVenueStub("İstanbul", "2"),
      createVenueStub("istanbul", "3"),
      createVenueStub("Ankara", "4"),
      createVenueStub("  ", "5"),
      createVenueStub("İzmir", "6"),
    ]);

    expect(cities).toEqual(["Ankara", "İstanbul", "İzmir", "Trabzon"]);
  });
});
