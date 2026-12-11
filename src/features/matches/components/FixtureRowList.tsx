import { ChevronRight, MapPin } from "lucide-react";
import Link from "next/link";
import { Badge, buttonVariants, type BadgeVariant } from "@/shared/components/ui";
import { cn } from "@/shared/lib/cn";
import {
  formatCountTr,
  formatTryCurrency,
  getClubColors,
} from "@/shared/lib/stadiumCatalog";
import type { EventStatus } from "@/shared/types";
import type { ShowcaseMatchItem } from "../types/showcase";

export interface FixtureRowListProps {
  /** Fikstür listesinde gösterilecek Süper Lig karşılaşmaları */
  matches: readonly ShowcaseMatchItem[];
  /** Bölüm başlığı (varsayılan: "Haftanın Fikstürü") */
  heading?: string;
  /** İsteğe bağlı alt bilgi (örn: "24. Hafta • 2026–2027 Sezonu") */
  subtitle?: string;
  /** Üst başlık ve "Tüm Maçlar" bağlantı satırını gösterir (varsayılan: `true`) */
  showHeader?: boolean;
  /** Başlık satırındaki "Tüm Maçlar" bağlantısını gösterir (varsayılan: `true`) */
  showViewAllLink?: boolean;
  /** Onaylı etkinlik (`isVerified: true`) rozetini satırda gösterir (varsayılan: `false`) */
  showVerifiedBadge?: boolean;
}

const DEMAND_BADGE_MAP: Record<
  ShowcaseMatchItem["demandLevel"],
  { variant: BadgeVariant; label: string }
> = {
  available: { variant: "available", label: "Müsait" },
  low: { variant: "warning", label: "Son Koltuklar" },
  "high-demand": { variant: "locked", label: "Yoğun Talep" },
  "sold-out": { variant: "sold", label: "Tükendi" },
  unknown: { variant: "default", label: "Tribünü İncele" },
};

const NON_PUBLISHED_STATUS_MAP: Record<
  Exclude<EventStatus, "PUBLISHED">,
  { variant: BadgeVariant; label: string; description: string }
> = {
  SUSPENDED: {
    variant: "suspended",
    label: "Askıya Alındı",
    description: "Bilet satışı askıya alındı",
  },
  CANCELLED: {
    variant: "danger",
    label: "İptal Edildi",
    description: "Karşılaşma iptal edildi",
  },
  COMPLETED: {
    variant: "default",
    label: "Tamamlandı",
    description: "Karşılaşma sona erdi",
  },
  DRAFT: {
    variant: "warning",
    label: "Taslak",
    description: "Henüz satışa açılmadı",
  },
};

/**
 * Trendyol Süper Lig maç fikstürü liste bileşeni (Server Component uyumlu).
 *
 * Tasarım & Erişilebilirlik Kuralları:
 * - Her satırın sol kenarında yalnızca `3px` genişliğinde ev sahibi kulüp renk şeridi yer alır
 *   (`docs/design-system.md` §2.5 — asla kart zemini boyanmaz).
 * - Tarih, saat, kalan koltuk ve başlangıç fiyatları `tabular-data` ile hizalanır.
 * - Fail-Secure `EventStatus` kuralı: yalnızca `PUBLISHED` maçlarda `"Bilet"` aksiyonu
 *   ve koltuk doluluk bilgisi gösterilir; `SUSPENDED`/`CANCELLED`/`COMPLETED`/`DRAFT`
 *   maçlar açık Türkçe durum rozeti ve `"Detaylar"` bağlantısıyla sunulur.
 */
export function FixtureRowList({
  matches,
  heading = "Haftanın Fikstürü",
  subtitle,
  showHeader = true,
  showViewAllLink = true,
  showVerifiedBadge = false,
}: FixtureRowListProps) {
  return (
    <section
      aria-labelledby={showHeader ? "fixture-list-heading" : undefined}
      aria-label={showHeader ? undefined : heading}
      className="space-y-4"
    >
      {showHeader && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="fixture-list-heading"
              className="text-lg font-semibold tracking-tight text-ink sm:text-xl"
            >
              {heading}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-sm text-ink-secondary">{subtitle}</p>
            )}
          </div>

          {showViewAllLink && (
            <Link
              href="/matches"
              className="inline-flex items-center gap-1 text-sm font-medium text-brand transition-colors hover:text-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
            >
              <span>Tüm Maçlar</span>
              <ChevronRight
                className="size-4"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </Link>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-line bg-surface">
        <ul className="divide-y divide-line">
          {matches.map((match) => {
            const homeColors = getClubColors(match.homeTeamCode);
            const awayColors = getClubColors(match.awayTeamCode);
            const nonPublishedMeta =
              match.status === "PUBLISHED"
                ? null
                : NON_PUBLISHED_STATUS_MAP[match.status];
            const isPublished = nonPublishedMeta === null;
            const badgeConfig = nonPublishedMeta
              ? {
                  variant: nonPublishedMeta.variant,
                  label: nonPublishedMeta.label,
                }
              : DEMAND_BADGE_MAP[match.demandLevel];
            const remainingRatio =
              isPublished &&
              match.availableSeats !== null &&
              match.totalCapacity !== null &&
              match.totalCapacity > 0
                ? Math.min(
                    100,
                    Math.max(
                      4,
                      Math.round(
                        (match.availableSeats / match.totalCapacity) * 100,
                      ),
                    ),
                  )
                : null;

            return (
              <li
                key={match.id}
                className="relative transition-colors hover:bg-canvas/70"
              >
                {/* 3px Kulüp Renk Şeridi (Ev Sahibi) */}
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 flex w-1 flex-col"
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

                <div className="grid grid-cols-1 gap-4 py-4 pr-4 pl-5 sm:grid-cols-12 sm:items-center sm:pr-5 sm:pl-6">
                  {/* Tarih & Saat */}
                  <div className="flex items-center justify-between sm:col-span-2 sm:flex-col sm:items-start sm:justify-center">
                    <span className="tabular-data text-sm font-semibold text-ink">
                      {match.kickoffTime}
                    </span>
                    <span className="tabular-data text-xs text-ink-secondary">
                      {match.dateLabel}
                    </span>
                  </div>

                  {/* Eşleşme & Stadyum */}
                  <div className="space-y-1 sm:col-span-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-ink sm:text-base">
                        {match.homeTeam}
                      </span>
                      <span className="text-xs font-medium text-ink-muted">
                        vs
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink sm:text-base">
                        <span>{match.awayTeam}</span>
                        <span
                          aria-hidden="true"
                          className="inline-flex h-2.5 w-2.5 overflow-hidden rounded-xs border border-line"
                        >
                          <span
                            className="w-1/2"
                            style={{ backgroundColor: awayColors.primary }}
                          />
                          <span
                            className="w-1/2"
                            style={{ backgroundColor: awayColors.secondary }}
                          />
                        </span>
                      </span>
                      {match.isDerby && <Badge variant="brand">Derbi</Badge>}
                      {showVerifiedBadge && match.isVerified && (
                        <Badge variant="verified">Onaylı</Badge>
                      )}
                    </div>

                    <p className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
                      <MapPin
                        className="size-3.5 shrink-0 text-ink-muted"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>
                        {match.venueName} · {match.city}
                      </span>
                    </p>
                  </div>

                  {/* Koltuk Müsaitlik & Durum Rozeti */}
                  <div className="flex items-center justify-between gap-3 sm:col-span-3 sm:flex-col sm:items-start sm:gap-1.5">
                    <Badge variant={badgeConfig.variant}>
                      {badgeConfig.label}
                    </Badge>
                    <div className="flex w-36 flex-col gap-1 sm:w-full sm:max-w-[170px]">
                      {remainingRatio !== null &&
                        match.availableSeats !== null &&
                        match.availableSeats > 0 && (
                          <div
                            aria-hidden="true"
                            className="h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle"
                          >
                            <div
                              className={cn(
                                "h-full rounded-full",
                                match.demandLevel === "low"
                                  ? "bg-status-warning"
                                  : match.demandLevel === "high-demand"
                                    ? "bg-seat-locked"
                                    : "bg-seat-available",
                              )}
                              style={{ width: `${remainingRatio}%` }}
                            />
                          </div>
                        )}
                      <span className="tabular-data text-[11px] text-ink-muted">
                        {nonPublishedMeta
                          ? nonPublishedMeta.description
                          : match.availableSeats === null
                            ? "Koltuk durumu tribünde"
                            : match.availableSeats === 0
                              ? "Müsait koltuk kalmadı"
                              : `${formatCountTr(match.availableSeats)} koltuk müsait`}
                      </span>
                    </div>
                  </div>

                  {/* Fiyat & Aksiyon */}
                  <div className="flex items-center justify-between gap-3 border-t border-line pt-3 sm:col-span-2 sm:justify-end sm:border-t-0 sm:pt-0">
                    <div className="sm:text-right">
                      <p className="text-[11px] text-ink-muted">
                        {isPublished
                          ? match.minPriceTry !== null
                            ? "Başlangıç"
                            : "Fiyat"
                          : "Durum"}
                      </p>
                      <p className="tabular-data text-sm font-semibold text-ink">
                        {isPublished
                          ? match.minPriceTry !== null
                            ? formatTryCurrency(match.minPriceTry)
                            : "Koltuk Seçiminde"
                          : "Satış Kapalı"}
                      </p>
                    </div>
                    <Link
                      href={`/matches/${match.id}`}
                      aria-label={
                        isPublished
                          ? `${match.homeTeam} - ${match.awayTeam} için bilet seç`
                          : `${match.homeTeam} - ${match.awayTeam} maç detaylarını gör`
                      }
                      className={cn(
                        buttonVariants({ variant: "secondary", size: "sm" }),
                        "shrink-0 gap-1",
                      )}
                    >
                      <span>{isPublished ? "Bilet" : "Detaylar"}</span>
                      <ChevronRight
                        className="size-3.5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
