const DUMMY_INTERNAL_ORIGIN = "http://localhost.invalid";

/**
 * `next` yönlendirme parametresini Open Redirect saldırılarına karşı doğrular ve temizler.
 *
 * Güvenlik Kuralları (Fail-Secure):
 * - Boş, tanımsız veya yalnızca boşluk içeren değerlerde `fallback` (`"/"`) döner.
 * - Mutlaka tek bir `/` ile başlamalıdır (`"https://evil.com"`, `"//evil.com"`, `"javascript:..."` reddedilir).
 * - Ters eğik çizgi (`\`) ve ASCII kontrol karakterleri (`\u0000-\u001F`, `\u007F`) tarayıcıların
 *   URL normalizasyon farklarıyla bypass edilmesini önlemek için reddedilir.
 * - `new URL(trimmed, DUMMY_INTERNAL_ORIGIN)` ile çift doğrulama yapılarak origin'in değişmediği teyit edilir.
 *
 * @param rawNext URL query parametresinden gelen ham `next` değeri
 * @param fallback Güvenli olmayan durumda dönülecek varsayılan iç yol (varsayılan: `"/"`)
 * @returns Doğrulanmış güvenli uygulama içi yol
 */
export function sanitizeNextPath(
  rawNext: string | null | undefined,
  fallback = "/",
): string {
  if (!rawNext) {
    return fallback;
  }

  const trimmed = rawNext.trim();
  if (!trimmed) {
    return fallback;
  }

  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, DUMMY_INTERNAL_ORIGIN);
    if (parsed.origin !== DUMMY_INTERNAL_ORIGIN) {
      return fallback;
    }
    return trimmed;
  } catch {
    return fallback;
  }
}

/**
 * Korumalı bir rotadan giriş ekranına yönlendirme yaparken güvenli `?next=...` URL'si üretir.
 *
 * @param pathname Mevcut sayfa yolu (örn: `"/organizer/matches"`)
 * @param search Opsiyonel query string (örn: `"?tab=upcoming"`)
 * @returns Giriş sayfası hedef URL'si (`"/login"` veya `"/login?next=..."`)
 */
export function buildLoginRedirectUrl(pathname: string, search = ""): string {
  const normalizedSearch =
    search.startsWith("?") && search.length > 1 ? search : "";
  const candidate = `${pathname}${normalizedSearch}`;
  const safePath = sanitizeNextPath(candidate, "/");

  if (
    safePath === "/" ||
    safePath === "/login" ||
    safePath.startsWith("/login?")
  ) {
    return "/login";
  }

  return `/login?next=${encodeURIComponent(safePath)}`;
}
