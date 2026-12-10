"use client";

import { Navbar } from "@/shared/components/layout";
import { useAuth } from "../hooks/useAuth";
import { useLogout } from "../hooks/useAuthMutations";

/**
 * `Navbar` bileşenini aktif oturum (`useAuth`) ve çıkış mutasyonuna (`useLogout`) bağlayan ince Client sarmalayıcısı.
 *
 * Neden `Navbar` yerine ayrı bir `AppNavbar` sarmalayıcısı var?
 * - `src/app/layout.tsx` kök düzeninin Server Component olarak kalmasını sağlar.
 * - `Navbar` saf sunumsal (`presentational`) bir layout bileşeni olarak auth hook'una
 *   bağımlı kalmaz; böylece `src/shared/` -> `src/features/` ters bağımlılığı oluşmaz.
 * - `isHydrating` bilgisi `Navbar`'a iletilerek hidrasyon sırasında "Giriş Yap" butonunun
 *   anlık kırpışması (flash) önlenir.
 */
export function AppNavbar() {
  const { user, isHydrating } = useAuth();
  const logoutMutation = useLogout();

  return (
    <Navbar
      user={user ? { name: user.name, role: user.role } : null}
      isAuthLoading={isHydrating}
      onLogout={() => logoutMutation.mutate()}
      isLoggingOut={logoutMutation.isPending}
    />
  );
}
