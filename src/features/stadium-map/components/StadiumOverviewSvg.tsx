"use client";

import {
  Check,
  CircleCheck,
  Clock,
  Lock,
  MapPin,
  Users,
  X,
} from "lucide-react";
import { useId, useMemo, useState } from "react";
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  type BadgeVariant,
} from "@/shared/components/ui";
import { cn } from "@/shared/lib/cn";
import { formatCountTr, formatTryCurrency } from "@/shared/lib/stadiumCatalog";
import {
  calculateBlockMetrics,
  calculateLayoutMetrics,
  getPolygonCentroid,
  polygonToSvgPoints,
  type BlockMetrics,
} from "../lib/layoutGeometry";
import {
  STAND_DEFAULT_LABELS,
  type StadiumBlock,
  type StadiumLayoutV1,
  type StandType,
} from "../schemas/stadiumLayoutSchemas";

export interface BlockAvailabilitySummary {
  availableCount: number;
  totalSeats?: number;
  lockedCount?: number;
  soldCount?: number;
  blockedCount?: number;
  minPrice?: number;
  maxPrice?: number;
}

export interface StadiumOverviewSvgProps {
  /** Zod ile doğrulanmış v1 stadyum krokisi */
  layout: StadiumLayoutV1;
  /** Blok bazlı canlı müsaitlik özeti (`sectionCode` anahtarlı) */
  blockAvailability?: Readonly<Record<string, BlockAvailabilitySummary>>;
  /** Şu anda seçili olan blok kodu */
  selectedBlockCode?: string | null;
  /** Müsait bir blok tıklandığında veya klavyeyle seçildiğinde tetiklenir */
  onSelectBlock: (sectionCode: string) => void;
  /** Etkinlik `PUBLISHED` değilse veya salt-okunur önizleme modundaysa seçimi kilitler */
  disabled?: boolean;
  /** Kilitli/salt-okunur modda harita üstünde gösterilecek kısa açıklama */
  readOnlyNotice?: string;
  className?: string;
}

type BlockVisualState = "available" | "low" | "selected" | "sold-out";

interface ComputedBlockItem {
  block: StadiumBlock;
  metrics: BlockMetrics;
  standLabel: string;
  totalSeats: number;
  availableCount: number | undefined;
  minPrice: number;
  maxPrice: number;
  priceText: string;
  state: BlockVisualState;
  isSoldOut: boolean;
  isSelected: boolean;
  isBlockDisabled: boolean;
  centroid: [number, number];
  svgPoints: string;
}

function formatPriceRange(minPrice: number, maxPrice: number): string {
  if (minPrice <= 0 && maxPrice <= 0) {
    return "Fiyat blok içinde";
  }
  if (minPrice === maxPrice) {
    return formatTryCurrency(minPrice);
  }
  return `${formatTryCurrency(minPrice)} – ${formatTryCurrency(maxPrice)}`;
}

function getStateBadgeMeta(state: BlockVisualState): {
  variant: BadgeVariant;
  label: string;
} {
  switch (state) {
    case "selected":
      return { variant: "selected", label: "Seçili" };
    case "sold-out":
      return { variant: "sold", label: "Tükendi" };
    case "low":
      return { variant: "locked", label: "Son Koltuklar" };
    case "available":
      return { variant: "available", label: "Müsait" };
  }
}

/**
 * Zoom 1 — İnteraktif Stadyum & Tribün Haritası (SVG).
 *
 * Mimari ve Performans Rolü:
 * - 50.000 koltuğun tamamını tarayıcı DOM'una basmak yerine yalnızca ~36–40 blok
 *   poligonunu ölçeklenebilir `<svg>` üzerinde çizer; böylece sayfa milisaniyeler içinde açılır.
 * - `docs/design-system.md` §2.3 uyarınca yalnızca renkle bilgi verilmez: tükenen
 *   bloklar SVG çapraz tarama deseni (`<pattern>`), `X` ikonu ve açık `"Tükendi"` etiketiyle
 *   ayrıştırılır.
 * - Klavye kullanıcıları (`Tab`, `Enter`, `Space`) ve mobil kullanıcılar için sağda
 *   tribün sekmeli eşlenik erişilebilir blok seçim listesi sunulur.
 */
export function StadiumOverviewSvg({
  layout,
  blockAvailability,
  selectedBlockCode,
  onSelectBlock,
  disabled = false,
  readOnlyNotice,
  className,
}: StadiumOverviewSvgProps) {
  const rawId = useId();
  const safeId = rawId.replace(/:/g, "");
  const soldPatternId = `stadium-sold-hatch-${safeId}`;
  const pitchPatternId = `stadium-pitch-stripes-${safeId}`;

  const [hoveredBlockCode, setHoveredBlockCode] = useState<string | null>(null);
  const [focusedBlockCode, setFocusedBlockCode] = useState<string | null>(null);
  const [activeStandTab, setActiveStandTab] = useState<StandType | "ALL">(
    "ALL",
  );

  const layoutMetrics = useMemo(() => calculateLayoutMetrics(layout), [layout]);

  const standLabelMap = useMemo(() => {
    const map = new Map<StandType, string>();
    for (const stand of layout.stands) {
      map.set(stand.id, stand.label);
    }
    return map;
  }, [layout.stands]);

  const blockItems = useMemo<ComputedBlockItem[]>(() => {
    return layout.blocks.map((block) => {
      const metrics = calculateBlockMetrics(block);
      const summary = blockAvailability?.[block.sectionCode];
      const totalSeats = summary?.totalSeats ?? metrics.totalSeats;
      const availableCount = summary?.availableCount;
      const minPrice = summary?.minPrice ?? metrics.minPrice;
      const maxPrice = summary?.maxPrice ?? metrics.maxPrice;

      const isSoldOut = availableCount !== undefined && availableCount <= 0;
      const isLow =
        availableCount !== undefined &&
        availableCount > 0 &&
        totalSeats > 0 &&
        availableCount / totalSeats <= 0.15;
      const isSelected = selectedBlockCode === block.sectionCode;

      const state: BlockVisualState = isSoldOut
        ? "sold-out"
        : isSelected
          ? "selected"
          : isLow
            ? "low"
            : "available";

      const standLabel =
        standLabelMap.get(block.stand) ?? STAND_DEFAULT_LABELS[block.stand];

      return {
        block,
        metrics,
        standLabel,
        totalSeats,
        availableCount,
        minPrice,
        maxPrice,
        priceText: formatPriceRange(minPrice, maxPrice),
        state,
        isSoldOut,
        isSelected,
        isBlockDisabled: disabled || isSoldOut,
        centroid: getPolygonCentroid(block.polygon),
        svgPoints: polygonToSvgPoints(block.polygon),
      };
    });
  }, [blockAvailability, disabled, layout.blocks, selectedBlockCode, standLabelMap]);

  const activePreviewCode =
    hoveredBlockCode ?? focusedBlockCode ?? selectedBlockCode ?? null;

  const activePreviewItem = useMemo(() => {
    if (!activePreviewCode) {
      return null;
    }
    return (
      blockItems.find((item) => item.block.sectionCode === activePreviewCode) ??
      null
    );
  }, [activePreviewCode, blockItems]);

  const filteredListItems = useMemo(() => {
    if (activeStandTab === "ALL") {
      return blockItems;
    }
    return blockItems.filter((item) => item.block.stand === activeStandTab);
  }, [activeStandTab, blockItems]);

  function handleBlockActivate(sectionCode: string, isBlockDisabled: boolean) {
    if (isBlockDisabled) {
      return;
    }
    onSelectBlock(sectionCode);
  }

  const { pitch, viewBox } = layout;
  const pitchCenterX = pitch.x + pitch.width / 2;
  const pitchCenterY = pitch.y + pitch.height / 2;
  const penaltyBoxWidth = Math.round(pitch.width * 0.16);
  const penaltyBoxHeight = Math.round(pitch.height * 0.56);
  const goalBoxWidth = Math.round(pitch.width * 0.06);
  const goalBoxHeight = Math.round(pitch.height * 0.28);

  return (
    <div className={cn("grid grid-cols-1 gap-5 lg:grid-cols-12", className)}>
      {/* Sol Ana Bölüm: Matchday Koyu Çerçeveli İnteraktif SVG Stadyum Haritası */}
      <section
        aria-label={`${layout.venueName} interaktif tribün haritası`}
        className="flex flex-col gap-4 rounded-2xl border border-matchday-border bg-matchday p-4 text-ink-inverse sm:p-5 lg:col-span-8"
      >
        {/* Üst Bilgi Şeridi */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-matchday-border pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-lg border border-matchday-border bg-matchday-elevated text-brand">
              <MapPin
                className="size-4"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </span>
            <div>
              <h2 className="text-base font-semibold tracking-tight text-ink-inverse">
                {layout.venueName}
              </h2>
              <p className="text-xs text-ink-inverse-muted">
                Adım 1 / 2 · Tribün ve blok seçimi (Zoom 1)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-matchday-border bg-matchday-elevated px-2.5 py-1 text-ink-inverse">
              <Users
                className="size-3.5 text-ink-inverse-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span className="tabular-data font-semibold">
                {formatCountTr(layoutMetrics.totalSeats)}
              </span>
              <span className="text-ink-inverse-muted">koltuk</span>
            </span>
            <span className="tabular-data rounded-md border border-matchday-border bg-matchday-elevated px-2.5 py-1 font-medium text-ink-inverse-muted">
              {layoutMetrics.blockCount} blok
            </span>
          </div>
        </div>

        {disabled && readOnlyNotice && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-status-warning-border bg-status-warning-soft px-3 py-2 text-xs font-medium text-status-warning-ink"
          >
            <Lock
              className="size-4 shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{readOnlyNotice}</span>
          </div>
        )}

        {/* SVG Stadyum Çanağı */}
        <div className="overflow-hidden rounded-xl border border-matchday-border bg-matchday-elevated/60 p-2 sm:p-3">
          <svg
            viewBox={`0 0 ${viewBox.width} ${viewBox.height}`}
            role="group"
            aria-roledescription="interaktif tribün haritası"
            aria-label={`${layout.venueName} tribün ve blok haritası`}
            className="h-auto w-full select-none"
          >
            <defs>
              {/* Tükendi blokları için renk-körlüğü güvenli çapraz tarama deseni */}
              <pattern
                id={soldPatternId}
                width="10"
                height="10"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="10" height="10" fill="var(--seat-sold)" opacity="0.55" />
                <line
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="10"
                  stroke="#0f172a"
                  strokeWidth="2.5"
                  opacity="0.45"
                />
              </pattern>

              {/* Saha çim şeritleri */}
              <pattern
                id={pitchPatternId}
                width="48"
                height="48"
                patternUnits="userSpaceOnUse"
              >
                <rect width="24" height="48" fill="#14532d" />
                <rect x="24" width="24" height="48" fill="#166534" />
              </pattern>
            </defs>

            {/* Futbol Sahası (Pitch) */}
            <g aria-hidden="true" data-testid="stadium-pitch">
              <rect
                x={pitch.x}
                y={pitch.y}
                width={pitch.width}
                height={pitch.height}
                rx={8}
                fill={`url(#${pitchPatternId})`}
                stroke="#86efac"
                strokeWidth={2}
              />
              {/* Orta çizgi ve santra dairesi */}
              <line
                x1={pitchCenterX}
                y1={pitch.y}
                x2={pitchCenterX}
                y2={pitch.y + pitch.height}
                stroke="#dcfce7"
                strokeWidth={1.75}
                opacity={0.85}
              />
              <circle
                cx={pitchCenterX}
                cy={pitchCenterY}
                r={Math.min(pitch.width, pitch.height) * 0.16}
                fill="none"
                stroke="#dcfce7"
                strokeWidth={1.75}
                opacity={0.85}
              />
              <circle
                cx={pitchCenterX}
                cy={pitchCenterY}
                r={3.5}
                fill="#dcfce7"
                opacity={0.9}
              />
              {/* Sol ceza sahası ve kale alanı */}
              <rect
                x={pitch.x}
                y={pitchCenterY - penaltyBoxHeight / 2}
                width={penaltyBoxWidth}
                height={penaltyBoxHeight}
                fill="none"
                stroke="#dcfce7"
                strokeWidth={1.5}
                opacity={0.8}
              />
              <rect
                x={pitch.x}
                y={pitchCenterY - goalBoxHeight / 2}
                width={goalBoxWidth}
                height={goalBoxHeight}
                fill="none"
                stroke="#dcfce7"
                strokeWidth={1.5}
                opacity={0.8}
              />
              {/* Sağ ceza sahası ve kale alanı */}
              <rect
                x={pitch.x + pitch.width - penaltyBoxWidth}
                y={pitchCenterY - penaltyBoxHeight / 2}
                width={penaltyBoxWidth}
                height={penaltyBoxHeight}
                fill="none"
                stroke="#dcfce7"
                strokeWidth={1.5}
                opacity={0.8}
              />
              <rect
                x={pitch.x + pitch.width - goalBoxWidth}
                y={pitchCenterY - goalBoxHeight / 2}
                width={goalBoxWidth}
                height={goalBoxHeight}
                fill="none"
                stroke="#dcfce7"
                strokeWidth={1.5}
                opacity={0.8}
              />
            </g>

            {/* İnteraktif Blok Poligonları */}
            {blockItems.map((item) => {
              const { block, state, isSoldOut, isSelected, isBlockDisabled } =
                item;
              const isHighlighted =
                hoveredBlockCode === block.sectionCode ||
                focusedBlockCode === block.sectionCode;

              const fillValue = isSoldOut
                ? `url(#${soldPatternId})`
                : isSelected
                  ? "var(--seat-selected)"
                  : state === "low"
                    ? "var(--seat-locked)"
                    : "var(--seat-available)";

              const strokeValue = isSelected
                ? "#ffffff"
                : isHighlighted
                  ? "#f8fafc"
                  : isSoldOut
                    ? "var(--seat-sold-border)"
                    : "#0a0d12";

              const capacityAria =
                item.availableCount !== undefined
                  ? `${formatCountTr(item.availableCount)} / ${formatCountTr(item.totalSeats)} koltuk müsait`
                  : `${formatCountTr(item.totalSeats)} koltuk kapasiteli`;

              const statusAria = isSoldOut
                ? "Tükendi"
                : isSelected
                  ? "Seçili"
                  : state === "low"
                    ? "Son Koltuklar"
                    : "Müsait";

              const [cx, cy] = item.centroid;

              return (
                <g
                  key={block.sectionCode}
                  role="button"
                  tabIndex={0}
                  aria-pressed={isSelected}
                  aria-disabled={isBlockDisabled}
                  aria-label={`${block.displayName}, ${item.standLabel}, ${item.priceText}, ${capacityAria}, ${statusAria}`}
                  data-section-code={block.sectionCode}
                  data-availability-state={state}
                  className={cn(
                    "outline-none transition-opacity",
                    isBlockDisabled ? "cursor-not-allowed" : "cursor-pointer",
                  )}
                  onMouseEnter={() => setHoveredBlockCode(block.sectionCode)}
                  onMouseLeave={() =>
                    setHoveredBlockCode((prev) =>
                      prev === block.sectionCode ? null : prev,
                    )
                  }
                  onFocus={() => setFocusedBlockCode(block.sectionCode)}
                  onBlur={() =>
                    setFocusedBlockCode((prev) =>
                      prev === block.sectionCode ? null : prev,
                    )
                  }
                  onClick={() =>
                    handleBlockActivate(block.sectionCode, isBlockDisabled)
                  }
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      handleBlockActivate(block.sectionCode, isBlockDisabled);
                    }
                  }}
                >
                  <polygon
                    points={item.svgPoints}
                    fill={fillValue}
                    fillOpacity={
                      isSoldOut
                        ? 0.9
                        : isSelected || isHighlighted
                          ? 0.96
                          : disabled
                            ? 0.68
                            : 0.84
                    }
                    stroke={strokeValue}
                    strokeWidth={isSelected ? 3 : isHighlighted ? 2.5 : 1.5}
                    strokeLinejoin="round"
                  />
                  <text
                    x={cx}
                    y={cy}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={10.5}
                    fontWeight={700}
                    fill={isSoldOut ? "#e2e8f0" : "#ffffff"}
                    pointerEvents="none"
                    aria-hidden="true"
                  >
                    {block.sectionCode}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Erişilebilir Renk + İkon Lejantı */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink-inverse-muted">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-flex size-4 items-center justify-center rounded bg-seat-available text-white"
              aria-hidden="true"
            >
              <CircleCheck className="size-3" strokeWidth={2} />
            </span>
            <span>Müsait</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-flex size-4 items-center justify-center rounded bg-seat-locked text-white"
              aria-hidden="true"
            >
              <Clock className="size-3" strokeWidth={2} />
            </span>
            <span>Son Koltuklar (≤%15)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-flex size-4 items-center justify-center rounded border border-white bg-seat-selected text-white"
              aria-hidden="true"
            >
              <Check className="size-3" strokeWidth={2.25} />
            </span>
            <span>Seçili Blok</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              className="inline-flex size-4 items-center justify-center rounded border border-seat-sold-border bg-seat-sold text-slate-900"
              aria-hidden="true"
            >
              <X className="size-3" strokeWidth={2.25} />
            </span>
            <span>Tükendi (Taralı)</span>
          </span>
        </div>

        {/* Sabit Yükseklikli (Zero Layout Shift) Blok Hover/Focus Önizleme Kartı */}
        <div
          aria-live="polite"
          data-testid="stadium-block-preview"
          className="min-h-[112px] rounded-xl border border-matchday-border bg-matchday-elevated p-4"
        >
          {activePreviewItem ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-ink-inverse">
                    {activePreviewItem.block.displayName}
                  </span>
                  <span className="tabular-data rounded border border-matchday-border bg-matchday px-1.5 py-0.5 text-[11px] font-semibold text-ink-inverse-muted">
                    {activePreviewItem.block.sectionCode}
                  </span>
                  {activePreviewItem.block.isGeneralAdmission && (
                    <Badge variant="info">Genel Giriş</Badge>
                  )}
                  <Badge
                    variant={getStateBadgeMeta(activePreviewItem.state).variant}
                  >
                    {getStateBadgeMeta(activePreviewItem.state).label}
                  </Badge>
                </div>
                <p className="text-xs text-ink-inverse-muted">
                  {activePreviewItem.standLabel} ·{" "}
                  {activePreviewItem.block.isGeneralAdmission
                    ? "Ayakta / Sırasız bölüm"
                    : `${activePreviewItem.metrics.rowCount} sıra`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-5 sm:text-right">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-ink-inverse-muted">
                    Fiyat Aralığı
                  </p>
                  <p className="tabular-data text-sm font-semibold text-ink-inverse">
                    {activePreviewItem.priceText}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] uppercase tracking-wider text-ink-inverse-muted">
                    {activePreviewItem.availableCount !== undefined
                      ? "Kalan / Kapasite"
                      : "Blok Kapasitesi"}
                  </p>
                  <p className="tabular-data text-sm font-semibold text-ink-inverse">
                    {activePreviewItem.availableCount !== undefined
                      ? `${formatCountTr(activePreviewItem.availableCount)} / ${formatCountTr(activePreviewItem.totalSeats)}`
                      : `${formatCountTr(activePreviewItem.totalSeats)} koltuk`}
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex h-full min-h-[76px] items-center text-xs leading-relaxed text-ink-inverse-muted">
              Tribün haritası üzerinde bir bloğun üzerine gelin, klavyeyle odaklanın
              veya sağdaki listeden seçin. Blok fiyat aralığı ve kapasite bilgisi burada
              anlık olarak gösterilir.
            </div>
          )}
        </div>
      </section>

      {/* Sağ Bölüm: Ekran Okuyucu & Mobil Dostu Tribün Sekmeli Blok Listesi */}
      <aside className="lg:col-span-4">
        <Card className="h-full">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Tribün & Blok Listesi</CardTitle>
            <p className="text-xs text-ink-secondary">
              Harita yerine doğrudan listeden de blok seçebilirsiniz.
            </p>
          </CardHeader>

          <CardContent className="space-y-3">
            {/* Tribün Filtre Sekmeleri */}
            <div
              role="tablist"
              aria-label="Tribün filtresi"
              className="flex flex-wrap gap-1.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeStandTab === "ALL"}
                onClick={() => setActiveStandTab("ALL")}
                className={cn(
                  "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                  activeStandTab === "ALL"
                    ? "border-brand bg-brand text-white"
                    : "border-line bg-surface-subtle text-ink-secondary hover:bg-surface hover:text-ink",
                )}
              >
                Tümü ({blockItems.length})
              </button>

              {layout.stands.map((stand) => {
                const count = blockItems.filter(
                  (item) => item.block.stand === stand.id,
                ).length;
                const isTabActive = activeStandTab === stand.id;
                return (
                  <button
                    key={stand.id}
                    type="button"
                    role="tab"
                    aria-selected={isTabActive}
                    onClick={() => setActiveStandTab(stand.id)}
                    className={cn(
                      "rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                      isTabActive
                        ? "border-brand bg-brand text-white"
                        : "border-line bg-surface-subtle text-ink-secondary hover:bg-surface hover:text-ink",
                    )}
                  >
                    {stand.shortLabel ?? stand.label} ({count})
                  </button>
                );
              })}
            </div>

            {/* Kaydırılabilir Blok Satırları */}
            <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
              {filteredListItems.map((item) => {
                const badgeMeta = getStateBadgeMeta(item.state);

                return (
                  <button
                    key={item.block.sectionCode}
                    type="button"
                    aria-pressed={item.isSelected}
                    aria-disabled={item.isBlockDisabled}
                    onMouseEnter={() =>
                      setHoveredBlockCode(item.block.sectionCode)
                    }
                    onMouseLeave={() =>
                      setHoveredBlockCode((prev) =>
                        prev === item.block.sectionCode ? null : prev,
                      )
                    }
                    onFocus={() => setFocusedBlockCode(item.block.sectionCode)}
                    onBlur={() =>
                      setFocusedBlockCode((prev) =>
                        prev === item.block.sectionCode ? null : prev,
                      )
                    }
                    onClick={() =>
                      handleBlockActivate(
                        item.block.sectionCode,
                        item.isBlockDisabled,
                      )
                    }
                    className={cn(
                      "w-full rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                      item.isSelected
                        ? "border-seat-selected bg-seat-selected-soft/45"
                        : item.isBlockDisabled
                          ? "cursor-not-allowed border-line bg-surface-subtle/60 opacity-75"
                          : "border-line bg-surface hover:border-line-strong hover:bg-surface-subtle/40",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">
                          {item.block.displayName}
                        </p>
                        <p className="tabular-data text-xs text-ink-secondary">
                          {item.block.sectionCode} · {item.standLabel}
                        </p>
                      </div>
                      <Badge variant={badgeMeta.variant}>
                        {badgeMeta.label}
                      </Badge>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                      <span className="tabular-data font-semibold text-ink">
                        {item.priceText}
                      </span>
                      <span className="tabular-data text-ink-secondary">
                        {item.availableCount !== undefined
                          ? `${formatCountTr(item.availableCount)} / ${formatCountTr(item.totalSeats)} müsait`
                          : `${formatCountTr(item.totalSeats)} koltuk`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </aside>
    </div>
  );
}
