"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { defaultTokenStorage, type ApiClientError } from "@/shared/api";
import { useToast } from "@/shared/components/ui";
import { clearCooldownStorage } from "@/shared/hooks";
import type { AuthResponseDto, UserResponseDto } from "@/shared/types";
import { authApi } from "../api/authApi";
import {
  clearPendingResetEmail,
  FORGOT_PASSWORD_COOLDOWN_KEY,
} from "../lib/passwordResetStorage";
import { useAuthStore } from "../store/authStore";
import type {
  ChangePasswordRequestDto,
  ForgotPasswordRequestDto,
  LoginRequestDto,
  RegisterRequestDto,
  ResetPasswordRequestDto,
  UpdateUserProfileRequestDto,
} from "../types/authTypes";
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

/**
 * Tek cihazdan güvenli çıkış (`POST /api/v1/auth/logout`) mutasyon kancası.
 *
 * Akış ve Fail-Secure Garanti:
 * 1. Yerel depodan aktif `refreshToken` okunur; mevcutsa `{ refreshToken }` gövdesiyle
 *    `POST /api/v1/auth/logout` çağrılır (`refreshToken` yoksa ağ çağrısı atlanır).
 * 2. Sunucu `5xx` veya ağ hatası verse dahi `finally` bloğunda yerel token'lar ve
 *    TanStack Query önbelleği (`queryClient.clear()`) kesinlikle temizlenir; böylece
 *    kullanıcı hiçbir hata durumunda yerel cihazda "çıkış yapamamış" bırakılmaz.
 * 3. `suppressRedirect: true` ile `RoleGuard`'ın `/login?next=...` yarış yönlendirmesi
 *    bastırılır ve kullanıcı doğrudan `/login` sayfasına yönlendirilir.
 */
export function useLogout() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { showToast } = useToast();

  return useMutation<void, ApiClientError, void>({
    // Çevrimdışıyken mutasyonun sessizce dondurulmasını (paused) önle; anında çalışıp finally ile temizle
    networkMode: "always",
    mutationFn: async () => {
      const refreshToken = defaultTokenStorage.getRefreshToken();

      try {
        if (refreshToken) {
          await authApi.logout({ refreshToken });
        }
      } catch {
        // Fail-secure: sunucu veya ağ hatasında da yerel oturum finally bloğunda temizlenir
      } finally {
        useAuthStore.getState().clearSession({ suppressRedirect: true });
        queryClient.clear();
      }
    },
    onSuccess: () => {
      showToast({
        variant: "success",
        title: "Çıkış Yapıldı",
        message: "Bu cihazdaki oturumunuz güvenli şekilde sonlandırıldı.",
      });
      router.replace("/login");
    },
  });
}

/**
 * Tüm aktif cihazlardan çıkış (`POST /api/v1/auth/logout-all`) mutasyon kancası.
 *
 * Güvenlik ve Hata Politikası (Fail-Honest):
 * - Tek cihaz çıkışının aksine `5xx` veya ağ hatası YUTULMAZ; çünkü sunucuya ulaşılamadıysa
 *   diğer cihazlardaki oturumlar hâlâ aktif kalmıştır. Hata UI'a fırlatılır ki kullanıcı
 *   onay modal'ı içinde açık uyarıyı görüp yeniden deneyebilsin.
 * - Sunucudan `2xx` onay alındığında tüm yerel token'lar ve TanStack Query önbelleği
 *   temizlenir, kullanıcı bilgilendirme toast'u ile `/login` sayfasına yönlendirilir.
 */
export function useLogoutAll() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { showToast } = useToast();

  return useMutation<void, ApiClientError, void>({
    // Çevrimdışıyken mutasyonun sessizce dondurulmasını önle; anında NETWORK_ERROR fırlatıp modal'da uyar
    networkMode: "always",
    mutationFn: () => authApi.logoutAll(),
    onSuccess: () => {
      useAuthStore.getState().clearSession({ suppressRedirect: true });
      queryClient.clear();
      showToast({
        variant: "success",
        title: "Tüm Cihazlardan Çıkış Yapıldı",
        message:
          "Aktif tüm cihazlarınızdaki oturumlar sonlandırıldı. Lütfen tekrar giriş yapın.",
      });
      router.replace("/login");
    },
  });
}

/**
 * Şifremi unuttum (`POST /api/v1/auth/forgot-password`) mutasyon kancası.
 *
 * Güvenlik Notu (User-Enumeration Koruması):
 * - Backend 6.10 sözleşmesi kayıtlı/kayıtsız tüm e-postalar için sabit `200 OK` döner;
 *   UI katmanı da her zaman aynı nötr bilgilendirme mesajını gösterir.
 */
export function useForgotPasswordMutation() {
  return useMutation<void, ApiClientError, ForgotPasswordRequestDto>({
    networkMode: "always",
    mutationFn: (payload) => authApi.forgotPassword(payload),
  });
}

/**
 * 2FA OTP ile şifre sıfırlama (`POST /api/v1/auth/reset-password`) mutasyon kancası.
 *
 * Akış ve Global Oturum İptali:
 * - Başarı anında bekleyen e-posta ve cooldown `sessionStorage` kayıtları temizlenir.
 * - Backend tüm cihazlardaki oturumları iptal ettiği için varsa yerel oturum da
 *   fail-secure temizlenir (`clearSession` + `queryClient.clear()`) ve kullanıcı
 *   `/login?reason=password-reset` adresine yönlendirilir.
 */
export function useResetPasswordMutation() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { showToast } = useToast();

  return useMutation<void, ApiClientError, ResetPasswordRequestDto>({
    networkMode: "always",
    mutationFn: (payload) => authApi.resetPassword(payload),
    onSuccess: () => {
      clearPendingResetEmail();
      clearCooldownStorage(FORGOT_PASSWORD_COOLDOWN_KEY);
      useAuthStore.getState().clearSession({ suppressRedirect: true });
      queryClient.clear();
      showToast({
        variant: "success",
        title: "Şifreniz Sıfırlandı",
        message:
          "Tüm cihazlardaki oturumlarınız sonlandırıldı. Yeni şifrenizle giriş yapabilirsiniz.",
      });
      router.replace("/login?reason=password-reset");
    },
  });
}

/**
 * Oturumu açık kullanıcı için 2FA şifre değiştirme OTP'si isteme
 * (`POST /api/v1/auth/change-password/otp`) mutasyon kancası.
 */
export function useRequestChangePasswordOtpMutation() {
  return useMutation<void, ApiClientError, void>({
    networkMode: "always",
    mutationFn: () => authApi.requestChangePasswordOtp(),
  });
}

/**
 * 2FA OTP doğrulamalı şifre değiştirme (`PATCH /api/v1/auth/change-password`)
 * mutasyon kancası.
 *
 * Akış ve Global Oturum İptali:
 * - Backend 6.10 sözleşmesi şifre değişikliğinde tüm cihaz oturumlarını iptal eder;
 *   bu nedenle yerel token'lar + TanStack Query önbelleği temizlenir ve kullanıcı
 *   `/login?reason=password-changed` adresine yönlendirilir.
 */
export function useChangePasswordMutation() {
  const queryClient = useQueryClient();
  const router = useRouter();
  const { showToast } = useToast();

  return useMutation<void, ApiClientError, ChangePasswordRequestDto>({
    networkMode: "always",
    mutationFn: (payload) => authApi.changePassword(payload),
    onSuccess: () => {
      useAuthStore.getState().clearSession({ suppressRedirect: true });
      queryClient.clear();
      showToast({
        variant: "success",
        title: "Şifreniz Güncellendi",
        message:
          "Güvenliğiniz için tüm cihazlardaki oturumlarınız sonlandırıldı. Yeni şifrenizle giriş yapın.",
      });
      router.replace("/login?reason=password-changed");
    },
  });
}

export interface UpdateProfileMutationVariables {
  /** Güncellenecek kullanıcının UUID kimliği (`PUT /api/v1/users/{id}`) */
  userId: string;
  /** İsim ve normalize edilmiş telefon (`string | null`) yükü */
  payload: UpdateUserProfileRequestDto;
}

/**
 * Kullanıcı profil güncelleme (`PUT /api/v1/users/{id}`) mutasyon kancası.
 *
 * Tek Gerçek Kaynak (SSOT) Önbellek Senkronizasyonu:
 * - Backend `200 OK` ile güncel `UserResponseDto` döndüğünde
 *   `queryClient.setQueryData(AUTH_ME_QUERY_KEY, updatedUser)` çağrılır;
 *   böylece ikinci bir `/api/v1/auth/me` isteğine gerek kalmadan `ProfileView`
 *   ve `AppNavbar` üzerindeki kullanıcı adı ve bilgiler anında güncellenir.
 * - Başarı durumunda kullanıcıya `Toast` bildirimi gösterilir; `400`/`403`/`429`
 *   gibi hatalar form katmanında alan bazlı veya `Alert` ile işlenmek üzere fırlatılır.
 */
export function useUpdateProfileMutation() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  return useMutation<
    UserResponseDto,
    ApiClientError,
    UpdateProfileMutationVariables
  >({
    networkMode: "always",
    mutationFn: ({ userId, payload }) =>
      authApi.updateUserProfile(userId, payload),
    onSuccess: (updatedUser) => {
      queryClient.setQueryData(AUTH_ME_QUERY_KEY, updatedUser);
      showToast({
        variant: "success",
        title: "Profil Güncellendi",
        message: "Ad soyad ve iletişim bilgileriniz başarıyla kaydedildi.",
      });
    },
  });
}
