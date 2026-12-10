import { httpClient, type HttpClient } from "@/shared/api";
import type { AuthResponseDto, UserResponseDto } from "@/shared/types";
import type {
  ChangePasswordRequestDto,
  ForgotPasswordRequestDto,
  LoginRequestDto,
  LogoutRequestDto,
  RegisterRequestDto,
  ResetPasswordRequestDto,
  UpdateUserProfileRequestDto,
} from "../types/authTypes";

/**
 * Kimlik doğrulama ve kullanıcı profili API istemci sözleşmesi (DIP).
 *
 * Neden arayüz ve fabrika (`createAuthApi`)?
 * - UI bileşenleri ve hook'lar `fetch` detayını bilmez; tüm çağrılar `httpClient` üzerinden
 *   `ControllerResponse<T>` zarfı açılarak ve `ApiClientError` standardında yürütülür.
 * - Testlerde özel bir `HttpClient` enjekte etmek mümkündür; üretimde varsayılan tekil
 *   `httpClient` kullanılır.
 */
export interface AuthApi {
  /** `GET /api/v1/auth/me` — Aktif oturum sahibinin güncel sunucu profilini getirir. */
  getMe(signal?: AbortSignal): Promise<UserResponseDto>;
  /** `POST /api/v1/auth/login` (Public) — E-posta/şifre ile oturum açar. */
  login(payload: LoginRequestDto): Promise<AuthResponseDto>;
  /** `POST /api/v1/auth/register` (Public) — Yeni taraftar veya organizatör hesabı oluşturur. */
  register(payload: RegisterRequestDto): Promise<AuthResponseDto>;
  /** `POST /api/v1/auth/logout` — Gönderilen `refreshToken` ile mevcut cihaz oturumunu sonlandırır. */
  logout(payload: LogoutRequestDto): Promise<void>;
  /** `POST /api/v1/auth/logout-all` — Kullanıcının tüm aktif cihaz oturumlarını iptal eder. */
  logoutAll(): Promise<void>;
  /** `POST /api/v1/auth/change-password/otp` — Şifre değişikliği için 6 haneli 2FA OTP tetikler. */
  requestChangePasswordOtp(): Promise<void>;
  /** `PATCH /api/v1/auth/change-password` — Mevcut şifre + OTP doğrulamasıyla şifreyi günceller. */
  changePassword(payload: ChangePasswordRequestDto): Promise<void>;
  /** `POST /api/v1/auth/forgot-password` (Public) — Şifre sıfırlama OTP e-postası ister. */
  forgotPassword(payload: ForgotPasswordRequestDto): Promise<void>;
  /** `POST /api/v1/auth/reset-password` (Public) — E-posta + OTP ile yeni şifre tanımlar. */
  resetPassword(payload: ResetPasswordRequestDto): Promise<void>;
  /** `PUT /api/v1/users/{id}` — Kullanıcının ad ve telefon bilgilerini günceller. */
  updateUserProfile(
    userId: string,
    payload: UpdateUserProfileRequestDto,
  ): Promise<UserResponseDto>;
}

/**
 * `docs/api-contract.md` §5A ve §5B ile birebir uyumlu Auth API fabrikası.
 *
 * Güvenlik Notu (`skipAuth: true`):
 * - Yalnızca public uçlarda (`login`, `register`, `forgot-password`, `reset-password`)
 *   `skipAuth: true` kullanılır; böylece gereksiz `Authorization` başlığı eklenmez ve
 *   `401` yanıtlarında otomatik token yenileme döngüsü tetiklenmez.
 * - Void dönüşlü uçlar `httpClient` içindeki `unknown` sonucu bekleyip `undefined` döner;
 *   böylece backend `200 ControllerResponse` veya `204 No Content` dönse de aynı şekilde çalışır.
 */
export function createAuthApi(client: HttpClient = httpClient): AuthApi {
  return {
    getMe: (signal?: AbortSignal) =>
      client.get<UserResponseDto>("/api/v1/auth/me", { signal }),

    login: (payload: LoginRequestDto) =>
      client.post<AuthResponseDto>("/api/v1/auth/login", payload, {
        skipAuth: true,
      }),

    register: (payload: RegisterRequestDto) =>
      client.post<AuthResponseDto>("/api/v1/auth/register", payload, {
        skipAuth: true,
      }),

    logout: async (payload: LogoutRequestDto) => {
      await client.post<unknown>("/api/v1/auth/logout", payload);
    },

    logoutAll: async () => {
      await client.post<unknown>("/api/v1/auth/logout-all");
    },

    requestChangePasswordOtp: async () => {
      await client.post<unknown>("/api/v1/auth/change-password/otp");
    },

    changePassword: async (payload: ChangePasswordRequestDto) => {
      await client.patch<unknown>("/api/v1/auth/change-password", payload);
    },

    forgotPassword: async (payload: ForgotPasswordRequestDto) => {
      await client.post<unknown>("/api/v1/auth/forgot-password", payload, {
        skipAuth: true,
      });
    },

    resetPassword: async (payload: ResetPasswordRequestDto) => {
      await client.post<unknown>("/api/v1/auth/reset-password", payload, {
        skipAuth: true,
      });
    },

    updateUserProfile: (
      userId: string,
      payload: UpdateUserProfileRequestDto,
    ) =>
      client.put<UserResponseDto>(
        `/api/v1/users/${encodeURIComponent(userId)}`,
        payload,
      ),
  };
}

/** Uygulama genelinde kullanılan paylaşımlı Auth API istemcisi. */
export const authApi: AuthApi = createAuthApi();

export const {
  getMe,
  login,
  register,
  logout,
  logoutAll,
  requestChangePasswordOtp,
  changePassword,
  forgotPassword,
  resetPassword,
  updateUserProfile,
} = authApi;
