/**
 * Auth Feature Public API (Bounded Context Facade).
 * Diğer feature'lar auth iç dosyalarına doğrudan değil, yalnızca bu giriş noktasından erişir.
 */
export {
  authApi,
  changePassword,
  createAuthApi,
  forgotPassword,
  getMe,
  login,
  logout,
  logoutAll,
  register,
  requestChangePasswordOtp,
  resetPassword,
  updateUserProfile,
  type AuthApi,
} from "./api/authApi";
export { AppNavbar } from "./components/AppNavbar";
export { AuthProvider, type AuthProviderProps } from "./components/AuthProvider";
export { RoleGuard, type RoleGuardProps } from "./components/RoleGuard";
export {
  AUTH_ME_QUERY_KEY,
  useAuth,
  type UseAuthResult,
} from "./hooks/useAuth";
export { buildLoginRedirectUrl, sanitizeNextPath } from "./lib/redirect";
export {
  createAuthStore,
  useAuthStore,
  type AuthStoreState,
} from "./store/authStore";
export type {
  AuthStatus,
  ChangePasswordRequestDto,
  ForgotPasswordRequestDto,
  LoginRequestDto,
  LogoutRequestDto,
  RegisterRequestDto,
  RegisterRole,
  ResetPasswordRequestDto,
  UpdateUserProfileRequestDto,
} from "./types/authTypes";
