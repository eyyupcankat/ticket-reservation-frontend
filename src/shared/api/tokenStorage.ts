/**
 * Kimlik doğrulama token çiftini temsil eden değer nesnesi.
 */
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

/**
 * Token depolama sözleşmesi (Dependency Inversion Principle — DIP).
 *
 * Neden arayüz (interface) olarak soyutlandı?
 * - `httpClient` doğrudan `window.sessionStorage` veya tarayıcı global'lerine bağımlı olmaz.
 * - Vitest testlerinde bellek içi (`createMemoryTokenStorage`) ile %100 izole test edilir.
 * - İleride HttpOnly Cookie veya başka bir depolama stratejisine geçilse bile `httpClient` değişmez.
 */
export interface TokenStorage {
  getAccessToken(): string | null;
  getRefreshToken(): string | null;
  setTokens(tokens: AuthTokens): void;
  clearTokens(): void;
}

const ACCESS_TOKEN_KEY = "superlig.auth.accessToken";
const REFRESH_TOKEN_KEY = "superlig.auth.refreshToken";

/**
 * Yalnızca RAM üzerinde çalışan saf bellek depolama implementasyonu.
 * Testlerde ve SSR (sunucu tarafı) ortamında yan etkisiz çalışır.
 */
export function createMemoryTokenStorage(
  initialTokens?: Partial<AuthTokens>,
): TokenStorage {
  let accessToken: string | null = initialTokens?.accessToken ?? null;
  let refreshToken: string | null = initialTokens?.refreshToken ?? null;

  return {
    getAccessToken: () => accessToken,
    getRefreshToken: () => refreshToken,
    setTokens: (tokens: AuthTokens) => {
      accessToken = tokens.accessToken;
      refreshToken = tokens.refreshToken;
    },
    clearTokens: () => {
      accessToken = null;
      refreshToken = null;
    },
  };
}

/**
 * Tarayıcı ortamı için `sessionStorage` + bellek yedekli güvenli depolama implementasyonu.
 *
 * Neden `localStorage` yerine `sessionStorage` + bellek?
 * - Sayfa yenilemelerinde (`F5`) oturum korunur, ancak tarayıcı sekmesi kapatıldığında token'lar
 *   kalıcı olarak diskte bırakılmaz.
 * - Next.js Server Component / SSR sırasında `window` tanımsız olduğundan sessizce bellek
 *   implementasyonuna düşer; gizli sekme veya storage kısıtlarında hata fırlatmaz.
 */
export function createBrowserTokenStorage(): TokenStorage {
  const memoryFallback = createMemoryTokenStorage();

  function getSafeSessionStorage(): Storage | null {
    if (typeof window === "undefined") {
      return null;
    }

    try {
      return window.sessionStorage;
    } catch {
      return null;
    }
  }

  return {
    getAccessToken: () => {
      const storage = getSafeSessionStorage();
      if (!storage) {
        return memoryFallback.getAccessToken();
      }
      return storage.getItem(ACCESS_TOKEN_KEY);
    },
    getRefreshToken: () => {
      const storage = getSafeSessionStorage();
      if (!storage) {
        return memoryFallback.getRefreshToken();
      }
      return storage.getItem(REFRESH_TOKEN_KEY);
    },
    setTokens: (tokens: AuthTokens) => {
      memoryFallback.setTokens(tokens);
      const storage = getSafeSessionStorage();
      if (storage) {
        storage.setItem(ACCESS_TOKEN_KEY, tokens.accessToken);
        storage.setItem(REFRESH_TOKEN_KEY, tokens.refreshToken);
      }
    },
    clearTokens: () => {
      memoryFallback.clearTokens();
      const storage = getSafeSessionStorage();
      if (storage) {
        storage.removeItem(ACCESS_TOKEN_KEY);
        storage.removeItem(REFRESH_TOKEN_KEY);
      }
    },
  };
}

/** Uygulama geneli varsayılan token depolama örneği. */
export const defaultTokenStorage: TokenStorage = createBrowserTokenStorage();
