import { describe, expect, it } from "vitest";
import {
  buildMatchCatalogQueryString,
  DEFAULT_MATCH_SORT,
  hasActiveMatchFilters,
  MATCH_CATALOG_PAGE_SIZE,
  parseMatchCatalogParams,
  toEventFilterParams,
  validateMatchDateRange,
} from "../schemas/matchFilterSchemas";

describe("matchFilterSchemas (URL Query-String & Tarih Aralığı Yardımcıları)", () => {
  it("boş URL parametrelerinden güvenli varsayılan filtre durumunu üretir", () => {
    const parsed = parseMatchCatalogParams(new URLSearchParams());

    expect(parsed).toEqual({
      name: "",
      venueName: "",
      startDateFrom: "",
      startDateTo: "",
      isVerified: false,
      sort: DEFAULT_MATCH_SORT,
      page: 0,
    });
    expect(hasActiveMatchFilters(parsed)).toBe(false);
  });

  it("geçerli URL query parametrelerini eksiksiz okur ve ISO tarihleri YYYY-MM-DD formatına normalleştirir", () => {
    const params = new URLSearchParams(
      "name=%20Galatasaray%20&venueName=RAMS%20Park&startDateFrom=2027-03-10T00:00:00&startDateTo=2027-03-20&isVerified=true&sort=date,desc&page=2",
    );

    const parsed = parseMatchCatalogParams(params);

    expect(parsed).toEqual({
      name: "Galatasaray",
      venueName: "RAMS Park",
      startDateFrom: "2027-03-10",
      startDateTo: "2027-03-20",
      isVerified: true,
      sort: "date,desc",
      page: 2,
    });
    expect(hasActiveMatchFilters(parsed)).toBe(true);
  });

  it("eski fromDate/toDate URL alias'larını da geriye dönük olarak okur", () => {
    const params = new URLSearchParams(
      "fromDate=2027-04-01&toDate=2027-04-15",
    );

    const parsed = parseMatchCatalogParams(params);
    expect(parsed.startDateFrom).toBe("2027-04-01");
    expect(parsed.startDateTo).toBe("2027-04-15");
  });

  it("bozuk page, bilinmeyen sort, ara yıl (0002-03-10) ve geçersiz takvim tarihlerini güvenli varsayılana indirger", () => {
    const params = new URLSearchParams(
      "startDateFrom=2027-02-31&startDateTo=0002-03-10&isVerified=1&sort=hacked&page=-4",
    );

    const parsed = parseMatchCatalogParams(params);

    expect(parsed.startDateFrom).toBe("");
    expect(parsed.startDateTo).toBe("");
    expect(parsed.isVerified).toBe(false);
    expect(parsed.sort).toBe("date,asc");
    expect(parsed.page).toBe(0);
  });

  it("temiz URL stratejisiyle varsayılan değerleri atlar, yalnızca aktif parametreleri serileştirir", () => {
    expect(
      buildMatchCatalogQueryString({
        name: "  ",
        venueName: "",
        startDateFrom: "",
        startDateTo: "",
        isVerified: false,
        sort: "date,asc",
        page: 0,
      }),
    ).toBe("");

    expect(
      buildMatchCatalogQueryString({
        name: "Derbi",
        venueName: "RAMS Park",
        startDateFrom: "2027-03-14",
        startDateTo: "2027-03-21",
        isVerified: true,
        sort: "date,desc",
        page: 1,
      }),
    ).toBe(
      "name=Derbi&venueName=RAMS+Park&startDateFrom=2027-03-14&startDateTo=2027-03-21&isVerified=true&sort=date%2Cdesc&page=1",
    );
  });

  it("toEventFilterParams ile backend EventFilterRequestDto alanlarına ve Spring LocalDateTime sınırlarına dönüştürür", () => {
    const apiParams = toEventFilterParams({
      name: "Fenerbahçe",
      venueName: "Ülker Stadyumu",
      startDateFrom: "2027-03-14",
      startDateTo: "2027-03-20",
      isVerified: false,
      sort: "date,asc",
      page: 2,
    });

    expect(apiParams).toEqual({
      name: "Fenerbahçe",
      venueName: "Ülker Stadyumu",
      startDateFrom: "2027-03-14T00:00:00",
      startDateTo: "2027-03-20T23:59:59",
      isVerified: undefined,
      page: 2,
      size: MATCH_CATALOG_PAGE_SIZE,
      sort: "date,asc",
    });
  });

  it("validateMatchDateRange eşit tarihi kabul eder, ters aralığı ve ara/geçersiz tarihleri reddeder", () => {
    expect(validateMatchDateRange("", "")).toBeNull();
    expect(validateMatchDateRange("2027-03-14", "")).toBeNull();
    expect(validateMatchDateRange("2027-03-14", "2027-03-14")).toBeNull();
    expect(validateMatchDateRange("2027-03-14", "2027-03-20")).toBeNull();

    expect(validateMatchDateRange("2027-03-21", "2027-03-14")).toBe(
      "Başlangıç tarihi bitiş tarihinden sonra olamaz.",
    );
    expect(validateMatchDateRange("2027-02-30", "2027-03-14")).toBe(
      "Geçerli bir tarih seçin (YYYY-AA-GG).",
    );
    expect(validateMatchDateRange("0002-03-10", "2027-03-14")).toBe(
      "Geçerli bir tarih seçin (YYYY-AA-GG).",
    );
  });
});
