/**
 * Trip Domain - Barrel Export
 * Clean Architecture - Domain Layer
 *
 * Un solo punto de importación para todo el dominio de viajes.
 *
 * Uso:
 * ```typescript
 * import {
 *   // Entidades
 *   type Trip,
 *   type TripCargo,
 *   type TripExpense,
 *
 *   // Inputs
 *   type CreateTripInput,
 *   type CreateCargoInput,
 *
 *   // Enums
 *   TripStatus,
 *   type TripStatusType,
 *
 *   // Repositories
 *   type ITripRepository,
 *
 *   // Queries
 *   tripQueryKeys,
 * } from "@features/trips/domain";
 * ```
 *
 * Ubicación: src/features/trips/domain/index.ts
 */

// ============================================================================
// ENUMS, LABELS & CONSTANTS
// ============================================================================

export {
  // Trip Status
  TripStatus,
  type TripStatusType,
  TripOperationalOutcome,
  type TripOperationalOutcomeType,
  TRIP_STATUS_LABELS,
  TripRouteType,
  type TripRouteTypeValue,
  TRIP_ROUTE_TYPE_LABELS,
  VALID_STATUS_TRANSITIONS,

  // Stop Type
  StopType,
  type StopTypeValue,
  STOP_TYPE_LABELS,
  UNIQUE_STOP_TYPES,

  // Stop Status
  StopStatus,
  type StopStatusValue,
  STOP_STATUS_LABELS,

  // Expense Category
  ExpenseCategory,
  type ExpenseCategoryType,
  EXPENSE_CATEGORY_LABELS,
  EXPENSE_CATEGORY_ICONS,
  EXPENSE_CATEGORY_COLORS,

  // Expense Status
  ExpenseStatus,
  type ExpenseStatusType,
  EXPENSE_STATUS_LABELS,

  // Cargo Status
  CargoStatus,
  type CargoStatusType,
  CARGO_STATUS_LABELS,

  // Cargo Movement Type
  CargoMovementType,
  type CargoMovementTypeValue,
  CARGO_MOVEMENT_TYPE_LABELS,

  // Cargo Action (legacy)
  CargoAction,
  type CargoActionType,
  CARGO_ACTION_LABELS,

  // Currency
  Currency,
  type CurrencyType,
  CURRENCY_LABELS,
  CURRENCY_SYMBOLS,

  // SAT Payment Methods
  SatPaymentMethod,
  type SatPaymentMethodType,
  SAT_PAYMENT_METHOD_LABELS,

  // Helper functions
  isValidStatusTransition,
  isUniqueStopType,
  getCurrencySymbol,
} from "./enums";

// ============================================================================
// ENTITIES (readonly domain objects)
// ============================================================================

export type {
  // Value Objects
  Coordinates,
  Mileage,
  CargoInfo,
  CostBreakdown,
  DetailedCostBreakdown,
  TripProfitability,

  // Reference Entities
  VehicleRef,
  DriverRef,
  TripTrailerRef,
  ClientRef,
  CfdiEmissionIntent,
  OperationalCashCollectionStatus,
  OperationalCashSummary,
  OperationalCashReceipt,
  TripInternalStaff,
  TripInvoiceStatus,
  TripFiscalActionRequired,
  TripFreightCancellationState,
  TripInvoicing,
  TripAccessoryInvoice,
  TripLastStampError,
  TripFiscalAttentionDetail,
  TripRevenueSplitStatus,
  TripRevenueSplitLeg,
  TripRevenueSplit,
  UpsertTripRevenueSplitLegInput,
  UpsertTripRevenueSplitInput,

  // Main Entities
  CargoMovement,
  TripCargo,
  TripExpense,
  TripStop,
  TripStatusHistory,
  Trip,
  TripSettlementException,
  TripSettlementExceptionStatus,
  // View Types
  TripListItem,
  TripDetail,

  // Summary Types
  ExpensesSummary,
  CargosSummary,

  // Workbench (ADR-0090)
  TripWorkbenchSummary,
  TripInvoiceableSummary,
  TripOpsDaySummary,
  TripOpsDayItem,
  TripOpsDayDelayKind,
  TripOpsDayTimeSource,
} from "./entities";

export { CFDI_EMISSION_INTENT_LABELS } from "./entities";
export type { PaymentSource } from "@boeltech/cfdi-domain/validadores/trips";
export { PAYMENT_SOURCES } from "@boeltech/cfdi-domain/validadores/trips";

export type {
  ClientCorridor,
  CorridorStopSnapshot,
  RouteEstimate,
  RouteEstimateParams,
  ClonedStopInput,
} from "./canvas";
export { mapSnapshotToCreateStops } from "./canvas";

export type {
  CorrectStopTimeInput,
  PendingStopTime,
  ResolveStopTimeReportAction,
  StopTime,
  StopTimeConflict,
  StopTimeConflictReason,
  StopTimeCorrection,
  StopTimeKind,
  StopTimeRef,
  StopTimeReport,
  StopTimeReportStatus,
  StopTimeSource,
  StopTimes,
} from "./stopTimes";
export type {
  LostAppointment,
  SetStopAppointmentInput,
  StopAppointment,
  StopPunctuality,
  StopPunctualityStatus,
} from "./stopAppointment";
export {
  TRIP_CLONE_APPOINTMENTS_NOT_COPIED,
  getStopAppointment,
  isAppointmentsWouldBeLostError,
  isSameAppointment,
  isStopOrderAgainstAppointments,
  readLostAppointments,
  stopsReportAppointments,
} from "./stopAppointment";
export {
  hasStopArrived,
  hasStopDeparted,
  listPendingStopTimes,
  stopsReportTimes,
  stopTimePresence,
} from "./stopTimes";

export type {
  CloseTrackingIncidentInput,
  CloseTrackingIncidentResult,
  CreateTrackingEventInput,
  StartTripTrackingInput,
  TrackingCapturedVia,
  TrackingEvent,
  TrackingEventBatchItem,
  TrackingEventBatchItemStatus,
  TrackingEventCategory,
  TrackingEventType,
  TrackingTimeline,
  TrackingTimelineMapPosition,
  TrackingTimelineProgress,
} from "./trackingEvent";

export type {
  TripChangeEffect,
  TripChangeEffectKind,
  TripChangeMutationMeta,
  TripChangeOutcome,
  TripChangePolicy,
  TripChangePolicyInvoice,
  TripChangePolicyTypeKey,
  TripChangePolicyTypeView,
  TripChangePreview,
  TripChangeStampingState,
} from "./tripChangePolicy.types";
export { isTripChangeEngineOn } from "./tripChangePolicy.types";
export {
  TRIP_CHANGE_BLOCKED_CODE,
  tripChangeBlockedCopy,
  resolveTripChangeBlockedToastMessage,
  isTripChangeBlockedError,
} from "./tripChangeBlockedCopy";
export type { TripChangeBlockedToastInput } from "./tripChangeBlockedCopy";

// ============================================================================
// INPUTS (for create/update operations)
// ============================================================================

export type {
  // Cargo Movement Inputs
  CreateCargoMovementInput,
  CompleteCargoMovementInput,
  CreateCargoInput,
  UpdateCargoInput,
  UpdateCargoMovementStopInput,

  // Expense Inputs
  CreateExpenseInput,
  UpdateExpenseInput,
  CreateTripInternalStaffInput,
  TripInternalStaffRole,

  // Stop Inputs
  CreateStopInput,
  ReplanPendingStopInput,
  UpdateStopInput,

  // Trip Inputs
  CreateTripInput,
  UpdateTripInput,
  UpdateTripStatusInput,
  CancelTripInput,
  CloneTripInput,

  // Result Types
  CreateTripResult,
  CreateTripWarning,
  PaginatedResult,
} from "./inputs";

// ============================================================================
// QUERIES (filters, pagination, query keys)
// ============================================================================

export type {
  // Filter Types
  TripFilters,
  SortOptions,
  TripQueryParams,

  // Pagination
  PaginationInfo,
  PaginatedResponse,

  // Query Key Types
  TripQueryKey,
  CargoQueryKey,
  ExpenseQueryKey,
} from "./queries";

export {
  // Query Key Factories
  tripQueryKeys,
  cargoQueryKeys,
  expenseQueryKeys,
} from "./queries";

// ============================================================================
// REPOSITORIES (Ports - interfaces)
// ============================================================================

export type {
  ITripRepository,
  ICargoRepository,
  IExpenseRepository,
  ReturnExpenseInput,
} from "./repositories";

// ============================================================================
// STOP ADDRESS (Fase 4 — address_id / addresses)
// ============================================================================

export { isUnifiedAddressId } from "./stopAddress";

export {
  hasOperationalCashCollected,
  classifyOperationalCashCollection,
  resolveOperationalCashSummary,
  canRegisterOperationalCashAbono,
} from "./operationalCash";
export type { OperationalCashProjectionInput } from "./operationalCash";

export {
  V1_CARGO_PLACEHOLDER_CLIENT_SENTINEL,
  V1_CARGO_PLACEHOLDER_CLIENT_CODE,
  isV1CargoPlaceholderClientId,
} from "./v1CargoPlaceholderClient";

// ============================================================================
// TRIP STOP FISCAL (WS-G post-cierre)
// ============================================================================

export type {
  PatchTripStopFiscalPayload,
  PatchTripStopFiscalResult,
} from "./tripStopFiscal.types";

export type {
  PatchTripFiscalPayload,
  PatchTripFiscalResult,
} from "./tripFiscal.types";

export type {
  CreateTripCargoFiscalPayload,
  CreateTripCargoFiscalResult,
  PatchTripAmountFiscalDraftInfo,
  PatchTripAmountFiscalPayload,
  PatchTripAmountFiscalResult,
  PatchTripCargoFiscalPayload,
  PatchTripCargoFiscalResult,
} from "./tripCargoFiscal.types";

export type { TripLinkedInvoice } from "./tripLinkedInvoice.types";

export type {
  RefreshTripFleetSnapshotInput,
  RefreshTripFleetSnapshotResult,
  TripFleetCpInvoice,
  TripFleetDiffEntry,
  TripFleetDiffFieldKey,
  TripFleetDriverValues,
  TripFleetLastRefresh,
  TripFleetMasterDriver,
  TripFleetMasterValidationIssue,
  TripFleetMasterVehicle,
  TripFleetPerBlock,
  TripFleetRefreshBlockState,
  TripFleetRefreshReasonCode,
  TripFleetSnapshotBlock,
  TripFleetSnapshotBlockMeta,
  TripFleetSnapshotData,
  TripFleetSnapshotSource,
  TripFleetSnapshotView,
  TripFleetValue,
  TripFleetVehicleValues,
  TripFleetWarning,
  TripFleetWarningCode,
} from "./tripFleetSnapshot.types";

export type {
  GenerateTripOrderResult,
  TripOrderEligibility,
  TripOrderEmission,
  TripOrderReasonCode,
  TripOrderStatus,
  TripOrderThreshold,
  TripOrderThresholdMissing,
} from "./tripOrder.types";

// ============================================================================
// ROUTE VALIDATION
// ============================================================================

export {
  validateCreateStopHasResolvableLocation,
  validateCreateTripRoute,
  validateStopsIncludeOriginAndDestination,
  validateTripEndpointSummary,
  validateTripRouteForScheduling,
  validateTripStopHasResolvableLocation,
  type TripRouteValidationError,
} from "./tripRouteValidation";

// ============================================================================
// RULES
// ============================================================================
export {
  calculateDistance,
  calculateStopsProgress,
  countCompletedStops,
  calculateTotalCost,
  calculateTripDuration,
  canCancelTrip,
  canDeleteTrip,
  canEditTrip,
  canUpdateOnlyTripRouteType,
  canAppendTripCargo,
  canAppendTripStops,
  canReplanPendingTripStops,
  canReassignTripFleet,
  canMutateTripBaseRate,
  shouldFlagFiscalAttentionAfterTripMutation,
  canManageTripExpenses,
  canCreateTripExpense,
  canMutatePendingTripExpense,
  isTripExpensePostCloseWindowOpen,
  TRIP_EXPENSE_POST_CLOSE_WINDOW_DAYS,
  canModifyStops,
  canStartTrip,
  canTransitionTo,
  getAvailableTransitions,
  getOrderedStops,
  getStatusLabel,
  isActiveTrip,
  isTerminalStatus,
  isTripActive,
  validateDateRange,
  validateMileageRange,
  validateStatusTransition,
} from "./rules";
export { canAllowExpiredDocs } from "./allowExpiredDocs";
export { EXPENSE_NOT_MUTABLE_CODE, isExpenseNotMutableError } from "./expenseErrors";
