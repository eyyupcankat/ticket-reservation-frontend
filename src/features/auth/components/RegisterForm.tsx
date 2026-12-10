"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  Building2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  Ticket,
  User,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { ApiClientError, mapApiErrorToUserMessage } from "@/shared/api";
import { Alert, Button, Input, useToast } from "@/shared/components/ui";
import { cn } from "@/shared/lib/cn";
import { useAuth } from "../hooks/useAuth";
import { useRegisterMutation } from "../hooks/useAuthMutations";
import { sanitizeNextPath } from "../lib/redirect";
import {
  normalizeOptionalPhoneNumber,
  registerSchema,
  type RegisterFormValues,
} from "../schemas/authSchemas";
import type { RegisterRole } from "../types/authTypes";

interface RoleCardOption {
  value: RegisterRole;
  title: string;
  description: string;
  Icon: typeof Ticket;
}

const ROLE_OPTIONS: readonly RoleCardOption[] = [
  {
    value: "USER",
    title: "Taraftar",
    description: "Maç bileti alın, koltuk kilitleyin ve QR biletlerinizi yönetin.",
    Icon: Ticket,
  },
  {
    value: "ORGANIZER",
    title: "Kulüp Organizatörü",
    description: "Stadyum krokisi, maç fikstürü ve turnike doğrulaması yönetin.",
    Icon: Building2,
  },
];

const REGISTER_FIELD_NAMES = new Set<keyof RegisterFormValues>([
  "name",
  "email",
  "phoneNumber",
  "password",
  "confirmPassword",
  "role",
]);

function isRegisterField(key: string): key is keyof RegisterFormValues {
  return REGISTER_FIELD_NAMES.has(key as keyof RegisterFormValues);
}

/**
 * Yeni kullanıcı veya kulüp organizatörü kayıt formu (`POST /api/v1/auth/register`).
 *
 * Güvenlik ve Doğrulama Kuralları:
 * - **Yetki Yükseltme Koruması:** Yalnızca `"USER"` (Taraftar) ve `"ORGANIZER"`
 *   (Kulüp Organizatörü) seçenekleri sunulur; `"ADMIN"` asla seçilemez.
 * - **Zod + `react-hook-form`:** Şifre karmaşıklığı, şifre tekrarı eşleşmesi ve
 *   opsiyonel telefon formatı gönderim öncesi doğrulanır.
 * - **`409 Conflict` & `400` Alan Hataları:** Kayıtlı e-posta çakışması doğrudan
 *   `email` alanına bağlanır ve açık Türkçe uyarı bandı gösterilir.
 */
export function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { status } = useAuth();
  const { showToast } = useToast();
  const registerMutation = useRegisterMutation();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const safeNextPath = sanitizeNextPath(searchParams.get("next"), "/");

  const {
    control,
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: "",
      email: "",
      phoneNumber: "",
      password: "",
      confirmPassword: "",
      role: "USER",
    },
  });

  // React Compiler ile uyumlu abonelik için watch() yerine useWatch() kullanılır
  const selectedRole = useWatch({ control, name: "role" });

  useEffect(() => {
    // Next.js 16 `cacheComponents` (<Activity mode="hidden">) gizlenen rota ağacını bellekte tutar;
    // çıkış sonrası /register'a dönüldüğünde önceki girdilerin görünmemesi için form sıfırlanır.
    return () => {
      reset();
      setShowPassword(false);
      setShowConfirmPassword(false);
      setFormError(null);
    };
  }, [reset]);

  useEffect(() => {
    if (status === "authenticated") {
      router.replace(safeNextPath);
    }
  }, [router, safeNextPath, status]);

  async function onSubmit(values: RegisterFormValues) {
    setFormError(null);
    const normalizedPhone = normalizeOptionalPhoneNumber(values.phoneNumber);

    try {
      const response = await registerMutation.mutateAsync({
        name: values.name,
        email: values.email,
        password: values.password,
        role: values.role,
        ...(normalizedPhone ? { phoneNumber: normalizedPhone } : {}),
      });

      reset();
      setShowPassword(false);
      setShowConfirmPassword(false);

      showToast({
        variant: "success",
        title: "Hesap Oluşturuldu",
        message: `Hoş geldiniz, ${response.user.name}.`,
      });
      router.replace(safeNextPath);
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.fieldErrors) {
          for (const [field, message] of Object.entries(error.fieldErrors)) {
            if (isRegisterField(field)) {
              setError(field, { type: "server", message });
            }
          }
        }

        if (error.status === 409) {
          setError("email", {
            type: "server",
            message: "Bu e-posta adresi zaten kayıtlı.",
          });
          setFormError(
            "Bu e-posta adresi ile kayıtlı bir hesap zaten bulunuyor.",
          );
          return;
        }

        setFormError(mapApiErrorToUserMessage(error));
        return;
      }

      setFormError("Kayıt işlemi sırasında beklenmeyen bir hata oluştu.");
    }
  }

  const loginHref =
    safeNextPath !== "/"
      ? `/login?next=${encodeURIComponent(safeNextPath)}`
      : "/login";

  return (
    <div className="space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-2xl font-bold tracking-tight text-ink">Kayıt Ol</h1>
        <p className="text-sm text-ink-secondary">
          Taraftar veya kulüp organizatörü hesabınızı oluşturarak hemen başlayın.
        </p>
      </div>

      {formError && (
        <Alert variant="error" title="Kayıt Tamamlanamadı">
          {formError}
        </Alert>
      )}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-ink">Hesap Türü</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {ROLE_OPTIONS.map(({ value, title, description, Icon }) => {
              const isSelected = selectedRole === value;

              return (
                <label
                  key={value}
                  className={cn(
                    "relative flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 transition-colors",
                    "focus-within:ring-2 focus-within:ring-focus focus-within:ring-offset-1",
                    isSelected
                      ? "border-brand bg-brand-soft"
                      : "border-line bg-surface hover:border-line-strong",
                  )}
                >
                  <input
                    type="radio"
                    value={value}
                    className="sr-only"
                    {...register("role")}
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      "mt-0.5 inline-flex size-8 shrink-0 items-center justify-center rounded-lg",
                      isSelected
                        ? "bg-brand text-white"
                        : "bg-surface-subtle text-ink-secondary",
                    )}
                  >
                    <Icon className="size-4" strokeWidth={1.75} />
                  </span>
                  <span className="min-w-0 space-y-0.5">
                    <span className="block text-sm font-semibold text-ink">
                      {title}
                    </span>
                    <span className="block text-xs leading-snug text-ink-secondary">
                      {description}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          {errors.role?.message && (
            <p role="alert" className="text-xs font-medium text-status-danger">
              {errors.role.message}
            </p>
          )}
        </fieldset>

        <Input
          label="Ad Soyad"
          type="text"
          autoComplete="name"
          placeholder="Ahmet Yılmaz"
          required
          leftIcon={<User className="size-4" strokeWidth={1.75} />}
          error={errors.name?.message}
          {...register("name")}
        />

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
          label="Telefon Numarası (Opsiyonel)"
          type="tel"
          autoComplete="tel"
          numeric
          placeholder="+90 555 123 45 67"
          leftIcon={<Phone className="size-4" strokeWidth={1.75} />}
          error={errors.phoneNumber?.message}
          {...register("phoneNumber")}
        />

        <Input
          label="Şifre"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="En az 8 karakter"
          required
          hint="En az 8 karakter; büyük harf, küçük harf ve rakam içermelidir."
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
                <Eye className="size-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          }
          error={errors.password?.message}
          {...register("password")}
        />

        <Input
          label="Şifre Tekrarı"
          type={showConfirmPassword ? "text" : "password"}
          autoComplete="new-password"
          placeholder="Şifrenizi tekrar girin"
          required
          leftIcon={<Lock className="size-4" strokeWidth={1.75} />}
          rightSlot={
            <button
              type="button"
              onClick={() => setShowConfirmPassword((prev) => !prev)}
              aria-label={
                showConfirmPassword
                  ? "Şifre tekrarını gizle"
                  : "Şifre tekrarını göster"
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
          error={errors.confirmPassword?.message}
          {...register("confirmPassword")}
        />

        <Button
          type="submit"
          isLoading={registerMutation.isPending}
          loadingText="Hesap oluşturuluyor..."
          className="w-full"
        >
          Hesap Oluştur
        </Button>
      </form>

      <p className="border-t border-line pt-4 text-center text-sm text-ink-secondary">
        Zaten hesabınız var mı?{" "}
        <Link
          href={loginHref}
          className="font-semibold text-brand hover:text-brand-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
        >
          Giriş Yapın
        </Link>
      </p>
    </div>
  );
}
