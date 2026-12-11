import type { ApiError } from "@/shared/types";

export interface ApiClientErrorOptions {
  status: number;
  errorCode: string;
  rawMessage: string | Record<string, string | string[]>;
  path: string;
  timestamp?: string;
  fieldErrors?: Record<string, string>;
  cause?: unknown;
}

/**
 * Bir değerin alan bazlı validasyon hata haritası (`Record<string, string | string[]>`)
 * olup olmadığını `any` kullanmadan runtime'da daraltır.
 *
 * Spring Boot `GlobalExceptionHandler.handleValidationException` `Map<String, List<String>>`
 * döndürdüğü için hem tekil `string` hem de `string[]` değerleri kabul edilir.
 */
function isFieldErrorRecord(
  value: unknown,
): value is Record<string, string | string[]> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  return Object.values(value).every(
    (entry) =>
      typeof entry === "string" ||
      (Array.isArray(entry) &&
        entry.length > 0 &&
        entry.every((item) => typeof item === "string")),
  );
}

/**
 * Spring Boot'tan gelen `Record<string, string | string[]>` alan hatalarını
 * form `setError` ile doğrudan tüketilebilecek düz `Record<string, string>` yapısına indirger.
 */
function normalizeFieldErrors(
  record: Record<string, string | string[]>,
): Record<string, string> {
  const normalized: Record<string, string> = {};

  for (const [field, value] of Object.entries(record)) {
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (trimmed) {
        normalized[field] = trimmed;
      }
      continue;
    }

    const joined = value
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
      .join(" ");
    if (joined) {
      normalized[field] = joined;
    }
  }

  return normalized;
}

/**
 * Bilinmeyen bir JSON gövdesinin backend `ApiError` sözleşmesine uyup uymadığını doğrular.
 *
 * Neden var?
 * - HTTP istemcisinde `response.json()` çıktısı `unknown` olarak ele alınır.
 * - Proxy/Gateway kaynaklı JSON dışı veya farklı şekilli hata yanıtlarında runtime çökmesini önler.
 */
export function isApiErrorPayload(value: unknown): value is ApiError {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  const hasValidMessage =
    typeof candidate.message === "string" ||
    isFieldErrorRecord(candidate.message);

  return (
    typeof candidate.status === "number" &&
    typeof candidate.errorCode === "string" &&
    hasValidMessage &&
    typeof candidate.path === "string" &&
    typeof candidate.timestamp === "string"
  );
}

/**
 * Tüm HTTP/API hatalarını tek standartta taşıyan istemci hata sınıfı.
 *
 * Spring Boot Karşılığı:
 * - Backend'deki `BaseException(ErrorMessage)` sınıfının frontend karşılığıdır.
 * - `httpClient` tüm 4xx/5xx ve ağ kesintisi hatalarını bu sınıfa çevirir; UI katmanı ham `Response`
 *   nesneleriyle değil yalnızca `ApiClientError` ve `mapApiErrorToUserMessage` ile konuşur.
 */
export class ApiClientError extends Error {
  readonly status: number;
  readonly errorCode: string;
  readonly fieldErrors?: Record<string, string>;
  readonly rawMessage: string | Record<string, string | string[]>;
  readonly path: string;
  readonly timestamp?: string;

  constructor(options: ApiClientErrorOptions) {
    const summary =
      typeof options.rawMessage === "string"
        ? options.rawMessage
        : "Doğrulama hatası oluştu.";

    super(summary, { cause: options.cause });
    this.name = "ApiClientError";
    this.status = options.status;
    this.errorCode = options.errorCode;
    this.rawMessage = options.rawMessage;
    this.path = options.path;
    this.timestamp = options.timestamp;
    this.fieldErrors = options.fieldErrors;

    // ES hedefi ve alt sınıf zincirinde `instanceof ApiClientError` güvenliğini garanti eder
    Object.setPrototypeOf(this, new.target.prototype);
  }

  /**
   * Backend'den gelen standart `ApiError` gövdesini `ApiClientError` örneğine dönüştürür.
   * `message` alan bazlı map ise (400 Jakarta Bean Validation) otomatik olarak `fieldErrors` alanına ayırır.
   */
  static fromApiError(payload: ApiError): ApiClientError {
    const fieldErrors = isFieldErrorRecord(payload.message)
      ? normalizeFieldErrors(payload.message)
      : undefined;

    return new ApiClientError({
      status: payload.status,
      errorCode: payload.errorCode,
      rawMessage: payload.message,
      path: payload.path,
      timestamp: payload.timestamp,
      fieldErrors,
    });
  }

  /**
   * Çevrimdışı kalma, DNS veya ağ kopması (TypeError) durumları için standart hata üretir.
   */
  static network(path: string, cause?: unknown): ApiClientError {
    return new ApiClientError({
      status: 0,
      errorCode: "NETWORK_ERROR",
      rawMessage: "Ağ bağlantısı kurulamadı.",
      path,
      cause,
    });
  }
}

/**
 * Kritik backend `errorCode` değerlerinin kullanıcı dostu Türkçe mesaj eşleme tablosu.
 * Yeni domain kodları eklendikçe yalnızca bu harita genişletilir (OCP).
 */
const ERROR_CODE_MESSAGES: Readonly<Record<string, string>> = {
  SEAT_ALREADY_LOCKED:
    "Bu koltuk şu anda başka bir taraftar tarafından kilitlendi. Lütfen başka bir koltuk seçin.",
  TICKET_PURCHASE_IN_PROGRESS:
    "Bu koltuk için ödeme işlemi halihazırda devam ediyor. Lütfen birkaç saniye bekleyin.",
  ORGANIZER_KYC_REQUIRED:
    "Etkinlik oluşturabilmek için önce kulüp/organizatör KYC doğrulamanızı tamamlamanız gerekiyor.",
  ORGANIZER_PAYOUT_FROZEN:
    "Organizatör hesabının hakediş ödemeleri güvenlik nedeniyle dondurulmuştur. Yeni işlem yapılamaz.",
  VENUE_SCHEDULE_CONFLICT:
    "Seçilen stadyumda bu tarih ve saat aralığında başka bir etkinlik bulunuyor.",
  IDEMPOTENCY_KEY_REQUIRED:
    "İşlem güvenlik anahtarı (Idempotency-Key) eksik. Lütfen sayfayı yenileyip tekrar deneyin.",
  IDEMPOTENCY_PAYLOAD_MISMATCH:
    "Aynı işlem anahtarıyla farklı bilgi gönderildi. Güvenliğiniz için işlemi yeniden başlatın.",
  TICKET_ALREADY_USED:
    "Bu bilet stadyum turnikesinde daha önce kullanılmış.",
  EVENT_NOT_ACTIVE_FOR_ENTRY:
    "Bu etkinlik şu anda stadyum girişi için aktif değil.",
  PAYMENT_GATEWAY_UNAVAILABLE:
    "Ödeme altyapısına şu anda ulaşılamıyor. Kartınızdan çekim yapılmadı; lütfen biraz sonra tekrar deneyin.",
  UNAUTHORIZED:
    "Oturumunuzun süresi doldu veya giriş yapmanız gerekiyor.",
  INVALID_CREDENTIALS:
    "E-posta veya şifre hatalı. Lütfen bilgilerinizi kontrol edin.",
  EMAIL_ALREADY_EXISTS:
    "Bu e-posta adresi ile kayıtlı bir hesap zaten bulunuyor.",
  USER_ALREADY_EXISTS:
    "Bu e-posta adresi ile kayıtlı bir hesap zaten bulunuyor.",
  ACCOUNT_SUSPENDED:
    "Hesabınız güvenlik nedeniyle geçici olarak askıya alınmıştır.",
  USER_SUSPENDED:
    "Hesabınız güvenlik nedeniyle geçici olarak askıya alınmıştır.",
  INVALID_OTP:
    "Doğrulama kodu hatalı. Lütfen e-postanızdaki 6 haneli kodu kontrol edip tekrar deneyin.",
  OTP_EXPIRED:
    "Doğrulama kodunun süresi dolmuş. Lütfen yeni bir doğrulama kodu isteyin.",
  OTP_MAX_ATTEMPTS_EXCEEDED:
    "Çok fazla hatalı kod denemesi yaptınız. Lütfen yeni bir doğrulama kodu isteyin.",
  OTP_COOLDOWN_ACTIVE:
    "Yeni doğrulama kodu istemeden önce lütfen bekleme süresinin dolmasını bekleyin.",
  INVALID_CURRENT_PASSWORD:
    "Mevcut şifreniz hatalı. Lütfen kontrol edip tekrar deneyin.",
  PASSWORD_SAME_AS_OLD:
    "Yeni şifreniz mevcut şifrenizle aynı olamaz. Lütfen farklı bir şifre seçin.",
  EMAIL_SERVICE_UNAVAILABLE:
    "E-posta doğrulama servisine şu anda ulaşılamıyor. Lütfen kısa bir süre sonra tekrar deneyin.",
  MAIL_DELIVERY_FAILED:
    "Doğrulama e-postası gönderilemedi. Lütfen kısa bir süre sonra tekrar deneyin.",
  OTP_SEND_FAILED:
    "Doğrulama kodu oluşturulamadı veya gönderilemedi. Lütfen biraz sonra tekrar deneyin.",
  FORBIDDEN: "Bu işlemi gerçekleştirmek için yetkiniz bulunmuyor.",
  ACCESS_DENIED: "Bu işlemi gerçekleştirmek için yetkiniz bulunmuyor.",
  "1005": "Bu işlemi gerçekleştirmek için yetkiniz bulunmuyor.",
  "1011": "Hesabınız güvenlik nedeniyle geçici olarak askıya alınmıştır.",
  TOO_MANY_REQUESTS:
    "Çok fazla istek gönderdiniz. Lütfen kısa bir süre bekleyip tekrar deneyin.",
  "1012":
    "Çok fazla istek gönderdiniz. Lütfen kısa bir süre bekleyip tekrar deneyin.",
  EVENT_NOT_FOUND: "Aradığınız karşılaşma bulunamadı.",
  "3000": "Aradığınız karşılaşma bulunamadı.",
  EVENT_ALREADY_REPORTED:
    "Bu karşılaşma için daha önce bildirimde bulundunuz.",
  DUPLICATE_EVENT_REPORT:
    "Bu karşılaşma için daha önce bildirimde bulundunuz.",
  "8000": "Bu karşılaşma için daha önce bildirimde bulundunuz.",
  REPORT_NOT_FOUND: "Aradığınız şikayet kaydı bulunamadı.",
  "8001": "Aradığınız şikayet kaydı bulunamadı.",
  VENUE_NOT_FOUND: "Aradığınız stadyum bulunamadı.",
  "6000": "Aradığınız stadyum bulunamadı.",
  VENUE_SEAT_MAP_NOT_FOUND:
    "Bu stadyum için henüz bir oturma krokisi tanımlanmamış.",
  "6001": "Bu stadyum için henüz bir oturma krokisi tanımlanmamış.",
  SEATS_ALREADY_GENERATED: "Bu karşılaşma için koltuklar daha önce oluşturulmuş.",
  "4006": "Bu karşılaşma için koltuklar daha önce oluşturulmuş.",
  VENUE_CAPACITY_EXCEEDED:
    "Üretilmek istenen koltuk sayısı stadyum kapasitesini aşıyor.",
  "4007": "Üretilmek istenen koltuk sayısı stadyum kapasitesini aşıyor.",
  INVALID_SEAT_MAP_LAYOUT:
    "Stadyum krokisi geçersiz veya bozuk biçimde; harita yüklenemedi.",
  GRAPHQL_ERROR: "Sunucudan veri alınırken bir GraphQL hatası oluştu.",
  NETWORK_ERROR:
    "Sunucuya ulaşılamıyor. İnternet bağlantınızı kontrol edip tekrar deneyin.",
};

const DEFAULT_FALLBACK_MESSAGE =
  "Beklenmeyen bir hata oluştu. Lütfen daha sonra tekrar deneyin.";

/**
 * `ApiClientError` nesnesini kullanıcıya güvenle gösterilebilecek anlaşılır Türkçe mesaja çevirir.
 *
 * Öncelik Sırası (Fail-Secure):
 * 1. Bilinen spesifik `errorCode` eşleşmesi (domain bağlamı en yüksek önceliklidir).
 * 2. Kritik HTTP durum kodları (`429` Rate Limit, `503` Redis/Gateway kesintisi, `401`, `403`, `404`).
 * 3. Alan bazlı form validasyon hataları (`fieldErrors` mevcutsa yönlendirici özet).
 * 4. Bilinmeyen kod/sunucu hatalarında teknik detay sızdırmayan güvenli genel mesaj.
 *
 * @param error Yakalanan `ApiClientError` örneği
 * @returns Kullanıcı arayüzünde gösterilecek Türkçe hata mesajı
 */
export function mapApiErrorToUserMessage(error: ApiClientError): string {
  const mappedByCode = ERROR_CODE_MESSAGES[error.errorCode];
  if (mappedByCode) {
    return mappedByCode;
  }

  if (error.status === 429) {
    return "Çok fazla istek gönderdiniz. Lütfen kısa bir süre bekleyip tekrar deneyin.";
  }

  if (error.status === 503) {
    return "Hizmet geçici olarak kullanılamıyor. Lütfen birkaç dakika sonra tekrar deneyin.";
  }

  if (error.status === 501) {
    return "Bu özellik sunucu tarafında henüz aktif edilmemiş.";
  }

  if (error.status === 502 || error.status === 504) {
    return "Sunucu geçici olarak yanıt veremiyor. Lütfen biraz sonra tekrar deneyin.";
  }

  if (error.status === 401) {
    return "Oturumunuzun süresi doldu. Lütfen tekrar giriş yapın.";
  }

  if (error.status === 403) {
    return "Bu işlemi gerçekleştirmek için yetkiniz bulunmuyor.";
  }

  if (error.status === 404) {
    return "Aradığınız kayıt bulunamadı.";
  }

  if (
    (error.status === 400 || error.status === 422) &&
    error.fieldErrors &&
    Object.keys(error.fieldErrors).length > 0
  ) {
    return "Lütfen formdaki hatalı alanları kontrol edip tekrar deneyin.";
  }

  return DEFAULT_FALLBACK_MESSAGE;
}
