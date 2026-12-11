/**
 * Stadium Map Feature Public API (Bounded Context Facade).
 * 2 kademeli SVG tribün haritası, react-konva blok koltuk seçici ve Stadium Builder arayüzü.
 */

export {
  MAX_SEAT_CODE_LENGTH,
  buildSeatCode,
  getMaxSeatCodeLengthForBlock,
  indexToRowLabel,
  isLikelyRowLabel,
  isValidSeatCodeLength,
  parseSeatCode,
  type ParsedSeatCode,
  type SeatCodeLengthInspectableBlock,
} from "./lib/seatCodeParser";

export {
  STAND_DEFAULT_LABELS,
  STAND_TYPES,
  convertLegacyLayoutToV1,
  legacyVenueLayoutSchema,
  legacyVenueSectionSchema,
  parseVenueLayoutJson,
  pitchSchema,
  point2DSchema,
  seatRowLayoutSchema,
  stadiumBlockSchema,
  stadiumLayoutSchema,
  standMetadataSchema,
  standTypeSchema,
  viewBoxSchema,
  type LegacyVenueLayout,
  type LegacyVenueSection,
  type ParseVenueLayoutResult,
  type Point2D,
  type SeatRowLayout,
  type StadiumBlock,
  type StadiumLayoutV1,
  type StadiumPitch,
  type StadiumViewBox,
  type StandMetadata,
  type StandType,
} from "./schemas/stadiumLayoutSchemas";

export {
  calculateBlockMetrics,
  calculateLayoutMetrics,
  generateBlockSeatLayout,
  getPolygonCentroid,
  layoutToBulkSeatsRequest,
  polygonToSvgPoints,
  validateLayoutAgainstCapacity,
  type BlockMetrics,
  type BlockSeatCoordinateOptions,
  type CapacityValidationResult,
  type GeneratedBlockSeatLayout,
  type GeneratedRowLabel,
  type GeneratedSeatNode,
  type LayoutMetrics,
  type StandMetrics,
} from "./lib/layoutGeometry";

export {
  STADIUM_TEMPLATES,
  createStadiumTemplate,
  findStadiumTemplateByVenueName,
  type StadiumTemplateId,
  type StadiumTemplateSummary,
} from "./lib/stadiumTemplates";
