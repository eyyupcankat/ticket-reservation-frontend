/**
 * Deterministik `seatCode` üretim, ayrıştırma ve PostgreSQL `VARCHAR(50)` doğrulama yardımcıları.
 *
 * Mimari Rol & Backend Eşleşmesi:
 * - Spring Boot tarafındaki `SeatGenerationServiceImpl.buildSeatsFromSections` mantığının
 *   frontend tarafındaki birebir deterministik karşılığıdır (`docs/api-contract.md` §7).
 * - Backend `sectionCode` ve `rowLabel` üzerinde yalnızca `.trim()` uygular (büyük harf zorlaması
 *   veya regex temizliği yapmaz); bu nedenle istemci de aynı kuralı izler.
 * - `seats.seat_code` sütunu PostgreSQL şemasında `VARCHAR(50)` ile sınırlı olduğundan
 *   tüm üretilen koltuk kodları kaydetmeden önce `MAX_SEAT_CODE_LENGTH` ile doğrulanır.
 */

/** PostgreSQL `seats.seat_code` (`VARCHAR(50)`) sütun üst sınırı. */
export const MAX_SEAT_CODE_LENGTH = 50;

const POSITIVE_INT_PATTERN = /^[1-9]\d*$/;
const ALPHA_ROW_PATTERN = /^[A-Za-z]+$/;
const PREFIXED_ROW_PATTERN = /^[Rr]\d+$/;

export interface ParsedSeatCode {
  /** Ham (trim edilmiş) koltuk kodu, örn: `"KUZEY-101-A-14"` */
  seatCode: string;
  /** Blok / bölüm kodu, örn: `"KUZEY-101"` */
  sectionCode: string;
  /** Sıra etiketi (`"A"`, `"AA"`, `"R01"`); sırasız Genel Giriş koltuklarında `null` */
  rowLabel: string | null;
  /** 1-tabanlı koltuk numarası (`>= 1`) */
  seatNumber: number;
  /** Sırasız Genel Giriş (`{sectionCode}-{seatNumber}`) koltuğu mu? */
  isGeneralAdmission: boolean;
}

export interface SeatCodeLengthInspectableBlock {
  sectionCode: string;
  isGeneralAdmission?: boolean;
  generalAdmissionCapacity?: number;
  rows: ReadonlyArray<{
    rowLabel: string;
    seatCount: number;
  }>;
}

/**
 * 1-tabanlı sıra indeksini Excel benzeri harf etiketine çevirir.
 * Backend `SeatGenerationServiceImpl.getRowLetter(int)` metoduyla %100 aynı algoritmadır:
 * `1 -> "A"`, `26 -> "Z"`, `27 -> "AA"`, `28 -> "AB"`, `52 -> "AZ"`, `53 -> "BA"`, `702 -> "ZZ"`, `703 -> "AAA"`.
 *
 * @param rowNumber 1'den büyük veya eşit tam sayı sıra numarası
 * @throws {RangeError} `rowNumber` pozitif tam sayı değilse
 */
export function indexToRowLabel(rowNumber: number): string {
  if (!Number.isInteger(rowNumber) || rowNumber <= 0) {
    throw new RangeError("Sıra numarası 0'dan büyük bir tam sayı olmalıdır.");
  }

  let current = rowNumber;
  let result = "";

  while (current > 0) {
    const remainder = (current - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    current = Math.floor((current - 1) / 26);
  }

  return result;
}

/**
 * Koltuk kodunun PostgreSQL `seats.seat_code` (`VARCHAR(50)`) sınırına sığıp sığmadığını doğrular.
 */
export function isValidSeatCodeLength(seatCode: string): boolean {
  return seatCode.length > 0 && seatCode.length <= MAX_SEAT_CODE_LENGTH;
}

/**
 * Backend `SeatGenerationServiceImpl` kurallarıyla birebir uyumlu `seatCode` üretir:
 * - Sıralı blok: `{sectionCode}-{rowLabel}-{seatNumber}` (ör. `KUZEY-101-A-14`)
 * - Sırasız Genel Giriş (`rowLabel` null/boş): `{sectionCode}-{seatNumber}` (ör. `GA-12`)
 *
 * @throws {RangeError} `sectionCode` boşsa veya `seatNumber` pozitif tam sayı değilse
 */
export function buildSeatCode(
  sectionCode: string,
  rowLabel: string | null | undefined,
  seatNumber: number,
): string {
  const cleanSection = sectionCode.trim();
  if (cleanSection.length === 0) {
    throw new RangeError("Bölüm kodu (sectionCode) boş olamaz.");
  }

  if (!Number.isInteger(seatNumber) || seatNumber <= 0) {
    throw new RangeError(
      "Koltuk numarası (seatNumber) 0'dan büyük bir tam sayı olmalıdır.",
    );
  }

  const cleanRow = rowLabel?.trim() ?? "";
  if (cleanRow.length > 0) {
    return `${cleanSection}-${cleanRow}-${seatNumber}`;
  }

  return `${cleanSection}-${seatNumber}`;
}

/**
 * Sağdan sola ayrıştırmada sondan ikinci parçanın bir sıra etiketi olup olmadığını sezgisel olarak belirler.
 * - `"A"`, `"AA"`, `"VIP"` veya `"R01"` / `"r12"` -> `true` (sıra etiketi)
 * - `"101"` gibi saf sayısal blok kodları -> `false` (böylece `"KUZEY-101-12"` Genel Giriş olarak kalır)
 */
export function isLikelyRowLabel(segment: string): boolean {
  const trimmed = segment.trim();
  if (trimmed.length === 0) {
    return false;
  }
  return ALPHA_ROW_PATTERN.test(trimmed) || PREFIXED_ROW_PATTERN.test(trimmed);
}

/**
 * Ham `seatCode` metnini hibrit stratejiyle ayrıştırır:
 * 1. `knownSectionCodes` verilirse en uzun önek (longest-prefix) eşleştirmesi ile
 *    tireli ve karmaşık bölüm kodlarını (`"KUZEY-VIP-101"`, `"Main Floor"`) kesin olarak ayırır.
 * 2. Liste verilmezse sağdan sola ayrıştırma yapar (`isLikelyRowLabel` ile sıralı vs. GA ayrımı).
 *
 * @returns Geçerli `ParsedSeatCode` nesnesi veya biçim geçersizse `null`
 */
export function parseSeatCode(
  rawSeatCode: string,
  knownSectionCodes?: readonly string[],
): ParsedSeatCode | null {
  const trimmed = rawSeatCode.trim();
  if (trimmed.length === 0) {
    return null;
  }

  if (knownSectionCodes && knownSectionCodes.length > 0) {
    const normalizedSections = Array.from(
      new Set(
        knownSectionCodes
          .map((code) => code.trim())
          .filter((code) => code.length > 0),
      ),
    ).sort((a, b) => b.length - a.length);

    for (const sectionCode of normalizedSections) {
      const prefix = `${sectionCode}-`;
      if (!trimmed.startsWith(prefix)) {
        continue;
      }

      const remainder = trimmed.slice(prefix.length);
      if (POSITIVE_INT_PATTERN.test(remainder)) {
        return {
          seatCode: trimmed,
          sectionCode,
          rowLabel: null,
          seatNumber: Number(remainder),
          isGeneralAdmission: true,
        };
      }

      const lastDashIndex = remainder.lastIndexOf("-");
      if (lastDashIndex > 0) {
        const rowPart = remainder.slice(0, lastDashIndex).trim();
        const numPart = remainder.slice(lastDashIndex + 1);
        if (rowPart.length > 0 && POSITIVE_INT_PATTERN.test(numPart)) {
          return {
            seatCode: trimmed,
            sectionCode,
            rowLabel: rowPart,
            seatNumber: Number(numPart),
            isGeneralAdmission: false,
          };
        }
      }
    }
  }

  const parts = trimmed.split("-");
  if (parts.length < 2) {
    return null;
  }

  const lastPart = parts[parts.length - 1];
  if (!lastPart || !POSITIVE_INT_PATTERN.test(lastPart)) {
    return null;
  }
  const seatNumber = Number(lastPart);

  if (parts.length === 2) {
    const sectionCode = parts[0]?.trim() ?? "";
    if (sectionCode.length === 0) {
      return null;
    }
    return {
      seatCode: trimmed,
      sectionCode,
      rowLabel: null,
      seatNumber,
      isGeneralAdmission: true,
    };
  }

  const penultimate = parts[parts.length - 2]?.trim() ?? "";
  if (penultimate.length === 0) {
    return null;
  }

  if (isLikelyRowLabel(penultimate)) {
    const sectionCode = parts.slice(0, -2).join("-").trim();
    if (sectionCode.length === 0) {
      return null;
    }
    return {
      seatCode: trimmed,
      sectionCode,
      rowLabel: penultimate,
      seatNumber,
      isGeneralAdmission: false,
    };
  }

  const sectionCode = parts.slice(0, -1).join("-").trim();
  if (sectionCode.length === 0) {
    return null;
  }

  return {
    seatCode: trimmed,
    sectionCode,
    rowLabel: null,
    seatNumber,
    isGeneralAdmission: true,
  };
}

/**
 * Bir blok için üretilecek en uzun `seatCode` karakter uzunluğunu $O(\text{rows})$ karmaşıklığında hesaplar.
 * 50.000 koltuk nesnesi ayırmadan `VARCHAR(50)` veritabanı sınırını doğrulamak için kullanılır.
 */
export function getMaxSeatCodeLengthForBlock(
  block: SeatCodeLengthInspectableBlock,
): number {
  const cleanSection = block.sectionCode.trim();
  if (cleanSection.length === 0) {
    return 0;
  }

  if (block.isGeneralAdmission) {
    const capacity = Math.max(1, block.generalAdmissionCapacity ?? 1);
    return buildSeatCode(cleanSection, null, capacity).length;
  }

  let maxLength = 0;
  for (const row of block.rows) {
    const cleanRow = row.rowLabel.trim();
    if (cleanRow.length === 0) {
      continue;
    }
    const safeSeatCount = Math.max(1, row.seatCount);
    const length = buildSeatCode(cleanSection, cleanRow, safeSeatCount).length;
    if (length > maxLength) {
      maxLength = length;
    }
  }

  return maxLength;
}
