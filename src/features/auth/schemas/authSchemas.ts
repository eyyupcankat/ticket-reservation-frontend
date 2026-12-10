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
  email: z
    .string()
    .trim()
    .min(1, "E-posta adresi zorunludur.")
    .pipe(z.email("Geçerli bir e-posta adresi girin.")),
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
    email: z
      .string()
      .trim()
      .min(1, "E-posta adresi zorunludur.")
      .pipe(z.email("Geçerli bir e-posta adresi girin.")),
    phoneNumber: z.string().refine((value) => {
      const normalized = normalizeOptionalPhoneNumber(value);
      return normalized === undefined || OPTIONAL_PHONE_PATTERN.test(normalized);
    }, "Geçerli bir telefon numarası girin (örn: +90 555 123 45 67)."),
    password: z
      .string()
      .min(8, "Şifre en az 8 karakter olmalıdır.")
      .max(128, "Şifre en fazla 128 karakter olabilir.")
      .regex(/[A-Z]/, "Şifre en az bir büyük harf içermelidir.")
      .regex(/[a-z]/, "Şifre en az bir küçük harf içermelidir.")
      .regex(/[0-9]/, "Şifre en az bir rakam içermelidir."),
    confirmPassword: z.string().min(1, "Şifre tekrarı zorunludur."),
    role: z.enum(["USER", "ORGANIZER"], {
      error: "Geçerli bir hesap türü seçin.",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Şifreler eşleşmiyor.",
    path: ["confirmPassword"],
  });

export type LoginFormValues = z.infer<typeof loginSchema>;
export type RegisterFormValues = z.infer<typeof registerSchema>;
