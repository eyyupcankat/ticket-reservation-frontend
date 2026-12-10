import { z } from "zod";

/**
 * Opsiyonel telefon numarasındaki boşluk, tire ve parantezleri temizler.
 * Boş bırakılmışsa `undefined` döner; böylece backend'e boş string yerine alanın hiç
 * gönderilmemesi sağlanır.
 *
 * Not: Zod şeması içinde input/output tipini değiştiren `.transform()` yerine submit
 * öncesinde bu yardımcı fonksiyon kullanılır; böylece `zodResolver` ile `react-hook-form`
 * tipleri %100 uyumlu kalır.
 */
export function normalizeOptionalPhoneNumber(
  raw: string | undefined,
): string | undefined {
  if (!raw) {
    return undefined;
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return undefined;
  }

  return trimmed.replace(/[\s()-]/g, "");
}

/** Uluslararası/Türkiye telefon numarası formatı (`+905551234567` veya `05551234567`, 10–15 rakam) */
const OPTIONAL_PHONE_PATTERN = /^\+?[0-9]{10,15}$/;

/** Tüm auth formlarında paylaşılan trim + geçerli e-posta kuralı. */
const emailSchema = z
  .string()
  .trim()
  .min(1, "E-posta adresi zorunludur.")
  .pipe(z.email("Geçerli bir e-posta adresi girin."));

/** Kayıt, şifre sıfırlama ve şifre değiştirme formlarında paylaşılan güçlü şifre politikası. */
const strongPasswordSchema = z
  .string()
  .min(8, "Şifre en az 8 karakter olmalıdır.")
  .max(128, "Şifre en fazla 128 karakter olabilir.")
  .regex(/[A-Z]/, "Şifre en az bir büyük harf içermelidir.")
  .regex(/[a-z]/, "Şifre en az bir küçük harf içermelidir.")
  .regex(/[0-9]/, "Şifre en az bir rakam içermelidir.");

/** Backend 6.10 sözleşmesine uygun 6 haneli tek kullanımlık 2FA OTP doğrulama kuralı. */
const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Doğrulama kodu 6 haneli rakamlardan oluşmalıdır.");

/**
 * Giriş (`POST /api/v1/auth/login`) formu Zod doğrulama şeması.
 *
 * Spring Boot Karşılığı:
 * - Backend'deki `@Valid LoginRequestDto` (Jakarta Bean Validation) kurallarının
 *   kullanıcıya anında geri bildirim veren istemci katmanı karşılığıdır.
 * - Girişte şifre politikası kontrolü (büyük/küçük harf vb.) yapılmaz; yalnızca
 *   boş gönderim engellenir (`min(1)`), böylece eski politikalarla açılmış hesaplar da
 *   sorunsuz giriş yapabilir.
 */
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Şifre zorunludur."),
});

/**
 * Kayıt (`POST /api/v1/auth/register`) formu Zod doğrulama şeması.
 *
 * Güvenlik ve Doğrulama Kuralları:
 * - `role`: Yalnızca `"USER"` (Taraftar) veya `"ORGANIZER"` (Kulüp Organizatörü) kabul edilir;
 *   `ADMIN` seçeneği şema düzeyinde yasaklanmıştır.
 * - `password`: En az 8 karakter + 1 büyük harf + 1 küçük harf + 1 rakam zorunludur.
 * - `confirmPassword`: Süper refined kural ile `password` eşleşmesi denetlenir.
 * - `phoneNumber`: Opsiyoneldir; doldurulmuşsa boşluk/tire temizlenerek `+90`/TR formatında
 *   10–15 rakam koşulu kontrol edilir.
 */
export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Ad soyad en az 2 karakter olmalıdır.")
      .max(100, "Ad soyad en fazla 100 karakter olabilir."),
    email: emailSchema,
    phoneNumber: z.string().refine((value) => {
      const normalized = normalizeOptionalPhoneNumber(value);
      return normalized === undefined || OPTIONAL_PHONE_PATTERN.test(normalized);
    }, "Geçerli bir telefon numarası girin (örn: +90 555 123 45 67)."),
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, "Şifre tekrarı zorunludur."),
    role: z.enum(["USER", "ORGANIZER"], {
      error: "Geçerli bir hesap türü seçin.",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Şifreler eşleşmiyor.",
    path: ["confirmPassword"],
  });

/**
 * Şifremi Unuttum (`POST /api/v1/auth/forgot-password`) formu Zod doğrulama şeması.
 */
export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

/**
 * 2FA OTP ile Şifre Sıfırlama (`POST /api/v1/auth/reset-password`) formu Zod şeması.
 *
 * - `otpCode`: Yalnızca 6 haneli sayısal kod kabul edilir (`/^\d{6}$/`).
 * - `newPassword`: Kayıt politikasıyla birebir uyumlu güçlü şifre kuralını uygular.
 */
export const resetPasswordSchema = z
  .object({
    email: emailSchema,
    otpCode: otpCodeSchema,
    newPassword: strongPasswordSchema,
    confirmNewPassword: z.string().min(1, "Yeni şifre tekrarı zorunludur."),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: "Şifreler eşleşmiyor.",
    path: ["confirmNewPassword"],
  });

/**
 * Oturumu açık kullanıcı için 2FA OTP korumalı Şifre Değiştirme
 * (`PATCH /api/v1/auth/change-password`) formu Zod şeması.
 *
 * - Mevcut şifre boş olamaz.
 * - Yeni şifre hem güçlü şifre politikasını sağlamalı hem de mevcut şifreden farklı olmalıdır.
 */
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Mevcut şifre zorunludur."),
    otpCode: otpCodeSchema,
    newPassword: strongPasswordSchema,
    confirmNewPassword: z.string().min(1, "Yeni şifre tekrarı zorunludur."),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    message: "Şifreler eşleşmiyor.",
    path: ["confirmNewPassword"],
  })
  .refine((data) => data.newPassword !== data.currentPassword, {
    message: "Yeni şifre mevcut şifrenizden farklı olmalıdır.",
    path: ["newPassword"],
  });

/**
 * Profil güncelleme (`PUT /api/v1/users/{id}`) formu Zod doğrulama şeması.
 *
 * Spring Boot Karşılığı & Normalizasyon:
 * - Backend'deki `@Valid UpdateUserRequestDto` (Jakarta Bean Validation) kurallarını
 *   istemci tarafında karşılar: `name` zorunlu (2–100 karakter), `phoneNumber` opsiyoneldir.
 * - Telefon numarası boş bırakıldığında `zodResolver` ile tip uyumunu bozmamak için string
 *   olarak kalır; submit anında `normalizeOptionalPhoneNumber(value) ?? null` dönüşümü ile
 *   backend'e temizlenmiş string (`+905551234567`) veya `null` gönderilir.
 */
export const updateProfileSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Ad soyad en az 2 karakter olmalıdır.")
    .max(100, "Ad soyad en fazla 100 karakter olabilir."),
  phoneNumber: z.string().refine((value) => {
    const normalized = normalizeOptionalPhoneNumber(value);
    return normalized === undefined || OPTIONAL_PHONE_PATTERN.test(normalized);
  }, "Geçerli bir telefon numarası girin (örn: +90 555 123 45 67)."),
});

export type LoginFormValues = z.infer<typeof loginSchema>;
export type RegisterFormValues = z.infer<typeof registerSchema>;
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
export type UpdateProfileFormValues = z.infer<typeof updateProfileSchema>;
