import { Clock, ShieldCheck, Ticket } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import { STADIUM_CATALOG } from "@/shared/lib/stadiumCatalog";

/**
 * Kimlik doğrulama rotaları (`/login`, `/register`, `/forgot-password`, `/reset-password`)
 * için "Matchday Editorial" 2 sütunlu güvenli erişim kabuğu (Server Component).
 *
 * Tasarım Kuralları (`docs/design-system.md`):
 * - Sol vitrin paneli gerçek Wikimedia Commons lisanslı stadyum fotoğrafı
 *   (`rams-park.jpg`) üzerinde koyu antrasit (`bg-matchday`) filtre kullanır;
 *   asla AI-generated görsel veya dekoratif glassmorphism içermez.
 * - Sağ form alanı yüksek kontrastlı `bg-surface` üzerinde keskin `1px` `border-line`
 *   çerçevesiyle sunulur.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  const featuredStadium = STADIUM_CATALOG[0];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
      <div className="grid w-full overflow-hidden rounded-2xl border border-line bg-surface lg:grid-cols-12">
        <aside className="relative hidden overflow-hidden bg-matchday p-8 text-ink-inverse lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
          {featuredStadium && (
            <Image
              src={featuredStadium.imageSrc}
              alt={featuredStadium.imageAlt}
              fill
              priority
              sizes="(min-width: 1024px) 42vw, 0px"
              className="object-cover opacity-30"
            />
          )}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-matchday/90 via-matchday/80 to-matchday/95"
          />

          <div className="relative z-10 space-y-6">
            <span className="inline-flex items-center rounded-md border border-matchday-border bg-matchday-elevated px-2.5 py-1 text-xs font-semibold uppercase tracking-wider text-ink-inverse">
              Trendyol Süper Lig · Güvenli Erişim
            </span>

            <div className="space-y-3">
              <h2 className="text-2xl font-bold tracking-tight leading-snug text-ink-inverse">
                Maç Günü Tribün Deneyimine Güvenle Bağlanın
              </h2>
              <p className="text-sm leading-relaxed text-ink-inverse-muted">
                Gerçek zamanlı koltuk kilitleme, tekil ödeme güvenliği ve anında
                QR/PDF bilet erişimi için hesabınızla devam edin.
              </p>
            </div>

            <ul className="space-y-4 pt-2 text-sm">
              <li className="flex items-start gap-3">
                <Clock
                  className="mt-0.5 size-4 shrink-0 text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold text-ink-inverse">
                    10 Dakika Koltuk Kilidi
                  </p>
                  <p className="text-xs text-ink-inverse-muted">
                    Seçtiğiniz koltuk ödeme tamamlanana kadar adınıza korunur.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3">
                <ShieldCheck
                  className="mt-0.5 size-4 shrink-0 text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold text-ink-inverse">
                    JWT &amp; 2FA Hesap Güvenliği
                  </p>
                  <p className="text-xs text-ink-inverse-muted">
                    Tekil oturum yenileme ve şüpheli işlem koruması aktiftir.
                  </p>
                </div>
              </li>

              <li className="flex items-start gap-3">
                <Ticket
                  className="mt-0.5 size-4 shrink-0 text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold text-ink-inverse">
                    Anında Dijital Bilet (QR / PDF)
                  </p>
                  <p className="text-xs text-ink-inverse-muted">
                    Ödeme sonrası stadyum turnike geçişine hazır bilet koçanı.
                  </p>
                </div>
              </li>
            </ul>
          </div>

          {featuredStadium && (
            <div className="relative z-10 border-t border-matchday-border pt-4 text-xs text-ink-inverse-muted">
              <p className="font-medium text-ink-inverse">
                {featuredStadium.venueName} — {featuredStadium.city}
              </p>
              <p>
                Fotoğraf: {featuredStadium.attribution.author} (
                {featuredStadium.attribution.license})
              </p>
            </div>
          )}
        </aside>

        <section className="flex items-center justify-center p-6 sm:p-8 lg:col-span-7 lg:p-10">
          <div className="w-full max-w-md">{children}</div>
        </section>
      </div>
    </div>
  );
}
