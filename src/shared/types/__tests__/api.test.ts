import { describe, expect, it } from "vitest";
import { normalizePageResponse, type PageResponse } from "../api";

describe("normalizePageResponse", () => {
  it("first ve last alanlarını doğrudan korur", () => {
    const raw: PageResponse<string> = {
      content: ["GS - FB"],
      pageNumber: 0,
      pageSize: 10,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    };

    expect(normalizePageResponse(raw)).toEqual({
      content: ["GS - FB"],
      pageNumber: 0,
      pageSize: 10,
      totalElements: 1,
      totalPages: 1,
      first: true,
      last: true,
    });
  });

  it("Jackson isFirst ve isLast alanlarını first/last olarak normalize eder", () => {
    const raw: PageResponse<number> = {
      content: [1, 2],
      pageNumber: 1,
      pageSize: 2,
      totalElements: 6,
      totalPages: 3,
      isFirst: false,
      isLast: false,
    };

    const normalized = normalizePageResponse(raw);
    expect(normalized.first).toBe(false);
    expect(normalized.last).toBe(false);
  });

  it("first/isFirst veya last/isLast gelmediğinde pageNumber ve totalPages üzerinden hesaplar", () => {
    const emptyPage: PageResponse<string> = {
      content: [],
      pageNumber: 0,
      pageSize: 20,
      totalElements: 0,
      totalPages: 0,
    };

    expect(normalizePageResponse(emptyPage)).toMatchObject({
      first: true,
      last: true,
    });

    const lastPage: PageResponse<string> = {
      content: ["BJK - TS"],
      pageNumber: 2,
      pageSize: 10,
      totalElements: 21,
      totalPages: 3,
    };

    expect(normalizePageResponse(lastPage)).toMatchObject({
      first: false,
      last: true,
    });
  });
});
