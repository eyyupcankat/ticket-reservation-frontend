"use client";

import {
  ArrowLeft,
  Building2,
  Calendar,
  CalendarX2,
  Clock,
  DoorOpen,
  Info,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Users,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { useVenueDetailQuery } from "@/features/venues";
import { ApiClientError, mapApiErrorToUserMessage } from "@/shared/api";
import {
  Alert,
  Badge,
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Spinner,
  type AlertVariant,
  type BadgeVariant,
} from "@/shared/components/ui";
import { cn } from "@/shared/lib/cn";
import {
  findStadiumVisual,
  formatCountTr,
  formatTryCurrency,
  getClubColors,
} from "@/shared/lib/stadiumCatalog";
import type { EventStatus } from "@/shared/types";
import {
  useAvailableSeatCountQuery,
  useEventDetailQuery,
} from "../hooks/useMatchesQueries";
import {
  deriveDemandLevel,
  extractCityFromAddress,
  formatMatchDateTimeLong,
  formatMatchTime,
} from "../lib/matchMapper";
import { isValidMatchId, parseMatchAttributes } from "../schemas/matchSchemas";
import type { ShowcaseDemandLevel } from "../types/showcase";
import { EventReportModal } from "./EventReportModal";

export interface MatchDetailViewProps {
  /** Dinamik rota `[id]` parametresinden gelen maç UUID'si */
  eventId: string;
  /**
   * Görev 3.4'te eklenecek `"Etkinliği Bildir"` gibi ek yan aksiyonlar için
   * temiz genişletme yuvası (OCP).
   */
  secondaryActions?: ReactNode;
}

const EVENT_STATUS_META: Record<
  EventStatus,
  {
    badgeVariant: BadgeVariant;
    badgeLabel: string;
    bannerVariant?: AlertVariant;
    bannerTitle?: string;
    bannerDescription?: string;
  }
> = {
  PUBLISHED: {
    badgeVariant: "available",
    badgeLabel: "Satışta",
  },
  SUSPENDED: {
    badgeVariant: "suspended",
    badgeLabel: "Askıya Alındı",
    bannerVariant: "error",
    bannerTitle: "Karşılaşma güvenlik incelemesi nedeniyle askıya alındı",
    bannerDescription:
      "Bu etkinlik için bilet satışı ve koltuk seçimi geçici olarak durdurulmuştur.",
  },
  CANCELLED: {
    badgeVariant: "danger",
    badgeLabel: "İptal Edildi",
    bannerVariant: "error",
    bannerTitle: "Karşılaşma iptal edildi",
    bannerDescription:
      "Bu karşılaşma iptal edildiği için koltuk seçimi ve bilet satışı kapalıdır.",
  },
  COMPLETED: {
    badgeVariant: "default",
    badgeLabel: "Tamamlandı",
    bannerVariant: "info",
    bannerTitle: "Karşılaşma tamamlandı",
    bannerDescription:
      "Bu karşılaşma sona erdiği için yeni koltuk seçimi yapılamaz.",
  },
  DRAFT: {
    badgeVariant: "warning",
    badgeLabel: "Taslak",
    bannerVariant: "warning",
    bannerTitle: "Karşılaşma henüz satışa açılmadı",
    bannerDescription:
      "Etkinlik taslak aşamasındadır; organizatör tarafından yayınlandığında koltuk seçimi aktif olacaktır.",
  },
};

const DEMAND_BADGE_META: Record<
  ShowcaseDemandLevel,
  { variant: BadgeVariant; label: string }
> = {
  available: { variant: "available", label: "Biletler Müsait" },
  low: { variant: "warning", label: "Son Koltuklar" },
  "high-demand": { variant: "locked", label: "Yoğun Talep" },
  "sold-out": { variant: "sold", label: "Tükendi" },
  unknown: { variant: "default", label: "Tribün Durumu" },
};

function getSafeErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return mapApiErrorToUserMessage(error);
  }
  return "Sunucuya ulaşılamıyor. Lütfen kısa bir süre sonra tekrar deneyin.";
}

/**
 * Maç Detay & Stadyum Bilgi Görünümü (`/matches/[id]`).
 *
 * Mimari ve Güvenlik Kuralları:
 * 1. **Fail-Fast UUID Doğrulaması:** Geçersiz UUID path parametrelerinde sunucuya boşuna
 *    `400` isteği atılmaz; doğrudan `"Maç Bulunamadı"` geri dönüş ekranı sunulur.
 * 2. **TanStack Query Bağımlı Sorgu & Graceful Degradation:**
 *    - Ana kaynak: `useEventDetailQuery(eventId)`.
 *    - İkincil kaynaklar: `useVenueDetailQuery(event.venueId)` ve yalnızca `PUBLISHED`
 *      maçlarda çalışan `useAvailableSeatCountQuery(event.id)`.
 *    - Stadyum detayı veya müsait koltuk sayacı `503`/hata verirse sayfanın tamamı
 *      çökmez; maç takvimi, stadyum yedek alanları ve kurallar görünür kalır.
 * 3. **Fail-Secure `EventStatus` Kilidi:** Yalnızca `PUBLISHED` ve tükenmemiş maçlarda
 *    `/matches/[id]/seats` aksiyonu aktiftir; `SUSPENDED`/`CANCELLED`/`COMPLETED`/`DRAFT`
 *    durumlarında sayfa tepesinde açık `Alert` bandı gösterilir ve koltuk seçimi kilitlenir.
 */
export function MatchDetailView({
  eventId,
  secondaryActions,
}: MatchDetailViewProps) {
  const normalizedEventId = eventId.trim();
  const isValidId = isValidMatchId(normalizedEventId);

  const eventQuery = useEventDetailQuery(normalizedEventId, {
    enabled: isValidId,
  });

  const event = eventQuery.data;

  const venueQuery = useVenueDetailQuery(event?.venueId, {
    enabled: Boolean(event?.venueId),
  });

  const isPublished = event?.status === "PUBLISHED";

  const availableSeatsQuery = useAvailableSeatCountQuery(event?.id, {
    enabled: Boolean(event?.id) && isPublished,
  });

  // 1. Geçersiz UUID veya 404 Not Found → "Maç Bulunamadı" geri dönüş ekranı
  if (!isValidId || (eventQuery.isError && eventQuery.error.status === 404)) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-line bg-surface px-6 py-12 text-center">
          <div className="flex size-14 items-center justify-center rounded-xl border border-line bg-surface-subtle text-ink-secondary">
            <CalendarX2
              className="size-7"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold tracking-tight text-ink sm:text-2xl">
              Maç Bulunamadı
            </h1>
            <p className="max-w-md text-sm text-ink-secondary">
              Aradığınız karşılaşma kaydı mevcut değil, silinmiş olabilir veya bağlantı adresi hatalı görünüyor.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Link
              href="/matches"
              className={buttonVariants({ variant: "primary", size: "md" })}
            >
              Tüm Maçlara Dön
            </Link>
            <Link
              href="/"
              className={buttonVariants({ variant: "secondary", size: "md" })}
            >
              Ana Sayfaya Dön
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // 2. Yüklenme İskeleti
  if (eventQuery.isPending) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 sm:py-10 lg:px-8"
      >
        <div className="flex items-center gap-2 text-sm text-ink-secondary">
          <Spinner size="sm" decorative />
          <span>Maç detayları yükleniyor...</span>
        </div>
        <div className="h-64 animate-pulse rounded-2xl border border-matchday-border bg-matchday" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="h-64 animate-pulse rounded-xl border border-line bg-surface lg:col-span-8" />
          <div className="h-64 animate-pulse rounded-xl border border-line bg-surface lg:col-span-4" />
        </div>
      </div>
    );
  }

  // 3. Beklenmeyen / 503 / Ağ Hatası → Tekrar Dene
  if (eventQuery.isError || !event) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-10 sm:px-6 lg:px-8">
        <Link
          href="/matches"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary transition-colors hover:text-ink"
        >
          <ArrowLeft
            className="size-4"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>Tüm Maçlara Dön</span>
        </Link>

        <Alert variant="error" title="Maç detayları yüklenemedi">
          <div className="space-y-3">
            <p>{getSafeErrorMessage(eventQuery.error)}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void eventQuery.refetch()}
              isLoading={eventQuery.isFetching}
              loadingText="Yenileniyor..."
            >
              <span className="inline-flex items-center gap-1.5">
                <RefreshCw
                  className="size-3.5"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>Tekrar Dene</span>
              </span>
            </Button>
          </div>
        </Alert>
      </div>
    );
  }

  const attrs = parseMatchAttributes(event);
  const statusMeta = EVENT_STATUS_META[event.status];
  const homeColors = getClubColors(attrs.homeTeamCode);
  const awayColors = getClubColors(attrs.awayTeamCode);

  const venue = venueQuery.data;
  const resolvedVenueName =
    venue?.name.trim() || event.venueName?.trim() || "Stadyum Belirtilmedi";
  const visual = findStadiumVisual(resolvedVenueName);
  const resolvedAddress =
    venue?.address.trim() ||
    event.venueAddress?.trim() ||
    "Adres bilgisi stadyum kaydında yer almıyor.";
  const resolvedCity =
    venue?.city.trim() ||
    extractCityFromAddress(event.venueAddress) ||
    visual?.city ||
    null;
  const totalCapacity = venue?.capacity ?? visual?.capacity ?? null;

  const availableSeats =
    isPublished && availableSeatsQuery.isSuccess
      ? availableSeatsQuery.data
      : null;
  const isSoldOut = isPublished && availableSeats === 0;
  const demandLevel = deriveDemandLevel(availableSeats, totalCapacity);
  const demandBadge = DEMAND_BADGE_META[demandLevel];

  const occupancyPercent =
    availableSeats !== null && totalCapacity !== null && totalCapacity > 0
      ? Math.min(
          100,
          Math.max(
            0,
            Math.round(((totalCapacity - availableSeats) / totalCapacity) * 100),
          ),
        )
      : null;

  const doorsOpenTime = event.eventDetails?.doorsOpenTime?.trim() || null;
  const endTimeLabel = event.endDate ? formatMatchTime(event.endDate) : null;
  const ageRestriction = event.eventDetails?.ageRestriction;
  const guidelines = (event.eventDetails?.guidelines ?? [])
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  const venueMatchesHref =
    resolvedVenueName !== "Stadyum Belirtilmedi"
      ? `/matches?venueName=${encodeURIComponent(resolvedVenueName)}`
      : "/matches";

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {/* Üst Geri Dönüş Bağlantısı */}
      <nav aria-label="Sayfa konumu">
        <Link
          href="/matches"
          className="inline-flex items-center gap-1.5 rounded-md text-sm font-medium text-ink-secondary transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
        >
          <ArrowLeft
            className="size-4 shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>Tüm Maçlara Dön</span>
        </Link>
      </nav>

      {/* Fail-Secure Etkinlik Durum Uyarı Bandı (`SUSPENDED` / `CANCELLED` / `COMPLETED` / `DRAFT`) */}
      {statusMeta.bannerVariant && statusMeta.bannerTitle && (
        <Alert variant={statusMeta.bannerVariant} title={statusMeta.bannerTitle}>
          {statusMeta.bannerDescription}
        </Alert>
      )}

      {/* Editorial Maç Günü Üst Başlık (Hero) */}
      <header className="relative overflow-hidden rounded-2xl border border-matchday-border bg-matchday text-ink-inverse">
        {visual && (
          <div className="pointer-events-none absolute inset-0">
            <Image
              src={visual.imageSrc}
              alt={visual.imageAlt}
              fill
              preload
              fetchPriority="high"
              sizes="(max-width: 1280px) 100vw, 1280px"
              className="object-cover object-center opacity-50"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-matchday via-matchday/90 to-matchday/40"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-matchday/90 via-transparent to-matchday/30"
            />
          </div>
        )}

        <div className="relative z-10 space-y-5 p-6 sm:p-9 lg:p-11">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge variant={statusMeta.badgeVariant}>
              {statusMeta.badgeLabel}
            </Badge>
            {event.isVerified && <Badge variant="verified">Resmi Onaylı</Badge>}
            {attrs.isDerby && <Badge variant="brand">Derbi</Badge>}
            <span className="tabular-data rounded-md border border-white/15 bg-matchday-elevated/85 px-2.5 py-1 text-xs font-medium text-ink-inverse">
              {[
                attrs.league,
                attrs.season,
                attrs.matchWeek !== null ? `${attrs.matchWeek}. Hafta` : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>

          <div className="space-y-3">
            <h1 className="flex flex-wrap items-center gap-x-3 gap-y-2 text-2xl font-bold tracking-tight text-ink-inverse sm:text-4xl">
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
                <span>{attrs.homeTeam}</span>
                <span className="tabular-data rounded bg-white/10 px-1.5 py-0.5 text-xs font-semibold text-ink-inverse-muted">
                  {attrs.homeTeamCode}
                </span>
              </span>

              <span className="font-normal text-ink-inverse-muted">—</span>

              <span className="inline-flex items-center gap-2.5">
                <span>{attrs.awayTeam}</span>
                <span className="tabular-data rounded bg-white/10 px-1.5 py-0.5 text-xs font-semibold text-ink-inverse-muted">
                  {attrs.awayTeamCode}
                </span>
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

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-ink-inverse-muted">
              <span className="inline-flex items-center gap-1.5 text-ink-inverse">
                <Calendar
                  className="size-4 shrink-0 text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="tabular-data">
                  {formatMatchDateTimeLong(event.date)}
                  {endTimeLabel && endTimeLabel !== "--:--"
                    ? ` – ${endTimeLabel}`
                    : ""}
                </span>
              </span>

              <span className="inline-flex items-center gap-1.5 text-ink-inverse">
                <MapPin
                  className="size-4 shrink-0 text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>
                  {resolvedCity
                    ? `${resolvedVenueName}, ${resolvedCity}`
                    : resolvedVenueName}
                </span>
              </span>

              {doorsOpenTime && (
                <span className="inline-flex items-center gap-1.5">
                  <DoorOpen
                    className="size-4 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="tabular-data">
                    Kapı Açılışı: {doorsOpenTime}
                  </span>
                </span>
              )}
            </div>
          </div>

          {visual && (
            <p className="text-[11px] text-ink-inverse-muted">
              Stadyum fotoğrafı:{" "}
              <a
                href={visual.attribution.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-white/30 underline-offset-2 transition-colors hover:text-ink-inverse"
              >
                {visual.attribution.author} ({visual.attribution.license})
              </a>
            </p>
          )}
        </div>
      </header>

      {/* İki Sütunlu Detay Yerleşimi */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Sol Sütun: Maç Takvimi, Stadyum Bilgisi & Giriş Kuralları */}
        <div className="space-y-6 lg:col-span-8">
          <Card>
            <CardHeader>
              <CardTitle>Maç Takvimi &amp; Stadyum Bilgileri</CardTitle>
              <CardDescription>
                Karşılaşma saatleri, kapı açılış bilgisi ve stadyum kapasite detayları.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-5">
              <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-lg border border-line bg-canvas p-3.5">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                    <Calendar
                      className="size-3.5 shrink-0 text-ink-muted"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Başlama Zamanı</span>
                  </dt>
                  <dd className="tabular-data mt-1 text-sm font-semibold text-ink">
                    {formatMatchDateTimeLong(event.date)}
                  </dd>
                </div>

                <div className="rounded-lg border border-line bg-canvas p-3.5">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                    <Clock
                      className="size-3.5 shrink-0 text-ink-muted"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Tahmini Bitiş</span>
                  </dt>
                  <dd className="tabular-data mt-1 text-sm font-semibold text-ink">
                    {endTimeLabel && endTimeLabel !== "--:--"
                      ? endTimeLabel
                      : "Belirtilmedi"}
                  </dd>
                </div>

                <div className="rounded-lg border border-line bg-canvas p-3.5">
                  <dt className="flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                    <DoorOpen
                      className="size-3.5 shrink-0 text-ink-muted"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span>Kapı Açılışı</span>
                  </dt>
                  <dd className="tabular-data mt-1 text-sm font-semibold text-ink">
                    {doorsOpenTime ?? "Belirtilmedi"}
                  </dd>
                </div>
              </dl>

              <div className="space-y-3 rounded-xl border border-line bg-surface-subtle/40 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-start gap-2.5">
                    <Building2
                      className="mt-0.5 size-5 shrink-0 text-brand"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <div>
                      <h2 className="text-base font-semibold text-ink">
                        {resolvedVenueName}
                      </h2>
                      {visual && (
                        <p className="text-xs text-ink-secondary">
                          {visual.club} · {visual.officialName}
                        </p>
                      )}
                    </div>
                  </div>

                  {totalCapacity !== null ? (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-medium text-ink">
                      <Users
                        className="size-3.5 text-ink-muted"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span className="tabular-data font-semibold">
                        {formatCountTr(totalCapacity)}
                      </span>
                      <span className="text-ink-secondary">kapasite</span>
                    </span>
                  ) : (
                    <span className="text-xs text-ink-muted">
                      Kapasite belirtilmedi
                    </span>
                  )}
                </div>

                <p className="flex items-start gap-2 text-sm text-ink-secondary">
                  <MapPin
                    className="mt-0.5 size-4 shrink-0 text-ink-muted"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>{resolvedAddress}</span>
                </p>

                {venueQuery.isError && (
                  <p className="text-xs text-ink-muted">
                    Ayrıntılı stadyum kaydı şu anda güncellenemedi; etkinlik özeti üzerindeki stadyum bilgileri gösteriliyor.
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    href={venueMatchesHref}
                    className={buttonVariants({ variant: "secondary", size: "sm" })}
                  >
                    Bu Stadyumdaki Diğer Maçlar
                  </Link>
                  <Link
                    href="/venues"
                    className={buttonVariants({ variant: "ghost", size: "sm" })}
                  >
                    Stadyum Rehberi
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Stadyum Giriş Kuralları</CardTitle>
              <CardDescription>
                Karşılaşma günü turnike geçişi ve tribün güvenliği için geçerli kurallar.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-line bg-canvas px-4 py-3 text-sm">
                <span className="font-medium text-ink-secondary">
                  Yaş Sınırı
                </span>
                <span className="tabular-data font-semibold text-ink">
                  {typeof ageRestriction === "number" && ageRestriction > 0
                    ? `${ageRestriction} yaş ve üzeri`
                    : "Tüm yaş gruplarına açık"}
                </span>
              </div>

              {guidelines.length > 0 ? (
                <ul className="space-y-2.5">
                  {guidelines.map((rule, index) => (
                    <li
                      key={`${index}-${rule}`}
                      className="flex items-start gap-2.5 text-sm text-ink"
                    >
                      <ShieldCheck
                        className="mt-0.5 size-4 shrink-0 text-status-success"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="flex items-start gap-2.5 rounded-lg border border-line bg-surface-subtle/50 p-3.5 text-sm text-ink-secondary">
                  <Info
                    className="mt-0.5 size-4 shrink-0 text-ink-muted"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>
                    Bu karşılaşma için özel giriş kuralı belirtilmedi; standart stadyum ve bilet kontrol kuralları geçerlidir.
                  </span>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sağ Sütun: Canlı Müsaitlik & Koltuk Seçim CTA */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24">
          <Card>
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardDescription>
                    {attrs.minPriceTry !== null
                      ? "Başlangıç Fiyatı"
                      : "Bilet Fiyatları"}
                  </CardDescription>
                  <CardTitle className="tabular-data mt-1 text-2xl font-bold">
                    {attrs.minPriceTry !== null
                      ? formatTryCurrency(attrs.minPriceTry)
                      : "Koltuk Seçiminde"}
                  </CardTitle>
                </div>

                <Badge
                  variant={
                    isPublished
                      ? availableSeats !== null
                        ? demandBadge.variant
                        : "available"
                      : statusMeta.badgeVariant
                  }
                >
                  {isPublished
                    ? availableSeats !== null
                      ? demandBadge.label
                      : "Satışta"
                    : statusMeta.badgeLabel}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {isPublished ? (
                availableSeatsQuery.isPending ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex items-center gap-2 rounded-lg border border-line bg-canvas px-3.5 py-3 text-xs text-ink-secondary"
                  >
                    <Spinner size="sm" decorative />
                    <span>Müsait koltuk sayısı kontrol ediliyor...</span>
                  </div>
                ) : availableSeatsQuery.isError ? (
                  <Alert
                    variant="warning"
                    title="Anlık müsait koltuk bilgisi alınamadı"
                  >
                    <div className="space-y-2.5">
                      <p className="text-xs">
                        {getSafeErrorMessage(availableSeatsQuery.error)}
                      </p>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void availableSeatsQuery.refetch()}
                        isLoading={availableSeatsQuery.isFetching}
                        loadingText="Yenileniyor..."
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <RefreshCw
                            className="size-3.5"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>Yenile</span>
                        </span>
                      </Button>
                    </div>
                  </Alert>
                ) : (
                  <div className="space-y-2.5 rounded-xl border border-line bg-canvas p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs font-medium text-ink-secondary">
                        Kalan Müsait Koltuk
                      </span>
                      <span className="tabular-data text-lg font-bold text-ink">
                        {availableSeats !== null
                          ? formatCountTr(availableSeats)
                          : "—"}
                      </span>
                    </div>

                    {occupancyPercent !== null && totalCapacity !== null && (
                      <>
                        <div
                          role="progressbar"
                          aria-label="Tribün doluluk oranı"
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={occupancyPercent}
                          className="h-2 w-full overflow-hidden rounded-full bg-surface-subtle"
                        >
                          <div
                            className={cn(
                              "h-full rounded-full transition-all",
                              isSoldOut
                                ? "bg-seat-sold"
                                : demandLevel === "high-demand"
                                  ? "bg-seat-locked"
                                  : demandLevel === "low"
                                    ? "bg-status-warning"
                                    : "bg-seat-available",
                            )}
                            style={{ width: `${occupancyPercent}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-ink-muted">
                          <span className="tabular-data">
                            %{occupancyPercent} doluluk
                          </span>
                          <span className="tabular-data">
                            {formatCountTr(totalCapacity)} toplam kapasite
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                )
              ) : (
                <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-subtle/60 p-3.5 text-xs text-ink-secondary">
                  <Lock
                    className="mt-0.5 size-4 shrink-0 text-ink-muted"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>
                    {statusMeta.bannerDescription ??
                      "Bu etkinlik için bilet satışı kapalıdır."}
                  </span>
                </div>
              )}

              {/* Birincil CTA: Yalnızca PUBLISHED ve tükenmemiş maçlarda aktif */}
              {isPublished && !isSoldOut ? (
                <Link
                  href={`/matches/${event.id}/seats`}
                  className={cn(
                    buttonVariants({ variant: "primary", size: "lg" }),
                    "w-full gap-2",
                  )}
                >
                  <Ticket
                    className="size-4 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Tribünden Koltuk Seç</span>
                </Link>
              ) : isSoldOut ? (
                <Button
                  variant="primary"
                  size="lg"
                  disabled
                  className="w-full"
                >
                  Biletler Tükendi
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="lg"
                  disabled
                  className="w-full"
                >
                  Koltuk Seçimi Kapalı
                </Button>
              )}

              <p className="text-xs leading-relaxed text-ink-secondary">
                Seçtiğiniz koltuk ödeme ekranında{" "}
                <span className="tabular-data font-semibold text-ink">
                  10:00
                </span>{" "}
                dakika boyunca yalnızca sizin için kilitlenir.
              </p>

              {(event.status !== "DRAFT" || secondaryActions) && (
                <div className="space-y-3 border-t border-line pt-4">
                  <EventReportModal
                    eventId={event.id}
                    eventName={event.name}
                    eventStatus={event.status}
                  />
                  {secondaryActions}
                </div>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
