"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { ApiClientError, mapApiErrorToUserMessage } from "@/shared/api";
import { Alert, Button, Input, useToast } from "@/shared/components/ui";
import { useAuth } from "../hooks/useAuth";
import { useLoginMutation } from "../hooks/useAuthMutations";
import { sanitizeNextPath } from "../lib/redirect";
import { loginSchema, type LoginFormValues } from "../schemas/authSchemas";

const LOGIN_FIELD_NAMES = new Set<keyof LoginFormValues>(["email", "password"]);

function isLoginField(key: string): key is keyof LoginFormValues {
  return LOGIN_FIELD_NAMES.has(key as keyof LoginFormValues);
}

/**
 * E-posta ve şifre ile kullanıcı girişi formu (`POST /api/v1/auth/login`).
 *
 * Mimari ve Güvenlik Özellikleri:
 * - **Form Doğrulama (`react-hook-form` + `zodResolver`):** İstemci tarafında geçersiz
 *   e-posta/boş şifre gönderimini ağ çağrısı yapmadan yakalar.
 * - **Open Redirect Koruması:** `?next=...` parametresi yalnızca `sanitizeNextPath()`
 *   onayından geçen uygulama içi yollara yönlendirilir.
 * - **Çift Tık Koruması:** `loginMutation.isPending` süresince submit butonu kilitlenir.
 * - **Açık Hata Eşlemesi:** `401`, `429` (Rate Limit), `403` (Askıya alınmış hesap) ve
 *   `400` `fieldErrors` doğrudan ilgili input veya sayfa içi `Alert` alanına işlenir.
 */
export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status } = useAuth();
  const { showToast } = useToast();
  const loginMutation = useLoginMutation();

  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const safeNextPath = sanitizeNextPath(searchParams.get("next"), "/");
  const reason = searchParams.get("reason");
  const isSessionExpired = reason === "session-expired";
  const isPasswordChanged = reason === "password-changed";
  const isPasswordReset = reason === "password-reset";

  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  useEffect(() => {
    // Next.js 16 `cacheComponents` (<Activity mode="hidden">) gizlenen rota ağacını bellekte tutar;
    // çıkış sonrası /login'e dönüldüğünde önceki kullanıcının e-posta/şifresinin görünmemesi için
    // rota gizlenirken veya unmount olurken hassas form durumu sıfırlanır.
    return () => {
      reset({ email: "", password: "" });
      setShowPassword(false);
      setFormError(null);
    };
  }, [reset]);

  useEffect(() => {
    if (status === "authenticated") {
      router.replace(safeNextPath);
    }
  }, [router, safeNextPath, status]);

  async function onSubmit(values: LoginFormValues) {
    setFormError(null);

    try {
      const response = await loginMutation.mutateAsync(values);
      reset({ email: "", password: "" });
      setShowPassword(false);
      showToast({
        variant: "success",
        title: "Giriş Başarılı",
        message: `Hoş geldiniz, ${response.user.name}.`,
      });
      router.replace(safeNextPath);
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.fieldErrors) {
          for (const [field, message] of Object.entries(error.fieldErrors)) {
            if (isLoginField(field)) {
              setError(field, { type: "server", message });
            }
          }
        }

        if (
          error.status === 401 &&
          error.errorCode !== "ACCOUNT_SUSPENDED" &&
          error.errorCode !== "USER_SUSPENDED"
        ) {
          setFormError(
            "E-posta veya şifre hatalı. Lütfen bilgilerinizi kontrol edin.",
          );
          return;
        }

        setFormError(mapApiErrorToUserMessage(error));
        return;
      }

      setFormError("Giriş yapılırken beklenmeyen bir hata oluştu.");
    }
  }

  const registerHref =
    safeNextPath !== "/"
      ? `/register?next=${encodeURIComponent(safeNextPath)}`
      : "/register";

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-ink">
          Giriş Yap
        </h1>
        <p className="text-sm text-ink-secondary">
          Süper Lig biletlerinize ve koltuk rezervasyonlarınıza erişmek için
          hesabınıza giriş yapın.
        </p>
      </div>

      {isSessionExpired && !formError && (
        <Alert variant="warning" title="Oturumunuzun Süresi Doldu">
          Güvenliğiniz için oturumunuz sonlandırıldı. Devam etmek için lütfen
          tekrar giriş yapın.
        </Alert>
      )}

      {isPasswordChanged && !formError && (
        <Alert variant="success" title="Şifreniz Güncellendi">
          Şifreniz başarıyla değiştirildi ve güvenliğiniz için tüm cihazlardaki
          oturumlarınız sonlandırıldı. Yeni şifrenizle giriş yapabilirsiniz.
        </Alert>
      )}

      {isPasswordReset && !formError && (
        <Alert variant="success" title="Şifreniz Sıfırlandı">
          Şifreniz başarıyla sıfırlandı ve güvenliğiniz için tüm cihazlardaki
          oturumlarınız sonlandırıldı. Yeni şifrenizle giriş yapabilirsiniz.
        </Alert>
      )}

      {formError && (
        <Alert variant="error" title="Giriş Yapılamadı">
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

        <div className="space-y-1.5">
          <Input
            label="Şifre"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="••••••••"
            required
            leftIcon={<Lock className="size-4" strokeWidth={1.75} />}
            rightSlot={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                aria-pressed={showPassword}
                className="rounded-md p-1 text-ink-muted transition-colors hover:bg-surface-subtle hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              >
                {showPassword ? (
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
            error={errors.password?.message}
            {...register("password")}
          />

          <div className="flex justify-end">
            <Link
              href="/forgot-password"
              className="text-xs font-medium text-brand hover:text-brand-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              Şifremi Unuttum
            </Link>
          </div>
        </div>

        <Button
          type="submit"
          isLoading={loginMutation.isPending}
          loadingText="Giriş yapılıyor..."
          className="w-full"
        >
          Giriş Yap
        </Button>
      </form>

      <p className="border-t border-line pt-4 text-center text-sm text-ink-secondary">
        Henüz hesabınız yok mu?{" "}
        <Link
          href={registerHref}
          className="font-semibold text-brand hover:text-brand-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          Kayıt Olun
        </Link>
      </p>
    </div>
  );
}
