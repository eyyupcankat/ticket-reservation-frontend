"use client";

import { useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, type ReactNode } from "react";
import { httpClient } from "@/shared/api";
import { useToast } from "@/shared/components/ui";
import { useAuth } from "../hooks/useAuth";
import { useAuthStore } from "../store/authStore";

export interface AuthProviderProps {
  children: ReactNode;
}

/**
 * Next.js 16 `cacheComponents: true` altında dinamik rotalarda (`/matches/[id]`) `usePathname()`
 * çalışma zamanı verisi sayılır ve `<Suspense>` dışında çağrıldığında `CLIENT_HOOK_DYNAMIC` hatası verir.
 * Yalnızca `usePathname()` okuyan bu yaprak bileşen izole bir `<Suspense fallback={null}>` içinde
 * tutularak `{children}` ağacının askıya alınması (suspend) engellenir.
 */
function AuthPathnameObserver({
  onPathnameChange,
}: {
  onPathnameChange: (pathname: string) => void;
}) {
  const pathname = usePathname() ?? "/";

  useEffect(() => {
    onPathnameChange(pathname);
  }, [onPathnameChange, pathname]);

  return null;
}

/**
 * Uygulama kökü kimlik doğrulama ve fail-secure oturum düşmesi sağlayıcısı.
 *
 * Sorumluluklar:
 * 1. **Client Mount Hidrasyonu:** Tarayıcı ortamında ilk mount anında `hydrateFromStorage()`
 *    çağırarak SSR html'i ile hydration mismatch oluşmadan token varlığını okur.
 * 2. **Kök Profil Hidrasyonu (`useAuth`):** Token mevcutsa `["auth", "me"]` sorgusunu
 *    uygulama genelinde hazır tutar; anonim ziyaretçilerde sıfır ağ isteği atar.
 * 3. **Global Auth Failure Kancası (`httpClient.setAuthFailureHandler`):**
 *    Single-Flight JWT refresh başarısız olduğunda tüm token'ları ve TanStack Query
 *    önbelleğini sıfırlar (`queryClient.clear()`); kullanıcı `/login` sayfasında değilse
 *    tekil uyarı Toast'u gösterip `/login?reason=session-expired` adresine yönlendirir.
 */
export function AuthProvider({ children }: AuthProviderProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const router = useRouter();

  const hasSessionToken = useAuthStore((state) => state.hasSessionToken);

  // Kök seviyede oturum hidrasyonunu başlat (token yoksa network isteği atmaz)
  useAuth();

  const pathnameRef = useRef<string | null>(null);
  const hasHandledFailureRef = useRef(false);

  const handlePathnameChange = useCallback((nextPathname: string) => {
    if (pathnameRef.current !== null && pathnameRef.current !== nextPathname) {
      // Kasıtlı çıkış sonrası yeni rotaya geçildiğinde yönlendirme bastırma kilidini sıfırla
      useAuthStore.getState().resetAuthRedirectSuppression();
    }
    pathnameRef.current = nextPathname;
  }, []);

  useEffect(() => {
    // Yeni bir oturum açıldığında fail-secure tekil yönlendirme kilidini sıfırla
    if (hasSessionToken) {
      hasHandledFailureRef.current = false;
    }
  }, [hasSessionToken]);

  useEffect(() => {
    useAuthStore.getState().hydrateFromStorage();

    httpClient.setAuthFailureHandler(() => {
      useAuthStore.getState().clearSession();
      queryClient.clear();

      if (hasHandledFailureRef.current) {
        return;
      }
      hasHandledFailureRef.current = true;

      if (pathnameRef.current !== "/login") {
        showToast({
          variant: "warning",
          title: "Oturum Süresi Doldu",
          message:
            "Güvenliğiniz için oturumunuz sonlandırıldı. Lütfen tekrar giriş yapın.",
        });
        router.replace("/login?reason=session-expired");
      }
    });

    return () => {
      httpClient.setAuthFailureHandler(undefined);
    };
  }, [queryClient, router, showToast]);

  return (
    <>
      <Suspense fallback={null}>
        <AuthPathnameObserver onPathnameChange={handlePathnameChange} />
      </Suspense>
      {children}
    </>
  );
}
