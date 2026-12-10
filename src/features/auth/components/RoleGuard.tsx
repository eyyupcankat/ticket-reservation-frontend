"use client";

import { ShieldAlert } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Spinner,
  buttonVariants,
} from "@/shared/components/ui";
import { cn } from "@/shared/lib/cn";
import type { Role } from "@/shared/types";
import { useAuth } from "../hooks/useAuth";
import { buildLoginRedirectUrl } from "../lib/redirect";
import { useAuthStore } from "../store/authStore";

export interface RoleGuardProps {
  /**
   * Sayfaya erişmesine izin verilen roller.
   * Verilmezse oturum açmış tüm doğrulanmış roller (`USER`, `ORGANIZER`, `ADMIN`) geçebilir.
   */
  allowedRoles?: readonly Role[];
  children: ReactNode;
  /** Hidrasyon sürerken gösterilecek bilgilendirme metni */
  loadingLabel?: string;
}

/**
 * Rol tabanlı istemci rota koruyucu (UX Guard).
 *
 * Güvenlik ve Mimari Notları:
 * - **UX vs. Gerçek Yetkilendirme:** `RoleGuard` yetkisiz ekranların kullanıcıya
 *   kırpışmasını önleyen bir UX katmanıdır; gerçek RBAC denetimi her zaman Spring Boot
 *   backend tarafından uygulanır.
 * - **Sıfır İçerik Sızıntısı:** `hydrating`, `unauthenticated` veya yetkisiz rol
 *   durumlarında `children` kesinlikle render edilmez.
 * - **Next.js 16 `cacheComponents` Uyumluluğu:** `useSearchParams()` yerine yalnızca
 *   client `useEffect` içinde `window.location.search` okunur; böylece prerender
 *   sırasında Suspense sınırı hatası oluşmaz ve `?next=...` Open Redirect korumalı üretilir.
 */
export function RoleGuard({
  allowedRoles,
  children,
  loadingLabel = "Oturum bilgileri doğrulanıyor...",
}: RoleGuardProps) {
  const { user, status, hasRole } = useAuth();
  const suppressAuthRedirect = useAuthStore(
    (state) => state.suppressAuthRedirect,
  );
  const router = useRouter();
  const pathname = usePathname() ?? "/";

  useEffect(() => {
    // Kasıtlı çıkış (/profile -> /login) sırasında ?next=%2Fprofile yarış yönlendirmesini bastır
    if (status !== "unauthenticated" || suppressAuthRedirect) {
      return;
    }

    const search = typeof window !== "undefined" ? window.location.search : "";
    router.replace(buildLoginRedirectUrl(pathname, search));
  }, [pathname, router, status, suppressAuthRedirect]);

  if (status === "hydrating") {
    return (
      <section className="mx-auto flex min-h-[45vh] max-w-md flex-col items-center justify-center gap-3 px-4 py-16 text-center">
        <Spinner size="lg" label={loadingLabel} />
        <p className="text-sm text-ink-secondary">{loadingLabel}</p>
      </section>
    );
  }

  if (status === "unauthenticated" || !user) {
    return (
      <section className="mx-auto flex min-h-[45vh] max-w-md flex-col items-center justify-center gap-3 px-4 py-16 text-center">
        <Spinner size="lg" label="Giriş sayfasına yönlendiriliyorsunuz..." />
        <p className="text-sm text-ink-secondary">
          Giriş sayfasına yönlendiriliyorsunuz...
        </p>
      </section>
    );
  }

  if (allowedRoles !== undefined && !hasRole(allowedRoles)) {
    return (
      <section className="mx-auto max-w-lg px-4 py-12 sm:px-6">
        <Card className="border-status-danger-border">
          <CardHeader>
            <div role="alert" className="flex items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-status-danger-soft text-status-danger">
                <ShieldAlert
                  className="size-5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </div>
              <div className="space-y-1">
                <CardTitle>Erişim Yetkiniz Bulunmuyor</CardTitle>
                <CardDescription>
                  Bu alan yalnızca yetkili hesap rolleri için erişilebilir
                  durumdadır.
                </CardDescription>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-2 text-sm text-ink-secondary">
            <p>
              Mevcut hesabınız bu sayfanın gerektirdiği rol yetkisine sahip
              değil. Tüm yetki kontrolleri sunucu tarafından da zorunlu
              kılınmaktadır.
            </p>
          </CardContent>

          <CardFooter className="justify-start">
            <Link href="/" className={cn(buttonVariants({ variant: "primary" }))}>
              Ana Sayfaya Dön
            </Link>
            <Link
              href="/matches"
              className={cn(buttonVariants({ variant: "secondary" }))}
            >
              Maçları İncele
            </Link>
          </CardFooter>
        </Card>
      </section>
    );
  }

  return <>{children}</>;
}
