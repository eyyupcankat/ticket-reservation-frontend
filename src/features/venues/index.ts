/**
 * Venues Feature Public API (Bounded Context Facade).
 * Diğer feature'lar ve sayfalar stadyum modülüne yalnızca bu giriş noktasından erişir.
 */
export {
  createVenuesApi,
  getVenueById,
  getVenues,
  venuesApi,
  type VenuesApi,
} from "./api/venuesApi";
export {
  StadiumShowcaseGrid,
  type StadiumShowcaseGridProps,
} from "./components/StadiumShowcaseGrid";
export {
  useVenueDetailQuery,
  useVenuesQuery,
  venuesQueryKeys,
  type UseVenueQueryOptions,
} from "./hooks/useVenuesQueries";
export {
  mapCatalogToShowcaseStadium,
  mapVenueToShowcaseStadium,
} from "./lib/venueMapper";
export type {
  ShowcaseStadiumItem,
  VenueFilterParams,
} from "./types/venueTypes";
