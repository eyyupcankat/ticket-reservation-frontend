"use client";

import { Calendar, RefreshCw, Search, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { useVenuesQuery } from "@/features/venues";
import { ApiClientError, mapApiErrorToUserMessage } from "@/shared/api";
import {
  Alert,
  Button,
  Input,
  Pagination,
  Spinner,
} from "@/shared/components/ui";
import { useDebounce } from "@/shared/hooks";
import { cn } from "@/shared/lib/cn";
import type { VenueResponseDto } from "@/shared/types";
import {
  useAvailableSeatCountsQuery,
  useEventsQuery,
} from "../hooks/useMatchesQueries";
import { mapEventToShowcaseMatch } from "../lib/matchMapper";
import {
  buildMatchCatalogQueryString,
  DEFAULT_MATCH_SORT,
  hasActiveMatchFilters,
  isoDateInputSchema,
  matchCatalogSortSchema,
  parseMatchCatalogParams,
  toEventFilterParams,
  validateMatchDateRange,
  type MatchCatalogFilters,
  type MatchCatalogSort,
} from "../schemas/matchFilterSchemas";
import { FixtureRowList } from "./FixtureRowList";

const VENUE_SELECT_QUERY_PARAMS = {
  page: 0,
  size: 100,
} as const;

const SEARCH_DEBOUNCE_MS = 350;

const numberFormatter = new Intl.NumberFormat("tr-TR");

function getSafeErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return mapApiErrorToUserMessage(error);
  }
  return "Sunucuya ulaşılamıyor. Lütfen kısa bir süre sonra tekrar deneyin.";
}

interface NameDraftState {
  sourceUrlName: string;
  value: string;
}

interface DateDraftState {
  sourceUrlDate: string;
  value: string;
}

/**
 * Trendyol Süper Lig Maç Kataloğu & Dinamik Filtreleme Görünümü (`/matches`).
 *
 * Mimari ve Veri Akışı:
 * 1. **URL Tek Gerçek Kaynak (SSOT):** Tüm filtreler (`name`, `venueName`, `startDateFrom`,
 *    `startDateTo`, `isVerified`, `sort`, `page`) Spring Boot `EventFilterRequestDto`
 *    sözleşmesiyle birebir uyumlu biçimde Next.js `useSearchParams` üzerinden okunur
 *    ve temiz URL stratejisiyle `router.replace` aracılığıyla yazılır.
 * 2. **Debounced Arama & Klavye-Güvenli Tarih Taslakları:** Takım/maç arama kutusu
 *    `useDebounce(..., 350)` ile ağ trafiğini korur. Tarih girişleri (`<input type="date">`)
 *    ise klavyeden yazarken tarayıcının ürettiği eksik ara değerleri (`0002-03-10` vb.)
 *    URL'ye yazmadan yerel taslakta tutar; yalnızca tam geçerli tarih veya boş değerde
 *    URL ve sorguyu günceller.
 * 3. **Server State & Performans:** `useEventsQuery(..., { keepPreviousData: true })`
 *    sayfa geçişlerinde tablo sıçramasını önler; `useAvailableSeatCountsQuery` yalnızca
 *    sayfadaki `PUBLISHED` maçlar için paralel koltuk sayacı çeker.
 */
export function MatchesCatalogView() {
  const router = useRouter();
  const pathname = usePathname() ?? "/matches";
  const searchParams = useSearchParams();

  const venueSelectId = useId();
  const fromDateId = useId();
  const toDateId = useId();
  const sortSelectId = useId();
  const verifiedCheckboxId = useId();

  const urlFilters = useMemo(
    () => parseMatchCatalogParams(searchParams),
    [searchParams],
  );

  const [nameDraft, setNameDraft] = useState<NameDraftState | null>(null);
  const isDraftActive =
    nameDraft !== null && nameDraft.sourceUrlName === urlFilters.name;
  const nameInputValue = isDraftActive ? nameDraft.value : urlFilters.name;
  const debouncedName = useDebounce(nameInputValue, SEARCH_DEBOUNCE_MS);

  const [startDateDraft, setStartDateDraft] = useState<DateDraftState | null>(
    null,
  );
  const isStartDateDraftActive =
    startDateDraft !== null &&
    startDateDraft.sourceUrlDate === urlFilters.startDateFrom;
  const startDateInputValue = isStartDateDraftActive
    ? startDateDraft.value
    : urlFilters.startDateFrom;

  const [endDateDraft, setEndDateDraft] = useState<DateDraftState | null>(null);
  const isEndDateDraftActive =
    endDateDraft !== null &&
    endDateDraft.sourceUrlDate === urlFilters.startDateTo;
  const endDateInputValue = isEndDateDraftActive
    ? endDateDraft.value
    : urlFilters.startDateTo;

  const navigateWithFilters = useCallback(
    (nextFilters: MatchCatalogFilters) => {
      const queryString = buildMatchCatalogQueryString(nextFilters);
      const targetUrl = queryString ? `${pathname}?${queryString}` : pathname;
      router.replace(targetUrl, { scroll: false });
    },
    [pathname, router],
  );

  const updateFilters = useCallback(
    (patch: Partial<MatchCatalogFilters>) => {
      const merged: MatchCatalogFilters = {
        ...urlFilters,
        ...patch,
        page: patch.page !== undefined ? patch.page : 0,
      };
      navigateWithFilters(merged);
    },
    [navigateWithFilters, urlFilters],
  );

  useEffect(() => {
    if (!isDraftActive || debouncedName !== nameInputValue) {
      return;
    }

    const normalizedName = debouncedName.trim();
    if (normalizedName === urlFilters.name) {
      return;
    }

    navigateWithFilters({
      ...urlFilters,
      name: normalizedName,
      page: 0,
    });
  }, [
    debouncedName,
    isDraftActive,
    nameInputValue,
    navigateWithFilters,
    urlFilters,
  ]);

  const dateRangeError = useMemo(
    () =>
      validateMatchDateRange(urlFilters.startDateFrom, urlFilters.startDateTo),
    [urlFilters.startDateFrom, urlFilters.startDateTo],
  );

  const apiFilterParams = useMemo(
    () => toEventFilterParams(urlFilters),
    [urlFilters],
  );

  const eventsQuery = useEventsQuery(apiFilterParams, {
    enabled: !dateRangeError,
    keepPreviousData: true,
  });

  const venuesQuery = useVenuesQuery(VENUE_SELECT_QUERY_PARAMS);

  const venuesList = useMemo(
    () => venuesQuery.data?.content ?? [],
    [venuesQuery.data],
  );

  const venuesById = useMemo(() => {
    const map = new Map<string, VenueResponseDto>();
    for (const venue of venuesList) {
      map.set(venue.id, venue);
    }
    return map;
  }, [venuesList]);

  const hasUnknownSelectedVenue =
    Boolean(urlFilters.venueName) &&
    !venuesList.some((venue) => venue.name === urlFilters.venueName);

  const pageEvents = useMemo(
    () => eventsQuery.data?.content ?? [],
    [eventsQuery.data],
  );

  const publishedEventIds = useMemo(
    () =>
      pageEvents
        .filter((event) => event.status === "PUBLISHED")
        .map((event) => event.id),
    [pageEvents],
  );

  const { countsByEventId } = useAvailableSeatCountsQuery(publishedEventIds);

  const showcaseMatches = useMemo(
    () =>
      pageEvents.map((event) =>
        mapEventToShowcaseMatch(event, {
          availableSeats:
            event.status === "PUBLISHED"
              ? (countsByEventId[event.id] ?? null)
              : null,
          venue: event.venueId
            ? (venuesById.get(event.venueId) ?? null)
            : null,
        }),
      ),
    [countsByEventId, pageEvents, venuesById],
  );

  const hasFilters =
    hasActiveMatchFilters(urlFilters) ||
    Boolean(nameInputValue.trim()) ||
    Boolean(startDateInputValue) ||
    Boolean(endDateInputValue);

  const handleClearFilters = () => {
    setNameDraft(null);
    setStartDateDraft(null);
    setEndDateDraft(null);
    router.replace(pathname, { scroll: false });
  };

  const handleStartDateChange = (rawValue: string) => {
    const isCompleteOrEmpty =
      rawValue === "" || isoDateInputSchema.safeParse(rawValue).success;
    if (isCompleteOrEmpty) {
      setStartDateDraft(null);
      updateFilters({ startDateFrom: rawValue });
      return;
    }

    setStartDateDraft({
      sourceUrlDate: urlFilters.startDateFrom,
      value: rawValue,
    });
  };

  const handleEndDateChange = (rawValue: string) => {
    const isCompleteOrEmpty =
      rawValue === "" || isoDateInputSchema.safeParse(rawValue).success;
    if (isCompleteOrEmpty) {
      setEndDateDraft(null);
      updateFilters({ startDateTo: rawValue });
      return;
    }

    setEndDateDraft({
      sourceUrlDate: urlFilters.startDateTo,
      value: rawValue,
    });
  };

  const handleSortChange = (rawSort: string) => {
    const parsed = matchCatalogSortSchema.safeParse(rawSort);
    const nextSort: MatchCatalogSort = parsed.success
      ? parsed.data
      : DEFAULT_MATCH_SORT;
    updateFilters({ sort: nextSort });
  };

  const handlePageChange = (nextPage: number) => {
    navigateWithFilters({
      ...urlFilters,
      page: nextPage,
    });
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
      {/* Üst Başlık & Sonuç Sayacı */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-semibold tracking-wider text-brand uppercase">
            Maç Kataloğu
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Trendyol Süper Lig Maçları
          </h1>
          <p className="text-sm text-ink-secondary">
            Takım, stadyum, tarih aralığı ve resmi onay durumuna göre canlı fikstürü filtreleyin.
          </p>
        </div>

        {eventsQuery.data && !dateRangeError && (
          <div className="flex items-center gap-2 self-start rounded-lg border border-line bg-surface px-3 py-1.5 sm:self-auto">
            {eventsQuery.isFetching && eventsQuery.isPlaceholderData && (
              <Spinner size="sm" decorative />
            )}
            <span className="tabular-data text-xs font-semibold text-ink sm:text-sm">
              Toplam {numberFormatter.format(eventsQuery.data.totalElements)} maç
            </span>
          </div>
        )}
      </header>

      {/* Dinamik Filtre Paneli */}
      <section
        aria-label="Maç filtreleri"
        className="rounded-xl border border-line bg-surface p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
          {/* Takım / Maç Adı Arama */}
          <div className="lg:col-span-4">
            <Input
              label="Takım veya Maç Ara"
              type="search"
              value={nameInputValue}
              onChange={(event) =>
                setNameDraft({
                  sourceUrlName: urlFilters.name,
                  value: event.target.value,
                })
              }
              placeholder="Örn: Galatasaray, Derbi..."
              leftIcon={<Search className="size-4" strokeWidth={1.75} />}
            />
          </div>

          {/* Stadyum Seçimi (`venueName`) */}
          <div className="flex flex-col gap-1.5 lg:col-span-3">
            <label
              htmlFor={venueSelectId}
              className="text-sm font-medium text-ink"
            >
              Stadyum
            </label>
            <select
              id={venueSelectId}
              value={urlFilters.venueName}
              onChange={(event) =>
                updateFilters({ venueName: event.target.value })
              }
              className="h-10 w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-1"
            >
              <option value="">Tüm Stadyumlar</option>
              {hasUnknownSelectedVenue && (
                <option value={urlFilters.venueName}>
                  {urlFilters.venueName}
                </option>
              )}
              {venuesList.map((venue) => (
                <option key={venue.id} value={venue.name}>
                  {venue.name} ({venue.city})
                </option>
              ))}
            </select>
          </div>

          {/* Başlangıç Tarihi (`startDateFrom`) */}
          <div className="flex flex-col gap-1.5 lg:col-span-2">
            <label
              htmlFor={fromDateId}
              className="text-sm font-medium text-ink"
            >
              Başlangıç Tarihi
            </label>
            <input
              id={fromDateId}
              type="date"
              value={startDateInputValue}
              aria-invalid={dateRangeError ? true : undefined}
              onChange={(event) => handleStartDateChange(event.target.value)}
              className={cn(
                "tabular-data h-10 w-full rounded-md border bg-surface px-3 text-sm text-ink transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1",
                dateRangeError
                  ? "border-status-danger focus-visible:ring-status-danger"
                  : "border-line-strong focus-visible:ring-focus",
              )}
            />
          </div>

          {/* Bitiş Tarihi (`startDateTo`) */}
          <div className="flex flex-col gap-1.5 lg:col-span-2">
            <label
              htmlFor={toDateId}
              className="text-sm font-medium text-ink"
            >
              Bitiş Tarihi
            </label>
            <input
              id={toDateId}
              type="date"
              value={endDateInputValue}
              aria-invalid={dateRangeError ? true : undefined}
              onChange={(event) => handleEndDateChange(event.target.value)}
              className={cn(
                "tabular-data h-10 w-full rounded-md border bg-surface px-3 text-sm text-ink transition-colors",
                "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1",
                dateRangeError
                  ? "border-status-danger focus-visible:ring-status-danger"
                  : "border-line-strong focus-visible:ring-focus",
              )}
            />
          </div>

          {/* Sıralama */}
          <div className="flex flex-col gap-1.5 lg:col-span-3">
            <label
              htmlFor={sortSelectId}
              className="text-sm font-medium text-ink"
            >
              Sıralama
            </label>
            <select
              id={sortSelectId}
              value={urlFilters.sort}
              onChange={(event) => handleSortChange(event.target.value)}
              className="h-10 w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-1"
            >
              <option value="date,asc">Tarih (En Yakın)</option>
              <option value="date,desc">Tarih (En Uzak)</option>
            </select>
          </div>

          {/* Onaylı Maçlar & Temizle */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 sm:col-span-2 lg:col-span-9 lg:self-end lg:pb-1">
            <label
              htmlFor={verifiedCheckboxId}
              className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink select-none"
            >
              <input
                id={verifiedCheckboxId}
                type="checkbox"
                checked={urlFilters.isVerified}
                onChange={(event) =>
                  updateFilters({ isVerified: event.target.checked })
                }
                className="size-4 rounded border-line-strong accent-brand focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2"
              />
              <span>Yalnızca Onaylı Maçlar</span>
            </label>

            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleClearFilters}
              >
                <span className="inline-flex items-center gap-1.5">
                  <X
                    className="size-3.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Filtreleri Temizle</span>
                </span>
              </Button>
            )}
          </div>
        </div>

        {dateRangeError && (
          <div className="mt-4">
            <Alert variant="warning" title="Tarih aralığı geçersiz">
              {dateRangeError}
            </Alert>
          </div>
        )}
      </section>

      {/* Sonuç Alanı */}
      <section aria-label="Maç sonuçları" className="space-y-5">
        {dateRangeError ? null : eventsQuery.isPending ? (
          <div
            role="status"
            aria-live="polite"
            className="space-y-3 rounded-xl border border-line bg-surface p-5"
          >
            <div className="flex items-center gap-2 text-sm text-ink-secondary">
              <Spinner size="sm" decorative />
              <span>Maç listesi yükleniyor...</span>
            </div>
            {[0, 1, 2, 3].map((slot) => (
              <div
                key={slot}
                className="h-16 w-full animate-pulse rounded-lg bg-surface-subtle"
              />
            ))}
          </div>
        ) : eventsQuery.isError ? (
          <Alert variant="error" title="Maç listesi yüklenemedi">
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
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-line bg-surface px-6 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-xl border border-line bg-surface-subtle text-ink-secondary">
              <Calendar
                className="size-6"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-ink sm:text-lg">
                Seçili kriterlere uygun maç bulunamadı
              </h2>
              <p className="text-sm text-ink-secondary">
                {hasFilters
                  ? "Arama terimini, stadyumu veya tarih aralığını genişleterek tekrar deneyebilirsiniz."
                  : "Şu anda listelenecek Süper Lig karşılaşması bulunmuyor."}
              </p>
            </div>
            {hasFilters && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleClearFilters}
                className="mt-1"
              >
                Filtreleri Temizle
              </Button>
            )}
          </div>
        ) : (
          <>
            <FixtureRowList
              matches={showcaseMatches}
              heading="Maç Fikstürü"
              showHeader={false}
              showViewAllLink={false}
              showVerifiedBadge
            />

            {eventsQuery.data && (
              <Pagination
                pageNumber={eventsQuery.data.pageNumber}
                totalPages={eventsQuery.data.totalPages}
                totalElements={eventsQuery.data.totalElements}
                pageSize={eventsQuery.data.pageSize}
                first={eventsQuery.data.first}
                last={eventsQuery.data.last}
                onPageChange={handlePageChange}
                isLoading={eventsQuery.isFetching}
              />
            )}
          </>
        )}
      </section>
    </div>
  );
}
