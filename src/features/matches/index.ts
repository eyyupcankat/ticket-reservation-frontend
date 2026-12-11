/**
 * Matches Feature Public API (Bounded Context Facade).
 * Diğer feature'lar ve App Router sayfaları maç modülüne yalnızca bu giriş noktasından erişir.
 */
export {
  createEventReport,
  createMatchesApi,
  getAvailableSeatCount,
  getEventById,
  getEvents,
  matchesApi,
  type MatchesApi,
} from "./api/matchesApi";
export {
  EventReportModal,
  type EventReportModalProps,
} from "./components/EventReportModal";
export {
  FixtureRowList,
  type FixtureRowListProps,
} from "./components/FixtureRowList";
export { HomeShowcaseView } from "./components/HomeShowcaseView";
export {
  MatchDetailView,
  type MatchDetailViewProps,
} from "./components/MatchDetailView";
export { MatchesCatalogView } from "./components/MatchesCatalogView";
export {
  MatchdayHero,
  type MatchdayHeroProps,
} from "./components/MatchdayHero";
export {
  useCreateEventReportMutation,
  type CreateEventReportVariables,
} from "./hooks/useMatchesMutations";
export {
  matchesQueryKeys,
  useAvailableSeatCountQuery,
  useAvailableSeatCountsQuery,
  useEventDetailQuery,
  useEventsQuery,
  type AvailableSeatCountsResult,
  type UseMatchQueryOptions,
} from "./hooks/useMatchesQueries";
export {
  buildFixtureSubtitle,
  deriveDemandLevel,
  extractCityFromAddress,
  formatMatchDateShort,
  formatMatchDateTimeLong,
  formatMatchTime,
  mapEventToShowcaseMatch,
  selectFeaturedShowcaseMatch,
  type MapEventToShowcaseOptions,
} from "./lib/matchMapper";
export {
  buildMatchCatalogQueryString,
  DEFAULT_MATCH_SORT,
  hasActiveMatchFilters,
  isoDateInputSchema,
  MATCH_CATALOG_PAGE_SIZE,
  matchCatalogSortSchema,
  matchDateRangeSchema,
  parseMatchCatalogParams,
  toEventFilterParams,
  validateMatchDateRange,
  type MatchCatalogFilters,
  type MatchCatalogSort,
} from "./schemas/matchFilterSchemas";
export {
  availableSeatCountResponseSchema,
  deriveTeamCode,
  eventMetadataSchema,
  eventReportSchema,
  isDerbyMatch,
  isValidMatchId,
  matchIdSchema,
  parseAvailableSeatCount,
  parseMatchAttributes,
  REPORT_DESCRIPTION_MAX_LENGTH,
  REPORT_DESCRIPTION_MIN_LENGTH,
  REPORT_REASON_OPTIONS,
  REPORT_REASON_VALUES,
  splitEventNameIntoTeams,
  superLigMatchAttributesSchema,
  type EventReportFormValues,
  type ReportReasonOption,
} from "./schemas/matchSchemas";
export type {
  AvailableSeatCountResponse,
  CreateEventReportRequestDto,
  EventFilterParams,
  EventReportResponseDto,
  ParsedMatchAttributes,
} from "./types/matchTypes";
export type {
  ShowcaseDemandLevel,
  ShowcaseMatchItem,
} from "./types/showcase";
