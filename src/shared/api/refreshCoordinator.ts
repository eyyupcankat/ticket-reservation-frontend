import type { AuthResponseDto, ControllerResponse } from "@/shared/types";
import { ApiClientError, isApiErrorPayload } from "./apiError";
import { defaultTokenStorage, type TokenStorage } from "./tokenStorage";

export const DEFAULT_API_BASE_URL = "http://localhost:8080";
export const DEFAULT_REFRESH_PATH = "/api/v1/auth/refresh";

export interface RefreshCoordinatorConfig {
  /** Backend taban adresi (varsayılan: `NEXT_PUBLIC_API_BASE_URL` veya `http://localhost:8080`) */
  baseUrl?: string;
  /** Token okuma/yazma/temizleme deposu (DIP) */
  tokenStorage?: TokenStorage;
  /** Yenileme başarısız olduğunda çağrılacak fail-secure oturum kapatma kancası */
  onAuthFailure?: () => void;
  /** Token yenileme yolu (varsayılan: `/api/v1/auth/refresh`) */
  refreshPath?: string;
}

export interface RefreshCoordinator {
  /**
   * Aynı anda birden fazla REST veya GraphQL isteği `401` aldığında yalnızca
   * tek bir `/api/v1/auth/refresh` çağrısı başlatır ve sonucu bekleyenlere paylaştırır.
   */
  refreshAccessTokenSingleFlight(): Promise<string>;
  /** Oturum düşme dinleyicisini çalışma zamanında (örn. AuthProvider) bağlar */
  setAuthFailureHandler(handler: (() => void) | undefined): void;
}

export function normalizeBaseUrl(rawUrl: string): string {
  return rawUrl.endsWith("/") ? rawUrl.slice(0, -1) : rawUrl;
}

export function normalizePath(path: string): string {
  return path.startsWith("/") ? path : `/${path}`;
}

export function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === "AbortError";
}

export async function parseHttpErrorResponse(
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

/**
 * REST (`httpClient`) ve GraphQL (`graphqlClient`) istemcilerinin paylaştığı
 * Single-Flight JWT Refresh koordinatörü.
 *
 * Neden ayrı bir koordinatör?
 * - Örneğin bir sayfada aynı milisaniyede hem `GET /api/v1/auth/me` (REST) hem de
 *   `POST /graphql` (`eventSeats`) `401 Unauthorized` alırsa, iki ayrı kilit yerine
 *   tek bir `inFlightRefresh` kilidi paylaşılır; böylece refresh token rotation
 *   sırasında ikinci çağrının eski refresh token ile `401` alıp oturumu düşürmesi önlenir.
 */
export function createRefreshCoordinator(
  config: RefreshCoordinatorConfig = {},
): RefreshCoordinator {
  const baseUrl = normalizeBaseUrl(
    config.baseUrl ??
      process.env.NEXT_PUBLIC_API_BASE_URL ??
      DEFAULT_API_BASE_URL,
  );
  const tokenStorage = config.tokenStorage ?? defaultTokenStorage;
  const refreshPath = normalizePath(config.refreshPath ?? DEFAULT_REFRESH_PATH);
  let onAuthFailure = config.onAuthFailure;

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
        const apiError = await parseHttpErrorResponse(response, refreshPath);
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

  return {
    refreshAccessTokenSingleFlight,
    setAuthFailureHandler: (handler) => {
      onAuthFailure = handler;
    },
  };
}

/** Uygulama genelinde REST ve GraphQL istemcilerinin ortak kullandığı tekil refresh koordinatörü. */
export const defaultRefreshCoordinator: RefreshCoordinator =
  createRefreshCoordinator();
