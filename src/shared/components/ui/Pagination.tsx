import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/shared/lib/cn";

export interface PaginationProps {
  /** 0-tabanlı aktif sayfa indeksi (Spring Data `Pageable` sözleşmesi) */
  pageNumber: number;
  /** Toplam sayfa sayısı */
  totalPages: number;
  /** Toplam kayıt sayısı */
  totalElements: number;
  /** Sayfa başına düşen kayıt sayısı */
  pageSize: number;
  /** İlk sayfadaysa `true` (`normalizePageResponse` çıktısından gelir) */
  first: boolean;
  /** Son sayfadaysa `true` (`normalizePageResponse` çıktısından gelir) */
  last: boolean;
  /** Yeni 0-tabanlı sayfa numarası seçildiğinde tetiklenir */
  onPageChange: (page: number) => void;
  /** Arka planda yeni sayfa yüklenirken tüm butonları geçici olarak kilitler */
  isLoading?: boolean;
  /** Dış `<nav>` kapsayıcısı için ek CSS sınıfı */
  className?: string;
}

type PaginationToken = number | "ellipsis-left" | "ellipsis-right";

/**
 * Çok sayfalı listelerde (`totalPages > 7`) başı, sonu ve aktif sayfanın
 * yakın çevresini koruyarak kompakt sayfa penceresi üretir.
 */
function buildPaginationTokens(
  currentPage: number,
  totalPages: number,
): PaginationToken[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index);
  }

  const tokens: PaginationToken[] = [0];
  const windowStart = Math.max(1, currentPage - 1);
  const windowEnd = Math.min(totalPages - 2, currentPage + 1);

  if (windowStart > 1) {
    tokens.push("ellipsis-left");
  }

  for (let page = windowStart; page <= windowEnd; page += 1) {
    tokens.push(page);
  }

  if (windowEnd < totalPages - 2) {
    tokens.push("ellipsis-right");
  }

  tokens.push(totalPages - 1);
  return tokens;
}

const numberFormatter = new Intl.NumberFormat("tr-TR");

/**
 * Spring Data `NormalizedPageResponse<T>` uyumlu, erişilebilir sayfalama bileşeni.
 *
 * Tasarım & Erişilebilirlik Kuralları (`docs/design-system.md`):
 * - `totalPages <= 1` durumunda gereksiz görsel kalabalığı önlemek için render edilmez.
 * - `<nav aria-label="Sayfalama">` semantik sarmalayıcısı ve aktif sayfada
 *   `aria-current="page"` niteliği taşır.
 * - Tüm sayfa numaraları ve sonuç aralığı özeti `tabular-data` ile hizalanır;
 *   ikonlar `lucide-react` (`strokeWidth={1.75}`, `aria-hidden="true"`) kullanır.
 *
 * @param props `NormalizedPageResponse` uyumlu sayfa meta verisi ve sayfa değişim callback'i
 */
export function Pagination({
  pageNumber,
  totalPages,
  totalElements,
  pageSize,
  first,
  last,
  onPageChange,
  isLoading = false,
  className,
}: PaginationProps) {
  if (totalPages <= 1) {
    return null;
  }

  const safeCurrentPage = Math.min(
    Math.max(0, pageNumber),
    Math.max(0, totalPages - 1),
  );
  const safePageSize = Math.max(1, pageSize);
  const rangeStart =
    totalElements > 0 ? safeCurrentPage * safePageSize + 1 : 0;
  const rangeEnd =
    totalElements > 0
      ? Math.min(totalElements, (safeCurrentPage + 1) * safePageSize)
      : 0;

  const isPrevDisabled = first || safeCurrentPage <= 0 || isLoading;
  const isNextDisabled =
    last || safeCurrentPage >= totalPages - 1 || isLoading;
  const tokens = buildPaginationTokens(safeCurrentPage, totalPages);

  const handlePageSelect = (targetPage: number) => {
    if (isLoading || targetPage === safeCurrentPage) {
      return;
    }
    if (targetPage < 0 || targetPage >= totalPages) {
      return;
    }
    onPageChange(targetPage);
  };

  return (
    <nav
      aria-label="Sayfalama"
      className={cn(
        "flex flex-col items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 sm:flex-row",
        className,
      )}
    >
      <p className="tabular-data text-xs text-ink-secondary sm:text-sm">
        {totalElements > 0
          ? `${numberFormatter.format(rangeStart)}–${numberFormatter.format(rangeEnd)} / ${numberFormatter.format(totalElements)} sonuç`
          : "0 sonuç"}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-1.5">
        <button
          type="button"
          disabled={isPrevDisabled}
          onClick={() => handlePageSelect(safeCurrentPage - 1)}
          aria-label="Önceki sayfa"
          className="inline-flex h-9 items-center gap-1 rounded-lg border border-line-strong bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
        >
          <ChevronLeft
            className="size-4 shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>Önceki</span>
        </button>

        <div className="flex items-center gap-1">
          {tokens.map((token) => {
            if (token === "ellipsis-left" || token === "ellipsis-right") {
              return (
                <span
                  key={token}
                  aria-hidden="true"
                  className="inline-flex h-9 w-7 items-center justify-center text-xs font-medium text-ink-muted"
                >
                  …
                </span>
              );
            }

            const isActive = token === safeCurrentPage;
            const displayPage = token + 1;

            return (
              <button
                key={token}
                type="button"
                disabled={isLoading}
                aria-current={isActive ? "page" : undefined}
                aria-label={`Sayfa ${displayPage}`}
                onClick={() => handlePageSelect(token)}
                className={cn(
                  "tabular-data inline-flex h-9 min-w-9 items-center justify-center rounded-lg border px-2.5 text-xs font-semibold transition-colors sm:text-sm",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2",
                  "disabled:cursor-not-allowed disabled:opacity-60",
                  isActive
                    ? "border-brand bg-brand text-white"
                    : "border-line bg-surface text-ink hover:bg-surface-subtle",
                )}
              >
                {displayPage}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          disabled={isNextDisabled}
          onClick={() => handlePageSelect(safeCurrentPage + 1)}
          aria-label="Sonraki sayfa"
          className="inline-flex h-9 items-center gap-1 rounded-lg border border-line-strong bg-surface px-2.5 text-xs font-medium text-ink transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
        >
          <span>Sonraki</span>
          <ChevronRight
            className="size-4 shrink-0"
            strokeWidth={1.75}
            aria-hidden="true"
          />
        </button>
      </div>
    </nav>
  );
}
