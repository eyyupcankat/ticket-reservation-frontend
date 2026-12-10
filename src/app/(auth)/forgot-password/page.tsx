import type { Metadata } from "next";
import { Suspense } from "react";
import { ForgotPasswordForm } from "@/features/auth";
import { Spinner } from "@/shared/components/ui";

export const metadata: Metadata = {
  title: "Şifremi Unuttum — Süper Lig Bilet",
  description:
    "Hesabınızı kurtarmak ve yeni şifre belirlemek için 6 haneli tek kullanımlık doğrulama kodu isteyin.",
};

/**
 * `/forgot-password` şifre sıfırlama kodu isteme sayfası (Server Component).
 */
export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-12">
          <Spinner size="lg" label="Şifre sıfırlama formu yükleniyor..." />
        </div>
      }
    >
      <ForgotPasswordForm />
    </Suspense>
  );
}
