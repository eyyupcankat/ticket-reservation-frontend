import { Calendar, Clock, MapPin, Ticket } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Badge, buttonVariants } from "@/shared/components/ui";
import { cn } from "@/shared/lib/cn";
import {
  findStadiumVisual,
  formatCountTr,
  formatTryCurrency,
  getClubColors,
  STADIUM_CATALOG,
} from "@/shared/lib/stadiumCatalog";
import type { ShowcaseMatchItem } from "../types/showcase";

export interface MatchdayHeroProps {
  /** Vitrinde öne çıkarılacak haftanın maçı / derbi verisi */
  match: ShowcaseMatchItem;
}

/**
 * Ana sayfa "Matchday Editorial" öne çıkan karşılaşma vitrini (Server Component).
 *
 * Görsel & Performans Notları:
 * - Gerçek Wikimedia Commons CC lisanslı stadyum fotoğrafını `next/image` ile sunar;
 *   Next.js 16 kuralına uygun olarak eski `priority` yerine `preload` + `fetchPriority="high"`
 *   kullanır (LCP optimizasyonu).
 * - Fotoğraf üzerine yalnızca soldan sağa koyu antrasit editorial maske uygulanır; böylece
 *   hem tribün atmosferi görünür hem de beyaz tipografi WCAG AAA kontrastını korur.
 * - Tüm saat, fiyat ve kalan koltuk metrikleri `tabular-data` (monospace + `tabular-nums`)
 *   ile çizilir.
 */
export function MatchdayHero({ match }: MatchdayHeroProps) {
  const stadium = findStadiumVisual(match.venueName) ?? STADIUM_CATALOG[0];
  const homeColors = getClubColors(match.homeTeamCode);
  const awayColors = getClubColors(match.awayTeamCode);
  const occupancyPercent =
    match.availableSeats !== null &&
    match.totalCapacity !== null &&
    match.totalCapacity > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(
              ((match.totalCapacity - match.availableSeats) /
                match.totalCapacity) *
                100,
            ),
          ),
        )
      : null;

  return (
    <section
      aria-labelledby="matchday-hero-heading"
      className="relative overflow-hidden rounded-2xl border border-matchday-border bg-matchday text-ink-inverse"
    >
      {stadium && (
        <div className="pointer-events-none absolute inset-0">
          <Image
            src={stadium.imageSrc}
            alt={stadium.imageAlt}
            fill
            preload
            fetchPriority="high"
            sizes="(max-width: 1280px) 100vw, 1280px"
            className="object-cover object-center opacity-55"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-matchday via-matchday/90 to-matchday/35"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-matchday/85 via-transparent to-matchday/25"
          />
        </div>
      )}

      <div className="relative z-10 grid gap-8 p-6 sm:p-10 lg:grid-cols-12 lg:items-end lg:p-12">
        <div className="space-y-6 lg:col-span-8">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge variant="brand">
              {match.isDerby ? "Haftanın Derbisi" : "Öne Çıkan Karşılaşma"}
            </Badge>
            <span className="tabular-data rounded-md border border-white/15 bg-matchday-elevated/85 px-2.5 py-1 text-xs font-medium text-ink-inverse">
              {match.matchWeek !== null
                ? `${match.league} · ${match.matchWeek}. Hafta`
                : match.league}
            </span>
          </div>

          <div className="space-y-3">
            <h1
              id="matchday-hero-heading"
              className="flex flex-wrap items-center gap-x-3 gap-y-1 text-3xl font-bold tracking-tight text-ink-inverse sm:text-4xl lg:text-[42px] lg:leading-[1.12]"
            >
              <span className="inline-flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="inline-flex h-7 w-1.5 shrink-0 flex-col overflow-hidden rounded-full"
                >
                  <span
                    className="flex-1"
                    style={{ backgroundColor: homeColors.primary }}
                  />
                  <span
                    className="flex-1"
                    style={{ backgroundColor: homeColors.secondary }}
                  />
                </span>
                <span>{match.homeTeam}</span>
              </span>
              <span className="font-normal text-ink-inverse-muted">—</span>
              <span className="inline-flex items-center gap-2.5">
                <span>{match.awayTeam}</span>
                <span
                  aria-hidden="true"
                  className="inline-flex h-7 w-1.5 shrink-0 flex-col overflow-hidden rounded-full"
                >
                  <span
                    className="flex-1"
                    style={{ backgroundColor: awayColors.primary }}
                  />
                  <span
                    className="flex-1"
                    style={{ backgroundColor: awayColors.secondary }}
                  />
                </span>
              </span>
            </h1>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-inverse-muted">
              <span className="inline-flex items-center gap-1.5 text-ink-inverse">
                <MapPin
                  className="size-4 shrink-0 text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>
                  {match.venueName}, {match.city}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Calendar
                  className="size-4 shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="tabular-data">{match.dateLabel}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock
                  className="size-4 shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="tabular-data">
                  {match.doorsOpenTime
                    ? `${match.kickoffTime} (Kapı ${match.doorsOpenTime})`
                    : match.kickoffTime}
                </span>
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:flex-wrap sm:items-center">
            <Link
              href={`/matches/${match.id}`}
              className={cn(
                buttonVariants({ variant: "primary", size: "lg" }),
                "w-full gap-2 sm:w-auto",
              )}
            >
              <Ticket
                className="size-4 shrink-0"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Tribünden Koltuk Seç</span>
            </Link>
            <Link
              href="/matches"
              className={cn(
                buttonVariants({ variant: "matchday", size: "lg" }),
                "w-full sm:w-auto",
              )}
            >
              Tüm Fikstürü Gör
            </Link>
          </div>
        </div>

        <div className="lg:col-span-4">
          <div className="rounded-xl border border-white/15 bg-matchday/85 p-5 backdrop-blur-xs">
            <div className="flex items-baseline justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-ink-inverse-muted">
                  {match.minPriceTry !== null
                    ? "Başlangıç Fiyatı"
                    : "Bilet Fiyatları"}
                </p>
                <p className="tabular-data mt-1 text-2xl font-semibold text-ink-inverse">
                  {match.minPriceTry !== null
                    ? formatTryCurrency(match.minPriceTry)
                    : "Koltuk Seçiminde"}
                </p>
              </div>
              {match.demandLevel === "sold-out" ? (
                <Badge variant="sold">Tükendi</Badge>
              ) : (
                <Badge variant="available">Satışta</Badge>
              )}
            </div>

            <div className="mt-4 space-y-2.5">
              {occupancyPercent !== null &&
              match.availableSeats !== null &&
              match.totalCapacity !== null ? (
                <>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-inverse-muted">
                      Tribün Doluluğu (%{occupancyPercent})
                    </span>
                    <span className="tabular-data font-semibold text-ink-inverse">
                      {formatCountTr(match.availableSeats)} /{" "}
                      {formatCountTr(match.totalCapacity)}
                    </span>
                  </div>

                  <div
                    aria-hidden="true"
                    className="h-1.5 w-full overflow-hidden rounded-full bg-white/15"
                  >
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{ width: `${occupancyPercent}%` }}
                    />
                  </div>
                </>
              ) : match.availableSeats !== null ? (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-inverse-muted">Müsait Koltuk</span>
                  <span className="tabular-data font-semibold text-ink-inverse">
                    {formatCountTr(match.availableSeats)} koltuk
                  </span>
                </div>
              ) : (
                <p className="text-xs text-ink-inverse-muted">
                  Müsaitlik koltuk seçiminde güncellenir.
                </p>
              )}

              <p className="text-xs text-ink-inverse-muted">
                Seçilen koltuk ödeme ekranında{" "}
                <span className="tabular-data font-medium text-ink-inverse">
                  10:00
                </span>{" "}
                dakika boyunca kilitlenir.
              </p>
            </div>
          </div>

          {stadium && (
            <p className="mt-2.5 text-right text-[11px] text-ink-inverse-muted">
              Stadyum fotoğrafı:{" "}
              <a
                href={stadium.attribution.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-white/30 underline-offset-2 transition-colors hover:text-ink-inverse"
              >
                {stadium.attribution.author} ({stadium.attribution.license})
              </a>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
