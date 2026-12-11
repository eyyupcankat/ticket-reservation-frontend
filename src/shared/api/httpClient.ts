import type { ControllerResponse } from "@/shared/types";
import { ApiClientError } from "./apiError";
import {
  createRefreshCoordinator,
  DEFAULT_API_BASE_URL,
  DEFAULT_REFRESH_PATH,
  defaultRefreshCoordinator,
  isAbortError,
  normalizeBaseUrl,
  normalizePath,
  parseHttpErrorResponse,
  type RefreshCoordinator,
} from "./refreshCoordinator";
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
  /** REST ve GraphQL istemcileri arasında paylaşılan Single-Flight Refresh koordinatörü */
  refreshCoordinator?: RefreshCoordinator;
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

const AUTH_EXCLUDED_PATHS = new Set<string>([
  "/api/v1/auth/login",
  "/api/v1/auth/register",
  "/api/v1/auth/refresh",
  "/api/v1/auth/logout",
]);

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
  const refreshCoordinator =
    config.refreshCoordinator ??
    createRefreshCoordinator({
      baseUrl,
      tokenStorage,
      onAuthFailure: config.onAuthFailure,
      refreshPath,
    });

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
      await refreshCoordinator.refreshAccessTokenSingleFlight();
      return executeRequest<T>(path, options, true);
    }

    if (!response.ok) {
      throw await parseHttpErrorResponse(response, normalizedPathname);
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
      refreshCoordinator.setAuthFailureHandler(handler);
    },
  };
}

/** Uygulama genelinde kullanılan paylaşımlı merkezi HTTP istemcisi. */
export const httpClient: HttpClient = createHttpClient({
  refreshCoordinator: defaultRefreshCoordinator,
});
