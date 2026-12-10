import { Building2, ChevronRight, MapPin, Users } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { formatCountTr, getClubColors } from "@/shared/lib/stadiumCatalog";
import type { ShowcaseStadiumItem } from "../types/venueTypes";

export interface StadiumShowcaseGridProps {
  /** Canlı API veya katalogdan dönüştürülmüş Süper Lig stadyumları */
  stadiums: readonly ShowcaseStadiumItem[];
  /** Bölüm başlığı (varsayılan: "Süper Lig Stadyumları") */
  heading?: string;
  /** İsteğe bağlı açıklama */
  subtitle?: string;
}

/**
 * Gerçek Wikimedia Commons CC lisanslı fotoğraflarla (ve eşleşmeyen özel stadyumlar için
 * koyu antrasit tipografik editorial kartla) Süper Lig stadyum vitrini.
 *
 * Görsel & Lisans Kuralları:
 * - Eşleşen gerçek stadyum fotoğrafları `public/images/stadiums/` altından `next/image`
 *   ile yerel olarak sunulur ve alt bilgisinde Creative Commons lisans atfı yer alır.
 * - Kataloğa kayıtlı olmayan özel stadyumlarda asla sahte veya AI-generated görsel
 *   kullanılmaz; `bg-matchday` zemin üzerinde `Building2` SVG ikonu gösterilir.
 */
export function StadiumShowcaseGrid({
  stadiums,
  heading = "Süper Lig Stadyumları",
  subtitle = "2 kademeli interaktif tribün ve blok krokisi destekli Süper Lig arenaları",
}: StadiumShowcaseGridProps) {
  return (
    <section aria-labelledby="stadium-showcase-heading" className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="stadium-showcase-heading"
            className="text-lg font-semibold tracking-tight text-ink sm:text-xl"
          >
            {heading}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-sm text-ink-secondary">{subtitle}</p>
          )}
        </div>

        <Link
          href="/venues"
          className="inline-flex items-center gap-1 text-sm font-medium text-brand transition-colors hover:text-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
        >
          <span>Tüm Stadyumlar</span>
          <ChevronRight
            className="size-4"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {stadiums.map((stadium) => {
          const clubColors = getClubColors(stadium.clubCode);
          const visual = stadium.visual;

          return (
            <article
              key={stadium.id}
              className="group flex flex-col overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-line-strong"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-matchday">
                {visual ? (
                  <>
                    <Image
                      src={visual.imageSrc}
                      alt={visual.imageAlt}
                      fill
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                      className="object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-matchday/80 to-transparent"
                    />
                  </>
                ) : (
                  <div
                    aria-hidden="true"
                    className="flex h-full w-full flex-col items-center justify-center gap-2 bg-matchday px-4 pb-5 text-center"
                  >
                    <div className="flex size-10 items-center justify-center rounded-lg border border-matchday-border bg-matchday-elevated text-ink-inverse">
                      <Building2
                        className="size-5 text-brand"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </div>
                    <span className="line-clamp-1 text-xs font-medium tracking-wide text-ink-inverse-muted">
                      {stadium.venueName}
                    </span>
                  </div>
                )}

                <span className="absolute bottom-2.5 left-3 inline-flex items-center gap-1 rounded-md bg-matchday/85 px-2 py-0.5 text-[11px] font-medium text-ink-inverse backdrop-blur-xs">
                  <MapPin
                    className="size-3 shrink-0 text-brand"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{stadium.locationLabel}</span>
                </span>
              </div>

              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start gap-2.5">
                  <span
                    aria-hidden="true"
                    className="mt-1 inline-flex h-8 w-1 shrink-0 flex-col overflow-hidden rounded-full"
                  >
                    <span
                      className="flex-1"
                      style={{ backgroundColor: clubColors.primary }}
                    />
                    <span
                      className="flex-1"
                      style={{ backgroundColor: clubColors.secondary }}
                    />
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold tracking-tight text-ink">
                      {stadium.venueName}
                    </h3>
                    <p className="truncate text-xs text-ink-secondary">
                      {stadium.subtitle}
                    </p>
                  </div>
                </div>

                <div className="mt-auto flex items-center justify-between border-t border-line pt-3 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                    <Users
                      className="size-3.5 shrink-0 text-ink-muted"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    {stadium.capacity !== null ? (
                      <>
                        <span className="tabular-data font-medium text-ink">
                          {formatCountTr(stadium.capacity)}
                        </span>
                        <span>kapasite</span>
                      </>
                    ) : (
                      <span>Kapasite belirtilmedi</span>
                    )}
                  </span>

                  <Link
                    href={stadium.href}
                    className="font-medium text-brand transition-colors hover:text-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
                  >
                    Maçları Gör
                  </Link>
                </div>

                {visual && (
                  <p className="mt-2 truncate text-[10px] text-ink-muted">
                    Fotoğraf:{" "}
                    <a
                      href={visual.attribution.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline decoration-line-strong underline-offset-2 hover:text-ink-secondary"
                    >
                      {visual.attribution.author} · {visual.attribution.license}
                    </a>
                  </p>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
