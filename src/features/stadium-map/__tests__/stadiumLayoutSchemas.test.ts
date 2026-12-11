import { describe, expect, it } from "vitest";
import {
  parseVenueLayoutJson,
  stadiumLayoutSchema,
  type StadiumLayoutV1,
} from "../schemas/stadiumLayoutSchemas";

function createValidV1Layout(): StadiumLayoutV1 {
  return {
    version: 1,
    venueName: "Örnek Süper Lig Stadyumu",
    viewBox: { width: 1000, height: 700 },
    pitch: { x: 250, y: 210, width: 500, height: 280 },
    stands: [
      { id: "KUZEY", label: "Kuzey Tribünü" },
      { id: "GUNEY", label: "Güney Tribünü" },
    ],
    blocks: [
      {
        stand: "KUZEY",
        sectionCode: "KUZEY-101",
        displayName: "Kuzey Alt 101",
        polygon: [
          [200, 40],
          [400, 40],
          [400, 140],
          [200, 140],
        ],
        defaultPrice: 850,
        isGeneralAdmission: false,
        rows: [
          { rowLabel: "A", seatCount: 20, priceOverride: 1000 },
          { rowLabel: "B", seatCount: 22 },
        ],
      },
      {
        stand: "GUNEY",
        sectionCode: "GUNEY-GA",
        displayName: "Güney Kale Arkası",
        polygon: [
          [200, 560],
          [400, 560],
          [400, 660],
          [200, 660],
        ],
        defaultPrice: 550,
        isGeneralAdmission: true,
        generalAdmissionCapacity: 500,
        rows: [],
      },
    ],
  };
}

describe("stadiumLayoutSchemas", () => {
  it("geçerli v1 stadyum şemasını (sıralı + Genel Giriş blokları) source: v1 ile ayrıştırır", () => {
    const valid = createValidV1Layout();
    const result = parseVenueLayoutJson(JSON.stringify(valid));

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.source).toBe("v1");
      expect(result.layout.venueName).toBe("Örnek Süper Lig Stadyumu");
      expect(result.layout.blocks).toHaveLength(2);
    }
  });

  it("mükerrer sectionCode, mükerrer rowLabel ve tanımsız tribün referansını reddeder", () => {
    const duplicateSection = createValidV1Layout();
    duplicateSection.blocks[1]!.sectionCode = "KUZEY-101";
    expect(stadiumLayoutSchema.safeParse(duplicateSection).success).toBe(false);

    const duplicateRow = createValidV1Layout();
    duplicateRow.blocks[0]!.rows.push({ rowLabel: "A", seatCount: 15 });
    expect(stadiumLayoutSchema.safeParse(duplicateRow).success).toBe(false);

    const missingStand = createValidV1Layout();
    missingStand.blocks[0]!.stand = "VIP";
    expect(stadiumLayoutSchema.safeParse(missingStand).success).toBe(false);
  });

  it("Genel Giriş ve sıralı blok kısıtlarını, poligon noktalarını, fiyatı ve 50 karakter sınırını doğrular", () => {
    const gaWithRows = createValidV1Layout();
    gaWithRows.blocks[1]!.rows = [{ rowLabel: "A", seatCount: 10 }];
    expect(stadiumLayoutSchema.safeParse(gaWithRows).success).toBe(false);

    const gaWithoutCapacity = createValidV1Layout();
    delete gaWithoutCapacity.blocks[1]!.generalAdmissionCapacity;
    expect(stadiumLayoutSchema.safeParse(gaWithoutCapacity).success).toBe(false);

    const seatedWithoutRows = createValidV1Layout();
    seatedWithoutRows.blocks[0]!.rows = [];
    expect(stadiumLayoutSchema.safeParse(seatedWithoutRows).success).toBe(false);

    const badPolygon = createValidV1Layout();
    badPolygon.blocks[0]!.polygon = [
      [10, 10],
      [20, 20],
    ];
    expect(stadiumLayoutSchema.safeParse(badPolygon).success).toBe(false);

    const negativePrice = createValidV1Layout();
    negativePrice.blocks[0]!.defaultPrice = -10;
    expect(stadiumLayoutSchema.safeParse(negativePrice).success).toBe(false);

    const overLimitSeatCode = createValidV1Layout();
    overLimitSeatCode.blocks[0]!.sectionCode = "A".repeat(40);
    overLimitSeatCode.blocks[0]!.rows[0]!.rowLabel = "B".repeat(12);
    expect(stadiumLayoutSchema.safeParse(overLimitSeatCode).success).toBe(false);
  });

  it("backend DataInitializer Zorlu PSM legacy JSON formatını çökmeden v1 şemasına dönüştürür", () => {
    const legacyZorlu = JSON.stringify({
      venueName: "Zorlu PSM",
      sections: [
        { name: "VIP", rows: 10, seatsPerRow: 20 },
        { name: "Main Floor", rows: 30, seatsPerRow: 50 },
        { name: "Balcony", rows: 20, seatsPerRow: 40 },
      ],
    });

    const result = parseVenueLayoutJson(legacyZorlu);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.source).toBe("legacy");
    expect(result.layout.venueName).toBe("Zorlu PSM");
    expect(result.layout.blocks).toHaveLength(3);

    const vip = result.layout.blocks[0]!;
    expect(vip.stand).toBe("VIP");
    expect(vip.sectionCode).toBe("VIP");
    expect(vip.defaultPrice).toBe(0);
    expect(vip.rows).toHaveLength(10);
    expect(vip.rows[9]?.rowLabel).toBe("J");

    const mainFloor = result.layout.blocks[1]!;
    expect(mainFloor.sectionCode).toBe("Main Floor");
    expect(mainFloor.rows).toHaveLength(30);
    expect(mainFloor.rows[26]?.rowLabel).toBe("AA");
    expect(mainFloor.rows[29]?.rowLabel).toBe("AD");
    expect(mainFloor.polygon.length).toBeGreaterThanOrEqual(3);
  });

  it("legacy rows: 0 olan bölümü Genel Giriş bloğuna çevirir", () => {
    const legacyGa = JSON.stringify({
      venueName: "Açık Hava",
      sections: [{ name: "Saha İçi Ayakta", rows: 0, seatsPerRow: 350 }],
    });

    const result = parseVenueLayoutJson(legacyGa);
    expect(result.ok).toBe(true);
    if (result.ok) {
      const block = result.layout.blocks[0]!;
      expect(block.isGeneralAdmission).toBe(true);
      expect(block.generalAdmissionCapacity).toBe(350);
      expect(block.rows).toHaveLength(0);
    }
  });

  it("boş metin, bozuk JSON, dizi kökü ve geçersiz v1 verisinde exception fırlatmadan ok: false döner", () => {
    expect(parseVenueLayoutJson("").ok).toBe(false);
    expect(parseVenueLayoutJson("{bozuk-json").ok).toBe(false);
    expect(parseVenueLayoutJson("[]").ok).toBe(false);

    const brokenV1 = parseVenueLayoutJson(
      JSON.stringify({ version: 1, venueName: "Eksik" }),
    );
    expect(brokenV1.ok).toBe(false);
    if (!brokenV1.ok) {
      expect(brokenV1.issues.length).toBeGreaterThan(0);
    }
  });
});
