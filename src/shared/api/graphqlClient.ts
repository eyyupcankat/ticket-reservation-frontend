import type {
  GraphQlErrorClassification,
  GraphQlErrorExtensions,
  GraphQlErrorItem,
  GraphQlResponse,
} from "@/shared/types";
import {
  ApiClientError,
  isApiErrorPayload,
  type ApiClientErrorOptions,
} from "./apiError";
import {
  createRefreshCoordinator,
  DEFAULT_API_BASE_URL,
  defaultRefreshCoordinator,
  isAbortError,
  normalizeBaseUrl,
  type RefreshCoordinator,
} from "./refreshCoordinator";
import { defaultTokenStorage, type TokenStorage } from "./tokenStorage";

export interface GraphQlClientErrorOptions extends ApiClientErrorOptions {
  classification?: GraphQlErrorClassification;
  extensions?: GraphQlErrorExtensions;
  graphqlErrors: ReadonlyArray<GraphQlErrorItem>;
}

const CLASSIFICATION_STATUS_MAP: Readonly<Record<string, number>> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  BAD_REQUEST: 400,
  INTERNAL_ERROR: 500,
};

function sanitizeExtensions(raw: unknown): GraphQlErrorExtensions | undefined {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return undefined;
  }

  const candidate = raw as Record<string, unknown>;
  const sanitized: GraphQlErrorExtensions = {};

  if (typeof candidate.code === "string" && candidate.code.trim().length > 0) {
    sanitized.code = candidate.code.trim();
  }
  if (
    typeof candidate.httpStatus === "number" &&
    Number.isFinite(candidate.httpStatus)
  ) {
    sanitized.httpStatus = candidate.httpStatus;
  }
  if (
    typeof candidate.classification === "string" &&
    candidate.classification.trim().length > 0
  ) {
    sanitized.classification = candidate.classification.trim();
  }

  return Object.keys(sanitized).length > 0 ? sanitized : undefined;
}

function sanitizeGraphQlErrorItem(raw: unknown): GraphQlErrorItem | null {
  if (typeof raw !== "object" || raw === null) {
    return null;
  }

  const candidate = raw as Record<string, unknown>;
  const message =
    typeof candidate.message === "string" && candidate.message.trim().length > 0
      ? candidate.message.trim()
      : "GraphQL isteği başarısız oldu.";

  const path = Array.isArray(candidate.path)
    ? candidate.path.filter(
        (segment): segment is string | number =>
          typeof segment === "string" || typeof segment === "number",
      )
    : undefined;

  const extensions = sanitizeExtensions(candidate.extensions);

  return {
    message,
    ...(path ? { path } : {}),
    ...(extensions ? { extensions } : {}),
  };
}

/**
 * `/graphql` `errors[]` yanıtlarını `ApiClientError` hiyerarşisine bağlayan istemci hata sınıfı.
 *
 * Neden `ApiClientError`'dan türetildi?
 * - Mevcut `mapApiErrorToUserMessage(error)` ve TanStack Query `onError` dinleyicileri
 *   ekstra adaptör gerektirmeden GraphQL `FORBIDDEN` (`403`), `NOT_FOUND` (`404`) veya
 *   `UNAUTHORIZED` (`401`) hatalarını Türkçe kullanıcı mesajlarına çevirebilir.
 * - `sanitizeExtensions` ile sunucudan sızabilecek beklenmedik yığın izi/ek alanlar temizlenir.
 */
export class GraphQlClientError extends ApiClientError {
  readonly classification?: GraphQlErrorClassification;
  readonly extensions?: GraphQlErrorExtensions;
  readonly graphqlErrors: ReadonlyArray<GraphQlErrorItem>;

  constructor(options: GraphQlClientErrorOptions) {
    super(options);
    this.name = "GraphQlClientError";
    this.classification = options.classification;
    this.extensions = options.extensions;
    this.graphqlErrors = options.graphqlErrors;

    Object.setPrototypeOf(this, new.target.prototype);
  }

  static fromGraphQlErrors(
    errors: ReadonlyArray<GraphQlErrorItem>,
    path: string,
    fallbackHttpStatus?: number,
  ): GraphQlClientError {
    const sanitizedErrors = errors
      .map((err) => sanitizeGraphQlErrorItem(err))
      .filter((err): err is GraphQlErrorItem => err !== null);

    const primary = sanitizedErrors[0];
    const extensions = primary?.extensions;
    const classification = extensions?.classification;

    const status =
      extensions?.httpStatus ??
      (classification ? CLASSIFICATION_STATUS_MAP[classification] : undefined) ??
      fallbackHttpStatus ??
      500;

    const errorCode =
      extensions?.code ??
      (typeof classification === "string" ? classification : undefined) ??
      "GRAPHQL_ERROR";

    const rawMessage = primary?.message ?? "GraphQL isteği başarısız oldu.";

    return new GraphQlClientError({
      status,
      errorCode,
      rawMessage,
      path,
      classification,
      extensions,
      graphqlErrors: sanitizedErrors,
    });
  }
}

export interface GraphQlRequestOptions<
  TVariables extends Record<string, unknown> = Record<string, unknown>,
> {
  query: string;
  variables?: TVariables;
  operationName?: string;
  headers?: Record<string, string>;
  /** True ise `Authorization` başlığı eklenmez ve 401 refresh tetiklenmez */
  skipAuth?: boolean;
  /** TanStack Query iptali için `AbortSignal` */
  signal?: AbortSignal;
}

export interface GraphQlClientConfig {
  /** Tam GraphQL uç noktası (varsayılan: `NEXT_PUBLIC_GRAPHQL_URL` veya `${baseUrl}/graphql`) */
  endpoint?: string;
  /** REST taban adresi (hem varsayılan `/graphql` hem refresh çağrısı için) */
  baseUrl?: string;
  /** Token deposu (DIP) */
  tokenStorage?: TokenStorage;
  /** REST ile ortak Single-Flight Refresh koordinatörü */
  refreshCoordinator?: RefreshCoordinator;
  /** Refresh başarısız olduğunda çağrılacak oturum sonlandırma kancası */
  onAuthFailure?: () => void;
}

export interface GraphQlClient {
  execute<
    TData,
    TVariables extends Record<string, unknown> = Record<string, unknown>,
  >(
    options: GraphQlRequestOptions<TVariables>,
  ): Promise<TData>;
  setAuthFailureHandler(handler: (() => void) | undefined): void;
}

function resolveEndpointPathname(endpoint: string): string {
  try {
    return new URL(endpoint).pathname || "/graphql";
  } catch {
    return "/graphql";
  }
}

function isUnauthorizedGraphQlError(item: GraphQlErrorItem): boolean {
  const ext = item.extensions;
  if (!ext) {
    return false;
  }
  return (
    ext.classification === "UNAUTHORIZED" ||
    ext.httpStatus === 401 ||
    ext.code === "UNAUTHORIZED"
  );
}

/**
 * Backend 6.9 `/graphql` sözleşmesi için merkezi GraphQL istemcisi fabrikası.
 *
 * Neden `httpClient.post` üzerinden gitmiyor?
 * - `httpClient` tüm REST yanıtlarında `ControllerResponse<T>` (`{ status, payload }`) zarfını zorunlu kılar.
 * - GraphQL yanıtları `{ data, errors }` biçimindedir; bu istemci zarf beklentisi olmadan
 *   `GraphQlResponse<T>` açar ve `defaultRefreshCoordinator` üzerinden REST ile aynı Single-Flight
 *   token yenileme kilidini paylaşır.
 */
export function createGraphQlClient(
  config: GraphQlClientConfig = {},
): GraphQlClient {
  const baseUrl = normalizeBaseUrl(
    config.baseUrl ??
      process.env.NEXT_PUBLIC_API_BASE_URL ??
      DEFAULT_API_BASE_URL,
  );
  const endpoint =
    config.endpoint ?? process.env.NEXT_PUBLIC_GRAPHQL_URL ?? `${baseUrl}/graphql`;
  const pathname = resolveEndpointPathname(endpoint);
  const tokenStorage = config.tokenStorage ?? defaultTokenStorage;
  const refreshCoordinator =
    config.refreshCoordinator ??
    createRefreshCoordinator({
      baseUrl,
      tokenStorage,
      onAuthFailure: config.onAuthFailure,
    });

  async function executeRequest<
    TData,
    TVariables extends Record<string, unknown>,
  >(
    options: GraphQlRequestOptions<TVariables>,
    hasRetried: boolean,
  ): Promise<TData> {
    const headers = new Headers(options.headers);
    if (!headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (!headers.has("Accept")) {
      headers.set("Accept", "application/json");
    }

    if (!options.skipAuth) {
      const accessToken = tokenStorage.getAccessToken();
      if (accessToken) {
        headers.set("Authorization", `Bearer ${accessToken}`);
      }
    }

    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          query: options.query,
          ...(options.variables !== undefined
            ? { variables: options.variables }
            : {}),
          ...(options.operationName !== undefined
            ? { operationName: options.operationName }
            : {}),
        }),
        signal: options.signal,
      });
    } catch (error: unknown) {
      if (isAbortError(error)) {
        throw error;
      }
      throw ApiClientError.network(pathname, error);
    }

    if (response.status === 401 && !hasRetried && !options.skipAuth) {
      await refreshCoordinator.refreshAccessTokenSingleFlight();
      return executeRequest<TData, TVariables>(options, true);
    }

    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch (error: unknown) {
      if (!response.ok) {
        throw new ApiClientError({
          status: response.status,
          errorCode: `HTTP_${response.status}`,
          rawMessage: response.statusText || "GraphQL HTTP isteği başarısız oldu.",
          path: pathname,
          cause: error,
        });
      }
      throw new ApiClientError({
        status: response.status,
        errorCode: "INVALID_RESPONSE_JSON",
        rawMessage: "GraphQL sunucu yanıtı geçerli JSON değil.",
        path: pathname,
        cause: error,
      });
    }

    if (typeof parsed === "object" && parsed !== null) {
      const envelope = parsed as GraphQlResponse<TData>;

      if (Array.isArray(envelope.errors) && envelope.errors.length > 0) {
        const sanitized = envelope.errors
          .map((item) => sanitizeGraphQlErrorItem(item))
          .filter((item): item is GraphQlErrorItem => item !== null);

        const hasUnauthorized = sanitized.some(isUnauthorizedGraphQlError);
        if (hasUnauthorized && !hasRetried && !options.skipAuth) {
          await refreshCoordinator.refreshAccessTokenSingleFlight();
          return executeRequest<TData, TVariables>(options, true);
        }

        throw GraphQlClientError.fromGraphQlErrors(
          sanitized.length > 0
            ? sanitized
            : [{ message: "GraphQL isteği başarısız oldu." }],
          pathname,
          response.ok ? undefined : response.status,
        );
      }

      if (!response.ok) {
        if (isApiErrorPayload(parsed)) {
          throw ApiClientError.fromApiError(parsed);
        }
        throw new ApiClientError({
          status: response.status,
          errorCode: `HTTP_${response.status}`,
          rawMessage: response.statusText || "GraphQL HTTP isteği başarısız oldu.",
          path: pathname,
        });
      }

      if (envelope.data !== undefined && envelope.data !== null) {
        return envelope.data;
      }
    }

    if (!response.ok) {
      throw new ApiClientError({
        status: response.status,
        errorCode: `HTTP_${response.status}`,
        rawMessage: response.statusText || "GraphQL HTTP isteği başarısız oldu.",
        path: pathname,
      });
    }

    throw new GraphQlClientError({
      status: 502,
      errorCode: "EMPTY_GRAPHQL_DATA",
      rawMessage: "GraphQL yanıtı geçerli bir veri gövdesi içermiyor.",
      path: pathname,
      graphqlErrors: [],
    });
  }

  return {
    execute: <
      TData,
      TVariables extends Record<string, unknown> = Record<string, unknown>,
    >(
      options: GraphQlRequestOptions<TVariables>,
    ) => executeRequest<TData, TVariables>(options, false),
    setAuthFailureHandler: (handler) => {
      refreshCoordinator.setAuthFailureHandler(handler);
    },
  };
}

/** Uygulama genelinde kullanılan paylaşımlı GraphQL istemcisi (REST ile ortak refresh kilidini kullanır). */
export const graphqlClient: GraphQlClient = createGraphQlClient({
  refreshCoordinator: defaultRefreshCoordinator,
});
