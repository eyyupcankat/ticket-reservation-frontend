"use client";

import {
  ArrowLeft,
  Calendar,
  CalendarX2,
  Eye,
  Layers,
  Lock,
  MapPin,
  RefreshCw,
  Ticket,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  formatMatchDateTimeLong,
  isValidMatchId,
  useAvailableSeatCountQuery,
  useEventDetailQuery,
} from "@/features/matches";
import { useVenueDetailQuery } from "@/features/venues";
import { ApiClientError, mapApiErrorToUserMessage } from "@/shared/api";
import {
  Alert,
  Badge,
  Button,
  buttonVariants,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Spinner,
} from "@/shared/components/ui";
import { cn } from "@/shared/lib/cn";
import { formatCountTr, formatTryCurrency } from "@/shared/lib/stadiumCatalog";
import type { EventStatus } from "@/shared/types";
import {
  isSeatMapNotFoundError,
  type StadiumMapDataSource,
} from "../api/stadiumMapDataSource";
import { useVenueSeatMapQuery } from "../hooks/useStadiumMapQueries";
import { calculateBlockMetrics } from "../lib/layoutGeometry";
import {
  createStadiumTemplate,
  findStadiumTemplateByVenueName,
  STADIUM_TEMPLATES,
  type StadiumTemplateId,
} from "../lib/stadiumTemplates";
import { STAND_DEFAULT_LABELS } from "../schemas/stadiumLayoutSchemas";
import { useStadiumMapStore } from "../store/useStadiumMapStore";
import { StadiumOverviewSvg } from "./StadiumOverviewSvg";

export interface MatchSeatsViewProps {
  /** Dinamik rota `[id]` parametresinden gelen karşılaşma UUID'si */
  eventId: string;
  /** Testler ve alternatif adaptörler için isteğe bağlı DIP veri kaynağı */
  dataSource?: StadiumMapDataSource;
}

const LOCKED_EVENT_COPY: Readonly<
  Record<
    Exclude<EventStatus, "PUBLISHED">,
    { title: string; description: string; variant: "warning" | "error" | "info" }
  >
> = {
  SUSPENDED: {
    variant: "error",
    title: "Karşılaşma güvenlik incelemesi nedeniyle askıya alındı",
    description:
      "Bu etkinlik için bilet satışı ve koltuk seçimi geçici olarak durdurulmuştur.",
  },
  CANCELLED: {
    variant: "error",
    title: "Karşılaşma iptal edildi",
    description:
      "Karşılaşma iptal edildiği için tribün blok ve koltuk seçimi kapalıdır.",
  },
  COMPLETED: {
    variant: "info",
    title: "Karşılaşma tamamlandı",
    description:
      "Etkinlik sona erdiği için yeni koltuk seçimi ve bilet satışı yapılamaz.",
  },
  DRAFT: {
    variant: "warning",
    title: "Karşılaşma henüz satışa açılmadı",
    description:
      "Etkinlik taslak aşamasındadır; yayınlandığında blok ve koltuk seçimi aktif olacaktır.",
  },
};

function getSafeErrorMessage(error: unknown): string {
  if (error instanceof ApiClientError) {
    return mapApiErrorToUserMessage(error);
  }
  return "Sunucuya ulaşılamıyor. Lütfen kısa bir süre sonra tekrar deneyin.";
}

/**
 * `/matches/[id]/seats` Tribün & Koltuk Seçim Görünümü (Aşama 4.3: Zoom 1 SVG Kabuğu).
 *
 * Mimari ve Güvenlik Kuralları:
 * 1. **Fail-Fast UUID & Status Kilidi:** Geçersiz UUID'lerde sunucuya istek atılmaz;
 *    `event.status !== "PUBLISHED"` durumunda blok/koltuk seçimi tamamen kilitlenir.
 * 2. **404 (`6001` Kroki Yok) Fail-Secure Yönetimi:** Sunucuda kayıtlı oturma krokisi yoksa
 *    sahte satış açılmaz; açık boş durum ekranı sunulur ve yalnızca kullanıcının isteğiyle
 *    ilgili Süper Lig şablonu salt-okunur olarak incelenebilir.
 * 3. **Server State vs. Client State Ayrımı:** Etkinlik ve kroki TanStack Query'den gelir;
 *    seçili blok kodu (`selectedBlockCode`) minimal Zustand store'da tutulur.
 */
export function MatchSeatsView({ eventId, dataSource }: MatchSeatsViewProps) {
  const normalizedEventId = eventId.trim();
  const isValidId = isValidMatchId(normalizedEventId);

  const selectedBlockCode = useStadiumMapStore(
    (state) => state.selectedBlockCode,
  );
  const selectBlock = useStadiumMapStore((state) => state.selectBlock);
  const resetSelection = useStadiumMapStore((state) => state.resetSelection);

  const [showTemplatePreview, setShowTemplatePreview] = useState(false);
  const [previewTemplateId, setPreviewTemplateId] =
    useState<StadiumTemplateId | null>(null);

  useEffect(() => {
    resetSelection();
    return () => {
      resetSelection();
    };
  }, [normalizedEventId, resetSelection]);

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

  const seatMapQuery = useVenueSeatMapQuery(event?.venueId, {
    enabled: Boolean(event?.venueId),
    dataSource,
  });

  const resolvedVenueName =
    venueQuery.data?.name ?? event?.venueName ?? "Stadyum";

  const resolvedTemplateId: StadiumTemplateId =
    previewTemplateId ??
    findStadiumTemplateByVenueName(resolvedVenueName) ??
    "rams-park";

  const previewLayout = useMemo(
    () => createStadiumTemplate(resolvedTemplateId),
    [resolvedTemplateId],
  );

  // 1. Geçersiz UUID veya 404 Event → "Maç Bulunamadı"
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
              Koltuk seçimi yapmak istediğiniz karşılaşma bulunamadı veya bağlantı adresi geçersiz.
            </p>
          </div>
          <Link
            href="/matches"
            className={buttonVariants({ variant: "primary", size: "md" })}
          >
            Tüm Maçlara Dön
          </Link>
        </div>
      </div>
    );
  }

  // 2. Yüklenme Durumu
  if (
    eventQuery.isPending ||
    (Boolean(event?.venueId) && seatMapQuery.isPending)
  ) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8"
      >
        <div className="flex items-center gap-2 text-sm text-ink-secondary">
          <Spinner size="sm" decorative />
          <span>Stadyum krokisi ve tribün bilgileri yükleniyor...</span>
        </div>
        <div className="h-32 animate-pulse rounded-2xl border border-matchday-border bg-matchday" />
        <div className="h-[520px] animate-pulse rounded-2xl border border-line bg-surface" />
      </div>
    );
  }

  // 3. Etkinlik Yüklenemedi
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

        <Alert variant="error" title="Karşılaşma bilgileri yüklenemedi">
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

  const lockedBanner =
    event.status !== "PUBLISHED" ? LOCKED_EVENT_COPY[event.status] : null;
  const availableSeats =
    availableSeatsQuery.data !== undefined ? availableSeatsQuery.data : null;

  const isNoSeatMap =
    !event.venueId ||
    (seatMapQuery.isError && isSeatMapNotFoundError(seatMapQuery.error));

  const loadedSeatMap = seatMapQuery.data;

  const selectedBlock = loadedSeatMap?.layout.blocks.find(
    (block) => block.sectionCode === selectedBlockCode,
  );
  const selectedBlockMetrics = selectedBlock
    ? calculateBlockMetrics(selectedBlock)
    : null;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Matchday Üst Başlık Bandı */}
      <header className="rounded-2xl border border-matchday-border bg-matchday p-5 text-ink-inverse sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2">
            <Link
              href={`/matches/${event.id}`}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-inverse-muted transition-colors hover:text-ink-inverse"
            >
              <ArrowLeft
                className="size-3.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>Maç Detayına Dön</span>
            </Link>

            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-ink-inverse sm:text-2xl">
                {event.name}
              </h1>
              {loadedSeatMap?.source === "legacy" && (
                <Badge variant="info">Legacy Kroki</Badge>
              )}
              {!isPublished && (
                <Badge variant="danger">Koltuk Seçimi Kapalı</Badge>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-ink-inverse-muted">
              <span className="inline-flex items-center gap-1.5">
                <Calendar
                  className="size-3.5 text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="tabular-data">
                  {formatMatchDateTimeLong(event.date)}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin
                  className="size-3.5 text-brand"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{resolvedVenueName}</span>
              </span>
            </div>
          </div>

          {isPublished && availableSeats !== null && (
            <div className="flex items-center gap-3 rounded-xl border border-matchday-border bg-matchday-elevated px-4 py-3">
              <Ticket
                className="size-5 text-seat-available"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <div>
                <p className="text-[11px] uppercase tracking-wider text-ink-inverse-muted">
                  Müsait Koltuk
                </p>
                <p className="tabular-data text-lg font-bold text-ink-inverse">
                  {formatCountTr(availableSeats)}
                </p>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* Fail-Secure Etkinlik Durumu Uyarı Bandı */}
      {lockedBanner && (
        <Alert variant={lockedBanner.variant} title={lockedBanner.title}>
          {lockedBanner.description}
        </Alert>
      )}

      {/* Kroki Yok (404 / 6001) veya Diğer Sunucu Hataları */}
      {isNoSeatMap ? (
        <div className="space-y-5">
          <Card>
            <CardContent className="flex flex-col items-start justify-between gap-4 py-8 sm:flex-row sm:items-center">
              <div className="flex items-start gap-3">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-line bg-surface-subtle text-ink-secondary">
                  <Layers
                    className="size-5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
                <div className="space-y-1">
                  <h2 className="text-base font-semibold text-ink">
                    Bu stadyum için henüz oturma krokisi tanımlanmamış
                  </h2>
                  <p className="max-w-2xl text-sm text-ink-secondary">
                    Sunucu üzerinde kayıtlı bir tribün şeması bulunmadığı için blok ve koltuk seçimi şu anda yapılamıyor. İsterseniz Süper Lig stadyum şablonlarından birini salt-okunur olarak inceleyebilirsiniz.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Link
                  href={`/matches/${event.id}`}
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                >
                  Maç Detayına Dön
                </Link>
                <Button
                  variant={showTemplatePreview ? "ghost" : "primary"}
                  size="sm"
                  onClick={() => setShowTemplatePreview((prev) => !prev)}
                >
                  <span className="inline-flex items-center gap-1.5">
                    {showTemplatePreview ? (
                      <>
                        <X
                          className="size-4"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>Önizlemeyi Kapat</span>
                      </>
                    ) : (
                      <>
                        <Eye
                          className="size-4"
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                        <span>Stadyum Şablonunu Salt-Okunur İncele</span>
                      </>
                    )}
                  </span>
                </Button>
              </div>
            </CardContent>
          </Card>

          {showTemplatePreview && (
            <div className="space-y-4">
              <Alert variant="warning" title="Salt-Okunur Şablon Önizlemesi">
                <div className="space-y-2.5">
                  <p>
                    Sunucuda bu stadyuma ait kayıtlı kroki bulunmadığından koltuk seçimi ve bilet satışı kapalıdır. Aşağıdaki görünüm yalnızca stadyum tribün yapısını incelemek içindir.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {STADIUM_TEMPLATES.map((tpl) => {
                      const isActive = tpl.id === resolvedTemplateId;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => setPreviewTemplateId(tpl.id)}
                          className={cn(
                            "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                            isActive
                              ? "border-brand bg-brand text-white"
                              : "border-line bg-surface text-ink hover:bg-surface-subtle",
                          )}
                        >
                          {tpl.venueName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </Alert>

              <StadiumOverviewSvg
                layout={previewLayout}
                disabled
                readOnlyNotice="Salt-okunur şablon önizlemesi — sunucuda kayıtlı kroki bulunmadığından blok seçimi kapalıdır."
                onSelectBlock={() => {}}
              />
            </div>
          )}
        </div>
      ) : seatMapQuery.isError || !loadedSeatMap ? (
        <Alert variant="error" title="Stadyum krokisi yüklenemedi">
          <div className="space-y-3">
            <p>{getSafeErrorMessage(seatMapQuery.error)}</p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void seatMapQuery.refetch()}
              isLoading={seatMapQuery.isFetching}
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
      ) : (
        <div className="space-y-5">
          <StadiumOverviewSvg
            layout={loadedSeatMap.layout}
            selectedBlockCode={selectedBlockCode}
            onSelectBlock={selectBlock}
            disabled={!isPublished}
            readOnlyNotice={
              !isPublished
                ? "Karşılaşma satışa açık olmadığı için blok ve koltuk seçimi kilitlenmiştir."
                : undefined
            }
          />

          {/* Seçili Blok Özeti (Aşama 4.4 Zoom 2 Canvas Geçiş Yuvası) */}
          {selectedBlock && selectedBlockMetrics && (
            <Card>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <CardTitle className="text-base">
                        Seçili Blok: {selectedBlock.displayName}
                      </CardTitle>
                      <Badge variant="selected">
                        {selectedBlock.sectionCode}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-secondary">
                      {STAND_DEFAULT_LABELS[selectedBlock.stand]} ·{" "}
                      <span className="tabular-data">
                        {formatCountTr(selectedBlockMetrics.totalSeats)}
                      </span>{" "}
                      koltuk ·{" "}
                      <span className="tabular-data">
                        {selectedBlockMetrics.minPrice === 0 &&
                        selectedBlockMetrics.maxPrice === 0
                          ? "Fiyat blok içinde"
                          : selectedBlockMetrics.minPrice ===
                              selectedBlockMetrics.maxPrice
                            ? formatTryCurrency(selectedBlockMetrics.minPrice)
                            : `${formatTryCurrency(selectedBlockMetrics.minPrice)} – ${formatTryCurrency(selectedBlockMetrics.maxPrice)}`}
                      </span>
                    </p>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => selectBlock(null)}
                  >
                    Blok Seçimini Temizle
                  </Button>
                </div>
              </CardHeader>

              <CardContent>
                <div className="flex items-start gap-2.5 rounded-lg border border-status-info-border bg-status-info-soft px-3.5 py-2.5 text-xs text-status-info-ink">
                  <Lock
                    className="mt-0.5 size-4 shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="font-semibold">
                      Zoom 2 Koltuk Izgarası (Aşama 4.4):
                    </strong>{" "}
                    Seçtiğiniz{" "}
                    <span className="tabular-data font-semibold">
                      {selectedBlock.sectionCode}
                    </span>{" "}
                    bloğunun bireysel koltuk haritası (`react-konva` Canvas) bir sonraki alt görevde bu panelin içine bağlanacaktır.
                  </span>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
