import type { StadiumCatalogItem } from "@/shared/lib/stadiumCatalog";

/**
 * `GET /api/v1/venues` stadyum listeleme uç noktası için filtre ve sayfalama parametreleri.
 *
 * Spring Boot Karşılığı:
 * - Backend'deki stadyum filtre parametreleri + Spring Data `Pageable`
 *   (`?name=...&city=...&page=0&size=10&sort=...`) sözleşmesine karşılık gelir.
 */
export interface VenueFilterParams {
  /** Stadyum adı için kısmi arama sorgusu */
  name?: string;
  /** Şehir filtresi (örn: "İstanbul", "Trabzon") */
  city?: string;
  /** 0-tabanlı sayfa numarası */
  page?: number;
  /** Sayfa başına kayıt sayısı */
  size?: number;
  /** Spring `Pageable` sıralama ifadesi (örn: "name,asc") */
  sort?: string;
}

/**
 * Ana sayfa stadyum vitrini (`StadiumShowcaseGrid`) için birleştirilmiş görünüm modeli.
 *
 * Neden `VenueResponseDto`'dan ayrı bir ViewModel?
 * - Canlı `GET /api/v1/venues` verisini yerel Wikimedia Commons CC stadyum kataloğu
 *   (`findStadiumVisual`) ile zenginleştirir; eşleşmeyen özel stadyumlarda ise sahte/yanlış
 *   fotoğraf yerine koyu antrasit editorial tipografi kartına güvenli geçiş sağlar.
 */
export interface ShowcaseStadiumItem {
  id: string;
  venueName: string;
  city: string;
  /** İlçe + şehir veya yalnızca şehir alt başlığı */
  locationLabel: string;
  /** Kulüp + resmi tesis adı veya mekan adresi */
  subtitle: string;
  /** Sunucudan gelen stadyum kapasitesi (`null` ise "Kapasite belirtilmedi") */
  capacity: number | null;
  /** Eşleşen Süper Lig kulüp kodu (kulüp renk şeridi için opsiyonel) */
  clubCode?: string;
  /** Gerçek Wikimedia Commons CC fotoğraf & lisans kaydı (eşleşme varsa) */
  visual?: StadiumCatalogItem;
  /** Stadyuma ait maçlara yönlendiren hedef rota (`/matches?venueId=...`) */
  href: string;
}
