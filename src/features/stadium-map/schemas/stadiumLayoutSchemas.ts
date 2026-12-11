/**
 * Stadyum krokisi (`MongoVenueSeatMap.layoutJson`) için katı Zod v4 şemaları ve
 * backend `DataInitializer` legacy JSON adaptörü.
 *
 * Spring Boot Karşılığı:
 * - Backend MongoDB koleksiyonu `layoutJson` üzerinde yapısal şema doğrulaması yapmaz;
 *   bu modül frontend sınırında (Boundary Validation / Anti-Corruption Layer) çalışarak
 *   bozuk veya eski formatlı verilerin SVG/Konva motorunu çökertmesini engeller.
 * - Aynı zamanda Stadium Builder'dan kaydedilecek her taslağın PostgreSQL `seats.seat_code`
 *   (`VARCHAR(50)`) ve benzersizlik kurallarıyla uyumlu olduğunu garanti eder.
 */

import { z } from "zod";
import {
  buildSeatCode,
  indexToRowLabel,
  isValidSeatCodeLength,
  MAX_SEAT_CODE_LENGTH,
} from "../lib/seatCodeParser";

export const STAND_TYPES = [
  "KUZEY",
  "GUNEY",
  "DOGU",
  "BATI",
  "VIP",
  "MISAFIR",
] as const;

export const standTypeSchema = z.enum(STAND_TYPES, {
  error: "Geçersiz tribün türü",
});

export type StandType = z.infer<typeof standTypeSchema>;

export const STAND_DEFAULT_LABELS: Readonly<Record<StandType, string>> = {
  KUZEY: "Kuzey Tribünü",
  GUNEY: "Güney Tribünü",
  DOGU: "Doğu Tribünü",
  BATI: "Batı Tribünü",
  VIP: "VIP Tribün",
  MISAFIR: "Misafir Tribünü",
};

export const point2DSchema = z.tuple([
  z.number().finite("X koordinatı sonlu bir sayı olmalıdır"),
  z.number().finite("Y koordinatı sonlu bir sayı olmalıdır"),
]);

export type Point2D = z.infer<typeof point2DSchema>;

export const viewBoxSchema = z.object({
  width: z.number().finite().positive("SVG genişliği pozitif olmalıdır"),
  height: z.number().finite().positive("SVG yüksekliği pozitif olmalıdır"),
});

export type StadiumViewBox = z.infer<typeof viewBoxSchema>;

export const pitchSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().finite().positive("Saha genişliği pozitif olmalıdır"),
  height: z.number().finite().positive("Saha yüksekliği pozitif olmalıdır"),
});

export type StadiumPitch = z.infer<typeof pitchSchema>;

export const standMetadataSchema = z.object({
  id: standTypeSchema,
  label: z.string().trim().min(1, "Tribün adı boş olamaz").max(60),
  shortLabel: z.string().trim().min(1).max(20).optional(),
});

export type StandMetadata = z.infer<typeof standMetadataSchema>;

export const seatRowLayoutSchema = z.object({
  rowLabel: z
    .string()
    .trim()
    .min(1, "Sıra etiketi boş olamaz")
    .max(16, "Sıra etiketi en fazla 16 karakter olabilir"),
  seatCount: z
    .number()
    .int("Koltuk sayısı tam sayı olmalıdır")
    .min(1, "Sırada en az 1 koltuk olmalıdır")
    .max(500, "Tek sırada en fazla 500 koltuk bulunabilir"),
  priceOverride: z
    .number()
    .finite()
    .min(0, "Sıra fiyatı negatif olamaz")
    .optional(),
});

export type SeatRowLayout = z.infer<typeof seatRowLayoutSchema>;

export const stadiumBlockSchema = z
  .object({
    stand: standTypeSchema,
    sectionCode: z
      .string()
      .trim()
      .min(1, "Blok kodu boş olamaz")
      .max(40, "Blok kodu en fazla 40 karakter olabilir"),
    displayName: z
      .string()
      .trim()
      .min(1, "Blok görünen adı boş olamaz")
      .max(80, "Blok görünen adı en fazla 80 karakter olabilir"),
    polygon: z
      .array(point2DSchema)
      .min(3, "Blok poligonu en az 3 köşe noktası içermelidir"),
    defaultPrice: z
      .number()
      .finite()
      .min(0, "Blok taban fiyatı negatif olamaz"),
    isGeneralAdmission: z.boolean().optional().default(false),
    generalAdmissionCapacity: z
      .number()
      .int("Genel giriş kapasitesi tam sayı olmalıdır")
      .min(1, "Genel giriş kapasitesi en az 1 olmalıdır")
      .max(20000, "Genel giriş bloğu tek başına en fazla 20.000 kişi alabilir")
      .optional(),
    rows: z.array(seatRowLayoutSchema),
  })
  .superRefine((block, ctx) => {
    const cleanSection = block.sectionCode.trim();
    if (cleanSection.length === 0) {
      return;
    }

    if (block.isGeneralAdmission) {
      if (block.rows.length > 0) {
        ctx.addIssue({
          code: "custom",
          path: ["rows"],
          message:
            "Genel Giriş (sırasız) bloklarda `rows` listesi boş olmalıdır.",
        });
      }

      if (block.generalAdmissionCapacity === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["generalAdmissionCapacity"],
          message:
            "Genel Giriş bloklarında `generalAdmissionCapacity` alanı zorunludur.",
        });
        return;
      }

      const maxCode = buildSeatCode(
        cleanSection,
        null,
        block.generalAdmissionCapacity,
      );
      if (!isValidSeatCodeLength(maxCode)) {
        ctx.addIssue({
          code: "custom",
          path: ["sectionCode"],
          message: `Üretilen koltuk kodu (${maxCode.length} karakter) PostgreSQL ${MAX_SEAT_CODE_LENGTH} karakter sınırını aşıyor.`,
        });
      }
      return;
    }

    if (block.rows.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["rows"],
        message: "Sıralı bloklarda en az 1 sıra tanımlanmalıdır.",
      });
    }

    if (block.generalAdmissionCapacity !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["generalAdmissionCapacity"],
        message:
          "Sıralı bloklarda `generalAdmissionCapacity` tanımlanamaz; koltuk sayısını `rows` üzerinden belirleyin.",
      });
    }

    const seenRows = new Set<string>();
    block.rows.forEach((row, rowIndex) => {
      const cleanRow = row.rowLabel.trim();
      if (cleanRow.length === 0) {
        return;
      }

      if (seenRows.has(cleanRow)) {
        ctx.addIssue({
          code: "custom",
          path: ["rows", rowIndex, "rowLabel"],
          message: `"${cleanRow}" sıra etiketi blok içinde birden fazla kez kullanılamaz.`,
        });
      }
      seenRows.add(cleanRow);

      const maxCode = buildSeatCode(cleanSection, cleanRow, row.seatCount);
      if (!isValidSeatCodeLength(maxCode)) {
        ctx.addIssue({
          code: "custom",
          path: ["rows", rowIndex, "rowLabel"],
          message: `"${maxCode}" koltuk kodu ${MAX_SEAT_CODE_LENGTH} karakter veritabanı sınırını (${maxCode.length}) aşıyor.`,
        });
      }
    });
  });

export type StadiumBlock = z.infer<typeof stadiumBlockSchema>;

export const stadiumLayoutSchema = z
  .object({
    version: z.literal(1, {
      error: "Desteklenen stadyum şema sürümü yalnızca v1'dir",
    }),
    venueName: z.string().trim().min(1, "Stadyum adı boş olamaz").max(120),
    viewBox: viewBoxSchema,
    pitch: pitchSchema,
    stands: z
      .array(standMetadataSchema)
      .min(1, "En az bir tribün tanımlanmalıdır"),
    blocks: z
      .array(stadiumBlockSchema)
      .min(1, "En az bir blok tanımlanmalıdır"),
  })
  .superRefine((layout, ctx) => {
    const standIds = new Set<StandType>();
    layout.stands.forEach((stand, standIndex) => {
      if (standIds.has(stand.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["stands", standIndex, "id"],
          message: `"${stand.id}" tribünü birden fazla kez tanımlanamaz.`,
        });
      }
      standIds.add(stand.id);
    });

    const sectionCodes = new Set<string>();
    layout.blocks.forEach((block, blockIndex) => {
      const cleanCode = block.sectionCode.trim();
      if (sectionCodes.has(cleanCode)) {
        ctx.addIssue({
          code: "custom",
          path: ["blocks", blockIndex, "sectionCode"],
          message: `"${cleanCode}" blok kodu stadyum genelinde benzersiz olmalıdır.`,
        });
      }
      sectionCodes.add(cleanCode);

      if (!standIds.has(block.stand)) {
        ctx.addIssue({
          code: "custom",
          path: ["blocks", blockIndex, "stand"],
          message: `Bloğun bağlı olduğu "${block.stand}" tribünü \`stands\` listesinde tanımlı değil.`,
        });
      }
    });
  });

export type StadiumLayoutV1 = z.infer<typeof stadiumLayoutSchema>;

/**
 * Backend `DataInitializer.java` geliştirme tohumundan gelen yalın MongoDB kroki biçimi:
 * `{ venueName: "Zorlu PSM", sections: [{ name: "VIP", rows: 10, seatsPerRow: 20 }] }`
 */
export const legacyVenueSectionSchema = z.object({
  name: z.string().trim().min(1, "Legacy bölüm adı boş olamaz"),
  rows: z.number().int("Sıra sayısı tam sayı olmalıdır").min(0),
  seatsPerRow: z
    .number()
    .int("Sıra başı koltuk sayısı tam sayı olmalıdır")
    .min(1),
  price: z.number().finite().min(0).optional(),
});

export type LegacyVenueSection = z.infer<typeof legacyVenueSectionSchema>;

export const legacyVenueLayoutSchema = z.object({
  venueName: z.string().trim().min(1, "Stadyum adı boş olamaz"),
  sections: z
    .array(legacyVenueSectionSchema)
    .min(1, "En az bir bölüm bulunmalıdır"),
});

export type LegacyVenueLayout = z.infer<typeof legacyVenueLayoutSchema>;

export type ParseVenueLayoutResult =
  | { ok: true; layout: StadiumLayoutV1; source: "v1" | "legacy" }
  | { ok: false; error: string; issues: string[] };

const LEGACY_STAND_ROTATION: readonly StandType[] = [
  "KUZEY",
  "DOGU",
  "GUNEY",
  "BATI",
  "MISAFIR",
];

function inferLegacyStand(sectionName: string, index: number): StandType {
  const upper = sectionName.trim().toUpperCase();
  if (upper.includes("VIP")) {
    return "VIP";
  }
  return LEGACY_STAND_ROTATION[index % LEGACY_STAND_ROTATION.length] ?? "KUZEY";
}

function buildLegacySlotPolygon(
  stand: StandType,
  slotIndex: number,
  slotCount: number,
): Point2D[] {
  const safeCount = Math.max(1, slotCount);
  const gap = 12;

  if (stand === "KUZEY" || stand === "GUNEY") {
    const startX = 160;
    const totalWidth = 680;
    const width = (totalWidth - gap * (safeCount - 1)) / safeCount;
    const x1 = Number((startX + slotIndex * (width + gap)).toFixed(1));
    const x2 = Number((x1 + width).toFixed(1));
    const y1 = stand === "KUZEY" ? 35 : 555;
    const y2 = stand === "KUZEY" ? 145 : 665;
    return [
      [x1, y1],
      [x2, y1],
      [x2, y2],
      [x1, y2],
    ];
  }

  if (stand === "VIP" || stand === "MISAFIR") {
    const startX = 250;
    const totalWidth = 500;
    const width = (totalWidth - gap * (safeCount - 1)) / safeCount;
    const x1 = Number((startX + slotIndex * (width + gap)).toFixed(1));
    const x2 = Number((x1 + width).toFixed(1));
    const y1 = stand === "VIP" ? 155 : 505;
    const y2 = stand === "VIP" ? 198 : 545;
    return [
      [x1, y1],
      [x2, y1],
      [x2, y2],
      [x1, y2],
    ];
  }

  // BATI (sol) ve DOGU (sağ) dikey bantlar
  const startY = 210;
  const totalHeight = 280;
  const height = (totalHeight - gap * (safeCount - 1)) / safeCount;
  const y1 = Number((startY + slotIndex * (height + gap)).toFixed(1));
  const y2 = Number((y1 + height).toFixed(1));
  const x1 = stand === "BATI" ? 35 : 805;
  const x2 = stand === "BATI" ? 195 : 965;
  return [
    [x1, y1],
    [x2, y1],
    [x2, y2],
    [x1, y2],
  ];
}

/**
 * Backend `DataInitializer` legacy kroki yapısını v1 stadyum şemasına dönüştürür.
 * Backend `SeatGenerationServiceImpl` yalnızca `.trim()` yaptığı için `sectionCode` olarak
 * `section.name.trim()` korunur (örn. `"Main Floor"`), fiyat ise yoksa `0` olarak atanır.
 */
export function convertLegacyLayoutToV1(
  legacy: LegacyVenueLayout,
): StadiumLayoutV1 {
  const standAssignments = legacy.sections.map((section, idx) =>
    inferLegacyStand(section.name, idx),
  );

  const standTotals = new Map<StandType, number>();
  for (const stand of standAssignments) {
    standTotals.set(stand, (standTotals.get(stand) ?? 0) + 1);
  }

  const standCursor = new Map<StandType, number>();
  const uniqueStands: StandMetadata[] = [];
  const addedStandIds = new Set<StandType>();

  const blocks: StadiumBlock[] = legacy.sections.map((section, idx) => {
    const stand = standAssignments[idx] ?? "KUZEY";
    const slotIndex = standCursor.get(stand) ?? 0;
    standCursor.set(stand, slotIndex + 1);
    const slotCount = standTotals.get(stand) ?? 1;

    if (!addedStandIds.has(stand)) {
      addedStandIds.add(stand);
      uniqueStands.push({
        id: stand,
        label: STAND_DEFAULT_LABELS[stand],
      });
    }

    const cleanName = section.name.trim();
    const isGA = section.rows === 0;

    return {
      stand,
      sectionCode: cleanName,
      displayName: cleanName,
      polygon: buildLegacySlotPolygon(stand, slotIndex, slotCount),
      defaultPrice: section.price ?? 0,
      isGeneralAdmission: isGA,
      ...(isGA ? { generalAdmissionCapacity: section.seatsPerRow } : {}),
      rows: isGA
        ? []
        : Array.from({ length: section.rows }, (_, rowIdx) => ({
            rowLabel: indexToRowLabel(rowIdx + 1),
            seatCount: section.seatsPerRow,
          })),
    };
  });

  return {
    version: 1,
    venueName: legacy.venueName.trim(),
    viewBox: { width: 1000, height: 700 },
    pitch: { x: 250, y: 210, width: 500, height: 280 },
    stands: uniqueStands,
    blocks,
  };
}

function formatZodIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const pathLabel =
      issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
    return `${pathLabel}${issue.message}`;
  });
}

/**
 * MongoDB'den gelen ham `layoutJson` string'ini güvenli biçimde ayrıştırır.
 * Asla exception fırlatmaz; bozuk JSON veya uyumsuz şemalarda discriminated union hata nesnesi döner.
 */
export function parseVenueLayoutJson(rawJson: string): ParseVenueLayoutResult {
  const trimmed = rawJson.trim();
  if (trimmed.length === 0) {
    return {
      ok: false,
      error: "Stadyum kroki verisi boş.",
      issues: ["layoutJson boş olamaz."],
    };
  }

  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(trimmed);
  } catch {
    return {
      ok: false,
      error: "Stadyum kroki verisi geçerli bir JSON biçiminde değil.",
      issues: ["JSON sözdizimi ayrıştırılamadı."],
    };
  }

  if (
    typeof parsedUnknown !== "object" ||
    parsedUnknown === null ||
    Array.isArray(parsedUnknown)
  ) {
    return {
      ok: false,
      error: "Stadyum kroki JSON kökü bir nesne olmalıdır.",
      issues: ["Kök değer JSON nesnesi değil."],
    };
  }

  const record = parsedUnknown as Record<string, unknown>;
  if ("version" in record && record.version === 1) {
    const v1Result = stadiumLayoutSchema.safeParse(parsedUnknown);
    if (v1Result.success) {
      return { ok: true, layout: v1Result.data, source: "v1" };
    }
    return {
      ok: false,
      error: "v1 stadyum kroki şeması doğrulanamadı.",
      issues: formatZodIssues(v1Result.error),
    };
  }

  const legacyResult = legacyVenueLayoutSchema.safeParse(parsedUnknown);
  if (legacyResult.success) {
    const converted = convertLegacyLayoutToV1(legacyResult.data);
    const validated = stadiumLayoutSchema.safeParse(converted);
    if (validated.success) {
      return { ok: true, layout: validated.data, source: "legacy" };
    }
    return {
      ok: false,
      error: "Legacy kroki dönüştürüldü ancak v1 kurallarıyla çakıştı.",
      issues: formatZodIssues(validated.error),
    };
  }

  const fallbackV1 = stadiumLayoutSchema.safeParse(parsedUnknown);
  if (fallbackV1.success) {
    return { ok: true, layout: fallbackV1.data, source: "v1" };
  }

  return {
    ok: false,
    error: "Stadyum kroki JSON verisi v1 veya legacy biçimiyle uyuşmuyor.",
    issues: [
      ...formatZodIssues(fallbackV1.error),
      ...formatZodIssues(legacyResult.error),
    ],
  };
}
