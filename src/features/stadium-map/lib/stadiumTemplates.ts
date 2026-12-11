/**
 * Trendyol Süper Lig hazır stadyum şablonları (`RAMS Park`, `Ülker Stadyumu`,
 * `Tüpraş Stadyumu`, `Papara Park`).
 *
 * Mimari Rol:
 * - `src/shared/lib/stadiumCatalog.ts` içindeki gerçek Süper Lig stadyum katalog
 *   verileri ve kapasite üst sınırlarıyla (`52.600`, `47.834`, `42.590`, `40.782`) senkrondur.
 * - Her blok 800–1.400 koltuk aralığında bölünerek Zoom 1 (SVG ~36–40 blok) ve
 *   Zoom 2 (`react-konva` Canvas) katmanlarında 60 FPS akıcılık garantiler.
 * - Her şablon 6 tribünün tamamını (`KUZEY`, `GUNEY`, `DOGU`, `BATI`, `VIP`, `MISAFIR`),
 *   en az 1 Genel Giriş (Kale Arkası GA) bloğunu ve VIP ön sıra fiyat geçersiz kılmalarını içerir.
 */

import { findStadiumVisual } from "@/shared/lib/stadiumCatalog";
import {
  STAND_DEFAULT_LABELS,
  stadiumLayoutSchema,
  type Point2D,
  type SeatRowLayout,
  type StadiumBlock,
  type StadiumLayoutV1,
  type StandType,
} from "../schemas/stadiumLayoutSchemas";
import { indexToRowLabel } from "./seatCodeParser";

export type StadiumTemplateId =
  | "rams-park"
  | "ulker-stadyumu"
  | "tupras-stadyumu"
  | "papara-park";

export interface StadiumTemplateSummary {
  id: StadiumTemplateId;
  venueName: string;
  club: string;
  city: string;
  catalogCapacity: number;
  templateSeats: number;
  blockCount: number;
}

interface BlockBluePrint {
  sectionCode: string;
  displayName: string;
  stand: StandType;
  rowCount: number;
  seatsPerRow: number;
  defaultPrice: number;
  isGeneralAdmission?: boolean;
  generalAdmissionCapacity?: number;
  vipFrontRowPrice?: number;
}

interface TemplateConfig {
  id: StadiumTemplateId;
  venueName: string;
  club: string;
  city: string;
  catalogCapacity: number;
  kuzeyLower: { count: number; rows: number; seats: number; price: number };
  kuzeyUpper: { count: number; rows: number; seats: number; price: number };
  guneySeatedLower: { count: number; rows: number; seats: number; price: number };
  guneyGa: { capacity: number; price: number };
  guneyUpper: { count: number; rows: number; seats: number; price: number };
  batiLower: { count: number; rows: number; seats: number; price: number };
  batiUpper: { count: number; rows: number; seats: number; price: number };
  doguLower: { count: number; rows: number; seats: number; price: number };
  doguUpper: { count: number; rows: number; seats: number; price: number };
  vip: {
    count: number;
    rows: number;
    seats: number;
    price: number;
    frontRowPrice: number;
  };
  misafir: { count: number; rows: number; seats: number; price: number };
}

function createUniformRows(
  rowCount: number,
  seatsPerRow: number,
  vipFrontRowPrice?: number,
): SeatRowLayout[] {
  return Array.from({ length: rowCount }, (_, idx) => {
    const rowNumber = idx + 1;
    const isFrontVip = vipFrontRowPrice !== undefined && rowNumber <= 3;
    return {
      rowLabel: indexToRowLabel(rowNumber),
      seatCount: seatsPerRow,
      ...(isFrontVip ? { priceOverride: vipFrontRowPrice } : {}),
    };
  });
}

function createHorizontalBandPolygon(
  index: number,
  count: number,
  xStart: number,
  xEnd: number,
  y1: number,
  y2: number,
  gap = 8,
): Point2D[] {
  const safeCount = Math.max(1, count);
  const totalWidth = xEnd - xStart;
  const width = (totalWidth - gap * (safeCount - 1)) / safeCount;
  const x1 = Number((xStart + index * (width + gap)).toFixed(1));
  const x2 = Number((x1 + width).toFixed(1));
  return [
    [x1, y1],
    [x2, y1],
    [x2, y2],
    [x1, y2],
  ];
}

function createVerticalBandPolygon(
  index: number,
  count: number,
  x1: number,
  x2: number,
  yStart: number,
  yEnd: number,
  gap = 8,
): Point2D[] {
  const safeCount = Math.max(1, count);
  const totalHeight = yEnd - yStart;
  const height = (totalHeight - gap * (safeCount - 1)) / safeCount;
  const y1 = Number((yStart + index * (height + gap)).toFixed(1));
  const y2 = Number((y1 + height).toFixed(1));
  return [
    [x1, y1],
    [x2, y1],
    [x2, y2],
    [x1, y2],
  ];
}

function buildBlock(bp: BlockBluePrint, polygon: Point2D[]): StadiumBlock {
  if (bp.isGeneralAdmission) {
    return {
      stand: bp.stand,
      sectionCode: bp.sectionCode,
      displayName: bp.displayName,
      polygon,
      defaultPrice: bp.defaultPrice,
      isGeneralAdmission: true,
      generalAdmissionCapacity: bp.generalAdmissionCapacity ?? bp.seatsPerRow,
      rows: [],
    };
  }

  return {
    stand: bp.stand,
    sectionCode: bp.sectionCode,
    displayName: bp.displayName,
    polygon,
    defaultPrice: bp.defaultPrice,
    isGeneralAdmission: false,
    rows: createUniformRows(bp.rowCount, bp.seatsPerRow, bp.vipFrontRowPrice),
  };
}

function buildTemplateLayout(
  config: TemplateConfig,
  customVenueName?: string,
): StadiumLayoutV1 {
  const blocks: StadiumBlock[] = [];

  // KUZEY Alt & Üst
  for (let i = 0; i < config.kuzeyLower.count; i += 1) {
    const num = 101 + i;
    blocks.push(
      buildBlock(
        {
          sectionCode: `KUZEY-${num}`,
          displayName: `Kuzey Alt ${num}`,
          stand: "KUZEY",
          rowCount: config.kuzeyLower.rows,
          seatsPerRow: config.kuzeyLower.seats,
          defaultPrice: config.kuzeyLower.price,
        },
        createHorizontalBandPolygon(i, config.kuzeyLower.count, 220, 780, 100, 172),
      ),
    );
  }
  for (let i = 0; i < config.kuzeyUpper.count; i += 1) {
    const num = 201 + i;
    blocks.push(
      buildBlock(
        {
          sectionCode: `KUZEY-${num}`,
          displayName: `Kuzey Üst ${num}`,
          stand: "KUZEY",
          rowCount: config.kuzeyUpper.rows,
          seatsPerRow: config.kuzeyUpper.seats,
          defaultPrice: config.kuzeyUpper.price,
        },
        createHorizontalBandPolygon(i, config.kuzeyUpper.count, 220, 780, 20, 92),
      ),
    );
  }

  // GUNEY Alt (sıralı + 1 Genel Giriş Kale Arkası) & Üst
  const guneyLowerTotal = config.guneySeatedLower.count + 1;
  for (let i = 0; i < config.guneySeatedLower.count; i += 1) {
    const num = 101 + i;
    blocks.push(
      buildBlock(
        {
          sectionCode: `GUNEY-${num}`,
          displayName: `Güney Alt ${num}`,
          stand: "GUNEY",
          rowCount: config.guneySeatedLower.rows,
          seatsPerRow: config.guneySeatedLower.seats,
          defaultPrice: config.guneySeatedLower.price,
        },
        createHorizontalBandPolygon(i, guneyLowerTotal, 220, 780, 528, 600),
      ),
    );
  }
  blocks.push(
    buildBlock(
      {
        sectionCode: "GUNEY-GA",
        displayName: "Güney Kale Arkası Genel Giriş",
        stand: "GUNEY",
        rowCount: 0,
        seatsPerRow: config.guneyGa.capacity,
        defaultPrice: config.guneyGa.price,
        isGeneralAdmission: true,
        generalAdmissionCapacity: config.guneyGa.capacity,
      },
      createHorizontalBandPolygon(
        config.guneySeatedLower.count,
        guneyLowerTotal,
        220,
        780,
        528,
        600,
      ),
    ),
  );
  for (let i = 0; i < config.guneyUpper.count; i += 1) {
    const num = 201 + i;
    blocks.push(
      buildBlock(
        {
          sectionCode: `GUNEY-${num}`,
          displayName: `Güney Üst ${num}`,
          stand: "GUNEY",
          rowCount: config.guneyUpper.rows,
          seatsPerRow: config.guneyUpper.seats,
          defaultPrice: config.guneyUpper.price,
        },
        createHorizontalBandPolygon(i, config.guneyUpper.count, 220, 780, 608, 680),
      ),
    );
  }

  // BATI Alt & Üst
  for (let i = 0; i < config.batiLower.count; i += 1) {
    const num = 101 + i;
    blocks.push(
      buildBlock(
        {
          sectionCode: `BATI-${num}`,
          displayName: `Batı Alt ${num}`,
          stand: "BATI",
          rowCount: config.batiLower.rows,
          seatsPerRow: config.batiLower.seats,
          defaultPrice: config.batiLower.price,
        },
        createVerticalBandPolygon(i, config.batiLower.count, 106, 182, 185, 515),
      ),
    );
  }
  for (let i = 0; i < config.batiUpper.count; i += 1) {
    const num = 201 + i;
    blocks.push(
      buildBlock(
        {
          sectionCode: `BATI-${num}`,
          displayName: `Batı Üst ${num}`,
          stand: "BATI",
          rowCount: config.batiUpper.rows,
          seatsPerRow: config.batiUpper.seats,
          defaultPrice: config.batiUpper.price,
        },
        createVerticalBandPolygon(i, config.batiUpper.count, 22, 98, 185, 515),
      ),
    );
  }

  // DOGU Alt & Üst
  for (let i = 0; i < config.doguLower.count; i += 1) {
    const num = 101 + i;
    blocks.push(
      buildBlock(
        {
          sectionCode: `DOGU-${num}`,
          displayName: `Doğu Alt ${num}`,
          stand: "DOGU",
          rowCount: config.doguLower.rows,
          seatsPerRow: config.doguLower.seats,
          defaultPrice: config.doguLower.price,
        },
        createVerticalBandPolygon(i, config.doguLower.count, 760, 836, 185, 515),
      ),
    );
  }
  for (let i = 0; i < config.doguUpper.count; i += 1) {
    const num = 201 + i;
    blocks.push(
      buildBlock(
        {
          sectionCode: `DOGU-${num}`,
          displayName: `Doğu Üst ${num}`,
          stand: "DOGU",
          rowCount: config.doguUpper.rows,
          seatsPerRow: config.doguUpper.seats,
          defaultPrice: config.doguUpper.price,
        },
        createVerticalBandPolygon(i, config.doguUpper.count, 844, 920, 185, 515),
      ),
    );
  }

  // VIP Protokol Şeridi (Batı saha kenarı)
  for (let i = 0; i < config.vip.count; i += 1) {
    const num = 101 + i;
    blocks.push(
      buildBlock(
        {
          sectionCode: `VIP-${num}`,
          displayName: `VIP Loca ${num}`,
          stand: "VIP",
          rowCount: config.vip.rows,
          seatsPerRow: config.vip.seats,
          defaultPrice: config.vip.price,
          vipFrontRowPrice: config.vip.frontRowPrice,
        },
        createVerticalBandPolygon(i, config.vip.count, 192, 246, 215, 485),
      ),
    );
  }

  // MISAFIR Tribünü (Kuzey-Doğu köşe)
  for (let i = 0; i < config.misafir.count; i += 1) {
    const num = 101 + i;
    blocks.push(
      buildBlock(
        {
          sectionCode: `MISAFIR-${num}`,
          displayName: `Misafir Tribünü ${num}`,
          stand: "MISAFIR",
          rowCount: config.misafir.rows,
          seatsPerRow: config.misafir.seats,
          defaultPrice: config.misafir.price,
        },
        createHorizontalBandPolygon(i, config.misafir.count, 800, 975, 20, 165),
      ),
    );
  }

  const candidate: StadiumLayoutV1 = {
    version: 1,
    venueName: customVenueName?.trim() || config.venueName,
    viewBox: { width: 1000, height: 700 },
    pitch: { x: 260, y: 220, width: 480, height: 260 },
    stands: [
      { id: "KUZEY", label: STAND_DEFAULT_LABELS.KUZEY, shortLabel: "Kuzey" },
      { id: "GUNEY", label: STAND_DEFAULT_LABELS.GUNEY, shortLabel: "Güney" },
      { id: "DOGU", label: STAND_DEFAULT_LABELS.DOGU, shortLabel: "Doğu" },
      { id: "BATI", label: STAND_DEFAULT_LABELS.BATI, shortLabel: "Batı" },
      { id: "VIP", label: STAND_DEFAULT_LABELS.VIP, shortLabel: "VIP" },
      {
        id: "MISAFIR",
        label: STAND_DEFAULT_LABELS.MISAFIR,
        shortLabel: "Misafir",
      },
    ],
    blocks,
  };

  return stadiumLayoutSchema.parse(candidate);
}

const TEMPLATE_CONFIGS: Readonly<Record<StadiumTemplateId, TemplateConfig>> = {
  "rams-park": {
    id: "rams-park",
    venueName: "RAMS Park",
    club: "Galatasaray",
    city: "İstanbul",
    catalogCapacity: 52600,
    // 5*1400 + 5*1300 = 13500
    kuzeyLower: { count: 5, rows: 28, seats: 50, price: 950 },
    kuzeyUpper: { count: 5, rows: 26, seats: 50, price: 750 },
    // 4*1400 + 1400 + 5*1300 = 13500
    guneySeatedLower: { count: 4, rows: 28, seats: 50, price: 950 },
    guneyGa: { capacity: 1400, price: 650 },
    guneyUpper: { count: 5, rows: 26, seats: 50, price: 750 },
    // 4*1250 + 4*1250 = 10000
    batiLower: { count: 4, rows: 25, seats: 50, price: 1850 },
    batiUpper: { count: 4, rows: 25, seats: 50, price: 1450 },
    // 4*1250 + 4*1250 = 10000
    doguLower: { count: 4, rows: 25, seats: 50, price: 1650 },
    doguUpper: { count: 4, rows: 25, seats: 50, price: 1350 },
    // 2*1250 = 2500
    vip: { count: 2, rows: 25, seats: 50, price: 3500, frontRowPrice: 4500 },
    // 2*1250 = 2500 (Toplam = 52.000 koltuk, 40 blok)
    misafir: { count: 2, rows: 25, seats: 50, price: 750 },
  },
  "ulker-stadyumu": {
    id: "ulker-stadyumu",
    venueName: "Ülker Stadyumu",
    club: "Fenerbahçe",
    city: "İstanbul",
    catalogCapacity: 47834,
    // 5*1300 + 5*1200 = 12500
    kuzeyLower: { count: 5, rows: 26, seats: 50, price: 900 },
    kuzeyUpper: { count: 5, rows: 24, seats: 50, price: 700 },
    // 4*1300 + 1300 + 5*1200 = 12500
    guneySeatedLower: { count: 4, rows: 26, seats: 50, price: 900 },
    guneyGa: { capacity: 1300, price: 600 },
    guneyUpper: { count: 5, rows: 24, seats: 50, price: 700 },
    // 4*1250 + 3*1250 = 8750
    batiLower: { count: 4, rows: 25, seats: 50, price: 1750 },
    batiUpper: { count: 3, rows: 25, seats: 50, price: 1400 },
    // 4*1250 + 3*1250 = 8750
    doguLower: { count: 4, rows: 25, seats: 50, price: 1600 },
    doguUpper: { count: 3, rows: 25, seats: 50, price: 1300 },
    // 2*1300 = 2600
    vip: { count: 2, rows: 26, seats: 50, price: 3250, frontRowPrice: 4250 },
    // 2*1200 = 2400 (Toplam = 47.500 koltuk, 38 blok)
    misafir: { count: 2, rows: 24, seats: 50, price: 700 },
  },
  "tupras-stadyumu": {
    id: "tupras-stadyumu",
    venueName: "Tüpraş Stadyumu",
    club: "Beşiktaş",
    city: "İstanbul",
    catalogCapacity: 42590,
    // 5*1200 + 4*1250 = 11000
    kuzeyLower: { count: 5, rows: 24, seats: 50, price: 850 },
    kuzeyUpper: { count: 4, rows: 25, seats: 50, price: 675 },
    // 4*1200 + 1200 + 4*1250 = 11000
    guneySeatedLower: { count: 4, rows: 24, seats: 50, price: 850 },
    guneyGa: { capacity: 1200, price: 575 },
    guneyUpper: { count: 4, rows: 25, seats: 50, price: 675 },
    // 4*1100 + 3*1100 = 7700
    batiLower: { count: 4, rows: 25, seats: 44, price: 1650 },
    batiUpper: { count: 3, rows: 25, seats: 44, price: 1300 },
    // 4*1100 + 3*1100 = 7700
    doguLower: { count: 4, rows: 25, seats: 44, price: 1500 },
    doguUpper: { count: 3, rows: 25, seats: 44, price: 1200 },
    // 2*1150 = 2300
    vip: { count: 2, rows: 25, seats: 46, price: 3100, frontRowPrice: 4000 },
    // 2*1150 = 2300 (Toplam = 42.000 koltuk, 36 blok)
    misafir: { count: 2, rows: 25, seats: 46, price: 675 },
  },
  "papara-park": {
    id: "papara-park",
    venueName: "Papara Park",
    club: "Trabzonspor",
    city: "Trabzon",
    catalogCapacity: 40782,
    // 5*1150 + 4*1200 = 10550
    kuzeyLower: { count: 5, rows: 23, seats: 50, price: 750 },
    kuzeyUpper: { count: 4, rows: 24, seats: 50, price: 600 },
    // 4*1150 + 1150 + 4*1200 = 10550
    guneySeatedLower: { count: 4, rows: 23, seats: 50, price: 750 },
    guneyGa: { capacity: 1150, price: 500 },
    guneyUpper: { count: 4, rows: 24, seats: 50, price: 600 },
    // 4*1100 + 3*1050 = 7550
    batiLower: { count: 4, rows: 22, seats: 50, price: 1450 },
    batiUpper: { count: 3, rows: 21, seats: 50, price: 1150 },
    // 4*1100 + 3*1050 = 7550
    doguLower: { count: 4, rows: 22, seats: 50, price: 1350 },
    doguUpper: { count: 3, rows: 21, seats: 50, price: 1050 },
    // 2*1150 = 2300
    vip: { count: 2, rows: 23, seats: 50, price: 2800, frontRowPrice: 3600 },
    // 2*1000 = 2000 (Toplam = 40.500 koltuk, 36 blok)
    misafir: { count: 2, rows: 20, seats: 50, price: 600 },
  },
};

export const STADIUM_TEMPLATES: readonly StadiumTemplateSummary[] = [
  {
    id: "rams-park",
    venueName: "RAMS Park",
    club: "Galatasaray",
    city: "İstanbul",
    catalogCapacity: 52600,
    templateSeats: 52000,
    blockCount: 40,
  },
  {
    id: "ulker-stadyumu",
    venueName: "Ülker Stadyumu",
    club: "Fenerbahçe",
    city: "İstanbul",
    catalogCapacity: 47834,
    templateSeats: 47500,
    blockCount: 38,
  },
  {
    id: "tupras-stadyumu",
    venueName: "Tüpraş Stadyumu",
    club: "Beşiktaş",
    city: "İstanbul",
    catalogCapacity: 42590,
    templateSeats: 42000,
    blockCount: 36,
  },
  {
    id: "papara-park",
    venueName: "Papara Park",
    club: "Trabzonspor",
    city: "Trabzon",
    catalogCapacity: 40782,
    templateSeats: 40500,
    blockCount: 36,
  },
];

/**
 * Seçilen Süper Lig stadyum şablonundan her çağrıda yeni ve Zod doğrulamasından geçmiş
 * bir `StadiumLayoutV1` örneği üretir (Stadium Builder taslağı için başlangıç verisi).
 */
export function createStadiumTemplate(
  id: StadiumTemplateId,
  customVenueName?: string,
): StadiumLayoutV1 {
  const config = TEMPLATE_CONFIGS[id];
  return buildTemplateLayout(config, customVenueName);
}

/**
 * Backend'den gelen mekan adını (`"Ali Sami Yen Spor Kompleksi"`, `"Şükrü Saracoğlu"` vb.)
 * `STADIUM_CATALOG` üzerinden uygun Süper Lig şablon kimliğiyle eşleştirir.
 */
export function findStadiumTemplateByVenueName(
  venueName?: string | null,
): StadiumTemplateId | undefined {
  const visual = findStadiumVisual(venueName);
  if (!visual) {
    return undefined;
  }

  if (
    visual.slug === "rams-park" ||
    visual.slug === "ulker-stadyumu" ||
    visual.slug === "tupras-stadyumu" ||
    visual.slug === "papara-park"
  ) {
    return visual.slug;
  }

  return undefined;
}
