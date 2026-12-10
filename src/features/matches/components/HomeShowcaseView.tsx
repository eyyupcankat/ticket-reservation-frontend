"use client";

import { Building2, Calendar, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useMemo } from "react";
import {
  mapVenueToShowcaseStadium,
  StadiumShowcaseGrid,
  useVenuesQuery,
  type VenueFilterParams,
} from "@/features/venues";
import { ApiClientError, mapApiErrorToUserMessage } from "@/shared/api";
import {
  Alert,
  Button,
  buttonVariants,
  Spinner,
} from "@/shared/components/ui";
import { cn } from "@/shared/lib/cn";
import type { VenueResponseDto } from "@/shared/types";
import {
  useAvailableSeatCountsQuery,
  useEventsQuery,
} from "../hooks/useMatchesQueries";
import {
  buildFixtureSubtitle,
  mapEventToShowcaseMatch,
  selectFeaturedShowcaseMatch,
} from "../lib/matchMapper";
import type { EventFilterParams } from "../types/matchTypes";
import { FixtureRowList } from "./FixtureRowList";
import { MatchdayHero } from "./MatchdayHero";

const HOME_EVENTS_QUERY_PARAMS: EventFilterParams = {
  isVerified: true,
  page: 0,
  size: 6,
  sort: "date,asc",
};

const HOME_VENUES_QUERY_PARAMS: VenueFilterParams = {
  page: 0,
  size: 4,
};

function getSafeErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return mapApiErrorToUserMessage(error);
  }
  return "Sunucuya ulaşılamıyor. Lütfen kısa bir süre sonra tekrar deneyin.";
}

/**
 * Ana sayfa ("Matchday Editorial") canlı vitrin orkestratörü (`Client Component`).
 *
 * Mimari ve Veri Akışı:
 * 1. **Server State İzolasyonu:** Canlı maçlar (`GET /api/v1/events`), paralel koltuk
 *    sayacı (`GET /api/v1/seats/available-count`) ve stadyumlar (`GET /api/v1/venues`)
 *    yalnızca TanStack Query üzerinden çekilir; asla statik sahte maça geri düşülmez.
 * 2. **Fail-Secure Durum Filtresi:** `isVerified: true` sorgusuna ek olarak istemci
 *    katmanında yalnızca `status === "PUBLISHED"` karşılaşmalar vitrine alınır; `DRAFT`,
 *    `SUSPENDED`, `CANCELLED` ve `COMPLETED` kayıtlar ana sayfada gösterilmez.
 * 3. **Bağımsız Bölüm Dayanıklılığı:** Maç fikstürü ve stadyum kataloğu birbirinden
 *    bağımsız yüklenme, boş durum ve `"Tekrar Dene"` hata yönetimine sahiptir; tek bir
 *    servis kesintisi sayfanın tamamını kilitlemez.
 */
export function HomeShowcaseView() {
  const eventsQuery = useEventsQuery(HOME_EVENTS_QUERY_PARAMS);
  const venuesQuery = useVenuesQuery(HOME_VENUES_QUERY_PARAMS);

  const publishedEvents = useMemo(
    () =>
      (eventsQuery.data?.content ?? []).filter(
        (event) => event.status === "PUBLISHED",
      ),
    [eventsQuery.data],
  );

  const publishedEventIds = useMemo(
    () => publishedEvents.map((event) => event.id),
    [publishedEvents],
  );

  const { countsByEventId } = useAvailableSeatCountsQuery(publishedEventIds);

  const venuesById = useMemo(() => {
    const map = new Map<string, VenueResponseDto>();
    for (const venue of venuesQuery.data?.content ?? []) {
      map.set(venue.id, venue);
    }
    return map;
  }, [venuesQuery.data]);

  const showcaseMatches = useMemo(
    () =>
      publishedEvents.map((event) =>
        mapEventToShowcaseMatch(event, {
          availableSeats: countsByEventId[event.id] ?? null,
          venue: event.venueId ? (venuesById.get(event.venueId) ?? null) : null,
        }),
      ),
    [countsByEventId, publishedEvents, venuesById],
  );

  const featuredMatch = useMemo(
    () => selectFeaturedShowcaseMatch(showcaseMatches),
    [showcaseMatches],
  );

  const showcaseStadiums = useMemo(
    () => (venuesQuery.data?.content ?? []).map(mapVenueToShowcaseStadium),
    [venuesQuery.data],
  );

  return (
    <div className="mx-auto max-w-7xl space-y-12 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {/* 1. Maç Günü Vitrini & Haftanın Fikstürü */}
      <section aria-label="Maç günü vitrini" className="space-y-8">
        {eventsQuery.isPending ? (
          <div
            role="status"
            aria-live="polite"
            className="space-y-6"
          >
            <div className="flex min-h-[260px] flex-col justify-between rounded-2xl border border-matchday-border bg-matchday p-6 text-ink-inverse sm:p-10">
              <div className="flex items-center gap-2.5 text-sm text-ink-inverse-muted">
                <Spinner size="sm" decorative />
                <span>Süper Lig fikstürü yükleniyor...</span>
              </div>
              <div className="space-y-3">
                <div className="h-8 w-2/3 animate-pulse rounded-md bg-white/10" />
                <div className="h-4 w-1/2 animate-pulse rounded-md bg-white/10" />
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-line bg-surface p-6">
              <div className="space-y-3">
                <div className="h-5 w-48 animate-pulse rounded-md bg-surface-subtle" />
                <div className="h-12 w-full animate-pulse rounded-lg bg-surface-subtle" />
                <div className="h-12 w-full animate-pulse rounded-lg bg-surface-subtle" />
              </div>
            </div>
          </div>
        ) : eventsQuery.isError ? (
          <Alert variant="error" title="Maç fikstürü yüklenemedi">
            <div className="space-y-3">
              <p>{getSafeErrorMessage(eventsQuery.error)}</p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void eventsQuery.refetch()}
                isLoading={eventsQuery.isFetching}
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
        ) : showcaseMatches.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-line bg-surface px-6 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-xl border border-line bg-surface-subtle text-ink-secondary">
              <Calendar
                className="size-6"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-semibold text-ink">
                Yaklaşan yayında Süper Lig karşılaşması bulunmuyor
              </h1>
              <p className="text-sm text-ink-secondary">
                Tüm fikstürü ve tarih filtrelerini keşfetmek için maç kataloğuna göz atabilirsiniz.
              </p>
            </div>
            <Link
              href="/matches"
              className={cn(
                buttonVariants({ variant: "primary", size: "md" }),
                "mt-2",
              )}
            >
              Tüm Maçları Keşfet
            </Link>
          </div>
        ) : (
          <>
            {featuredMatch && <MatchdayHero match={featuredMatch} />}
            <FixtureRowList
              matches={showcaseMatches}
              heading="Haftanın Fikstürü"
              subtitle={buildFixtureSubtitle(showcaseMatches)}
            />
          </>
        )}
      </section>

      {/* 2. Süper Lig Stadyum Vitrini */}
      <section aria-label="Süper Lig stadyumları">
        {venuesQuery.isPending ? (
          <div
            role="status"
            aria-live="polite"
            className="space-y-4"
          >
            <div className="flex items-center gap-2 text-sm text-ink-secondary">
              <Spinner size="sm" decorative />
              <span>Stadyum listesi yükleniyor...</span>
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((slot) => (
                <div
                  key={slot}
                  className="h-56 animate-pulse rounded-xl border border-line bg-surface"
                />
              ))}
            </div>
          </div>
        ) : venuesQuery.isError ? (
          <Alert variant="error" title="Stadyum listesi yüklenemedi">
            <div className="space-y-3">
              <p>{getSafeErrorMessage(venuesQuery.error)}</p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void venuesQuery.refetch()}
                isLoading={venuesQuery.isFetching}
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
        ) : showcaseStadiums.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-line bg-surface px-6 py-10 text-center">
            <Building2
              className="size-6 text-ink-muted"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-ink">
              Henüz listelenmiş stadyum bulunmuyor.
            </p>
          </div>
        ) : (
          <StadiumShowcaseGrid stadiums={showcaseStadiums} />
        )}
      </section>
    </div>
  );
}
