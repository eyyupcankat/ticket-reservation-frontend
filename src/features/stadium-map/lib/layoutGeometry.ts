/**
 * Stadyum geometri motoru, kapasite/fiyat metrik hesaplayıcısı ve `POST /api/v1/seats/bulk` dönüştürücüsü.
 *
 * Performans & Mimari İlkeleri:
 * - MongoDB `layoutJson` yalnızca blok poligonları ve sıra tanımlarını tutar; 50.000 koltuğun
 *   `(x, y)` koordinatları asla veritabanında saklanmaz.
 * - `generateBlockSeatLayout()` yalnızca Zoom 2 Canvas açıldığında tıklanan tek bir blok
 *   (~500–1.500 koltuk) için anlık yerel 2D koordinat üretir.
 * - `layoutToBulkSeatsRequest()` ise organizatörün tasarladığı krokiden PostgreSQL
 *   `SeatGenerationServiceImpl` ile %100 deterministik `SeatBulkCreateRequestDto` üretir.
 */

import type {
  SeatBulkCreateRequestDto,
  SeatRowSpecDto,
  SeatSectionSpecDto,
} from "@/shared/types";
import {
  STAND_TYPES,
  type Point2D,
  type StadiumBlock,
  type StadiumLayoutV1,
  type StandType,
} from "../schemas/stadiumLayoutSchemas";
import { buildSeatCode } from "./seatCodeParser";

export interface BlockSeatCoordinateOptions {
  seatRadius?: number;
  seatGapX?: number;
  seatGapY?: number;
  paddingX?: number;
  paddingY?: number;
  gaColumns?: number;
}

export interface GeneratedSeatNode {
  seatCode: string;
  sectionCode: string;
  rowLabel: string | null;
  seatNumber: number;
  x: number;
  y: number;
  defaultPrice: number;
  isGeneralAdmission: boolean;
}

export interface GeneratedRowLabel {
  rowLabel: string;
  rowIndex: number;
  y: number;
  seatCount: number;
}

export interface GeneratedBlockSeatLayout {
  sectionCode: string;
  displayName: string;
  width: number;
  height: number;
  totalSeats: number;
  seatRadius: number;
  seats: GeneratedSeatNode[];
  rowLabels: GeneratedRowLabel[];
}

export interface BlockMetrics {
  sectionCode: string;
  displayName: string;
  stand: StandType;
  totalSeats: number;
  minPrice: number;
  maxPrice: number;
  rowCount: number;
  isGeneralAdmission: boolean;
}

export interface StandMetrics {
  totalSeats: number;
  blockCount: number;
  minPrice: number;
  maxPrice: number;
}

export interface LayoutMetrics {
  totalSeats: number;
  blockCount: number;
  minPrice: number;
  maxPrice: number;
  byStand: Record<StandType, StandMetrics>;
  blocks: BlockMetrics[];
}

export interface CapacityValidationResult {
  totalSeats: number;
  venueCapacity: number | null;
  isWithinCapacity: boolean;
  overflowCount: number;
}

const DEFAULT_SEAT_RADIUS = 8;
const DEFAULT_SEAT_GAP_X = 24;
const DEFAULT_SEAT_GAP_Y = 26;
const DEFAULT_PADDING_X = 48;
const DEFAULT_PADDING_Y = 36;

/**
 * Yalnızca seçilen tek blok için Zoom 2 `react-konva` Canvas sahnesinde kullanılacak
 * yerel 2D `(x, y)` koltuk koordinatlarını deterministik olarak hesaplar.
 */
export function generateBlockSeatLayout(
  block: StadiumBlock,
  options: BlockSeatCoordinateOptions = {},
): GeneratedBlockSeatLayout {
  const seatRadius = options.seatRadius ?? DEFAULT_SEAT_RADIUS;
  const seatGapX = options.seatGapX ?? DEFAULT_SEAT_GAP_X;
  const seatGapY = options.seatGapY ?? DEFAULT_SEAT_GAP_Y;
  const paddingX = options.paddingX ?? DEFAULT_PADDING_X;
  const paddingY = options.paddingY ?? DEFAULT_PADDING_Y;
  const cleanSection = block.sectionCode.trim();

  if (block.isGeneralAdmission) {
    const capacity = block.generalAdmissionCapacity ?? 0;
    if (capacity <= 0) {
      return {
        sectionCode: cleanSection,
        displayName: block.displayName,
        width: paddingX * 2,
        height: paddingY * 2,
        totalSeats: 0,
        seatRadius,
        seats: [],
        rowLabels: [],
      };
    }

    const cols =
      options.gaColumns ?? Math.min(25, Math.max(1, Math.ceil(Math.sqrt(capacity))));
    const rowCount = Math.ceil(capacity / cols);
    const contentWidth = (cols - 1) * seatGapX + seatRadius * 2;
    const width = paddingX * 2 + contentWidth;
    const height =
      paddingY * 2 + Math.max(0, rowCount - 1) * seatGapY + seatRadius * 2;

    const seats: GeneratedSeatNode[] = [];
    for (let i = 0; i < capacity; i += 1) {
      const col = i % cols;
      const rowIdx = Math.floor(i / cols);
      const seatNumber = i + 1;
      const x = paddingX + seatRadius + col * seatGapX;
      const y = paddingY + seatRadius + rowIdx * seatGapY;

      seats.push({
        seatCode: buildSeatCode(cleanSection, null, seatNumber),
        sectionCode: cleanSection,
        rowLabel: null,
        seatNumber,
        x,
        y,
        defaultPrice: block.defaultPrice,
        isGeneralAdmission: true,
      });
    }

    return {
      sectionCode: cleanSection,
      displayName: block.displayName,
      width,
      height,
      totalSeats: capacity,
      seatRadius,
      seats,
      rowLabels: [],
    };
  }

  if (block.rows.length === 0) {
    return {
      sectionCode: cleanSection,
      displayName: block.displayName,
      width: paddingX * 2,
      height: paddingY * 2,
      totalSeats: 0,
      seatRadius,
      seats: [],
      rowLabels: [],
    };
  }

  let maxSeatCount = 1;
  for (const row of block.rows) {
    if (row.seatCount > maxSeatCount) {
      maxSeatCount = row.seatCount;
    }
  }

  const contentWidth = (maxSeatCount - 1) * seatGapX + seatRadius * 2;
  const width = paddingX * 2 + contentWidth;
  const height =
    paddingY * 2 + Math.max(0, block.rows.length - 1) * seatGapY + seatRadius * 2;

  const seats: GeneratedSeatNode[] = [];
  const rowLabels: GeneratedRowLabel[] = [];

  block.rows.forEach((row, rowIndex) => {
    const cleanRow = row.rowLabel.trim();
    const y = paddingY + seatRadius + rowIndex * seatGapY;
    const rowSpan = (row.seatCount - 1) * seatGapX;
    const rowStartX = width / 2 - rowSpan / 2;
    const rowPrice = row.priceOverride ?? block.defaultPrice;

    rowLabels.push({
      rowLabel: cleanRow,
      rowIndex: rowIndex + 1,
      y,
      seatCount: row.seatCount,
    });

    for (let seatNumber = 1; seatNumber <= row.seatCount; seatNumber += 1) {
      const x = rowStartX + (seatNumber - 1) * seatGapX;
      seats.push({
        seatCode: buildSeatCode(cleanSection, cleanRow, seatNumber),
        sectionCode: cleanSection,
        rowLabel: cleanRow,
        seatNumber,
        x,
        y,
        defaultPrice: rowPrice,
        isGeneralAdmission: false,
      });
    }
  });

  return {
    sectionCode: cleanSection,
    displayName: block.displayName,
    width,
    height,
    totalSeats: seats.length,
    seatRadius,
    seats,
    rowLabels,
  };
}

/**
 * Tek bir bloğun toplam koltuk kapasitesini ve `priceOverride` dahil fiyat aralığını hesaplar.
 */
export function calculateBlockMetrics(block: StadiumBlock): BlockMetrics {
  const cleanSection = block.sectionCode.trim();

  if (block.isGeneralAdmission) {
    const capacity = block.generalAdmissionCapacity ?? 0;
    return {
      sectionCode: cleanSection,
      displayName: block.displayName,
      stand: block.stand,
      totalSeats: capacity,
      minPrice: block.defaultPrice,
      maxPrice: block.defaultPrice,
      rowCount: 0,
      isGeneralAdmission: true,
    };
  }

  let totalSeats = 0;
  let minPrice = Number.POSITIVE_INFINITY;
  let maxPrice = Number.NEGATIVE_INFINITY;

  for (const row of block.rows) {
    totalSeats += row.seatCount;
    const effectivePrice = row.priceOverride ?? block.defaultPrice;
    if (effectivePrice < minPrice) {
      minPrice = effectivePrice;
    }
    if (effectivePrice > maxPrice) {
      maxPrice = effectivePrice;
    }
  }

  if (block.rows.length === 0) {
    minPrice = block.defaultPrice;
    maxPrice = block.defaultPrice;
  }

  return {
    sectionCode: cleanSection,
    displayName: block.displayName,
    stand: block.stand,
    totalSeats,
    minPrice,
    maxPrice,
    rowCount: block.rows.length,
    isGeneralAdmission: false,
  };
}

/**
 * Tüm stadyum krokisi için toplam kapasite, fiyat aralığı ve tribün bazlı kırılımı hesaplar.
 */
export function calculateLayoutMetrics(layout: StadiumLayoutV1): LayoutMetrics {
  const byStand: Record<StandType, StandMetrics> = {
    KUZEY: { totalSeats: 0, blockCount: 0, minPrice: 0, maxPrice: 0 },
    GUNEY: { totalSeats: 0, blockCount: 0, minPrice: 0, maxPrice: 0 },
    DOGU: { totalSeats: 0, blockCount: 0, minPrice: 0, maxPrice: 0 },
    BATI: { totalSeats: 0, blockCount: 0, minPrice: 0, maxPrice: 0 },
    VIP: { totalSeats: 0, blockCount: 0, minPrice: 0, maxPrice: 0 },
    MISAFIR: { totalSeats: 0, blockCount: 0, minPrice: 0, maxPrice: 0 },
  };

  const standHasBlock = new Set<StandType>();
  const blocks: BlockMetrics[] = [];
  let totalSeats = 0;
  let globalMinPrice = Number.POSITIVE_INFINITY;
  let globalMaxPrice = Number.NEGATIVE_INFINITY;

  for (const block of layout.blocks) {
    const metrics = calculateBlockMetrics(block);
    blocks.push(metrics);
    totalSeats += metrics.totalSeats;

    if (metrics.minPrice < globalMinPrice) {
      globalMinPrice = metrics.minPrice;
    }
    if (metrics.maxPrice > globalMaxPrice) {
      globalMaxPrice = metrics.maxPrice;
    }

    const standEntry = byStand[block.stand];
    if (!standHasBlock.has(block.stand)) {
      standHasBlock.add(block.stand);
      standEntry.minPrice = metrics.minPrice;
      standEntry.maxPrice = metrics.maxPrice;
    } else {
      if (metrics.minPrice < standEntry.minPrice) {
        standEntry.minPrice = metrics.minPrice;
      }
      if (metrics.maxPrice > standEntry.maxPrice) {
        standEntry.maxPrice = metrics.maxPrice;
      }
    }

    standEntry.totalSeats += metrics.totalSeats;
    standEntry.blockCount += 1;
  }

  for (const stand of STAND_TYPES) {
    if (!standHasBlock.has(stand)) {
      byStand[stand] = { totalSeats: 0, blockCount: 0, minPrice: 0, maxPrice: 0 };
    }
  }

  return {
    totalSeats,
    blockCount: blocks.length,
    minPrice: blocks.length > 0 ? globalMinPrice : 0,
    maxPrice: blocks.length > 0 ? globalMaxPrice : 0,
    byStand,
    blocks,
  };
}

/**
 * Kroki toplam koltuk sayısının stadyumun PostgreSQL `venue.capacity` sınırını aşıp aşmadığını denetler.
 * Backend `POST /api/v1/seats/bulk` `400 VENUE_CAPACITY_EXCEEDED` hatasını önceden yakalamak için kullanılır.
 */
export function validateLayoutAgainstCapacity(
  layout: StadiumLayoutV1,
  venueCapacity: number | null,
): CapacityValidationResult {
  const { totalSeats } = calculateLayoutMetrics(layout);
  if (venueCapacity === null) {
    return {
      totalSeats,
      venueCapacity: null,
      isWithinCapacity: true,
      overflowCount: 0,
    };
  }

  const overflowCount = Math.max(0, totalSeats - venueCapacity);
  return {
    totalSeats,
    venueCapacity,
    isWithinCapacity: totalSeats <= venueCapacity,
    overflowCount,
  };
}

/**
 * Doğrulanmış stadyum krokisini backend `POST /api/v1/seats/bulk` (`SeatBulkCreateRequestDto`)
 * gövdesine dönüştürür:
 * - Sıralı bloklar her zaman açık `rows[]` (`rowLabel`, `seatCount`, varsa `price`) üretir.
 * - Genel Giriş (`isGeneralAdmission`) blokları `rowCount: 0` ve `seatsPerRow: capacity` üretir.
 *
 * @throws {RangeError} `eventId` boşsa veya GA bloğunda kapasite eksikse
 */
export function layoutToBulkSeatsRequest(
  eventId: string,
  layout: StadiumLayoutV1,
): SeatBulkCreateRequestDto {
  const cleanEventId = eventId.trim();
  if (cleanEventId.length === 0) {
    throw new RangeError("Etkinlik kimliği (eventId) boş olamaz.");
  }

  const sections: SeatSectionSpecDto[] = layout.blocks.map((block) => {
    const cleanSection = block.sectionCode.trim();

    if (block.isGeneralAdmission) {
      const capacity = block.generalAdmissionCapacity;
      if (capacity === undefined || capacity < 1) {
        throw new RangeError(
          `"${cleanSection}" Genel Giriş bloğu için geçerli bir kapasite tanımlanmalıdır.`,
        );
      }

      return {
        sectionCode: cleanSection,
        rowCount: 0,
        seatsPerRow: capacity,
        price: block.defaultPrice,
      };
    }

    const rows: SeatRowSpecDto[] = block.rows.map((row) => ({
      rowLabel: row.rowLabel.trim(),
      seatCount: row.seatCount,
      ...(row.priceOverride !== undefined ? { price: row.priceOverride } : {}),
    }));

    return {
      sectionCode: cleanSection,
      price: block.defaultPrice,
      rows,
    };
  });

  return {
    eventId: cleanEventId,
    sections,
  };
}

/**
 * SVG `<polygon>` etiketleri ve odak noktası hesaplaması için 2D poligonun ağırlık merkezini döner.
 * Alanı sıfır olan dejenere poligonlarda köşe noktalarının aritmetik ortalamasına düşer.
 */
export function getPolygonCentroid(
  polygon: ReadonlyArray<Readonly<Point2D>>,
): Point2D {
  if (polygon.length === 0) {
    return [0, 0];
  }

  let signedArea = 0;
  let centroidX = 0;
  let centroidY = 0;
  let sumX = 0;
  let sumY = 0;

  for (let i = 0; i < polygon.length; i += 1) {
    const current = polygon[i];
    const next = polygon[(i + 1) % polygon.length];
    if (!current || !next) {
      continue;
    }

    const [x0, y0] = current;
    const [x1, y1] = next;
    sumX += x0;
    sumY += y0;

    const cross = x0 * y1 - x1 * y0;
    signedArea += cross;
    centroidX += (x0 + x1) * cross;
    centroidY += (y0 + y1) * cross;
  }

  if (Math.abs(signedArea) < 1e-6) {
    return [sumX / polygon.length, sumY / polygon.length];
  }

  const factor = 1 / (3 * signedArea);
  return [centroidX * factor, centroidY * factor];
}

/**
 * Poligon koordinat dizisini SVG `<polygon points="...">` nitelik metnine çevirir.
 */
export function polygonToSvgPoints(
  polygon: ReadonlyArray<Readonly<Point2D>>,
): string {
  return polygon.map(([x, y]) => `${x},${y}`).join(" ");
}
