"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect } from "react";
import { ApiClientError } from "@/shared/api";
import type { Role, UserResponseDto } from "@/shared/types";
import { authApi } from "../api/authApi";
import { useAuthStore } from "../store/authStore";
import type { AuthStatus } from "../types/authTypes";

/**
 * Aktif oturum kullanıcısının TanStack Query önbellek anahtarı.
 * Login, Register, Profil güncelleme ve Çıkış mutasyonları bu anahtar üzerinden
 * senkronize edilir veya temizlenir.
 */
export const AUTH_ME_QUERY_KEY = ["auth", "me"] as const;

export interface UseAuthResult {
  /** Sunucudan doğrulanmış aktif kullanıcı profili; anonim veya hata durumunda `null` */
  user: UserResponseDto | null;
  /** Türetilmiş oturum durumu: `"hydrating" | "authenticated" | "unauthenticated"` */
  status: AuthStatus;
  /** Hidrasyon veya `/api/v1/auth/me` ilk doğrulaması sürüyorsa `true` */
  isHydrating: boolean;
  /** Kullanıcı sunucu tarafından doğrulandıysa `true` */
  isAuthenticated: boolean;
  /** `/api/v1/auth/me` sorgusundan dönen son hata (varsa) */
  error: ApiClientError | null;
  /** Kullanıcının verilen rollerden birine sahip olup olmadığını fail-secure kontrol eder */
  hasRole: (allowedRoles: readonly Role[]) => boolean;
  /** `ORGANIZER` veya `ADMIN` rolü için kısayol */
  isOrganizerOrAdmin: boolean;
  /** Yalnızca `ADMIN` rolü için kısayol */
  isAdmin: boolean;
  /** `/api/v1/auth/me` verisini sunucudan yeniden doğrulamayı tetikler */
  refetchMe: () => Promise<unknown>;
}

/**
 * Merkezi oturum hidrasyonu ve fail-secure RBAC yardımcı kancası (`hook`).
 *
 * Mimari ve Güvenlik Akışı (Spring Security `SecurityContextHolder` Karşılığı):
 * 1. **Tek Gerçek Kaynak (SSOT):** Kullanıcı profili (`UserResponseDto`) yalnızca TanStack Query
 *    (`["auth", "me"]`) üzerinde yaşar; Zustand'a asla kopyalanmaz.
 * 2. **Koşullu Hidrasyon:** Yalnızca `isHydrated && hasSessionToken` true iken `GET /api/v1/auth/me`
 *    çağrılır; anonim ziyaretçilerde gereksiz 401 ağ trafiği üretilmez.
 * 3. **Hata Ayrımı (Fail-Secure):**
 *    - `401` / `403` hatalarında yerel token deposu ve `["auth", "me"]` önbelleği temizlenir.
 *    - Geçici `5xx` veya ağ kopması durumunda `user: null` ve `"unauthenticated"` dönülür;
 *      ancak geçerli olabilecek token'lar silinmez (yeniden denemede oturum kurtarılabilir).
 * 4. **Varsayılan Rol Atama Yasağı:** `user` yoksa veya doğrulanmamışsa tüm rol yardımcıları
 *    (`hasRole`, `isOrganizerOrAdmin`, `isAdmin`) kesinlikle `false` döner.
 */
export function useAuth(): UseAuthResult {
  const queryClient = useQueryClient();
  const isHydrated = useAuthStore((state) => state.isHydrated);
  const hasSessionToken = useAuthStore((state) => state.hasSessionToken);

  const meQuery = useQuery<UserResponseDto, ApiClientError>({
    queryKey: AUTH_ME_QUERY_KEY,
    queryFn: ({ signal }) => authApi.getMe(signal),
    enabled: isHydrated && hasSessionToken,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!meQuery.isError) {
      return;
    }

    const queryError = meQuery.error;
    if (
      queryError instanceof ApiClientError &&
      (queryError.status === 401 || queryError.status === 403)
    ) {
      // Yetki/oturum hatasında yerel token'ları ve stale profil önbelleğini anında temizle
      useAuthStore.getState().clearSession();
      queryClient.removeQueries({ queryKey: AUTH_ME_QUERY_KEY });
    }
  }, [meQuery.error, meQuery.isError, queryClient]);

  const user: UserResponseDto | null =
    isHydrated && hasSessionToken && !meQuery.isError
      ? (meQuery.data ?? null)
      : null;

  let status: AuthStatus;
  if (!isHydrated) {
    status = "hydrating";
  } else if (hasSessionToken && meQuery.isPending && !meQuery.isError) {
    status = "hydrating";
  } else if (user !== null) {
    status = "authenticated";
  } else {
    status = "unauthenticated";
  }

  const hasRole = useCallback(
    (allowedRoles: readonly Role[]): boolean => {
      if (!user || status !== "authenticated") {
        return false;
      }
      return allowedRoles.includes(user.role);
    },
    [status, user],
  );

  const isOrganizerOrAdmin = hasRole(["ORGANIZER", "ADMIN"]);
  const isAdmin = hasRole(["ADMIN"]);

  return {
    user,
    status,
    isHydrating: status === "hydrating",
    isAuthenticated: status === "authenticated",
    error: meQuery.isError ? meQuery.error : null,
    hasRole,
    isOrganizerOrAdmin,
    isAdmin,
    refetchMe: meQuery.refetch,
  };
}
