import { z } from "zod";
import { getClubColors } from "@/shared/lib/stadiumCatalog";
import type { EventResponseDto } from "@/shared/types";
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
