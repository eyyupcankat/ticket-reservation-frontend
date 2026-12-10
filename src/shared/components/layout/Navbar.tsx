"use client";

import { ChevronDown, Loader2, LogOut, Menu, User, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/shared/lib/cn";
import type { Role } from "@/shared/types";

export interface NavbarUser {
  name: string;
  role: Role;
}

export interface NavbarProps {
  /**
   * Aktif oturum kullanıcısı.
   * Fail-Secure kuralı: `null` veya `undefined` ise hiçbir varsayılan rol (`USER`/`ADMIN`)
   * atanmaz; yalnızca anonim ziyaretçi bağlantıları gösterilir.
   */
  user?: NavbarUser | null;
  /**
   * İstemci oturum hidrasyonu sürerken true verilir.
   * Hidrasyon tamamlanana kadar "Giriş Yap / Kayıt Ol" butonlarının anlık kırpışmasını önler.
   */
  isAuthLoading?: boolean;
  /**
   * Kullanıcı "Çıkış Yap" aksiyonunu tetiklediğinde çağrılır.
   * Sunumsal saflığı korumak için auth mutasyonu doğrudan `Navbar` içinde değil,
   * `AppNavbar` tarafından prop olarak enjekte edilir.
   */
  onLogout?: () => void;
  /** Çıkış isteği devam ederken çift tıklamayı önlemek için true verilir */
  isLoggingOut?: boolean;
}

interface NavItem {
  href: string;
  label: string;
}

/**
 * Koyu antrasit (`bg-matchday`) yüzeydeki etkileşimli öğeler için ortak klavye odak halkası.
 * Açık yüzeydeki crimson odak halkası yerine koyu zeminde yüksek kontrastlı beyaz halka kullanılır.
 */
const DARK_FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-matchday";

function getNavigationItems(user: NavbarUser | null | undefined): NavItem[] {
  const items: NavItem[] = [
    { href: "/matches", label: "Maçlar" },
    { href: "/venues", label: "Stadyumlar" },
  ];

  if (!user) {
    return items;
  }

  items.push({ href: "/tickets", label: "Biletlerim" });

  if (user.role === "ORGANIZER" || user.role === "ADMIN") {
    items.push({ href: "/organizer", label: "Organizatör Paneli" });
  }

  if (user.role === "ADMIN") {
    items.push({ href: "/admin", label: "Admin Paneli" });
  }

  return items;
}

/**
 * Süper Lig Bilet uygulaması "Matchday Editorial" koyu antrasit üst gezinme çubuğu (Navbar).
 *
 * Mimari Notlar:
 * - `'use client'` sınırı mobil menü aç/kapa durumu (`useState`) ve aktif rota vurgulama
 *   (`usePathname`) kancaları nedeniyle zorunludur.
 * - Aktif sekme, `aria-current="page"` erişilebilirlik niteliğine ek olarak `bg-brand`
 *   alt çizgi göstergesiyle görsel olarak ayrıştırılır.
 * - Rol tabanlı menü bağlantıları yalnızca UX iyileştirmesidir; gerçek yetkilendirme her zaman
 *   Spring Boot backend tarafından zorunlu kılınır.
 *
 * @param props.user - Oturum açmış kullanıcı bilgisi veya anonim durumda `null`.
 */
export function Navbar({
  user = null,
  isAuthLoading = false,
  onLogout,
  isLoggingOut = false,
}: NavbarProps) {
  const pathname = usePathname() ?? "";
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  const userMenuRef = useRef<HTMLDivElement>(null);
  const userMenuButtonRef = useRef<HTMLButtonElement>(null);

  // Kullanıcı oturumu kapandığında effect içinde setState çağırmadan menüyü türetilmiş olarak kapat
  const isUserMenuActuallyOpen = Boolean(user) && isUserMenuOpen;

  useEffect(() => {
    if (!isUserMenuActuallyOpen) {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsUserMenuOpen(false);
        userMenuButtonRef.current?.focus();
      }
    };

    const handleMouseDown = (event: MouseEvent) => {
      if (
        userMenuRef.current &&
        event.target instanceof Node &&
        !userMenuRef.current.contains(event.target)
      ) {
        setIsUserMenuOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handleMouseDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handleMouseDown);
    };
  }, [isUserMenuActuallyOpen]);

  const navItems = getNavigationItems(user);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  const handleLogoutClick = () => {
    setIsUserMenuOpen(false);
    setIsMobileMenuOpen(false);
    onLogout?.();
  };

  return (
    <header className="sticky top-0 z-40 border-b border-matchday-border bg-matchday text-ink-inverse">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className={cn(
            "flex items-center gap-2.5 rounded-lg text-base font-bold tracking-tight text-ink-inverse",
            DARK_FOCUS_RING,
          )}
        >
          <span
            aria-hidden="true"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-xs font-extrabold tracking-tight text-white"
          >
            SL
          </span>
          <span className="font-semibold tracking-tight text-ink-inverse">
            Süper Lig Bilet
          </span>
        </Link>

        <nav
          aria-label="Ana navigasyon"
          className="hidden items-center gap-1 md:flex"
        >
          {navItems.map((item) => {
            const active = isActive(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative inline-flex items-center rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  DARK_FOCUS_RING,
                  active
                    ? "bg-matchday-elevated text-ink-inverse"
                    : "text-ink-inverse-muted hover:bg-matchday-elevated hover:text-ink-inverse",
                )}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-brand"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          {isAuthLoading && !user ? (
            <div
              role="status"
              aria-live="polite"
              aria-label="Oturum bilgisi yükleniyor"
              className="h-9 w-28 animate-pulse rounded-lg border border-matchday-border bg-matchday-elevated"
            >
              <span className="sr-only">Oturum bilgisi yükleniyor</span>
            </div>
          ) : user ? (
            <div ref={userMenuRef} className="relative">
              <button
                ref={userMenuButtonRef}
                type="button"
                onClick={() => setIsUserMenuOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={isUserMenuActuallyOpen}
                aria-controls="navbar-user-menu"
                className={cn(
                  "inline-flex items-center gap-2 rounded-lg border border-matchday-border bg-matchday-elevated px-3 py-2 text-sm font-medium text-ink-inverse transition-colors hover:border-ink-inverse-muted/40",
                  DARK_FOCUS_RING,
                )}
              >
                {/* Dekoratif ikonlar aria-hidden ile gizlenir; düğmenin erişilebilir adı yalnız user.name kalır */}
                <User
                  className="size-4 shrink-0 text-ink-inverse-muted"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{user.name}</span>
                <ChevronDown
                  className={cn(
                    "size-4 shrink-0 text-ink-inverse-muted transition-transform",
                    isUserMenuActuallyOpen && "rotate-180",
                  )}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>

              {isUserMenuActuallyOpen && (
                <div
                  id="navbar-user-menu"
                  role="menu"
                  aria-label="Kullanıcı menüsü"
                  className="absolute right-0 mt-2 w-56 rounded-xl border border-matchday-border bg-matchday-elevated p-1.5 shadow-lg"
                >
                  <Link
                    href="/profile"
                    role="menuitem"
                    onClick={() => setIsUserMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-ink-inverse transition-colors hover:bg-matchday",
                      DARK_FOCUS_RING,
                    )}
                  >
                    <User
                      className="size-4 shrink-0 text-ink-inverse-muted"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Profil &amp; Güvenlik</span>
                  </Link>

                  {onLogout && (
                    <>
                      <div
                        role="separator"
                        className="my-1 border-t border-matchday-border"
                      />
                      <button
                        type="button"
                        role="menuitem"
                        disabled={isLoggingOut}
                        aria-busy={isLoggingOut || undefined}
                        onClick={handleLogoutClick}
                        className={cn(
                          "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink-inverse-muted transition-colors hover:bg-matchday hover:text-ink-inverse disabled:cursor-not-allowed disabled:opacity-60",
                          DARK_FOCUS_RING,
                        )}
                      >
                        {isLoggingOut ? (
                          <Loader2
                            className="size-4 shrink-0 animate-spin"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        ) : (
                          <LogOut
                            className="size-4 shrink-0"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        )}
                        <span>
                          {isLoggingOut ? "Çıkış yapılıyor..." : "Çıkış Yap"}
                        </span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          ) : (
            <>
              <Link
                href="/login"
                className={cn(
                  "rounded-lg px-3 py-2 text-sm font-medium text-ink-inverse-muted transition-colors hover:bg-matchday-elevated hover:text-ink-inverse",
                  DARK_FOCUS_RING,
                )}
              >
                Giriş Yap
              </Link>
              <Link
                href="/register"
                className={cn(
                  "rounded-lg bg-brand px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-brand-hover active:bg-brand-active",
                  DARK_FOCUS_RING,
                )}
              >
                Kayıt Ol
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={() => setIsMobileMenuOpen((prev) => !prev)}
          aria-expanded={isMobileMenuOpen}
          aria-controls="mobile-navigation"
          aria-label="Menüyü aç veya kapat"
          className={cn(
            "inline-flex items-center justify-center rounded-lg border border-matchday-border bg-matchday-elevated p-2 text-ink-inverse transition-colors hover:border-ink-inverse-muted/40 md:hidden",
            DARK_FOCUS_RING,
          )}
        >
          {isMobileMenuOpen ? (
            <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Menu className="size-5" strokeWidth={1.75} aria-hidden="true" />
          )}
        </button>
      </div>

      {isMobileMenuOpen && (
        <div
          id="mobile-navigation"
          className="border-t border-matchday-border bg-matchday-elevated px-4 py-3 md:hidden"
        >
          <div className="flex flex-col gap-1">
            {navItems.map((item) => {
              const active = isActive(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={cn(
                    "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    DARK_FOCUS_RING,
                    active
                      ? "border-l-2 border-brand bg-matchday text-ink-inverse"
                      : "text-ink-inverse-muted hover:bg-matchday hover:text-ink-inverse",
                  )}
                >
                  {item.label}
                </Link>
              );
            })}

            <div className="mt-2 flex flex-col gap-1 border-t border-matchday-border pt-2">
              {isAuthLoading && !user ? (
                <div
                  aria-hidden="true"
                  className="h-9 w-full animate-pulse rounded-lg border border-matchday-border bg-matchday"
                />
              ) : user ? (
                <>
                  <Link
                    href="/profile"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={cn(
                      "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-ink-inverse transition-colors hover:bg-matchday",
                      DARK_FOCUS_RING,
                    )}
                  >
                    <User
                      className="size-4 shrink-0 text-ink-inverse-muted"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Profil ({user.name})</span>
                  </Link>

                  {onLogout && (
                    <button
                      type="button"
                      disabled={isLoggingOut}
                      aria-busy={isLoggingOut || undefined}
                      onClick={handleLogoutClick}
                      className={cn(
                        "inline-flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium text-ink-inverse-muted transition-colors hover:bg-matchday hover:text-ink-inverse disabled:cursor-not-allowed disabled:opacity-60",
                        DARK_FOCUS_RING,
                      )}
                    >
                      {isLoggingOut ? (
                        <Loader2
                          className="size-4 shrink-0 animate-spin"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      ) : (
                        <LogOut
                          className="size-4 shrink-0"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {isLoggingOut ? "Çıkış yapılıyor..." : "Çıkış Yap"}
                      </span>
                    </button>
                  )}
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={cn(
                      "rounded-lg px-3 py-2 text-sm font-medium text-ink-inverse-muted transition-colors hover:bg-matchday hover:text-ink-inverse",
                      DARK_FOCUS_RING,
                    )}
                  >
                    Giriş Yap
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className={cn(
                      "rounded-lg bg-brand px-3 py-2 text-center text-sm font-medium text-white transition-colors hover:bg-brand-hover active:bg-brand-active",
                      DARK_FOCUS_RING,
                    )}
                  >
                    Kayıt Ol
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
