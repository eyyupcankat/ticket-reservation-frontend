/**
 * Finansal mutasyonlar (`POST /api/v1/tickets`, `POST /api/v1/tickets/{id}/refund`) için
 * her işlem denemesinde taze bir UUID v4 `Idempotency-Key` üretir.
 *
 * Neden zorunlu?
 * - Ağ kopması veya çift tıklama nedeniyle aynı ödeme/iade isteği sunucuya iki kez ulaşırsa
 *   Spring Boot backend bu anahtar sayesinde mükerrer kart çekimini veya çifte iadeyi engeller.
 * - Aynı anahtarla farklı payload gönderilirse backend `IDEMPOTENCY_PAYLOAD_MISMATCH` döner;
 *   bu yüzden her yeni kullanıcı girişiminde mutlaka taze bir anahtar üretilmelidir.
 *
 * @returns RFC 4122 uyumlu UUID v4 metni
 */
export function createIdempotencyKey(): string {
  return globalThis.crypto.randomUUID();
}
