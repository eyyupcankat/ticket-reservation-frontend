import { describe, expect, it } from "vitest";
import {
  MAX_SEAT_CODE_LENGTH,
  buildSeatCode,
  getMaxSeatCodeLengthForBlock,
  indexToRowLabel,
  isLikelyRowLabel,
  isValidSeatCodeLength,
  parseSeatCode,
} from "../lib/seatCodeParser";

describe("seatCodeParser", () => {
  describe("indexToRowLabel", () => {
    it("1-tabanlı sıra indeksini backend SeatGenerationServiceImpl.getRowLetter ile birebir üretir", () => {
      expect(indexToRowLabel(1)).toBe("A");
      expect(indexToRowLabel(26)).toBe("Z");
      expect(indexToRowLabel(27)).toBe("AA");
      expect(indexToRowLabel(28)).toBe("AB");
      expect(indexToRowLabel(52)).toBe("AZ");
      expect(indexToRowLabel(53)).toBe("BA");
      expect(indexToRowLabel(702)).toBe("ZZ");
      expect(indexToRowLabel(703)).toBe("AAA");
    });

    it("0, negatif veya tam sayı olmayan değerlerde RangeError fırlatır", () => {
      expect(() => indexToRowLabel(0)).toThrow(RangeError);
      expect(() => indexToRowLabel(-5)).toThrow(RangeError);
      expect(() => indexToRowLabel(1.5)).toThrow(RangeError);
      expect(() => indexToRowLabel(Number.NaN)).toThrow(RangeError);
    });
  });

  describe("buildSeatCode & isValidSeatCodeLength", () => {
    it("sıralı ve Genel Giriş koltuk kodlarını yalnızca trim uygulayarak üretir", () => {
      expect(buildSeatCode("  KUZEY-101 ", " A ", 14)).toBe("KUZEY-101-A-14");
      expect(buildSeatCode("Main Floor", "B", 7)).toBe("Main Floor-B-7");
      expect(buildSeatCode("GA", null, 12)).toBe("GA-12");
      expect(buildSeatCode("GUNEY-GA", "   ", 45)).toBe("GUNEY-GA-45");
    });

    it("boş sectionCode veya geçersiz koltuk numarasında RangeError fırlatır", () => {
      expect(() => buildSeatCode("   ", "A", 1)).toThrow(RangeError);
      expect(() => buildSeatCode("KUZEY-101", "A", 0)).toThrow(RangeError);
      expect(() => buildSeatCode("KUZEY-101", "A", -3)).toThrow(RangeError);
      expect(() => buildSeatCode("KUZEY-101", "A", 1.2)).toThrow(RangeError);
    });

    it("PostgreSQL VARCHAR(50) sınırını tam olarak 50 ve 51 karakterde doğrular", () => {
      expect(MAX_SEAT_CODE_LENGTH).toBe(50);
      expect(isValidSeatCodeLength("")).toBe(false);
      expect(isValidSeatCodeLength("A".repeat(50))).toBe(true);
      expect(isValidSeatCodeLength("A".repeat(51))).toBe(false);
    });
  });

  describe("isLikelyRowLabel", () => {
    it("harf ve R+sayı sıra etiketlerini sayısal blok kodlarından ayırt eder", () => {
      expect(isLikelyRowLabel("A")).toBe(true);
      expect(isLikelyRowLabel("AA")).toBe(true);
      expect(isLikelyRowLabel("R01")).toBe(true);
      expect(isLikelyRowLabel("101")).toBe(false);
      expect(isLikelyRowLabel("")).toBe(false);
    });
  });

  describe("parseSeatCode", () => {
    it("tireli sectionCode içeren sıralı koltuk kodlarını sağdan sola doğru ayrıştırır", () => {
      expect(parseSeatCode("KUZEY-101-A-14")).toEqual({
        seatCode: "KUZEY-101-A-14",
        sectionCode: "KUZEY-101",
        rowLabel: "A",
        seatNumber: 14,
        isGeneralAdmission: false,
      });

      expect(parseSeatCode("BATI-UST-202-AA-9")).toEqual({
        seatCode: "BATI-UST-202-AA-9",
        sectionCode: "BATI-UST-202",
        rowLabel: "AA",
        seatNumber: 9,
        isGeneralAdmission: false,
      });

      expect(parseSeatCode("VIP-101-R01-3")).toEqual({
        seatCode: "VIP-101-R01-3",
        sectionCode: "VIP-101",
        rowLabel: "R01",
        seatNumber: 3,
        isGeneralAdmission: false,
      });
    });

    it("Genel Giriş ve düz mod koltuk kodlarını rowLabel: null olarak ayrıştırır", () => {
      expect(parseSeatCode("KUZEY-101-12")).toEqual({
        seatCode: "KUZEY-101-12",
        sectionCode: "KUZEY-101",
        rowLabel: null,
        seatNumber: 12,
        isGeneralAdmission: true,
      });

      expect(parseSeatCode("GA-12")).toEqual({
        seatCode: "GA-12",
        sectionCode: "GA",
        rowLabel: null,
        seatNumber: 12,
        isGeneralAdmission: true,
      });

      expect(parseSeatCode("SEAT-1")).toEqual({
        seatCode: "SEAT-1",
        sectionCode: "SEAT",
        rowLabel: null,
        seatNumber: 1,
        isGeneralAdmission: true,
      });
    });

    it("legacy DataInitializer boşluklu bölüm adlarını destekler", () => {
      expect(parseSeatCode("Main Floor-A-1")).toEqual({
        seatCode: "Main Floor-A-1",
        sectionCode: "Main Floor",
        rowLabel: "A",
        seatNumber: 1,
        isGeneralAdmission: false,
      });
    });

    it("knownSectionCodes verildiğinde en uzun önek (longest-prefix) eşleştirmesi ile belirsizliği çözer", () => {
      const known = ["KUZEY", "KUZEY-VIP", "KUZEY-VIP-101"];

      expect(parseSeatCode("KUZEY-VIP-101-14", known)).toEqual({
        seatCode: "KUZEY-VIP-101-14",
        sectionCode: "KUZEY-VIP-101",
        rowLabel: null,
        seatNumber: 14,
        isGeneralAdmission: true,
      });

      expect(parseSeatCode("KUZEY-VIP-101-1B-14", known)).toEqual({
        seatCode: "KUZEY-VIP-101-1B-14",
        sectionCode: "KUZEY-VIP-101",
        rowLabel: "1B",
        seatNumber: 14,
        isGeneralAdmission: false,
      });
    });

    it("hatalı veya eksik biçimli koltuk kodlarında null döner", () => {
      expect(parseSeatCode("")).toBeNull();
      expect(parseSeatCode("   ")).toBeNull();
      expect(parseSeatCode("KUZEY")).toBeNull();
      expect(parseSeatCode("KUZEY-101-A-0")).toBeNull();
      expect(parseSeatCode("KUZEY-101-A-abc")).toBeNull();
      expect(parseSeatCode("KUZEY--1")).toBeNull();
      expect(parseSeatCode("-A-1")).toBeNull();
    });

    it("getMaxSeatCodeLengthForBlock 50K nesne ayırmadan en uzun seatCode boyunu hesaplar", () => {
      expect(
        getMaxSeatCodeLengthForBlock({
          sectionCode: "KUZEY-101",
          rows: [
            { rowLabel: "A", seatCount: 9 },
            { rowLabel: "AA", seatCount: 50 },
          ],
        }),
      ).toBe("KUZEY-101-AA-50".length);

      expect(
        getMaxSeatCodeLengthForBlock({
          sectionCode: "GUNEY-GA",
          isGeneralAdmission: true,
          generalAdmissionCapacity: 1400,
          rows: [],
        }),
      ).toBe("GUNEY-GA-1400".length);
    });
  });
});
