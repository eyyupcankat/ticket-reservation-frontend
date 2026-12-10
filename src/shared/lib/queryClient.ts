import { QueryClient } from "@tanstack/react-query";
import { ApiClientError } from "@/shared/api";

/**
 * TanStack Query varsayılan yeniden deneme (retry) politikası.
 *
 * Neden `4xx` hatalarında retry YAPMIYORUZ?
 * - `400` (validasyon), `401` (yetkisiz — zaten `httpClient` single-flight refresh yapar),
 *   `403` (yasak), `404` (yok), `409` (koltuk kilitli) ve `429` (rate limit) yanıtlarını
 *   körlemesine tekrar denemek sunucu yükünü artırır ve kullanıcıya yanıtı geciktirir.
 * - Yalnızca ağ kopması (`status === 0`) veya geçici `5xx` sunucu hatalarında en fazla 1 kez
 *   otomatik tekrar denenir.
 */
export function shouldRetryQuery(
  failureCount: number,
  error: unknown,
): boolean {
  if (failureCount >= 1) {
    return false;
  }

  if (error instanceof ApiClientError) {
    if (error.status >= 400 && error.status < 500) {
      return false;
    }
    return true;
  }

  return true;
}

/**
 * Uygulama geneli TanStack Query istemcisi fabrikası.
 *
 * Yapılandırma Özeti:
 * - `staleTime: 30_000` (30 sn): Kısa süreli tekrar ziyaretlerde gereksiz ağ çağrısını önler.
 * - `retry: shouldRetryQuery`: `4xx` hatalarında 0 retry, `5xx`/ağ hatalarında maks 1 retry.
 * - `mutations.retry: false`: Ödeme/koltuk kilidi gibi yazma işlemlerini asla sessizce tekrar etme.
 * - `mutations.networkMode: "always"`: TanStack Query varsayılanı olan `"online"`, tarayıcı
 *   çevrimdışıyken (`navigator.onLine === false`) mutasyonları çalıştırmak yerine sessizce
 *   dondurup internet geldiğinde tekrar oynatır. Güvenlik (logout/logout-all) ve finansal
 *   işlemlerde istek anında denenip fail-fast/fail-secure sonuçlanmalıdır.
 */
export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: shouldRetryQuery,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
        networkMode: "always",
      },
    },
  });
}
