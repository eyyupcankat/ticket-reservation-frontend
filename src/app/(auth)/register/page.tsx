import type { Metadata } from "next";
import { Suspense } from "react";
import { RegisterForm } from "@/features/auth";
import { Spinner } from "@/shared/components/ui";

export const metadata: Metadata = {
  title: "Kayıt Ol — Süper Lig Bilet",
  description:
    "Taraftar veya kulüp organizatörü hesabı oluşturarak Süper Lig maç biletlerine ve stadyum haritalarına erişin.",
};

/**
 * `/register` rota sayfası (Server Component).
 *
 * `RegisterForm` içindeki `useSearchParams()` okuması Next.js 16 prerender kuralı
 * gereği `<Suspense>` sınırı içine izole edilir.
 */
export default function RegisterPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-12">
          <Spinner size="lg" label="Kayıt formu yükleniyor..." />
        </div>
      }
    >
      <RegisterForm />
    </Suspense>
  );
}
