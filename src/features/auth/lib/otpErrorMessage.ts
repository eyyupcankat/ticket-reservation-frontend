import { ApiClientError, mapApiErrorToUserMessage } from "@/shared/api";

export type OtpErrorAction = "send" | "verify";

const KNOWN_OTP_DOMAIN_CODES = new Set<string>([
  "INVALID_OTP",
  "OTP_EXPIRED",
  "OTP_MAX_ATTEMPTS_EXCEEDED",
  "OTP_COOLDOWN_ACTIVE",
  "INVALID_CURRENT_PASSWORD",
  "PASSWORD_SAME_AS_OLD",
  "EMAIL_SERVICE_UNAVAILABLE",
  "MAIL_DELIVERY_FAILED",
  "OTP_SEND_FAILED",
  "NETWORK_ERROR",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "ACCOUNT_SUSPENDED",
  "USER_SUSPENDED",
]);

const HANDLED_CLIENT_STATUSES = new Set<number>([400, 401, 403, 422, 429]);

/**
 * 2FA OTP gönderme (`send`) ve doğrulama/şifre güncelleme (`verify`) akışları için
 * bağlamsal Türkçe hata mesajı üretir.
 *
 * Neden ayrı bir yardımcı?
 * - Merkezi `mapApiErrorToUserMessage` bilinmeyen `500` hatalarında genel *"Beklenmeyen
 *   bir hata oluştu"* mesajı döner ve `404` için *"Aradığınız kayıt bulunamadı"* yazar.
 * - Backend 6.10 e-posta/OTP uçları henüz tanımlanmadığında (`404`/`405`/`501`) veya
 *   SMTP/e-posta gönderimi sunucuda hata verdiğinde (`5xx`) kullanıcıya teknik stack trace
 *   sızdırmadan anlaşılır bağlamsal geri bildirim sunulmasını sağlar.
 */
export function mapOtpActionError(
  error: ApiClientError,
  action: OtpErrorAction,
): string {
  if (
    KNOWN_OTP_DOMAIN_CODES.has(error.errorCode) ||
    HANDLED_CLIENT_STATUSES.has(error.status)
  ) {
    return mapApiErrorToUserMessage(error);
  }

  if (error.status === 404 || error.status === 405 || error.status === 501) {
    return "2FA e-posta doğrulama servisi sunucuda henüz aktif değil. Backend 6.10 entegrasyonu tamamlandığında bu işlem kullanılabilir olacaktır.";
  }

  if (error.status >= 500) {
    return action === "send"
      ? "Doğrulama e-postası gönderilemedi. Sunucu e-posta servisi henüz yapılandırılmamış veya geçici olarak yanıt vermiyor olabilir; lütfen daha sonra tekrar deneyin."
      : "Şifre işlemi sunucu kaynaklı bir hata nedeniyle tamamlanamadı. Doğrulama servisi geçici olarak yanıt vermiyor olabilir; lütfen daha sonra tekrar deneyin.";
  }

  return mapApiErrorToUserMessage(error);
}
