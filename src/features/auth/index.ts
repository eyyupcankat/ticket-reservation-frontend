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
export { LoginForm } from "./components/LoginForm";
export { ProfileView } from "./components/ProfileView";
export { RegisterForm } from "./components/RegisterForm";
export { RoleGuard, type RoleGuardProps } from "./components/RoleGuard";
export { SecuritySessionsCard } from "./components/SecuritySessionsCard";
export {
  AUTH_ME_QUERY_KEY,
  useAuth,
  type UseAuthResult,
} from "./hooks/useAuth";
export {
  useLoginMutation,
  useLogout,
  useLogoutAll,
  useRegisterMutation,
} from "./hooks/useAuthMutations";
export { buildLoginRedirectUrl, sanitizeNextPath } from "./lib/redirect";
export {
  loginSchema,
  normalizeOptionalPhoneNumber,
  registerSchema,
  type LoginFormValues,
  type RegisterFormValues,
} from "./schemas/authSchemas";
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
