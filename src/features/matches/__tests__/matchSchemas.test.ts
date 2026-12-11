import { describe, expect, it } from "vitest";
import type { EventResponseDto } from "@/shared/types";
import {
  deriveTeamCode,
  eventReportSchema,
  isDerbyMatch,
  isValidMatchId,
  matchIdSchema,
  parseAvailableSeatCount,
  parseMatchAttributes,
  REPORT_REASON_VALUES,
  splitEventNameIntoTeams,
  superLigMatchAttributesSchema,
} from "../schemas/matchSchemas";

function createEventInput(
  overrides: Partial<Pick<EventResponseDto, "name" | "eventDetails">> = {},
): Pick<EventResponseDto, "name" | "eventDetails"> {
  return {
    name: "Galatasaray - Fenerbahçe",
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
        minPriceTry: 1450,
        isDerby: true,
      },
    },
    ...overrides,
  };
}

describe("matchSchemas (Zod v4 & Fallback Ayrıştırıcısı)", () => {
  it("geçerli SuperLigMatchAttributes yapısını eksiksiz ve tip-güvenli ayrıştırır", () => {
    const parsed = parseMatchAttributes(createEventInput());

    expect(parsed).toEqual({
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
      isStructured: true,
    });
  });

  it("string olarak gelen matchWeek değerini coerce edip minPriceTry yoksa null bırakır", () => {
    const result = superLigMatchAttributesSchema.parse({
      league: "Trendyol Süper Lig",
      matchWeek: "25",
      homeTeam: "Beşiktaş",
      awayTeam: "Göztepe",
    });

    expect(result.sport).toBe("FOOTBALL");
    expect(result.matchWeek).toBe(25);
    expect(result.minPriceTry).toBeUndefined();
  });

  it("extraAttributes eksik, null veya bozuk olduğunda EventResponseDto.name üzerinden fallback üretir", () => {
    const hyphenMatch = parseMatchAttributes({
      name: "Beşiktaş - Trabzonspor",
      eventDetails: null,
    });
    expect(hyphenMatch.isStructured).toBe(false);
    expect(hyphenMatch.homeTeam).toBe("Beşiktaş");
    expect(hyphenMatch.awayTeam).toBe("Trabzonspor");
    expect(hyphenMatch.homeTeamCode).toBe("BJK");
    expect(hyphenMatch.awayTeamCode).toBe("TS");
    expect(hyphenMatch.isDerby).toBe(true);
    expect(hyphenMatch.minPriceTry).toBeNull();
    expect(hyphenMatch.league).toBe("Trendyol Süper Lig");

    const vsMatch = parseMatchAttributes({
      name: "Fenerbahçe vs Göztepe",
      eventDetails: {
        extraAttributes: {
          league: "Trendyol Süper Lig",
          matchWeek: "invalid-week",
        },
      },
    });
    expect(vsMatch.isStructured).toBe(false);
    expect(vsMatch.homeTeam).toBe("Fenerbahçe");
    expect(vsMatch.awayTeam).toBe("Göztepe");
    expect(vsMatch.homeTeamCode).toBe("FB");
    expect(vsMatch.awayTeamCode).toBe("GÖZ");
    expect(vsMatch.isDerby).toBe(false);
    expect(vsMatch.matchWeek).toBeNull();

    const emDashMatch = parseMatchAttributes({
      name: "Galatasaray — Başakşehir",
      eventDetails: { extraAttributes: {} },
    });
    expect(emDashMatch.homeTeam).toBe("Galatasaray");
    expect(emDashMatch.awayTeam).toBe("Başakşehir");
    expect(emDashMatch.homeTeamCode).toBe("GS");
    expect(emDashMatch.awayTeamCode).toBe("BFK");

    const plainTitle = splitEventNameIntoTeams("Özel Kupa Finali");
    expect(plainTitle).toEqual({
      homeTeam: "Özel Kupa Finali",
      awayTeam: "Deplasman",
    });
  });

  it("Büyük Dörtlü karşılaşmalarını otomatik derbi işaretler, açık isDerby=false önceliğini korur", () => {
    expect(isDerbyMatch("GS", "BJK")).toBe(true);
    expect(isDerbyMatch("FB", "GOZ")).toBe(false);
    expect(isDerbyMatch("GS", "FB", false)).toBe(false);
    expect(deriveTeamCode("Eyüpspor")).toBe("EYU");
  });

  it("parseAvailableSeatCount düz sayı ve DTO nesnelerini doğrular, negatif/bozuk veriyi reddeder", () => {
    expect(parseAvailableSeatCount(1840)).toBe(1840);
    expect(parseAvailableSeatCount(0)).toBe(0);
    expect(parseAvailableSeatCount({ availableCount: 420 })).toBe(420);
    expect(parseAvailableSeatCount({ availableSeats: 125 })).toBe(125);
    expect(parseAvailableSeatCount({ count: 90 })).toBe(90);

    expect(() => parseAvailableSeatCount(-1)).toThrow();
    expect(() => parseAvailableSeatCount({})).toThrow();
    expect(() => parseAvailableSeatCount("1840")).toThrow();
  });

  it("matchIdSchema ve isValidMatchId geçerli UUID'leri kabul eder, geçersiz dizgeleri reddeder", () => {
    expect(isValidMatchId("11111111-1111-4111-8111-111111111111")).toBe(true);
    expect(isValidMatchId("  AAAAAAAA-BBBB-CCCC-DDDD-EEEEEEEEEEEE  ")).toBe(
      true,
    );
    expect(
      matchIdSchema.parse("  11111111-1111-4111-8111-111111111111  "),
    ).toBe("11111111-1111-4111-8111-111111111111");

    expect(isValidMatchId("")).toBe(false);
    expect(isValidMatchId("gecersiz-id")).toBe(false);
    expect(isValidMatchId("12345")).toBe(false);
  });

  it("eventReportSchema 5 backend bildirim nedenini (OTHER dahil) ve trimli 10-1000 karakter kuralını doğrular", () => {
    for (const reason of REPORT_REASON_VALUES) {
      const valid = eventReportSchema.safeParse({
        reason,
        description: "  Stadyum ve kulüp duyurusu arasında uyuşmazlık var.  ",
      });
      expect(valid.success).toBe(true);
      if (valid.success) {
        expect(valid.data.reason).toBe(reason);
        expect(valid.data.description).toBe(
          "Stadyum ve kulüp duyurusu arasında uyuşmazlık var.",
        );
      }
    }

    expect(
      eventReportSchema.safeParse({
        reason: "INVALID_REASON",
        description: "Geçerli uzunlukta açıklama metni.",
      }).success,
    ).toBe(false);

    expect(
      eventReportSchema.safeParse({
        reason: "FAKE_EVENT",
        description: "   kısa   ",
      }).success,
    ).toBe(false);

    expect(
      eventReportSchema.safeParse({
        reason: "OTHER",
        description: "a".repeat(1001),
      }).success,
    ).toBe(false);
  });
});
