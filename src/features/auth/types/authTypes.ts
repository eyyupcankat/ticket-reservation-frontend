import type { Role } from "@/shared/types";

/**
 * Kayıt sırasında kullanıcı tarafından seçilebilen roller (`ADMIN` asla seçilemez).
 *
 * Backend Güvenlik Karşılığı:
 * - Spring Boot tarafında yetki yükseltme (Privilege Escalation) saldırılarını önlemek için
 *   kayıt uç noktası yalnızca taraftar (`USER`) veya kulüp organizatörü (`ORGANIZER`) kabul eder.
 */
export type RegisterRole = Exclude<Role, "ADMIN">;

/**
 * İstemci oturum yaşam döngüsü durumu.
 *
 * - `"hydrating"`: İlk yükleme sırasında tarayıcı token deposu okunuyor veya `/api/v1/auth/me`
 *   yanıtı bekleniyor; korumalı arayüzlerde erken yönlendirme veya "Giriş Yap" kırpışması yapılmaz.
 * - `"authenticated"`: Geçerli token ile `/api/v1/auth/me` doğrulandı ve `UserResponseDto` mevcut.
 * - `"unauthenticated"`: Token yok veya oturum doğrulanamadı (fail-secure anonim durum).
 */
export type AuthStatus = "hydrating" | "authenticated" | "unauthenticated";

/** `POST /api/v1/auth/login` istek gövdesi (`docs/api-contract.md` §5A). */
export interface LoginRequestDto {
  email: string;
  password: string;
}

/** `POST /api/v1/auth/register` istek gövdesi (`docs/api-contract.md` §5A). */
export interface RegisterRequestDto {
  name: string;
  email: string;
  password: string;
  phoneNumber?: string;
  role: RegisterRole;
}

/** `POST /api/v1/auth/logout` tek cihaz çıkış istek gövdesi. */
export interface LogoutRequestDto {
  refreshToken: string;
}

/** `PATCH /api/v1/auth/change-password` 2FA OTP korumalı şifre değiştirme gövdesi. */
export interface ChangePasswordRequestDto {
  currentPassword: string;
  newPassword: string;
  otpCode: string;
}

/** `POST /api/v1/auth/forgot-password` istek gövdesi. */
export interface ForgotPasswordRequestDto {
  email: string;
}

/** `POST /api/v1/auth/reset-password` istek gövdesi. */
export interface ResetPasswordRequestDto {
  email: string;
  otpCode: string;
  newPassword: string;
}

/** `PUT /api/v1/users/{id}` profil güncelleme istek gövdesi. */
export interface UpdateUserProfileRequestDto {
  name: string;
  phoneNumber?: string | null;
}
