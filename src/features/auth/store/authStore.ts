import { create, type StoreApi, type UseBoundStore } from "zustand";
import {
  defaultTokenStorage,
  type AuthTokens,
  type TokenStorage,
} from "@/shared/api";

/**
 * Minimal istemci oturum durumu store sözleşmesi.
 *
 * Mimari Kural (Server State vs. Client State Ayrımı):
 * - Sunucu verisi olan `UserResponseDto` (ad, e-posta, rol, KYC durumu) ASLA Zustand'a
 *   kopyalanmaz; yalnızca TanStack Query (`["auth", "me"]`) tarafından yönetilir.
 * - Bu store yalnızca istemcinin tarayıcı token deposunu (`defaultTokenStorage`) okuyup
 *   okumadığını (`isHydrated`) ve elde bir oturum token'ı bulunup bulunmadığını
 *   (`hasSessionToken`) takip eder.
 */
export interface AuthStoreState {
  /** Tarayıcı token deposunun client mount sonrası okunup okunmadığı (SSR uyumsuzluk koruması) */
  isHydrated: boolean;
  /** Depoda geçerli olabilecek en az bir oturum token'ının (`accessToken` veya `refreshToken`) varlığı */
  hasSessionToken: boolean;
  /**
   * Kasıtlı çıkış (`logout` / `logout-all`) sırasında `RoleGuard` tarafından tetiklenen
   * `/login?next=...` yarış yönlendirmesini geçici olarak bastırır; temiz `/login` geçişini korur.
   */
  suppressAuthRedirect: boolean;
  /** Mount anında `TokenStorage` üzerinden oturum varlığını tek seferlik senkron okur */
  hydrateFromStorage: () => void;
  /** Login/Register sonrası token'ları kaydeder ve istemci oturum bayrağını açar */
  markAuthenticated: (tokens: AuthTokens) => void;
  /** Çıkış, 401/403 veya refresh hatasında token'ları temizler ve oturumu kapatır */
  clearSession: (options?: { suppressRedirect?: boolean }) => void;
  /** Rota değişiminden sonra `suppressAuthRedirect` bayrağını güvenli varsayılanına sıfırlar */
  resetAuthRedirectSuppression: () => void;
  /** Yalnızca test izolasyonu için store'u ilk (`isHydrated: false`) durumuna döndürür */
  resetForTests: () => void;
}

/**
 * Verilen `TokenStorage` adaptörü üzerine kurulu minimal Zustand auth store fabrikası.
 *
 * Neden ilk değerler `isHydrated: false, hasSessionToken: false`?
 * - Next.js SSR sırasında sunucu tarayıcının `sessionStorage` verisine erişemez.
 * - İlk client render'ı da sunucu HTML'i ile birebir aynı başlamalıdır; aksi halde React
 *   Hydration Mismatch hatası oluşur. `AuthProvider` mount (`useEffect`) anında
 *   `hydrateFromStorage()` çağırarak güvenli geçişi başlatır.
 * - `accessToken` temizlenmiş ama `refreshToken` duruyor olsa bile `hasSessionToken: true`
 *   döner; böylece `/api/v1/auth/me` isteği `httpClient`'ın Single-Flight Refresh akışıyla
 *   oturumu kesintisiz kurtarabilir.
 */
export function createAuthStore(
  tokenStorage: TokenStorage = defaultTokenStorage,
): UseBoundStore<StoreApi<AuthStoreState>> {
  return create<AuthStoreState>((set) => ({
    isHydrated: false,
    hasSessionToken: false,
    suppressAuthRedirect: false,

    hydrateFromStorage: () => {
      const hasToken = Boolean(
        tokenStorage.getAccessToken() || tokenStorage.getRefreshToken(),
      );
      set({
        isHydrated: true,
        hasSessionToken: hasToken,
      });
    },

    markAuthenticated: (tokens: AuthTokens) => {
      tokenStorage.setTokens(tokens);
      set({
        isHydrated: true,
        hasSessionToken: true,
        suppressAuthRedirect: false,
      });
    },

    clearSession: (options) => {
      tokenStorage.clearTokens();
      set({
        isHydrated: true,
        hasSessionToken: false,
        suppressAuthRedirect: Boolean(options?.suppressRedirect),
      });
    },

    resetAuthRedirectSuppression: () => {
      set({
        suppressAuthRedirect: false,
      });
    },

    resetForTests: () => {
      tokenStorage.clearTokens();
      set({
        isHydrated: false,
        hasSessionToken: false,
        suppressAuthRedirect: false,
      });
    },
  }));
}

/** Uygulama genelinde kullanılan paylaşımlı Zustand istemci oturum store'u. */
export const useAuthStore = createAuthStore();
