import { describe, expect, it } from "vitest";
import {
  calculateBlockMetrics,
  calculateLayoutMetrics,
  generateBlockSeatLayout,
  getPolygonCentroid,
  layoutToBulkSeatsRequest,
  polygonToSvgPoints,
  validateLayoutAgainstCapacity,
} from "../lib/layoutGeometry";
import { isValidSeatCodeLength } from "../lib/seatCodeParser";
import {
  STADIUM_TEMPLATES,
  createStadiumTemplate,
  findStadiumTemplateByVenueName,
} from "../lib/stadiumTemplates";
import {
  stadiumLayoutSchema,
  type StadiumBlock,
  type StadiumLayoutV1,
} from "../schemas/stadiumLayoutSchemas";

const SAMPLE_SEATED_BLOCK: StadiumBlock = {
  stand: "VIP",
  sectionCode: "VIP-101",
  displayName: "VIP Loca 101",
  polygon: [
    [190, 220],
    [245, 220],
    [245, 340],
    [190, 340],
  ],
  defaultPrice: 3000,
  isGeneralAdmission: false,
  rows: [
    { rowLabel: "A", seatCount: 4, priceOverride: 4200 },
    { rowLabel: "B", seatCount: 6 },
  ],
};

const SAMPLE_GA_BLOCK: StadiumBlock = {
  stand: "GUNEY",
  sectionCode: "GUNEY-GA",
  displayName: "Güney Kale Arkası",
  polygon: [
    [220, 528],
    [320, 528],
    [320, 600],
    [220, 600],
  ],
  defaultPrice: 600,
  isGeneralAdmission: true,
  generalAdmissionCapacity: 10,
  rows: [],
};

const SAMPLE_LAYOUT: StadiumLayoutV1 = {
  version: 1,
  venueName: "Test Stadyumu",
  viewBox: { width: 1000, height: 700 },
  pitch: { x: 260, y: 220, width: 480, height: 260 },
  stands: [
    { id: "VIP", label: "VIP Tribün" },
    { id: "GUNEY", label: "Güney Tribünü" },
  ],
  blocks: [SAMPLE_SEATED_BLOCK, SAMPLE_GA_BLOCK],
};

describe("layoutGeometry", () => {
  it("sıralı bloklar için yerel 2D koordinatları hizalı ve priceOverride dikkate alarak üretir", () => {
    const generated = generateBlockSeatLayout(SAMPLE_SEATED_BLOCK);

    expect(generated.totalSeats).toBe(10);
    expect(generated.rowLabels).toHaveLength(2);
    expect(generated.rowLabels[0]?.rowLabel).toBe("A");
    expect(generated.rowLabels[1]?.rowLabel).toBe("B");

    const rowASeats = generated.seats.filter((s) => s.rowLabel === "A");
    const rowBSeats = generated.seats.filter((s) => s.rowLabel === "B");
    expect(rowASeats).toHaveLength(4);
    expect(rowBSeats).toHaveLength(6);

    // Sıra A (4 koltuk) daha geniş olan Sıra B (6 koltuk) eksenine ortalanır
    expect(rowASeats[0]!.x).toBeGreaterThan(rowBSeats[0]!.x);
    expect(rowASeats[0]?.seatCode).toBe("VIP-101-A-1");
    expect(rowASeats[0]?.defaultPrice).toBe(4200);
    expect(rowBSeats[0]?.defaultPrice).toBe(3000);
    expect(generated.width).toBeGreaterThan(0);
    expect(generated.height).toBeGreaterThan(0);
  });

  it("Genel Giriş blokları için rowLabel: null ile ızgara koordinatları üretir", () => {
    const generated = generateBlockSeatLayout(SAMPLE_GA_BLOCK, { gaColumns: 5 });

    expect(generated.totalSeats).toBe(10);
    expect(generated.rowLabels).toHaveLength(0);
    expect(generated.seats[0]?.seatCode).toBe("GUNEY-GA-1");
    expect(generated.seats[0]?.rowLabel).toBeNull();
    expect(generated.seats[0]?.isGeneralAdmission).toBe(true);
    expect(generated.seats[9]?.seatCode).toBe("GUNEY-GA-10");
    // 5 sütunlu ızgarada 6. koltuk ikinci satıra iner
    expect(generated.seats[5]!.y).toBeGreaterThan(generated.seats[0]!.y);
  });

  it("blok/kroki metriklerini ve venue.capacity doğrulamasını eksiksiz hesaplar", () => {
    const blockMetrics = calculateBlockMetrics(SAMPLE_SEATED_BLOCK);
    expect(blockMetrics.totalSeats).toBe(10);
    expect(blockMetrics.minPrice).toBe(3000);
    expect(blockMetrics.maxPrice).toBe(4200);

    const layoutMetrics = calculateLayoutMetrics(SAMPLE_LAYOUT);
    expect(layoutMetrics.totalSeats).toBe(20);
    expect(layoutMetrics.blockCount).toBe(2);
    expect(layoutMetrics.minPrice).toBe(600);
    expect(layoutMetrics.maxPrice).toBe(4200);
    expect(layoutMetrics.byStand.VIP.totalSeats).toBe(10);
    expect(layoutMetrics.byStand.GUNEY.totalSeats).toBe(10);
    expect(layoutMetrics.byStand.KUZEY.totalSeats).toBe(0);

    expect(validateLayoutAgainstCapacity(SAMPLE_LAYOUT, 25)).toEqual({
      totalSeats: 20,
      venueCapacity: 25,
      isWithinCapacity: true,
      overflowCount: 0,
    });
    expect(validateLayoutAgainstCapacity(SAMPLE_LAYOUT, 15)).toEqual({
      totalSeats: 20,
      venueCapacity: 15,
      isWithinCapacity: false,
      overflowCount: 5,
    });
    expect(validateLayoutAgainstCapacity(SAMPLE_LAYOUT, null)).toEqual({
      totalSeats: 20,
      venueCapacity: null,
      isWithinCapacity: true,
      overflowCount: 0,
    });
  });

  it("layoutToBulkSeatsRequest sıralı bloklarda açık rows[], GA bloklarda rowCount: 0 üretir", () => {
    const dto = layoutToBulkSeatsRequest("event-123", SAMPLE_LAYOUT);

    expect(dto.eventId).toBe("event-123");
    expect(dto.sections).toHaveLength(2);

    const vipSection = dto.sections?.[0];
    expect(vipSection).toEqual({
      sectionCode: "VIP-101",
      price: 3000,
      rows: [
        { rowLabel: "A", seatCount: 4, price: 4200 },
        { rowLabel: "B", seatCount: 6 },
      ],
    });

    const gaSection = dto.sections?.[1];
    expect(gaSection).toEqual({
      sectionCode: "GUNEY-GA",
      rowCount: 0,
      seatsPerRow: 10,
      price: 600,
    });

    expect(() => layoutToBulkSeatsRequest("   ", SAMPLE_LAYOUT)).toThrow(
      RangeError,
    );
  });

  it("SVG poligon ağırlık merkezi ve points dizesini doğru hesaplar", () => {
    const rect = [
      [100, 200],
      [300, 200],
      [300, 400],
      [100, 400],
    ] as const;

    expect(getPolygonCentroid(rect)).toEqual([200, 300]);
    expect(polygonToSvgPoints(rect)).toBe("100,200 300,200 300,400 100,400");
    expect(getPolygonCentroid([])).toEqual([0, 0]);
  });
});

describe("stadiumTemplates", () => {
  it("4 gerçek Süper Lig stadyum şablonunun tamamı Zod, kapasite ve 50 karakter seatCode sınırından geçer", () => {
    expect(STADIUM_TEMPLATES).toHaveLength(4);

    for (const summary of STADIUM_TEMPLATES) {
      const layout = stadiumLayoutSchema.parse(
        createStadiumTemplate(summary.id),
      );
      const metrics = calculateLayoutMetrics(layout);
      const capacityCheck = validateLayoutAgainstCapacity(
        layout,
        summary.catalogCapacity,
      );

      expect(metrics.totalSeats).toBe(summary.templateSeats);
      expect(metrics.blockCount).toBe(summary.blockCount);
      expect(capacityCheck.isWithinCapacity).toBe(true);
      expect(metrics.byStand.VIP.blockCount).toBeGreaterThan(0);
      expect(metrics.byStand.MISAFIR.blockCount).toBeGreaterThan(0);

      const gaBlocks = layout.blocks.filter((b) => b.isGeneralAdmission);
      expect(gaBlocks.length).toBeGreaterThanOrEqual(1);

      const bulkDto = layoutToBulkSeatsRequest("evt-superlig", layout);
      expect(bulkDto.sections).toHaveLength(layout.blocks.length);

      // Her bloktan üretilen en son koltuk kodunun PostgreSQL VARCHAR(50) sınırında kaldığını doğrula
      for (const block of layout.blocks) {
        const generated = generateBlockSeatLayout(block);
        const lastSeat = generated.seats[generated.seats.length - 1];
        expect(lastSeat).toBeDefined();
        if (lastSeat) {
          expect(isValidSeatCodeLength(lastSeat.seatCode)).toBe(true);
        }
      }
    }
  });

  it("mekan adı ve takma adlarından uygun Süper Lig şablonunu bulur", () => {
    expect(findStadiumTemplateByVenueName("RAMS Park")).toBe("rams-park");
    expect(
      findStadiumTemplateByVenueName("Ali Sami Yen Spor Kompleksi"),
    ).toBe("rams-park");
    expect(
      findStadiumTemplateByVenueName("Fenerbahçe Şükrü Saracoğlu"),
    ).toBe("ulker-stadyumu");
    expect(findStadiumTemplateByVenueName("Beşiktaş Park")).toBe(
      "tupras-stadyumu",
    );
    expect(findStadiumTemplateByVenueName("Şenol Güneş Spor Kompleksi")).toBe(
      "papara-park",
    );
    expect(findStadiumTemplateByVenueName("Bilinmeyen Saha")).toBeUndefined();
  });
});
