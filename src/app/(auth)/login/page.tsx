import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/features/auth";
import { Spinner } from "@/shared/components/ui";

export const metadata: Metadata = {
  title: "Giriş Yap — Süper Lig Bilet",
  description:
    "Trendyol Süper Lig biletlerinize ve koltuk rezervasyonlarınıza erişmek için güvenli giriş yapın.",
};

/**
 * `/login` rota sayfası (Server Component).
 *
 * Neden `<Suspense>` sınırı?
 * - Next.js 16 `cacheComponents: true` yapılandırmasında `LoginForm` içindeki
 *   `useSearchParams()` çağrısı statik kabuk ön-render'ında Suspense sınırı gerektirir.
 */
export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-12">
          <Spinner size="lg" label="Giriş formu yükleniyor..." />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
