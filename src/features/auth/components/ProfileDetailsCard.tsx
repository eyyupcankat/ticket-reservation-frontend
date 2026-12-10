"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Mail, Phone, RotateCcw, Save, User } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { ApiClientError, mapApiErrorToUserMessage } from "@/shared/api";
import {
  Alert,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from "@/shared/components/ui";
import type { Role, UserResponseDto } from "@/shared/types";
import { useUpdateProfileMutation } from "../hooks/useAuthMutations";
import {
  normalizeOptionalPhoneNumber,
  updateProfileSchema,
  type UpdateProfileFormValues,
} from "../schemas/authSchemas";

export interface ProfileDetailsCardProps {
  /** Sunucudan doğrulanmış (`["auth", "me"]`) güncel kullanıcı profili */
  user: UserResponseDto;
}

const ROLE_LABELS: Record<Role, string> = {
  USER: "Taraftar",
  ORGANIZER: "Kulüp Organizatörü",
  ADMIN: "Yönetici",
};

const PROFILE_FIELDS = new Set<keyof UpdateProfileFormValues>([
  "name",
  "phoneNumber",
]);

function isProfileField(key: string): key is keyof UpdateProfileFormValues {
  return PROFILE_FIELDS.has(key as keyof UpdateProfileFormValues);
}

/**
 * `/profile` sayfasındaki tek kartlı, doğrudan düzenlenebilir "Hesap Bilgileri" bileşeni.
 *
 * Mimari ve UX Akışı:
 * - Başlık alanında kullanıcının rolü (`USER`/`ORGANIZER`/`ADMIN`), doğrulama durumu
 *   (`isVerified`) ve varsa güvenlik bayrakları (`isSuspended`, `isPayoutFrozen`) semantik
 *   ikon + metin rozetleriyle (`Badge`) sunulur.
 * - `Ad Soyad` ve `Telefon Numarası` alanları `react-hook-form` + `updateProfileSchema`
 *   ile doğrulanır; `E-posta Adresi` güvenlik gereği salt-okunur gösterilir.
 * - "Değişiklikleri Kaydet" ve "Değişiklikleri Geri Al" aksiyonları yalnızca formda
 *   gerçek değişiklik (`isDirty`) olduğunda aktifleşir; `isSuspended` hesaplarda tüm
 *   düzenleme alanları UX koruması olarak kilitlenir (`disabled`).
 * - Telefon numarası boş bırakılıp kaydedildiğinde backend'e `phoneNumber: null`
 *   gönderilerek kayıtlı numaranın temizlenmesi sağlanır.
 */
export function ProfileDetailsCard({ user }: ProfileDetailsCardProps) {
  const updateProfileMutation = useUpdateProfileMutation();
  const [formError, setFormError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty },
  } = useForm<UpdateProfileFormValues>({
    resolver: zodResolver(updateProfileSchema),
    defaultValues: {
      name: user.name,
      phoneNumber: user.phoneNumber ?? "",
    },
  });

  // Harici önbellek değişimlerini takip ederken kullanıcının yazdığı kirli formu silme
  const previousProfileRef = useRef({
    name: user.name,
    phoneNumber: user.phoneNumber ?? "",
    updatedAt: user.updatedAt,
  });

  useEffect(() => {
    const nextPhone = user.phoneNumber ?? "";
    const prev = previousProfileRef.current;
    const profileChanged =
      prev.name !== user.name ||
      prev.phoneNumber !== nextPhone ||
      prev.updatedAt !== user.updatedAt;

    if (profileChanged && !isDirty) {
      reset({
        name: user.name,
        phoneNumber: nextPhone,
      });
    }

    previousProfileRef.current = {
      name: user.name,
      phoneNumber: nextPhone,
      updatedAt: user.updatedAt,
    };
  }, [isDirty, reset, user.name, user.phoneNumber, user.updatedAt]);

  const isFormDisabled = user.isSuspended || updateProfileMutation.isPending;

  function handleReset() {
    setFormError(null);
    reset({
      name: user.name,
      phoneNumber: user.phoneNumber ?? "",
    });
  }

  async function onSubmit(values: UpdateProfileFormValues) {
    if (user.isSuspended) {
      return;
    }

    setFormError(null);

    const normalizedPhone = normalizeOptionalPhoneNumber(values.phoneNumber);

    try {
      const updatedUser = await updateProfileMutation.mutateAsync({
        userId: user.id,
        payload: {
          name: values.name.trim(),
          phoneNumber: normalizedPhone ?? null,
        },
      });

      reset({
        name: updatedUser.name,
        phoneNumber: updatedUser.phoneNumber ?? "",
      });
    } catch (error: unknown) {
      if (error instanceof ApiClientError) {
        if (error.fieldErrors) {
          for (const [field, message] of Object.entries(error.fieldErrors)) {
            if (isProfileField(field)) {
              setError(field, { type: "server", message });
            }
          }
        }

        setFormError(mapApiErrorToUserMessage(error));
        return;
      }

      setFormError("Profil güncellenirken beklenmeyen bir hata oluştu.");
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-subtle text-ink">
              <User className="size-4" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <CardTitle>Hesap Bilgileri</CardTitle>
              <CardDescription>
                Sunucu tarafından doğrulanan kimlik bilgileriniz; ad soyad ve
                iletişim numaranızı buradan güncelleyebilirsiniz.
              </CardDescription>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={user.role === "ADMIN" ? "brand" : "info"}>
              {ROLE_LABELS[user.role]}
            </Badge>

            {user.isVerified ? (
              <Badge variant="verified">Onaylı Hesap</Badge>
            ) : (
              <Badge variant="warning">Onay Bekliyor</Badge>
            )}

            {user.isSuspended && (
              <Badge variant="suspended">Hesap Askıda</Badge>
            )}

            {user.isPayoutFrozen && (
              <Badge variant="warning">Hakediş Donduruldu</Badge>
            )}
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {formError && (
          <Alert variant="error" title="Profil Güncellenemedi">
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
              label="Ad Soyad"
              type="text"
              autoComplete="name"
              placeholder="Adınız ve soyadınız"
              required
              disabled={isFormDisabled}
              leftIcon={<User className="size-4" strokeWidth={1.75} />}
              error={errors.name?.message}
              {...register("name")}
            />

            <Input
              label="Telefon Numarası"
              type="tel"
              autoComplete="tel"
              numeric
              placeholder="+90 555 123 45 67"
              hint="İsteğe bağlı. Alanı boş bırakıp kaydederseniz telefon numaranız kaldırılır."
              disabled={isFormDisabled}
              leftIcon={<Phone className="size-4" strokeWidth={1.75} />}
              error={errors.phoneNumber?.message}
              {...register("phoneNumber")}
            />

            <Input
              label="E-posta Adresi"
              type="email"
              value={user.email}
              readOnly
              disabled
              leftIcon={<Mail className="size-4" strokeWidth={1.75} />}
              hint="E-posta adresi güvenlik nedeniyle profil ekranından değiştirilemez."
              containerClassName="sm:col-span-2"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2.5 pt-1">
            <Button
              type="button"
              variant="secondary"
              onClick={handleReset}
              disabled={!isDirty || isFormDisabled}
            >
              <RotateCcw
                className="mr-1.5 inline-block size-4"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              Değişiklikleri Geri Al
            </Button>

            <Button
              type="submit"
              isLoading={updateProfileMutation.isPending}
              loadingText="Kaydediliyor..."
              disabled={!isDirty || isFormDisabled}
            >
              <Save
                className="mr-1.5 inline-block size-4"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              Değişiklikleri Kaydet
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
