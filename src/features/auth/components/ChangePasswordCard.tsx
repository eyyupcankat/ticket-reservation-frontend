"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, KeyRound, Lock, RefreshCw, Shield } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { ApiClientError } from "@/shared/api";
import {
  Alert,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from "@/shared/components/ui";
import { clearCooldownStorage, useCooldown } from "@/shared/hooks";
import { useAuth } from "../hooks/useAuth";
import {
  useChangePasswordMutation,
  useRequestChangePasswordOtpMutation,
} from "../hooks/useAuthMutations";
import { mapOtpActionError } from "../lib/otpErrorMessage";
import { getChangePasswordCooldownKey } from "../lib/passwordResetStorage";
import {
  changePasswordSchema,
  type ChangePasswordFormValues,
} from "../schemas/authSchemas";

const CHANGE_PASSWORD_FIELDS = new Set<keyof ChangePasswordFormValues>([
  "currentPassword",
  "otpCode",
  "newPassword",
  "confirmNewPassword",
]);

const OTP_ERROR_CODES = new Set([
  "INVALID_OTP",
  "OTP_EXPIRED",
  "OTP_MAX_ATTEMPTS_EXCEEDED",
]);

function isChangePasswordField(
  key: string,
): key is keyof ChangePasswordFormValues {
  return CHANGE_PASSWORD_FIELDS.has(key as keyof ChangePasswordFormValues);
}

/**
 * `/profile` sayfası içi 2FA OTP korumalı Şifre Değiştirme Kartı (Backend 6.10 Sözleşmesi).
 *
 * Progresif 2 Adımlı Akış:
 * - **Adım 1:** Başlangıçta yalnızca "Doğrulama Kodu Gönder" aksiyonu sunulur; kullanıcı
 *   `POST /api/v1/auth/change-password/otp` uç noktasını tetikler.
 * - **Adım 2:** Kod gönderildiğinde (veya `F5` sonrası aktif bir 60 sn cooldown sürüyorsa)
 *   60 sn `tabular-data` sayaçlı "Tekrar Gönder" aksiyonu ile birlikte Mevcut Şifre,
 *   6 Haneli OTP ve Yeni Şifre formu açılır (`PATCH /api/v1/auth/change-password`).
 * - **Global Oturum İptali:** Şifre güncellendiğinde backend tüm cihaz oturumlarını iptal
 *   ettiği için yerel oturum + cooldown kaydı temizlenir ve `/login?reason=password-changed`
 *   ekranına yönlendirilir.
 */
export function ChangePasswordCard() {
  const { user } = useAuth();
  const requestOtpMutation = useRequestChangePasswordOtpMutation();
  const changePasswordMutation = useChangePasswordMutation();

  const cooldownStorageKey = user
    ? getChangePasswordCooldownKey(user.id)
    : undefined;
  const cooldown = useCooldown(60, { storageKey: cooldownStorageKey });

  const [hasRequestedOtp, setHasRequestedOtp] = useState(false);
  const [otpFeedback, setOtpFeedback] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      otpCode: "",
      newPassword: "",
      confirmNewPassword: "",
    },
  });

  useEffect(() => {
    return () => {
      reset({
        currentPassword: "",
        otpCode: "",
        newPassword: "",
        confirmNewPassword: "",
      });
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setOtpError(null);
      setFormError(null);
    };
  }, [reset]);

  if (!user) {
    return null;
  }

  const isStepTwoOpen = hasRequestedOtp || cooldown.isActive;

  async function handleRequestOtp() {
    if (!user || cooldown.isActive) {
      return;
    }

    setOtpError(null);
    setFormError(null);

    try {
      await requestOtpMutation.mutateAsync();
      setHasRequestedOtp(true);
      setOtpFeedback(
        `${user.email} adresine 6 haneli doğrulama kodu gönderildi. Kodunuzu girerek yeni şifrenizi belirleyebilirsiniz.`,
      );
      cooldown.start(60);
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.status === 429 || error.errorCode === "OTP_COOLDOWN_ACTIVE") {
          setHasRequestedOtp(true);
          if (!cooldown.isActive) {
            cooldown.start(60);
          }
        }
        setOtpError(mapOtpActionError(error, "send"));
        return;
      }

      setOtpError(
        "Doğrulama kodu gönderilirken beklenmeyen bir hata oluştu.",
      );
    }
  }

  async function onSubmit(values: ChangePasswordFormValues) {
    setFormError(null);
    setOtpError(null);

    try {
      await changePasswordMutation.mutateAsync({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
        otpCode: values.otpCode,
      });

      if (cooldownStorageKey) {
        clearCooldownStorage(cooldownStorageKey);
      }

      reset({
        currentPassword: "",
        otpCode: "",
        newPassword: "",
        confirmNewPassword: "",
      });
      setShowCurrentPassword(false);
      setShowNewPassword(false);
      setShowConfirmPassword(false);
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.fieldErrors) {
          for (const [field, message] of Object.entries(error.fieldErrors)) {
            if (isChangePasswordField(field)) {
              setError(field, { type: "server", message });
            }
          }
        }

        const mappedMessage = mapOtpActionError(error, "verify");
        if (OTP_ERROR_CODES.has(error.errorCode)) {
          setError("otpCode", { type: "server", message: mappedMessage });
        } else if (error.errorCode === "INVALID_CURRENT_PASSWORD") {
          setError("currentPassword", {
            type: "server",
            message: mappedMessage,
          });
        } else if (error.errorCode === "PASSWORD_SAME_AS_OLD") {
          setError("newPassword", { type: "server", message: mappedMessage });
        }

        setFormError(mappedMessage);
        return;
      }

      setFormError("Şifre güncellenirken beklenmeyen bir hata oluştu.");
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-ink">
            <KeyRound className="size-4" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div>
            <CardTitle>2FA Şifre Değiştirme</CardTitle>
            <CardDescription>
              Şifre değişikliği için e-postanıza 6 haneli doğrulama kodu
              gönderilir; işlem sonrası tüm cihaz oturumları kapatılır.
            </CardDescription>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {otpError && (
          <Alert variant="error" title="Doğrulama Kodu İşlemi Başarısız">
            {otpError}
          </Alert>
        )}

        {!isStepTwoOpen ? (
          <div className="flex flex-col justify-between gap-4 rounded-lg border border-line bg-canvas p-4 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-ink">
                Adım 1: E-posta Doğrulama Kodu İsteyin
              </p>
              <p className="text-sm text-ink-secondary">
                Güvenliğiniz için{" "}
                <span className="font-medium text-ink">{user.email}</span>{" "}
                adresine 6 haneli tek kullanımlık doğrulama kodu (OTP)
                gönderilecektir.
              </p>
            </div>

            <Button
              variant="secondary"
              onClick={handleRequestOtp}
              isLoading={requestOtpMutation.isPending}
              loadingText="Kod gönderiliyor..."
              className="shrink-0"
            >
              <Shield
                className="mr-1.5 inline-block size-4"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              Doğrulama Kodu Gönder
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-col justify-between gap-3 rounded-lg border border-line bg-canvas p-3.5 sm:flex-row sm:items-center">
              <p className="text-sm text-ink-secondary">
                {otpFeedback ??
                  `${user.email} adresine gönderilen 6 haneli doğrulama kodunu aşağıya girin.`}
              </p>

              <Button
                variant="secondary"
                size="sm"
                onClick={handleRequestOtp}
                disabled={
                  cooldown.isActive ||
                  requestOtpMutation.isPending ||
                  changePasswordMutation.isPending
                }
                isLoading={requestOtpMutation.isPending}
                loadingText="Gönderiliyor..."
                className="shrink-0"
              >
                <RefreshCw
                  className="mr-1.5 inline-block size-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                {cooldown.isActive ? (
                  <>
                    Tekrar gönder (
                    <span className="tabular-data">
                      {cooldown.remainingSeconds} sn
                    </span>
                    )
                  </>
                ) : (
                  "Kodu Tekrar Gönder"
                )}
              </Button>
            </div>

            {formError && (
              <Alert variant="error" title="Şifre Değiştirilemedi">
                {formError}
              </Alert>
            )}

            <form
              onSubmit={handleSubmit(onSubmit)}
              noValidate
              className="space-y-4"
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Mevcut Şifre"
                  type={showCurrentPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  required
                  leftIcon={<Lock className="size-4" strokeWidth={1.75} />}
                  rightSlot={
                    <button
                      type="button"
                      onClick={() => setShowCurrentPassword((prev) => !prev)}
                      aria-label={
                        showCurrentPassword
                          ? "Mevcut şifreyi gizle"
                          : "Mevcut şifreyi göster"
                      }
                      aria-pressed={showCurrentPassword}
                      className="rounded-md p-1 text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                    >
                      {showCurrentPassword ? (
                        <EyeOff
                          className="size-4"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      ) : (
                        <Eye
                          className="size-4"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  }
                  error={errors.currentPassword?.message}
                  {...register("currentPassword")}
                />

                <Input
                  label="6 Haneli Doğrulama Kodu (OTP)"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  numeric
                  placeholder="000000"
                  required
                  className="tracking-widest"
                  hint="E-postanızdaki 6 haneli sayısal kodu girin."
                  leftIcon={<KeyRound className="size-4" strokeWidth={1.75} />}
                  error={errors.otpCode?.message}
                  {...register("otpCode")}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="Yeni Şifre"
                  type={showNewPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="En az 8 karakter"
                  required
                  hint="En az 8 karakter; büyük harf, küçük harf ve rakam içermelidir."
                  leftIcon={<Lock className="size-4" strokeWidth={1.75} />}
                  rightSlot={
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={
                        showNewPassword
                          ? "Yeni şifreyi gizle"
                          : "Yeni şifreyi göster"
                      }
                      aria-pressed={showNewPassword}
                      className="rounded-md p-1 text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                    >
                      {showNewPassword ? (
                        <EyeOff
                          className="size-4"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      ) : (
                        <Eye
                          className="size-4"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  }
                  error={errors.newPassword?.message}
                  {...register("newPassword")}
                />

                <Input
                  label="Yeni Şifre Tekrarı"
                  type={showConfirmPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Yeni şifrenizi tekrar girin"
                  required
                  leftIcon={<Lock className="size-4" strokeWidth={1.75} />}
                  rightSlot={
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      aria-label={
                        showConfirmPassword
                          ? "Yeni şifre tekrarını gizle"
                          : "Yeni şifre tekrarını göster"
                      }
                      aria-pressed={showConfirmPassword}
                      className="rounded-md p-1 text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                    >
                      {showConfirmPassword ? (
                        <EyeOff
                          className="size-4"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      ) : (
                        <Eye
                          className="size-4"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  }
                  error={errors.confirmNewPassword?.message}
                  {...register("confirmNewPassword")}
                />
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  isLoading={changePasswordMutation.isPending}
                  loadingText="Şifre güncelleniyor..."
                  disabled={requestOtpMutation.isPending}
                >
                  Şifreyi Güncelle
                </Button>
              </div>
            </form>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
