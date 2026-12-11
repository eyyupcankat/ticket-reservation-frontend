import {
  findStadiumVisual,
  type StadiumCatalogItem,
} from "@/shared/lib/stadiumCatalog";
import type { VenueResponseDto } from "@/shared/types";
import type { ShowcaseStadiumItem } from "../types/venueTypes";

/**
 * Backend'den gelen canlı `VenueResponseDto` kaydını `StadiumShowcaseGrid` bileşeninin
 * tükettiği `ShowcaseStadiumItem` görünüm modeline dönüştürür.
 *
 * Görsel Güvenlik Kuralı (Anti-Slop):
 * - `findStadiumVisual(venue.name)` yalnızca bilinen gerçek stadyumları Wikimedia Commons CC
 *   fotoğraflarıyla eşleştirir.
 * - Kataloğa kayıtlı olmayan özel veya yeni stadyumlar için asla yanlış veya AI-generated
 *   fotoğraf atanmaz; `visual` alanı `undefined` bırakılır ve UI koyu antrasit (`bg-matchday`)
 *   tipografik kartla render edilir.
 *
 * @param venue Backend `GET /api/v1/venues` yanıtındaki stadyum DTO'su
 * @returns Görsel ve rota bilgisiyle zenginleştirilmiş stadyum vitrin öğesi
 */
export function mapVenueToShowcaseStadium(
  venue: VenueResponseDto,
): ShowcaseStadiumItem {
  const visual = findStadiumVisual(venue.name);
  const href = `/matches?venueName=${encodeURIComponent(venue.name)}`;

  if (visual) {
    const city = venue.city.trim() || visual.city;
    return {
      id: venue.id,
      venueName: venue.name,
      city,
      locationLabel: `${visual.district}, ${city}`,
      subtitle: `${visual.club} · ${visual.officialName}`,
      capacity: venue.capacity ?? visual.capacity,
      clubCode: visual.clubCode,
      visual,
      href,
    };
  }

  return {
    id: venue.id,
    venueName: venue.name,
    city: venue.city,
    locationLabel: venue.city,
    subtitle: venue.address,
    capacity: venue.capacity,
    clubCode: undefined,
    visual: undefined,
    href,
  };
}

/**
 * Statik yerel `StadiumCatalogItem` kaydını doğrudan `ShowcaseStadiumItem` biçimine çevirir.
 * Önizleme veya fallback vitrin senaryolarında bileşen arayüzünü korumak için kullanılır.
 */
export function mapCatalogToShowcaseStadium(
  item: StadiumCatalogItem,
): ShowcaseStadiumItem {
  return {
    id: item.slug,
    venueName: item.venueName,
    city: item.city,
    locationLabel: `${item.district}, ${item.city}`,
    subtitle: `${item.club} · ${item.officialName}`,
    capacity: item.capacity,
    clubCode: item.clubCode,
    visual: item,
    href: `/venues?name=${encodeURIComponent(item.venueName)}`,
  };
}
