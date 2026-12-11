import { z } from "zod";
import { getClubColors } from "@/shared/lib/stadiumCatalog";
import type { EventResponseDto, ReportReason } from "@/shared/types";
import type { ParsedMatchAttributes } from "../types/matchTypes";

const DEFAULT_LEAGUE_NAME = "Trendyol Süper Lig";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Spring Boot `@PathVariable UUID eventId` sözleşmesine uygun maç kimliği doğrulama şeması.
 * Geçersiz UUID dizgelerinde sunucuya gereksiz 400 isteği atmadan fail-fast kontrol sağlar.
 */
export const matchIdSchema = z
  .string()
  .trim()
  .regex(UUID_REGEX, "Geçersiz maç kimliği.");

/**
 * Dinamik `/matches/[id]` rotasında gelen `id` parametresinin geçerli bir UUID olup olmadığını döner.
 */
export function isValidMatchId(id: string): boolean {
  return matchIdSchema.safeParse(id).success;
}

/**
 * Büyük Dörtlü kulüp kodları — `extraAttributes.isDerby` açıkça verilmediğinde
 * iki büyük kulübün karşılaşmasını derbi/haftanın maçı olarak öne çıkarmak için kullanılır.
 */
const BIG_FOUR_CODES = new Set<string>(["GS", "FB", "BJK", "TS"]);

/**
 * Backend'deki `EventMetadataDto.extraAttributes` (`Record<string, unknown>`) alanı için
 * katı Zod şeması (`docs/api-contract.md` §4).
 *
 * Spring Boot Karşılığı:
 * - Backend PostgreSQL JSONB / esnek harita olarak gelen `extraAttributes` verisini
 *   `any` veya kör type-cast kullanmadan runtime'da daraltır.
 */
export const superLigMatchAttributesSchema = z.object({
  sport: z.literal("FOOTBALL").default("FOOTBALL"),
  league: z.string().trim().min(1),
  season: z.string().trim().min(1).optional(),
  matchWeek: z.coerce.number().int().positive(),
  homeTeam: z.string().trim().min(1),
  awayTeam: z.string().trim().min(1),
  homeTeamCode: z.string().trim().min(2).max(5).optional(),
  awayTeamCode: z.string().trim().min(2).max(5).optional(),
  minPriceTry: z.number().finite().positive().optional(),
  isDerby: z.boolean().optional(),
});

/**
 * `EventResponseDto.eventDetails` nesnesi için runtime doğrulama şeması.
 */
export const eventMetadataSchema = z.object({
  artists: z.array(z.string()).optional(),
  ageRestriction: z.number().int().nonnegative().optional(),
  doorsOpenTime: z.string().trim().min(1).optional(),
  guidelines: z.array(z.string()).optional(),
  extraAttributes: z.record(z.string(), z.unknown()).optional(),
});

/**
 * `GET /api/v1/seats/available-count` yanıtının hem düz sayı (`1840`) hem de
 * nesne (`{ availableCount: 1840 }`, `{ availableSeats: 1840 }`, `{ count: 1840 }`)
 * varyantlarını doğrulayan şema.
 */
export const availableSeatCountResponseSchema = z.union([
  z.number().int().nonnegative(),
  z
    .object({
      availableCount: z.number().int().nonnegative().optional(),
      availableSeats: z.number().int().nonnegative().optional(),
      count: z.number().int().nonnegative().optional(),
    })
    .refine(
      (obj) =>
        obj.availableCount !== undefined ||
        obj.availableSeats !== undefined ||
        obj.count !== undefined,
      {
        message: "Müsait koltuk sayısı yanıtında beklenen sayısal alan eksik.",
      },
    ),
]);

/**
 * `GET /api/v1/seats/available-count` ham JSON payload'ını doğrular ve güvenli tam sayıya çevirir.
 *
 * @throws Geçersiz veya negatif veri geldiğinde ZodError fırlatır (fail-secure).
 */
export function parseAvailableSeatCount(raw: unknown): number {
  const parsed = availableSeatCountResponseSchema.parse(raw);

  if (typeof parsed === "number") {
    return parsed;
  }

  return parsed.availableCount ?? parsed.availableSeats ?? parsed.count ?? 0;
}

/**
 * Takım adından deterministik kulüp kodu üretir.
 * - Bilinen Süper Lig kulüplerinde `getClubColors` üzerinden `"GS"`, `"FB"`, `"BJK"`, `"TS"`, `"GÖZ"` döner.
 * - Bilinmeyen kulüplerde Türkçe karakterler temizlenerek ilk 3 harf büyük kısaltma üretilir.
 */
export function deriveTeamCode(teamName: string): string {
  const known = getClubColors(teamName);
  if (known.code !== "SL") {
    return known.code;
  }

  const asciiLetters = teamName
    .replace(/İ/g, "I")
    .replace(/ı/g, "I")
    .replace(/Ğ/g, "G")
    .replace(/ğ/g, "G")
    .replace(/Ş/g, "S")
    .replace(/ş/g, "S")
    .replace(/Ö/g, "O")
    .replace(/ö/g, "O")
    .replace(/Ü/g, "U")
    .replace(/ü/g, "U")
    .replace(/Ç/g, "C")
    .replace(/ç/g, "C")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase();

  return asciiLetters.slice(0, 3) || "SL";
}

/**
 * İki kulübün karşılaşmasının derbi / öne çıkan maç olup olmadığını belirler.
 * `explicitIsDerby` sunucudan açıkça boolean olarak gelmişse ona uyulur; gelmemişse
 * Büyük Dörtlü (`GS`, `FB`, `BJK`, `TS`) eşleşmeleri otomatik derbi kabul edilir.
 */
export function isDerbyMatch(
  homeCode: string,
  awayCode: string,
  explicitIsDerby?: boolean,
): boolean {
  if (typeof explicitIsDerby === "boolean") {
    return explicitIsDerby;
  }

  const normalizedHome = homeCode.toUpperCase();
  const normalizedAway = awayCode.toUpperCase();
  return (
    normalizedHome !== normalizedAway &&
    BIG_FOUR_CODES.has(normalizedHome) &&
    BIG_FOUR_CODES.has(normalizedAway)
  );
}

/**
 * `extraAttributes` eksik veya geçersiz olduğunda `EventResponseDto.name` başlığından
 * (`"Galatasaray - Fenerbahçe"`, `"Fenerbahçe vs Göztepe"`, `"Galatasaray — Başakşehir"`)
 * ev sahibi ve deplasman takımlarını güvenli şekilde ayırır.
 */
export function splitEventNameIntoTeams(eventName: string): {
  homeTeam: string;
  awayTeam: string;
} {
  const trimmed = eventName.trim();
  if (!trimmed) {
    return { homeTeam: "Karşılaşma", awayTeam: "Deplasman" };
  }

  const separators = [/\s+[-–—]\s+/, /\s+vs\.?\s+/i, /\s+v\s+/i];
  for (const pattern of separators) {
    const parts = trimmed
      .split(pattern)
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    if (parts.length >= 2 && parts[0] && parts[1]) {
      return {
        homeTeam: parts[0],
        awayTeam: parts.slice(1).join(" "),
      };
    }
  }

  return { homeTeam: trimmed, awayTeam: "Deplasman" };
}

function readOptionalPositiveInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === "string" && /^\d+$/.test(value.trim())) {
    const parsed = Number(value.trim());
    return parsed > 0 ? parsed : null;
  }
  return null;
}

function readOptionalPositiveNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

function readOptionalNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * `EventResponseDto` içindeki `eventDetails.extraAttributes` haritasını Zod ile doğrular;
 * eksik veya kısmi meta veri geldiğinde uygulamayı çökertmeden `EventResponseDto.name`
 * üzerinden deterministik fallback meta verisi üretir.
 *
 * @param event `name` ve `eventDetails` alanlarını taşıyan etkinlik özeti
 * @returns Güvenli, `null` kontrollü `ParsedMatchAttributes` nesnesi
 */
export function parseMatchAttributes(
  event: Pick<EventResponseDto, "name" | "eventDetails">,
): ParsedMatchAttributes {
  const rawExtra = event.eventDetails?.extraAttributes;
  const parsed = superLigMatchAttributesSchema.safeParse(rawExtra);

  if (parsed.success) {
    const data = parsed.data;
    const homeTeamCode =
      data.homeTeamCode?.toUpperCase() ?? deriveTeamCode(data.homeTeam);
    const awayTeamCode =
      data.awayTeamCode?.toUpperCase() ?? deriveTeamCode(data.awayTeam);

    return {
      sport: "FOOTBALL",
      league: data.league,
      season: data.season ?? null,
      matchWeek: data.matchWeek,
      homeTeam: data.homeTeam,
      awayTeam: data.awayTeam,
      homeTeamCode,
      awayTeamCode,
      minPriceTry: data.minPriceTry ?? null,
      isDerby: isDerbyMatch(homeTeamCode, awayTeamCode, data.isDerby),
      isStructured: true,
    };
  }

  const record =
    rawExtra && typeof rawExtra === "object" && !Array.isArray(rawExtra)
      ? rawExtra
      : {};
  const fallbackTeams = splitEventNameIntoTeams(event.name);
  const homeTeam =
    readOptionalNonEmptyString(record.homeTeam) ?? fallbackTeams.homeTeam;
  const awayTeam =
    readOptionalNonEmptyString(record.awayTeam) ?? fallbackTeams.awayTeam;
  const homeTeamCode =
    readOptionalNonEmptyString(record.homeTeamCode)?.toUpperCase() ??
    deriveTeamCode(homeTeam);
  const awayTeamCode =
    readOptionalNonEmptyString(record.awayTeamCode)?.toUpperCase() ??
    deriveTeamCode(awayTeam);
  const explicitIsDerby =
    typeof record.isDerby === "boolean" ? record.isDerby : undefined;

  return {
    sport: "FOOTBALL",
    league: readOptionalNonEmptyString(record.league) ?? DEFAULT_LEAGUE_NAME,
    season: readOptionalNonEmptyString(record.season),
    matchWeek: readOptionalPositiveInt(record.matchWeek),
    homeTeam,
    awayTeam,
    homeTeamCode,
    awayTeamCode,
    minPriceTry: readOptionalPositiveNumber(record.minPriceTry),
    isDerby: isDerbyMatch(homeTeamCode, awayTeamCode, explicitIsDerby),
    isStructured: false,
  };
}

/** Backend `ReportReason` enum'u ile birebir hizalı şikayet nedenleri. */
export const REPORT_REASON_VALUES = [
  "FAKE_EVENT",
  "VENUE_MISMATCH",
  "ORGANIZER_FRAUD",
  "INAPPROPRIATE_CONTENT",
  "OTHER",
] as const satisfies readonly ReportReason[];

export const REPORT_DESCRIPTION_MIN_LENGTH = 10;
export const REPORT_DESCRIPTION_MAX_LENGTH = 1000;

export interface ReportReasonOption {
  value: ReportReason;
  label: string;
  description: string;
}

/**
 * `EventReportModal` radyo kartları için kullanıcı dostu Türkçe şikayet nedenleri.
 */
export const REPORT_REASON_OPTIONS: readonly ReportReasonOption[] = [
  {
    value: "FAKE_EVENT",
    label: "Sahte veya Gerçek Dışı Maç",
    description:
      "Karşılaşma resmi fikstürde yer almıyor veya bilet satışı gerçeği yansıtmıyor.",
  },
  {
    value: "VENUE_MISMATCH",
    label: "Hatalı Stadyum / Konum Bilgisi",
    description:
      "Belirtilen stadyum, şehir veya tarih bilgisi kulüp/federasyon duyurusuyla uyuşmuyor.",
  },
  {
    value: "ORGANIZER_FRAUD",
    label: "Organizatör Dolandırıcılığı Şüphesi",
    description:
      "Yetkisiz bilet satışı, yanıltıcı fiyatlandırma veya güven sarsıcı organizatör davranışı.",
  },
  {
    value: "INAPPROPRIATE_CONTENT",
    label: "Uygunsuz veya Yanıltıcı İçerik",
    description:
      "Maç başlığı, kurallar veya açıklama metni topluluk kurallarına aykırı içerik barındırıyor.",
  },
  {
    value: "OTHER",
    label: "Diğer Güvenlik Bildirimi",
    description:
      "Yukarıdaki başlıklar dışında kalan ve moderasyon incelemesi gerektiren bir durum var.",
  },
];

/**
 * Topluluk şikayet / fraud bildirimi (`POST /api/v1/events/{id}/reports`) Zod şeması.
 *
 * Spring Boot Karşılığı & İş Kuralları:
 * - Backend DTO (`EventReportCreateRequestDto`) `reason` (`@NotNull`) ve `description`
 *   (`@Size(max = 1000)`) alanlarını denetler.
 * - Frontend tarafında nitelikli moderasyon kaydı üretmek ve boş/anlamsız raporları
 *   engellemek için `description` alanı da `.trim()` sonrası en az 10, en fazla 1000
 *   karakter olacak şekilde zorunlu tutulur.
 */
export const eventReportSchema = z.object({
  reason: z.enum(REPORT_REASON_VALUES, {
    error: "Lütfen bir bildirim nedeni seçin.",
  }),
  description: z
    .string()
    .trim()
    .min(
      REPORT_DESCRIPTION_MIN_LENGTH,
      `Açıklama en az ${REPORT_DESCRIPTION_MIN_LENGTH} karakter olmalıdır.`,
    )
    .max(
      REPORT_DESCRIPTION_MAX_LENGTH,
      `Açıklama en fazla ${REPORT_DESCRIPTION_MAX_LENGTH} karakter olabilir.`,
    ),
});

export type EventReportFormValues = z.infer<typeof eventReportSchema>;
