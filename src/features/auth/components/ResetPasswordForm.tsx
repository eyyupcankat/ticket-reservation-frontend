"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, Mail } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { ApiClientError } from "@/shared/api";
import { Alert, Button, Input } from "@/shared/components/ui";
import { useAuth } from "../hooks/useAuth";
import { useResetPasswordMutation } from "../hooks/useAuthMutations";
import { mapOtpActionError } from "../lib/otpErrorMessage";
import { readPendingResetEmail } from "../lib/passwordResetStorage";
import {
  resetPasswordSchema,
  type ResetPasswordFormValues,
} from "../schemas/authSchemas";

const RESET_FIELD_NAMES = new Set<keyof ResetPasswordFormValues>([
  "email",
  "otpCode",
  "newPassword",
  "confirmNewPassword",
]);

const OTP_ERROR_CODES = new Set([
  "INVALID_OTP",
  "OTP_EXPIRED",
  "OTP_MAX_ATTEMPTS_EXCEEDED",
]);

function isResetField(key: string): key is keyof ResetPasswordFormValues {
  return RESET_FIELD_NAMES.has(key as keyof ResetPasswordFormValues);
}

/**
 * 2FA OTP Doğrulamalı Şifre Sıfırlama (`POST /api/v1/auth/reset-password`) formu.
 *
 * Mimari ve Güvenlik Akışı:
 * - Mount anında `readPendingResetEmail()` ile `/forgot-password` adımında girilen
 *   e-posta alanı düzenlenebilir biçimde ön-doldurulur (URL query sızıntısı olmaz).
 * - 6 haneli OTP alanı `Input numeric` (`tabular-data`, `inputMode="numeric"`,
 *   `autoComplete="one-time-code"`) ile sunulur.
 * - Başarılı sıfırlama sonrası backend tüm aktif cihaz oturumlarını global olarak iptal
 *   eder; `useResetPasswordMutation` yerel oturum + storage temizliği yaparak kullanıcıyı
 *   `/login?reason=password-reset` adresine yönlendirir.
 */
export function ResetPasswordForm() {
  const { status } = useAuth();
  const resetPasswordMutation = useResetPasswordMutation();

  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    reset,
    formState: { errors },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      email: "",
      otpCode: "",
      newPassword: "",
      confirmNewPassword: "",
    },
  });

  useEffect(() => {
    // Hydration sonrası geçici sessionStorage e-postasını düzenlenebilir alana aktar
    const savedEmail = readPendingResetEmail();
    if (savedEmail) {
      setValue("email", savedEmail, { shouldDirty: false });
    }
  }, [setValue]);

  useEffect(() => {
    return () => {
      reset({
        email: "",
        otpCode: "",
        newPassword: "",
        confirmNewPassword: "",
      });
      setShowNewPassword(false);
      setShowConfirmPassword(false);
      setFormError(null);
    };
  }, [reset]);

  async function onSubmit(values: ResetPasswordFormValues) {
    setFormError(null);

    try {
      await resetPasswordMutation.mutateAsync({
        email: values.email,
        otpCode: values.otpCode,
        newPassword: values.newPassword,
      });

      reset({
        email: "",
        otpCode: "",
        newPassword: "",
        confirmNewPassword: "",
      });
      setShowNewPassword(false);
      setShowConfirmPassword(false);
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.fieldErrors) {
          for (const [field, message] of Object.entries(error.fieldErrors)) {
            if (isResetField(field)) {
              setError(field, { type: "server", message });
            }
          }
        }

        const mappedMessage = mapOtpActionError(error, "verify");
        if (OTP_ERROR_CODES.has(error.errorCode)) {
          setError("otpCode", { type: "server", message: mappedMessage });
        }

        setFormError(mappedMessage);
        return;
      }

      setFormError("Şifre sıfırlanırken beklenmeyen bir hata oluştu.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-ink">
          Yeni Şifre Belirle
        </h1>
        <p className="text-sm text-ink-secondary">
          E-postanıza gelen 6 haneli doğrulama kodunu ve yeni şifrenizi girin.
          İşlem tamamlandığında tüm cihazlardaki oturumlar kapatılır.
        </p>
      </div>

      {status === "authenticated" && (
        <Alert variant="info" title="Oturumunuz Şu Anda Açık">
          Mevcut şifrenizi biliyorsanız doğrudan{" "}
          <Link
            href="/profile"
            className="font-semibold underline hover:text-ink"
          >
            Profil Güvenlik
          </Link>{" "}
          bölümünden şifrenizi değiştirebilirsiniz.
        </Alert>
      )}

      {formError && (
        <Alert variant="error" title="Şifre Sıfırlanamadı">
          {formError}
        </Alert>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <Input
          label="E-posta"
          type="email"
          autoComplete="email"
          placeholder="ornek@superlig.com"
          required
          leftIcon={<Mail className="size-4" strokeWidth={1.75} />}
          error={errors.email?.message}
          {...register("email")}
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
          hint="E-posta adresinize gönderilen 6 haneli sayısal kodu girin."
          leftIcon={<KeyRound className="size-4" strokeWidth={1.75} />}
          error={errors.otpCode?.message}
          {...register("otpCode")}
        />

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
                showNewPassword ? "Yeni şifreyi gizle" : "Yeni şifreyi göster"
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
                <Eye className="size-4" strokeWidth={1.75} aria-hidden="true" />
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
                <Eye className="size-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          }
          error={errors.confirmNewPassword?.message}
          {...register("confirmNewPassword")}
        />

        <Button
          type="submit"
          isLoading={resetPasswordMutation.isPending}
          loadingText="Şifre sıfırlanıyor..."
          className="w-full"
        >
          Şifreyi Sıfırla
        </Button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-sm text-ink-secondary">
        <Link
          href="/forgot-password"
          className="font-medium text-brand hover:text-brand-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          Yeni doğrulama kodu iste
        </Link>

        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 font-medium text-ink-secondary hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <ArrowLeft className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          Giriş ekranına dön
        </Link>
      </div>
    </div>
  );
}
