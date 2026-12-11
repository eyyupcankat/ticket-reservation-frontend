"use client";

import {
  Building2,
  ChevronRight,
  MapPin,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { ApiClientError, mapApiErrorToUserMessage } from "@/shared/api";
import {
  Alert,
  Button,
  buttonVariants,
  Input,
  Pagination,
  Spinner,
} from "@/shared/components/ui";
import { useDebounce } from "@/shared/hooks";
import { cn } from "@/shared/lib/cn";
import {
  findStadiumVisual,
  formatCountTr,
  getClubColors,
} from "@/shared/lib/stadiumCatalog";
import { useVenuesQuery } from "../hooks/useVenuesQueries";
import {
  buildVenueCatalogQueryString,
  DEFAULT_VENUE_SORT,
  extractDistinctVenueCities,
  hasActiveVenueFilters,
  parseVenueCatalogParams,
  toVenueFilterParams,
  venueCatalogSortSchema,
  type VenueCatalogFilters,
  type VenueCatalogSort,
} from "../schemas/venueFilterSchemas";

const CITY_OPTIONS_QUERY_PARAMS = {
  page: 0,
  size: 100,
  sort: "name,asc",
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

/**
 * Trendyol Süper Lig Stadyum Rehberi & Dinamik Dizin Görünümü (`/venues`).
 *
 * Mimari ve Veri Akışı:
 * 1. **URL Tek Gerçek Kaynak (SSOT):** Stadyum adı (`name`), şehir (`city`), sıralama (`sort`)
 *    ve sayfa indeksi (`page`) Next.js `useSearchParams` üzerinden okunur ve temiz URL
 *    stratejisiyle `router.replace` aracılığıyla senkronize edilir.
 * 2. **Backend Exact-Match Şehir Uyumu:** Spring Boot `VenueSpecification.filterBy` `name`
 *    alanında `LIKE %name%` uygularken `city` alanında büyük/küçük harf duyarsız tam eşleşme
 *    uygular. Bu nedenle şehir filtresi canlı stadyum listesinden türetilen kontrollü `<select>`
 *    olarak sunulur.
 * 3. **Anti-Slop Görsel Stratejisi:** Eşleşen gerçek stadyumlar Wikimedia Commons CC lisanslı
 *    fotoğraflarla (`findStadiumVisual`), eşleşmeyen özel stadyumlar ise sahte görsel yerine
 *    koyu antrasit (`bg-matchday`) tipografik editorial kartla çizilir.
 */
export function VenuesCatalogView() {
  const router = useRouter();
  const pathname = usePathname() ?? "/venues";
  const searchParams = useSearchParams();

  const citySelectId = useId();
  const sortSelectId = useId();

  const urlFilters = useMemo(
    () => parseVenueCatalogParams(searchParams),
    [searchParams],
  );

  // React 19 set-state-in-effect kuralını ihlal etmeden URL ile senkron taslak arama değeri
  const [nameDraft, setNameDraft] = useState<NameDraftState | null>(null);
  const isDraftActive =
    nameDraft !== null && nameDraft.sourceUrlName === urlFilters.name;
  const nameInputValue = isDraftActive ? nameDraft.value : urlFilters.name;
  const debouncedName = useDebounce(nameInputValue, SEARCH_DEBOUNCE_MS);

  const navigateWithFilters = useCallback(
    (nextFilters: VenueCatalogFilters) => {
      const queryString = buildVenueCatalogQueryString(nextFilters);
      const targetUrl = queryString ? `${pathname}?${queryString}` : pathname;
      router.replace(targetUrl, { scroll: false });
    },
    [pathname, router],
  );

  const updateFilters = useCallback(
    (patch: Partial<VenueCatalogFilters>) => {
      const merged: VenueCatalogFilters = {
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

  const apiFilterParams = useMemo(
    () => toVenueFilterParams(urlFilters),
    [urlFilters],
  );

  const venuesQuery = useVenuesQuery(apiFilterParams, {
    keepPreviousData: true,
  });

  const cityOptionsQuery = useVenuesQuery(CITY_OPTIONS_QUERY_PARAMS);

  const cityOptions = useMemo(
    () => extractDistinctVenueCities(cityOptionsQuery.data?.content ?? []),
    [cityOptionsQuery.data],
  );

  const hasUnknownSelectedCity =
    Boolean(urlFilters.city) &&
    !cityOptions.some(
      (city) =>
        city.toLocaleLowerCase("tr-TR") ===
        urlFilters.city.toLocaleLowerCase("tr-TR"),
    );

  const pageVenues = venuesQuery.data?.content ?? [];
  const hasFilters =
    hasActiveVenueFilters(urlFilters) || Boolean(nameInputValue.trim());

  const handleClearFilters = () => {
    setNameDraft(null);
    router.replace(pathname, { scroll: false });
  };

  const handleSortChange = (rawSort: string) => {
    const parsed = venueCatalogSortSchema.safeParse(rawSort);
    const nextSort: VenueCatalogSort = parsed.success
      ? parsed.data
      : DEFAULT_VENUE_SORT;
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
      {/* Üst Başlık & Toplam Stadyum Sayacı */}
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-semibold tracking-wider text-brand uppercase">
            Stadyum Rehberi
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            Trendyol Süper Lig Stadyumları
          </h1>
          <p className="text-sm text-ink-secondary">
            Stadyumları ad, şehir ve kapasiteye göre filtreleyin; her stadyumun adres bilgilerine ve yaklaşan maçlarına tek tıkla ulaşın.
          </p>
        </div>

        {venuesQuery.data && (
          <div className="flex items-center gap-2 self-start rounded-lg border border-line bg-surface px-3 py-1.5 sm:self-auto">
            {venuesQuery.isFetching && venuesQuery.isPlaceholderData && (
              <Spinner size="sm" decorative />
            )}
            <span className="tabular-data text-xs font-semibold text-ink sm:text-sm">
              Toplam {numberFormatter.format(venuesQuery.data.totalElements)} stadyum
            </span>
          </div>
        )}
      </header>

      {/* Dinamik Filtre Çubuğu */}
      <section
        aria-label="Stadyum filtreleri"
        className="rounded-xl border border-line bg-surface p-4 sm:p-5"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
          {/* Stadyum Adı Arama */}
          <div className="lg:col-span-5">
            <Input
              label="Stadyum Ara"
              type="search"
              value={nameInputValue}
              onChange={(event) =>
                setNameDraft({
                  sourceUrlName: urlFilters.name,
                  value: event.target.value,
                })
              }
              placeholder="Örn: RAMS Park, Papara..."
              leftIcon={<Search className="size-4" strokeWidth={1.75} />}
            />
          </div>

          {/* Şehir Seçimi (`city` — backend exact match) */}
          <div className="flex flex-col gap-1.5 lg:col-span-3">
            <label
              htmlFor={citySelectId}
              className="text-sm font-medium text-ink"
            >
              Şehir
            </label>
            <select
              id={citySelectId}
              value={urlFilters.city}
              onChange={(event) => updateFilters({ city: event.target.value })}
              className="h-10 w-full rounded-md border border-line-strong bg-surface px-3 text-sm text-ink transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-1"
            >
              <option value="">Tüm Şehirler</option>
              {hasUnknownSelectedCity && (
                <option value={urlFilters.city}>{urlFilters.city}</option>
              )}
              {cityOptions.map((city) => (
                <option key={city} value={city}>
                  {city}
                </option>
              ))}
            </select>
          </div>

          {/* Sıralama (`sort`) */}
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
              <option value="name,asc">Stadyum Adı (A-Z)</option>
              <option value="name,desc">Stadyum Adı (Z-A)</option>
              <option value="capacity,desc">Kapasite (En Büyük)</option>
              <option value="capacity,asc">Kapasite (En Küçük)</option>
            </select>
          </div>

          {/* Filtreleri Temizle */}
          <div className="flex items-end lg:col-span-1 lg:justify-end">
            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleClearFilters}
                className="w-full whitespace-nowrap lg:w-auto"
              >
                <span className="inline-flex items-center gap-1.5">
                  <X
                    className="size-3.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>Temizle</span>
                </span>
              </Button>
            )}
          </div>
        </div>
      </section>

      {/* Stadyum Listesi */}
      <section aria-label="Stadyum listesi" className="space-y-5">
        {venuesQuery.isPending ? (
          <div
            role="status"
            aria-live="polite"
            className="space-y-4 rounded-xl border border-line bg-surface p-5"
          >
            <div className="flex items-center gap-2 text-sm text-ink-secondary">
              <Spinner size="sm" decorative />
              <span>Stadyum listesi yükleniyor...</span>
            </div>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((slot) => (
                <div
                  key={slot}
                  className="h-72 animate-pulse rounded-xl border border-line bg-surface-subtle"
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
        ) : pageVenues.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-line bg-surface px-6 py-12 text-center">
            <div className="flex size-12 items-center justify-center rounded-xl border border-line bg-surface-subtle text-ink-secondary">
              <Building2
                className="size-6"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-semibold text-ink sm:text-lg">
                Seçili kriterlere uygun stadyum bulunamadı
              </h2>
              <p className="text-sm text-ink-secondary">
                {hasFilters
                  ? "Stadyum adını veya şehir filtresini değiştirerek tekrar deneyebilirsiniz."
                  : "Şu anda listelenecek stadyum kaydı bulunmuyor."}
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
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {pageVenues.map((venue) => {
                const visual = findStadiumVisual(venue.name);
                const clubColors = getClubColors(visual?.clubCode);
                const resolvedCity = venue.city.trim() || visual?.city || "Türkiye";
                const locationLabel = visual
                  ? `${visual.district}, ${resolvedCity}`
                  : resolvedCity;
                const resolvedCapacity =
                  venue.capacity ?? visual?.capacity ?? null;
                const matchesHref = `/matches?venueName=${encodeURIComponent(venue.name)}`;

                return (
                  <article
                    key={venue.id}
                    className="group flex flex-col overflow-hidden rounded-xl border border-line bg-surface transition-colors hover:border-line-strong"
                  >
                    {/* Stadyum Görseli veya Antrasit Editorial Fallback */}
                    <div className="relative aspect-[16/10] w-full overflow-hidden bg-matchday">
                      {visual ? (
                        <>
                          <Image
                            src={visual.imageSrc}
                            alt={visual.imageAlt}
                            fill
                            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                            className="object-cover object-center transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                          <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-matchday/85 to-transparent"
                          />
                        </>
                      ) : (
                        <div
                          aria-hidden="true"
                          className="flex h-full w-full flex-col items-center justify-center gap-2 bg-matchday px-4 pb-5 text-center"
                        >
                          <div className="flex size-11 items-center justify-center rounded-lg border border-matchday-border bg-matchday-elevated text-ink-inverse">
                            <Building2
                              className="size-5 text-brand"
                              strokeWidth={1.75}
                              aria-hidden="true"
                            />
                          </div>
                          <span className="line-clamp-1 text-xs font-medium tracking-wide text-ink-inverse-muted">
                            {venue.name}
                          </span>
                        </div>
                      )}

                      <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-md bg-matchday/85 px-2.5 py-1 text-xs font-medium text-ink-inverse backdrop-blur-xs">
                        <MapPin
                          className="size-3.5 shrink-0 text-brand"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>{locationLabel}</span>
                      </span>
                    </div>

                    {/* Stadyum Detay Gövdesi */}
                    <div className="flex flex-1 flex-col gap-4 p-5">
                      <div className="flex items-start gap-2.5">
                        <span
                          aria-hidden="true"
                          className="mt-0.5 inline-flex h-9 w-1 shrink-0 flex-col overflow-hidden rounded-full"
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

                        <div className="min-w-0 space-y-0.5">
                          <h2 className="truncate text-base font-semibold tracking-tight text-ink sm:text-lg">
                            {venue.name}
                          </h2>
                          {visual && (
                            <p className="truncate text-xs text-ink-secondary">
                              {visual.club} · {visual.officialName}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2 text-xs text-ink-secondary sm:text-sm">
                        <p className="flex items-start gap-2">
                          <MapPin
                            className="mt-0.5 size-4 shrink-0 text-ink-muted"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span className="leading-snug">{venue.address}</span>
                        </p>

                        <p className="flex items-center gap-2">
                          <Users
                            className="size-4 shrink-0 text-ink-muted"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          {resolvedCapacity !== null ? (
                            <span>
                              <span className="tabular-data font-semibold text-ink">
                                {formatCountTr(resolvedCapacity)}
                              </span>{" "}
                              kişilik kapasite
                            </span>
                          ) : (
                            <span>Kapasite belirtilmedi</span>
                          )}
                        </p>
                      </div>

                      <div className="mt-auto space-y-2.5 border-t border-line pt-4">
                        <Link
                          href={matchesHref}
                          className={cn(
                            buttonVariants({ variant: "secondary", size: "sm" }),
                            "w-full justify-between",
                          )}
                        >
                          <span>Bu Stadyumdaki Maçlar</span>
                          <ChevronRight
                            className="size-4 shrink-0"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        </Link>

                        {visual && (
                          <p className="truncate text-[11px] text-ink-muted">
                            Fotoğraf:{" "}
                            <a
                              href={visual.attribution.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="underline decoration-line-strong underline-offset-2 hover:text-ink-secondary"
                            >
                              {visual.attribution.author} ·{" "}
                              {visual.attribution.license}
                            </a>
                          </p>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {venuesQuery.data && (
              <Pagination
                pageNumber={venuesQuery.data.pageNumber}
                totalPages={venuesQuery.data.totalPages}
                totalElements={venuesQuery.data.totalElements}
                pageSize={venuesQuery.data.pageSize}
                first={venuesQuery.data.first}
                last={venuesQuery.data.last}
                onPageChange={handlePageChange}
                isLoading={venuesQuery.isFetching}
              />
            )}
          </>
        )}
      </section>
    </div>
  );
}
