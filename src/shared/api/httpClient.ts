import type { AuthResponseDto, ControllerResponse } from "@/shared/types";
import { ApiClientError, isApiErrorPayload } from "./apiError";
import { defaultTokenStorage, type TokenStorage } from "./tokenStorage";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type QueryParamValue = string | number | boolean | null | undefined;

export interface HttpRequestOptions {
  method?: HttpMethod;
  /** JSON olarak serileştirilecek istek gövdesi */
  body?: unknown;
  /** Ek HTTP başlıkları */
  headers?: Record<string, string>;
  /** URL query parametreleri (`null` ve `undefined` otomatik atlanır) */
  query?: Record<string, QueryParamValue>;
  /** Finansal uçlar için zorunlu UUID v4 `Idempotency-Key` başlığı */
  idempotencyKey?: string;
  /** PDF gibi ikili (binary) yanıtlar için `"blob"`, standart REST için `"json"` */
  responseType?: "json" | "blob";
  /** True ise `Authorization` başlığı eklenmez ve 401 refresh tetiklenmez */
  skipAuth?: boolean;
  /** TanStack Query iptali veya zaman aşımı için `AbortSignal` */
  signal?: AbortSignal;
}

export interface HttpClientConfig {
  /** Backend taban adresi (varsayılan: `NEXT_PUBLIC_API_BASE_URL` veya `http://localhost:8080`) */
  baseUrl?: string;
  /** Token okuma/yazma/temizleme arayüzü (DIP) */
  tokenStorage?: TokenStorage;
  /** Refresh başarısız olduğunda çağrılacak fail-secure oturum temizleme/yönlendirme kancası */
  onAuthFailure?: () => void;
  /** Token yenileme uç noktası (varsayılan: `/api/v1/auth/refresh`) */
  refreshPath?: string;
}

export interface HttpClient {
  request<T>(path: string, options?: HttpRequestOptions): Promise<T>;
  get<T>(
    path: string,
    options?: Omit<HttpRequestOptions, "method" | "body">,
  ): Promise<T>;
  post<T>(
    path: string,
    body?: unknown,
    options?: Omit<HttpRequestOptions, "method" | "body">,
  ): Promise<T>;
  put<T>(
    path: string,
    body?: unknown,
    options?: Omit<HttpRequestOptions, "method" | "body">,
  ): Promise<T>;
  patch<T>(
    path: string,
    body?: unknown,
    options?: Omit<HttpRequestOptions, "method" | "body">,
  ): Promise<T>;
  delete<T = void>(
    path: string,
    options?: Omit<HttpRequestOptions, "method" | "body">,
  ): Promise<T>;
  /** Ham `application/pdf` gibi binary yanıtlar için `ControllerResponse` zarfını atlayan kısayol */
  getBlob(
    path: string,
    options?: Omit<HttpRequestOptions, "method" | "body" | "responseType">,
  ): Promise<Blob>;
  /** Uygulama başlangıcında (örn. AuthProvider) oturum düşme dinleyicisini bağlar */
  setAuthFailureHandler(handler: (() => void) | undefined): void;
}

const DEFAULT_API_BASE_URL = "http://localhost:8080";
const DEFAULT_REFRESH_PATH = "/api/v1/auth/refresh";

/**
 * Bu uçlardan dönen `401` yanıtları hatalı kimlik bilgisi, geçersiz refresh token veya
 * kasıtlı çıkış anlamına gelir; asla otomatik token yenileme döngüsüne sokulmamalıdır.
 *
 * Neden `/api/v1/auth/logout` hariç tutuldu?
 * - Çıkış isteği zaten gövdede aktif `refreshToken` taşır; `401` durumunda otomatik
 *   refresh tetiklenirse token rotate edilip gövdedeki `refreshToken` geçersizleşir veya
 *   kasıtlı çıkış sırasında `onAuthFailure()` ("Oturum Süresi Doldu") uyarısı tetiklenir.
 * - `/api/v1/auth/logout-all` ise bilerek hariç tutulmaz; süresi dolmuş access token
 *   Single-Flight refresh ile kurtarılıp sunucudaki tüm cihaz oturumları iptal edilebilir.
 */
const AUTH_EXCLUDED_PATHS = new Set<string>([
  "/api/v1/auth/login",
  "/api/v1/auth/register",
  "/api/v1/auth/refresh",
  "/api/v1/auth/logout",
]);

function normalizeBaseUrl(rawUrl: string): string {
  return rawUrl.endsWith("/") ? rawUrl.slice(0, -1) : rawUrl;
}

function normalizePath(path: string): string {
  return path.startsWith("/") ? path : `/${path}`;
}

function extractPathname(path: string): string {
  const normalized = normalizePath(path);
  const queryIndex = normalized.indexOf("?");
  return queryIndex === -1 ? normalized : normalized.slice(0, queryIndex);
}

function buildUrl(
  baseUrl: string,
  path: string,
  query?: Record<string, QueryParamValue>,
): string {
  const url = new URL(`${baseUrl}${normalizePath(path)}`);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== null && value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }

  return url.toString();
}

function isControllerResponseEnvelope<T>(
  value: unknown,
): value is ControllerResponse<T> {
  return (
    typeof value === "object" &&
    value !== null &&
    "payload" in value &&
    "status" in value &&
    typeof (value as Record<string, unknown>).status === "number"
  );
}

function isAuthResponseDto(value: unknown): value is AuthResponseDto {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.accessToken === "string" &&
    candidate.accessToken.length > 0 &&
    typeof candidate.refreshToken === "string" &&
    candidate.refreshToken.length > 0
  );
}

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

async function parseErrorResponse(
  response: Response,
  path: string,
): Promise<ApiClientError> {
  let parsed: unknown = null;

  try {
    parsed = await response.json();
  } catch {
    // Proxy/Gateway kaynaklı JSON dışı (HTML/boş) hata yanıtlarında sessizce fallback'e geç
    parsed = null;
  }

  if (isApiErrorPayload(parsed)) {
    return ApiClientError.fromApiError(parsed);
  }

  return new ApiClientError({
    status: response.status,
    errorCode: `HTTP_${response.status}`,
    rawMessage: response.statusText || "HTTP isteği başarısız oldu.",
    path,
  });
}

/**
 * Uygulama geneli merkezi HTTP istemcisi fabrikası.
 *
 * Mimari ve Güvenlik Akışı (Spring WebClient + Auth Filter Karşılığı):
 * 1. **Tek Kapı & Zarf Açma:** Tüm 2xx JSON yanıtlarından `ControllerResponse<T>.payload` alanını
 *    tip-güvenli çıkarır; `204 No Content` için `undefined`, `responseType: "blob"` (PDF indirme)
 *    için ham `Blob` döner.
 * 2. **Başlık Enjeksiyonu:** Oturum varsa `Authorization: Bearer <token>`, finansal mutasyonlarda
 *    verilmişse `Idempotency-Key` başlığını otomatik ekler.
 * 3. **Single-Flight 401 Refresh Queue (Yarış Koşulu Koruması):**
 *    - Aynı anda birden fazla korunan uç `401 Unauthorized` alırsa yalnızca **tek bir**
 *      `POST /api/v1/auth/refresh` çağrısı başlatılır (`inFlightRefresh` kilidi).
 *    - Diğer paralel 401 istekleri aynı Promise'i bekler; yenileme başarılıysa tümü taze token ile
 *      **en fazla 1 kez** (`hasRetried` bayrağı — sonsuz döngü koruması) yeniden denenir.
 *    - Yenileme başarısızsa (örn. `logout-all` sonrası iptal) token'lar anında temizlenir,
 *      `onAuthFailure` tetiklenir ve fail-secure `ApiClientError(401)` fırlatılır.
 */
export function createHttpClient(config: HttpClientConfig = {}): HttpClient {
  const baseUrl = normalizeBaseUrl(
    config.baseUrl ??
      process.env.NEXT_PUBLIC_API_BASE_URL ??
      DEFAULT_API_BASE_URL,
  );
  const tokenStorage = config.tokenStorage ?? defaultTokenStorage;
  const refreshPath = normalizePath(config.refreshPath ?? DEFAULT_REFRESH_PATH);
  let onAuthFailure = config.onAuthFailure;

  // Eşzamanlı 401 fırtınasında tek bir refresh isteği yürütmek için paylaşılan in-flight kilit
  let inFlightRefresh: Promise<string> | null = null;

  function triggerAuthFailure(): void {
    tokenStorage.clearTokens();
    onAuthFailure?.();
  }

  async function refreshAccessTokenSingleFlight(): Promise<string> {
    if (inFlightRefresh) {
      return inFlightRefresh;
    }

    inFlightRefresh = (async () => {
      const refreshToken = tokenStorage.getRefreshToken();
      if (!refreshToken) {
        triggerAuthFailure();
        throw new ApiClientError({
          status: 401,
          errorCode: "UNAUTHORIZED",
          rawMessage: "Oturum yenileme anahtarı bulunamadı.",
          path: refreshPath,
        });
      }

      let response: Response;
      try {
        response = await fetch(`${baseUrl}${refreshPath}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({ refreshToken }),
        });
      } catch (error: unknown) {
        triggerAuthFailure();
        throw ApiClientError.network(refreshPath, error);
      }

      if (!response.ok) {
        const apiError = await parseErrorResponse(response, refreshPath);
        triggerAuthFailure();
        throw apiError;
      }

      let parsed: unknown;
      try {
        parsed = await response.json();
      } catch (error: unknown) {
        triggerAuthFailure();
        throw new ApiClientError({
          status: 401,
          errorCode: "INVALID_REFRESH_RESPONSE",
          rawMessage: "Token yenileme yanıtı okunamadı.",
          path: refreshPath,
          cause: error,
        });
      }

      if (
        !isControllerResponseEnvelope<unknown>(parsed) ||
        !isAuthResponseDto(parsed.payload)
      ) {
        triggerAuthFailure();
        throw new ApiClientError({
          status: 401,
          errorCode: "INVALID_REFRESH_RESPONSE",
          rawMessage: "Token yenileme yanıtı beklenen sözleşmeye uymuyor.",
          path: refreshPath,
        });
      }

      tokenStorage.setTokens({
        accessToken: parsed.payload.accessToken,
        refreshToken: parsed.payload.refreshToken,
      });

      return parsed.payload.accessToken;
    })().finally(() => {
      inFlightRefresh = null;
    });

    return inFlightRefresh;
  }

  async function executeRequest<T>(
    path: string,
    options: HttpRequestOptions,
    hasRetried: boolean,
  ): Promise<T> {
    const method = options.method ?? "GET";
    const responseType = options.responseType ?? "json";
    const normalizedPathname = extractPathname(path);
    const url = buildUrl(baseUrl, path, options.query);

    const headers = new Headers(options.headers);
    if (options.body !== undefined && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (responseType === "json" && !headers.has("Accept")) {
      headers.set("Accept", "application/json");
    }
    if (options.idempotencyKey) {
      headers.set("Idempotency-Key", options.idempotencyKey);
    }

    if (!options.skipAuth) {
      const accessToken = tokenStorage.getAccessToken();
      if (accessToken) {
        headers.set("Authorization", `Bearer ${accessToken}`);
      }
    }

    let response: Response;
    try {
      response = await fetch(url, {
        method,
        headers,
        body:
          options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: options.signal,
      });
    } catch (error: unknown) {
      if (isAbortError(error)) {
        throw error;
      }
      throw ApiClientError.network(normalizedPathname, error);
    }

    const canAttemptRefresh =
      response.status === 401 &&
      !hasRetried &&
      !options.skipAuth &&
      !AUTH_EXCLUDED_PATHS.has(normalizedPathname) &&
      normalizedPathname !== refreshPath;

    if (canAttemptRefresh) {
      await refreshAccessTokenSingleFlight();
      return executeRequest<T>(path, options, true);
    }

    if (!response.ok) {
      throw await parseErrorResponse(response, normalizedPathname);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    if (responseType === "blob") {
      return (await response.blob()) as T;
    }

    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch (error: unknown) {
      throw new ApiClientError({
        status: response.status,
        errorCode: "INVALID_RESPONSE_JSON",
        rawMessage: "Sunucu yanıtı geçerli JSON değil.",
        path: normalizedPathname,
        cause: error,
      });
    }

    if (!isControllerResponseEnvelope<T>(parsed)) {
      throw new ApiClientError({
        status: response.status,
        errorCode: "INVALID_RESPONSE_ENVELOPE",
        rawMessage: "Sunucu yanıtı ControllerResponse zarfına uymuyor.",
        path: normalizedPathname,
      });
    }

    return parsed.payload;
  }

  return {
    request: <T>(path: string, options: HttpRequestOptions = {}) =>
      executeRequest<T>(path, options, false),
    get: <T>(path: string, options: Omit<HttpRequestOptions, "method" | "body"> = {}) =>
      executeRequest<T>(path, { ...options, method: "GET" }, false),
    post: <T>(
      path: string,
      body?: unknown,
      options: Omit<HttpRequestOptions, "method" | "body"> = {},
    ) => executeRequest<T>(path, { ...options, method: "POST", body }, false),
    put: <T>(
      path: string,
      body?: unknown,
      options: Omit<HttpRequestOptions, "method" | "body"> = {},
    ) => executeRequest<T>(path, { ...options, method: "PUT", body }, false),
    patch: <T>(
      path: string,
      body?: unknown,
      options: Omit<HttpRequestOptions, "method" | "body"> = {},
    ) => executeRequest<T>(path, { ...options, method: "PATCH", body }, false),
    delete: <T = void>(
      path: string,
      options: Omit<HttpRequestOptions, "method" | "body"> = {},
    ) => executeRequest<T>(path, { ...options, method: "DELETE" }, false),
    getBlob: (
      path: string,
      options: Omit<HttpRequestOptions, "method" | "body" | "responseType"> = {},
    ) =>
      executeRequest<Blob>(
        path,
        { ...options, method: "GET", responseType: "blob" },
        false,
      ),
    setAuthFailureHandler: (handler) => {
      onAuthFailure = handler;
    },
  };
}

/** Uygulama genelinde kullanılan paylaşımlı merkezi HTTP istemcisi. */
export const httpClient: HttpClient = createHttpClient();
