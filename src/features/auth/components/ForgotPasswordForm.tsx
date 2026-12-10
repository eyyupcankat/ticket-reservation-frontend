"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowLeft, Mail, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { ApiClientError } from "@/shared/api";
import { Alert, Button, buttonVariants, Input } from "@/shared/components/ui";
import { useCooldown } from "@/shared/hooks";
import { cn } from "@/shared/lib/cn";
import { useAuth } from "../hooks/useAuth";
import { useForgotPasswordMutation } from "../hooks/useAuthMutations";
import { mapOtpActionError } from "../lib/otpErrorMessage";
import {
  FORGOT_PASSWORD_COOLDOWN_KEY,
  savePendingResetEmail,
} from "../lib/passwordResetStorage";
import {
  forgotPasswordSchema,
  type ForgotPasswordFormValues,
} from "../schemas/authSchemas";

/**
 * Şifremi Unuttum (`POST /api/v1/auth/forgot-password`) istemci formu.
 *
 * Güvenlik ve UX İlkeleri (Backend 6.10 Sözleşmesi):
 * - **User-Enumeration Koruması:** Kayıtlı/kayıtsız tüm e-posta adresleri için daima
 *   sabit nötr başarı mesajı gösterilir; sistemde hesabın varlığı sızdırılmaz.
 * - **URL Sızıntısı Önleme:** Girilen e-posta `?email=...` query parametresi yerine geçici
 *   `sessionStorage` aracılığıyla `/reset-password` ekranına aktarılır.
 * - **60 Saniye Cooldown Koruması:** `useCooldown(..., { storageKey })` ile hem istemci
 *   tarafında gereksiz tekrar istekler engellenir hem de `F5` sonrası kalan süre korunur.
 * - **Oturum Açık Kullanıcı:** Şifresini unutmuş olabileceğinden yönlendirme yapılmaz;
 *   mevcut şifresini biliyorsa `/profile` güvenlik bölümünü kullanabileceği bilgisi sunulur.
 */
export function ForgotPasswordForm() {
  const { status } = useAuth();
  const forgotPasswordMutation = useForgotPasswordMutation();
  const cooldown = useCooldown(60, {
    storageKey: FORGOT_PASSWORD_COOLDOWN_KEY,
  });

  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
    },
  });

  useEffect(() => {
    // Next.js 16 `cacheComponents` rota önbelleğinde geri dönüldüğünde önceki girdileri temizle
    return () => {
      reset({ email: "" });
      setFormError(null);
    };
  }, [reset]);

  async function submitResetRequest(email: string) {
    setFormError(null);

    try {
      await forgotPasswordMutation.mutateAsync({ email });
      savePendingResetEmail(email);
      setSubmittedEmail(email);
      cooldown.start(60);
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.fieldErrors?.email) {
          setError("email", {
            type: "server",
            message: error.fieldErrors.email,
          });
        }

        if (error.status === 429 || error.errorCode === "OTP_COOLDOWN_ACTIVE") {
          if (!cooldown.isActive) {
            cooldown.start(60);
          }
        }

        setFormError(mapOtpActionError(error, "send"));
        return;
      }

      setFormError(
        "Doğrulama kodu talep edilirken beklenmeyen bir hata oluştu.",
      );
    }
  }

  async function onSubmit(values: ForgotPasswordFormValues) {
    await submitResetRequest(values.email);
  }

  async function handleResendCode() {
    if (!submittedEmail || cooldown.isActive) {
      return;
    }

    await submitResetRequest(submittedEmail);
  }

  function handleUseDifferentEmail() {
    setSubmittedEmail(null);
    setFormError(null);
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-ink">
          Şifremi Unuttum
        </h1>
        <p className="text-sm text-ink-secondary">
          Hesabınıza bağlı e-posta adresini girin; şifre sıfırlama için 6 haneli
          tek kullanımlık doğrulama kodu gönderelim.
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
        <Alert variant="error" title="Doğrulama Kodu Gönderilemedi">
          {formError}
        </Alert>
      )}

      {submittedEmail ? (
        <div className="space-y-4">
          <Alert variant="success" title="Doğrulama Kodu İşleme Alındı">
            Eğer bu e-posta adresine kayıtlı bir hesap varsa 6 haneli doğrulama
            kodu gönderilmiştir. Gelen kutunuzu ve gereksiz (spam) klasörünüzü
            kontrol edin.
          </Alert>

          <div className="space-y-2.5">
            <Link
              href="/reset-password"
              className={cn(buttonVariants({ variant: "primary" }), "w-full")}
            >
              Doğrulama Koduyla Şifreyi Sıfırla
            </Link>

            <Button
              variant="secondary"
              onClick={handleResendCode}
              disabled={cooldown.isActive || forgotPasswordMutation.isPending}
              isLoading={forgotPasswordMutation.isPending}
              loadingText="Kod gönderiliyor..."
              className="w-full"
            >
              <RefreshCw
                className="mr-1.5 inline-block size-4"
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

            <Button
              variant="ghost"
              onClick={handleUseDifferentEmail}
              disabled={forgotPasswordMutation.isPending}
              className="w-full"
            >
              Farklı bir e-posta adresi kullan
            </Button>
          </div>
        </div>
      ) : (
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

          <Button
            type="submit"
            isLoading={forgotPasswordMutation.isPending}
            loadingText="Doğrulama kodu gönderiliyor..."
            className="w-full"
          >
            Doğrulama Kodu Gönder
          </Button>
        </form>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4 text-sm text-ink-secondary">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 font-medium text-brand hover:text-brand-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          <ArrowLeft className="size-3.5" strokeWidth={1.75} aria-hidden="true" />
          Giriş ekranına dön
        </Link>

        <Link
          href="/reset-password"
          className="font-medium text-ink-secondary hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          Zaten kodum var
        </Link>
      </div>
    </div>
  );
}
