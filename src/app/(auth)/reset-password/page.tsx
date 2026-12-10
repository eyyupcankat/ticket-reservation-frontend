import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/features/auth";
import { Spinner } from "@/shared/components/ui";

export const metadata: Metadata = {
  title: "Şifre Sıfırla — Süper Lig Bilet",
  description:
    "E-postanıza gelen 6 haneli doğrulama kodu ile yeni şifrenizi güvenle belirleyin.",
};

/**
 * `/reset-password` 2FA OTP ile şifre sıfırlama sayfası (Server Component).
 */
export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-12">
          <Spinner size="lg" label="Şifre sıfırlama formu yükleniyor..." />
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
