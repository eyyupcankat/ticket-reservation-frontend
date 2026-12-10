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
export { ChangePasswordCard } from "./components/ChangePasswordCard";
export { ForgotPasswordForm } from "./components/ForgotPasswordForm";
export { LoginForm } from "./components/LoginForm";
export {
  OrganizerKycSummaryCard,
  type OrganizerKycSummaryCardProps,
} from "./components/OrganizerKycSummaryCard";
export {
  ProfileDetailsCard,
  type ProfileDetailsCardProps,
} from "./components/ProfileDetailsCard";
export { ProfileView } from "./components/ProfileView";
export { RegisterForm } from "./components/RegisterForm";
export { ResetPasswordForm } from "./components/ResetPasswordForm";
export { RoleGuard, type RoleGuardProps } from "./components/RoleGuard";
export { SecuritySessionsCard } from "./components/SecuritySessionsCard";
export {
  AUTH_ME_QUERY_KEY,
  useAuth,
  type UseAuthResult,
} from "./hooks/useAuth";
export {
  useChangePasswordMutation,
  useForgotPasswordMutation,
  useLoginMutation,
  useLogout,
  useLogoutAll,
  useRegisterMutation,
  useRequestChangePasswordOtpMutation,
  useResetPasswordMutation,
  useUpdateProfileMutation,
  type UpdateProfileMutationVariables,
} from "./hooks/useAuthMutations";
export { buildLoginRedirectUrl, sanitizeNextPath } from "./lib/redirect";
export {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  normalizeOptionalPhoneNumber,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  type ChangePasswordFormValues,
  type ForgotPasswordFormValues,
  type LoginFormValues,
  type RegisterFormValues,
  type ResetPasswordFormValues,
  type UpdateProfileFormValues,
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
