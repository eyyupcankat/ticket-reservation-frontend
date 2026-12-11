/**
 * Backend REST & GraphQL standart yanıt zarfları (`docs/api-contract.md` tek gerçek kaynak).
 *
 * Spring Boot Karşılığı:
 * - `ControllerResponse<T>` → `GlobalResponseHandler` tarafından sarılan standart 2xx zarfı.
 * - `PageResponse<T>` → Spring Data `Page<T>` JSON serileştirmesi.
 * - `ApiError<T>` → `@RestControllerAdvice` global exception handler çıktı formatı.
 */

export interface ControllerResponse<T> {
  /** HTTP durum kodu (200, 201, 202 vb.) */
  status: number;
  /** Gerçek DTO veya `PageResponse<T>` gövdesi */
  payload: T;
  /** Epoch milisaniye zaman damgası */
  timestamp: number;
}

/**
 * Spring Data `Page` yanıtının ham JSON sözleşmesi.
 *
 * Not: Jackson boolean getter serileştirmesi yapılandırmaya göre `first`/`last` veya
 * `isFirst`/`isLast` üretebildiği için her iki biçimi de tip seviyesinde karşılıyoruz.
 * UI bileşenlerinde doğrudan kullanmak yerine `normalizePageResponse` ile normalize edilmelidir.
 */
export interface PageResponse<T> {
  content: T[];
  /** 0-tabanlı sayfa indeksi */
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  first?: boolean;
  last?: boolean;
  isFirst?: boolean;
  isLast?: boolean;
}

/** `first` ve `last` alanları kesinleşmiş güvenli sayfalama modeli. */
export interface NormalizedPageResponse<T> {
  content: T[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
  first: boolean;
  last: boolean;
}

/**
 * Jackson'ın `first`/`isFirst` ve `last`/`isLast` serileştirme farklarını tek bir
 * öngörülebilir yapıya indirger; her iki alan da yoksa `pageNumber` ve `totalPages`
 * üzerinden deterministik olarak hesaplar.
 *
 * @param page Backend'den dönen ham `PageResponse<T>` nesnesi
 * @returns `first` ve `last` alanları garanti edilmiş `NormalizedPageResponse<T>`
 */
export function normalizePageResponse<T>(
  page: PageResponse<T>,
): NormalizedPageResponse<T> {
  const first = page.first ?? page.isFirst ?? page.pageNumber <= 0;
  const last =
    page.last ??
    page.isLast ??
    (page.totalPages === 0 || page.pageNumber >= page.totalPages - 1);

  return {
    content: page.content,
    pageNumber: page.pageNumber,
    pageSize: page.pageSize,
    totalElements: page.totalElements,
    totalPages: page.totalPages,
    first,
    last,
  };
}

/**
 * Backend 4xx/5xx hatalarının tek tip sözleşmesi (`ApiError<T>`).
 * - Genel hatalarda `message` düz `string` döner.
 * - Jakarta Bean Validation (`400`) hatalarında `message` alan adı → hata metni (`string` veya `string[]`) map'i döner.
 */
export interface ApiError<T = string | Record<string, string | string[]>> {
  status: number;
  errorCode: string;
  message: T;
  path: string;
  timestamp: string;
  hostName?: string;
}

export type GraphQlErrorClassification =
  | "FORBIDDEN"
  | "UNAUTHORIZED"
  | "NOT_FOUND"
  | "BAD_REQUEST"
  | "INTERNAL_ERROR"
  | (string & {});

export interface GraphQlErrorExtensions {
  code?: string;
  httpStatus?: number;
  classification?: GraphQlErrorClassification;
}

export interface GraphQlErrorItem {
  message: string;
  path?: ReadonlyArray<string | number>;
  extensions?: GraphQlErrorExtensions;
}

/** `/graphql` sorgusundan dönen standart hata yanıt yapısı (stack trace içermez). */
export interface GraphQlErrorResponse {
  data?: null;
  errors: ReadonlyArray<GraphQlErrorItem>;
}

/** `/graphql` başarılı veya kısmi hatalı yanıt zarfı. */
export interface GraphQlResponse<T> {
  data?: T | null;
  errors?: ReadonlyArray<GraphQlErrorItem>;
}
