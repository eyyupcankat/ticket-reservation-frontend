/**
 * 2FA OTP korumalı şifre sıfırlama ve şifre değiştirme akışları için geçici
 * `sessionStorage` anahtarları ve SSR-güvenli okuma/yazma yardımcıları.
 *
 * Neden URL query parametresi yerine `sessionStorage`?
 * - `/forgot-password` → `/reset-password?email=...` şeklinde e-postayı URL'ye koymak
 *   tarayıcı geçmişi, referer başlığı ve sunucu erişim loglarına kişisel veri sızdırabilir.
 * - `sessionStorage` yalnızca aktif sekmede yaşar; şifre sıfırlama tamamlandığında
 *   `clearPendingResetEmail()` ile anında temizlenir.
 */
export const PENDING_RESET_EMAIL_STORAGE_KEY =
  "ticket_reservation_pending_reset_email";

export const FORGOT_PASSWORD_COOLDOWN_KEY =
  "ticket_reservation_forgot_password_otp_cooldown";

export function getChangePasswordCooldownKey(userId: string): string {
  return `ticket_reservation_change_password_otp_cooldown_${userId}`;
}

export function savePendingResetEmail(email: string): void {
  if (typeof window === "undefined") {
    return;
  }

  const trimmed = email.trim();
  if (!trimmed) {
    return;
  }

  try {
    window.sessionStorage.setItem(PENDING_RESET_EMAIL_STORAGE_KEY, trimmed);
  } catch {
    // Özel gizlilik modlarında erişim kısıtlanırsa akış kesintiye uğratılmaz
  }
}

export function readPendingResetEmail(): string | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    const value = window.sessionStorage.getItem(
      PENDING_RESET_EMAIL_STORAGE_KEY,
    );
    return value && value.trim().length > 0 ? value.trim() : null;
  } catch {
    return null;
  }
}

export function clearPendingResetEmail(): void {
  if (typeof window === "undefined") {
    return;
  }

  try {
    window.sessionStorage.removeItem(PENDING_RESET_EMAIL_STORAGE_KEY);
  } catch {
    // Storage temizliği başarısız olsa dahi akış fail-secure devam eder
  }
}
