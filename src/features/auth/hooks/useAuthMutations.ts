"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ApiClientError } from "@/shared/api";
import type { AuthResponseDto } from "@/shared/types";
import { authApi } from "../api/authApi";
import { useAuthStore } from "../store/authStore";
import type { LoginRequestDto, RegisterRequestDto } from "../types/authTypes";
import { AUTH_ME_QUERY_KEY } from "./useAuth";

/**
 * Giriş (`POST /api/v1/auth/login`) mutasyon kancası.
 *
 * Akış ve Önbellek Senkronizasyonu:
 * 1. Public `authApi.login` çağrısı ile `AuthResponseDto` alınır.
 * 2. Başarı anında token çifti `useAuthStore.getState().markAuthenticated(...)` ile
 *    `defaultTokenStorage`'a kaydedilir.
 * 3. `queryClient.setQueryData(AUTH_ME_QUERY_KEY, response.user)` ile `["auth", "me"]`
 *    önbelleği anında doldurulur; böylece yönlendirme sonrası gereksiz ikinci bir
 *    `/api/v1/auth/me` isteği atılmadan `AppNavbar` ve `RoleGuard` anında güncellenir.
 */
export function useLoginMutation() {
  const queryClient = useQueryClient();

  return useMutation<AuthResponseDto, ApiClientError, LoginRequestDto>({
    mutationFn: (payload) => authApi.login(payload),
    onSuccess: (response) => {
      useAuthStore.getState().markAuthenticated({
        accessToken: response.accessToken,
        refreshToken: response.refreshToken,
      });
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, response.user);
    },
  });
}

/**
 * Kayıt (`POST /api/v1/auth/register`) mutasyon kancası.
 *
 * Giriş ile aynı tekil kaynak senkronizasyonunu uygular: token'ları kaydeder ve
 * `response.user` profilini doğrudan TanStack Query `["auth", "me"]` önbelleğine yazar.
 */
export function useRegisterMutation() {
  const queryClient = useQueryClient();

  return useMutation<AuthResponseDto, ApiClientError, RegisterRequestDto>({
    mutationFn: (payload) => authApi.register(payload),
    onSuccess: (response) => {
      useAuthStore.getState().markAuthenticated({
        accessToken: response.accessToken,
        refreshToken: response.refreshToken,
      });
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, response.user);
    },
  });
}
