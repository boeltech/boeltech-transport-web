import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertCircle, Loader2, Navigation } from "lucide-react";

import { Badge } from "@shared/ui/badge";

import {
  TripChangeDialogPendingError,
  isTripChangeDialogPendingError,
  useClientCorridors,
  useReplaceTripStops,
  useReplanTripStops,
  useSetStopAppointment,
  useTripChange,
} from "@features/trips/application";
import {
  TripStatus,
  getStopAppointment,
  isAppointmentsWouldBeLostError,
  isSameAppointment,
  isStopOrderAgainstAppointments,
  isTripChangeBlockedError,
  isTripChangeEngineOn,
  readLostAppointments,
  shouldFlagFiscalAttentionAfterTripMutation,
  stopsReportAppointments,
  type ClientCorridor,
  type CreateStopInput,
  type StopAppointment,
  type Trip,
  type TripCargo,
  type TripChangeMutationMeta,
  type TripStatusType,
  type TripStop,
} from "@features/trips/domain";
import {
  TripChangeConfirmDialog,
  TripChangeControlBanner,
} from "../trip-change";
import { resolveTripChangeControl } from "../../pages/resolveTripChangeControl";
import { useToast } from "@shared/hooks";
import {
  getErrorMessage,
  isApiError,
  isAxiosError,
} from "@shared/api/interceptors/error-handler";
import type { AddressSearchListItem } from "@shared/ui/address-picker/types";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/alert-dialog";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { cn } from "@shared/lib/utils/cn";
import { Button } from "@shared/ui/button";
import { EmptyState } from "@shared/ui/feedback-states";
import { FormValidationSummary } from "@shared/ui/form";

import {
  addressSearchItemToDialogSlice,
  dialogToStopFormData,
  getEmptyStopDialogValues,
  type StopFormData,
} from "../../pages/create/components/stopDialogAddressMapper";
import { mapStopToReplaceStopInput } from "../trip-detail-patch/mapStopToCreateStopInput";
import {
  DESTINATION_ETA_MUST_BE_AFTER_DEPARTURE,
  isDestinationEtaAfterDeparture,
} from "../trip-detail-patch";
import { StopFormFieldValidationError } from "../../pages/create/components/stopFormFieldValidationError";
import type { StopFormSubmitMeta } from "../../pages/create/components/StopFormSheet";
import { formatRouteStopPlaceLabel } from "../../helpers/routeStopPlaceLabel";
import {
  appointmentFromFormValues,
  formatAppointment,
} from "../../helpers/stopAppointmentDisplay";
import { LostAppointmentsNotice } from "../trip-appointment/LostAppointmentsNotice";
import { useAppointmentDialogs } from "../trip-appointment/useAppointmentDialogs";
import { StopTimeNotice } from "../trip-tracking/StopTimeNotice";
import { CorridorPicker } from "../corridor/CorridorPicker";
import { filterCorridorsMatchingCityPair } from "./corridorMatchesCityPair";
import { resolveRouteSearchProximity } from "./resolveRouteSearchProximity";
import { TripDetailRouteStopCard } from "./TripDetailRouteStopCard";
import { TripRouteComposer, TripRouteSlotCapture } from "./TripRouteComposer";
import { TripRouteDistancesCard } from "./TripRouteDistancesCard";
import { TripRouteMapPanel } from "./TripRouteMapPanel";
import { TripRouteTimeline } from "./TripRouteTimeline";
import { TripRouteUnsavedBar } from "./TripRouteUnsavedBar";
import { TripStopSearchConfirmSheet } from "./TripStopSearchConfirmSheet";
import {
  buildReplanAfterRemoveWaypoint,
  buildReplanAfterReorderWaypoint,
  toReplanPendingStops,
} from "./buildReplanStopsPayload";
import { isTripStopImmutableMidTrip } from "./isStopImmutableMidTrip";
import { planSegmentDistances } from "./segmentDistances";
import { savedToastTone } from "./segmentDistanceMessages";
import { useRouteDistances, type AnsweredDistances } from "./useRouteDistances";
import {
  buildRouteDistanceSegments,
  buildRouteMasterRowsFromOrdered,
  countFillableMissingSegmentDistances,
  countStopsMissingDomicilio,
  countStopsMissingSegmentDistance,
  getRouteStopCategory,
  groupStopsForRouteDetail,
  isDraftWaypointSlotId,
  isStopDomicilioComplete,
  resolveRouteMasterRowId,
  ROUTE_SLOT_DESTINATION_ID,
  ROUTE_SLOT_ORIGIN_ID,
  stopHasLinkedCargoMovements,
  sumRouteSegmentDistanceKm,
  type RouteStopCategory,
} from "./tripRouteDetailHelpers";
import {
  areComposerEndpointDraftsPutReady,
  buildReplaceStopsPayload,
  canPersistComposerStops,
  composerStopTypes,
  type ComposerEndpointDraft,
  type ComposerEndpointPick,
  type ComposerWaypointOperations,
  finalizeReplaceStopsPayload,
  isComposerPickPutReady,
  isDuplicateComposerEndpointAddress,
  isStopAppointmentEdited,
  mapTripStopToStopFormData,
  mergeComposerEndpointDraft,
  pickerItemLabel,
  removeWaypointFromReplaceStopsPayload,
  replaceStopsFromCorridor,
  stopFormDataToComposerEndpointPick,
  type StopFormAppointment,
  upsertComposerStop,
} from "./buildReplaceStopsPayload";
import { resolveReturnStopLabelMap } from "../trip-tracking/planReturnHelpers";
import { tripDetailCopy, wizardCopy } from "../../copy";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import { appointmentCopy } from "../../copy/tripDetail/appointmentCopy";
import { trackingCopy } from "../../copy/tripDetail/trackingCopy";

const copy = tripDetailCopy.route;
const stopFormFlat = wizardCopy.route.stopForm.flat;

function isTransportSaveError(error: unknown): boolean {
  if (isApiError(error)) {
    return error.isServerError() || error.isNetworkError || error.isTimeout;
  }
  if (isAxiosError(error)) {
    const status = error.response?.status;
    return status == null || status >= 500;
  }
  return false;
}

/** Error de la API sobre la cita, puesto en su campo si dice cuál es. */
function appointmentFieldError(error: unknown): unknown {
  if (!isApiError(error) || error.code !== "TRIP_APPOINTMENT_INVALID") {
    return error;
  }
  const field =
    error.details?.field === "appointment_to" ? "appointmentTo" : "appointmentFrom";
  return new StopFormFieldValidationError({ [field]: getErrorMessage(error) });
}

type RemoveWaypointDialog =
  | { kind: "confirm"; stopId: string }
  | { kind: "blocked"; stopId: string };

type CompleteTarget =
  | {
      kind: "edit";
      stopId: string;
      /** Cita al abrir la hoja: si el detalle se actualiza, no es un cambio de la persona. */
      loadedAppointment: StopFormAppointment;
    }
  | {
      kind: "create";
      category: RouteStopCategory;
      locationName?: string;
      cityName?: string;
      /** Prefill desde Location create-new / pick incompleto. */
      prefill?: StopFormData;
      /** F9b — Completar / pick → confirm; captura vacía puede abrir en search. */
      initialStep?: "search" | "confirm";
    };

/**
 * Prefill desde pick — F9h: no sembrar `cityName` desde `trip.*City` comercial.
 * Preferir localidad SAT / municipio del slice; nunca locationName como city.
 */
function composerPickToStopFormData(
  category: RouteStopCategory,
  pick: ComposerEndpointPick,
): StopFormData {
  const slice = addressSearchItemToDialogSlice(pick);
  const satCity =
    slice.localityName?.trim() ||
    slice.cityName?.trim() ||
    "";
  return {
    ...dialogToStopFormData({
      ...getEmptyStopDialogValues(),
      ...slice,
      stopCategory: category,
      stopType: composerStopTypes(category),
      cityName: satCity,
      locationName:
        pick.locationName?.trim() || slice.locationName || "",
      appointmentFrom: pick.appointmentFrom,
      appointmentTo: pick.appointmentTo,
    }),
    stopCategory: category,
    stopType: composerStopTypes(category),
  };
}

/** Hint AmbosCiudad solo si el extremo aún no tiene parada (D-F9h hint). */
function endpointCityHintForEmptySlot(
  hasPersistedStop: boolean,
  tripCityHint: string,
): string {
  if (hasPersistedStop) return "";
  return tripCityHint.trim();
}

export interface TripDetailRouteTabProps {
  trip: Trip;
  tripStatus: TripStatusType;
  orderedStops: TripStop[];
  progress: number;
  canEditStructural: boolean;
  /** ADR-0093 E1 — replan pending mid-trip (`PUT …/stops:replan`). */
  canReplanPendingStops?: boolean;
  /**
   * @deprecated E1 — no usar como gate de Tab Ruta mid-trip.
   */
  canAppendStops?: boolean;
  cargos?: TripCargo[];
  /**
   * @deprecated F4b — el Sheet de retorno vive en Seguimiento; ya no hay banner.
   * Se conserva en props para no romper callers; se ignora.
   */
  returnReplanRequired?: boolean;
  legacyRoute?: {
    originCity?: string | null;
    originState?: string | null;
    destinationCity?: string | null;
    destinationState?: string | null;
  };
  /** D44 — avisa al shell cuando hay edición/panel local abierto. */
  onEditingChange?: (editing: boolean) => void;
  /** Conductor: no se le habla de facturar. */
  isDriverPortal?: boolean;
  isClientPortal?: boolean;
}

function getDisplayOrder(stop: TripStop, ordered: readonly TripStop[]): number {
  const index = ordered.findIndex((item) => item.id === stop.id);
  return index >= 0 ? index + 1 : stop.sequenceOrder;
}

function stopDisplayLabel(stop: TripStop): string {
  return formatRouteStopPlaceLabel(stop, "") || "";
}

function panelRoleLabel(category: RouteStopCategory): string {
  if (category === "origin") return copy.panel.roleOrigin;
  if (category === "destination") return copy.panel.roleDestination;
  return copy.panel.roleWaypoint;
}

/** Ctx artboard: índice/total de la parada que abre el Sheet de alta/confirmación. */
function resolvePanelStopPosition(args: {
  completeTarget: CompleteTarget;
  ordered: readonly TripStop[];
  editingStop: TripStop | undefined;
  hasOrigin: boolean;
  hasDestination: boolean;
  waypointCount: number;
}): { index: number; total: number; role: string } {
  const {
    completeTarget,
    ordered,
    editingStop,
    hasOrigin,
    hasDestination,
    waypointCount,
  } = args;

  if (completeTarget.kind === "edit") {
    if (editingStop) {
      const category = getRouteStopCategory(editingStop);
      return {
        index: getDisplayOrder(editingStop, ordered),
        total: Math.max(ordered.length, 1),
        role: panelRoleLabel(category),
      };
    }
    return {
      index: 1,
      total: Math.max(ordered.length, 1),
      role: copy.panel.roleDestination,
    };
  }

  const category = completeTarget.category;
  const role = panelRoleLabel(category);
  const countsOrigin = hasOrigin || category === "origin";
  const countsDestination = hasDestination || category === "destination";
  let total =
    (countsOrigin ? 1 : 0) + waypointCount + (countsDestination ? 1 : 0);
  if (category !== "waypoint" && waypointCount === 0) {
    total = Math.max(total, 2);
  }
  total = Math.max(total, 1);

  let index = 1;
  if (category === "origin") {
    index = 1;
  } else if (category === "waypoint") {
    index = (hasOrigin ? 1 : 0) + Math.max(waypointCount, 1);
  } else {
    index = (hasOrigin ? 1 : 0) + waypointCount + 1;
  }
  return { index: Math.min(index, total), total, role };
}

export function TripDetailRouteTab({
  trip,
  tripStatus,
  orderedStops,
  canEditStructural,
  canReplanPendingStops = false,
  cargos,
  returnReplanRequired: _returnReplanRequired = false,
  legacyRoute,
  onEditingChange,
  isDriverPortal = false,
  isClientPortal = false,
}: TripDetailRouteTabProps) {
  void _returnReplanRequired;
  const { toast } = useToast();
  const replaceStops = useReplaceTripStops(trip.id);
  const replanStops = useReplanTripStops(trip.id);
  const setAppointment = useSetStopAppointment(trip.id);
  const appointmentDialogs = useAppointmentDialogs();
  const changeFlow = useTripChange(trip);
  const engineOn = isTripChangeEngineOn(trip.changePolicy);
  /** Valor al abrir el tab — no la última recarga (M-1 / C2). */
  const expectedUpdatedAtRef = useRef(trip.updatedAt.toISOString());
  useEffect(() => {
    // Solo refresca la versión si no hay mutación ni diálogo abiertos.
    if (changeFlow.dialog.open || replaceStops.isPending || replanStops.isPending) {
      return;
    }
    expectedUpdatedAtRef.current = trip.updatedAt.toISOString();
  }, [
    trip.updatedAt,
    changeFlow.dialog.open,
    replaceStops.isPending,
    replanStops.isPending,
  ]);
  const routeReplanControl = resolveTripChangeControl(
    engineOn ? trip.changePolicy : null,
    "route_replan",
  );
  const routeReplanBlockedVisible =
    engineOn &&
    routeReplanControl.visible &&
    routeReplanControl.outcome === "blocked";
  /**
   * En Ruta el pending-only no puede caer cuando el replan queda blocked
   * (timbrando): `canReplanPendingStops` pasa a false y, si se suelta el
   * modo, las paradas ya operadas muestran «Editar parada».
   */
  const showMidTripReplan =
    !canEditStructural &&
    (canReplanPendingStops ||
      (tripStatus === TripStatus.IN_PROGRESS && routeReplanBlockedVisible));
  const canMutateRoute = canEditStructural || showMidTripReplan;
  /** D-5: blocked visible (p.ej. INVOICE_STAMPING) — chrome sí, mutación no. */
  const applicableRouteControl = resolveTripChangeControl(
    engineOn ? trip.changePolicy : null,
    showMidTripReplan ? "route_replan" : "route_replace",
  );
  const routeBlockedVisible =
    engineOn &&
    applicableRouteControl.visible &&
    applicableRouteControl.outcome === "blocked";
  const completedRouteBlockedReason =
    routeBlockedVisible &&
    applicableRouteControl.blockedMessage ===
      tripChangeCopy.blocked.completedRoute
      ? applicableRouteControl.blockedMessage
      : null;
  const showRouteActions = canMutateRoute || routeBlockedVisible;
  const corridorsQuery = useClientCorridors(
    canEditStructural && orderedStops.length === 0
      ? (trip.clientId ?? undefined)
      : undefined,
  );
  const [completeTarget, setCompleteTarget] = useState<CompleteTarget | null>(null);
  const completeTargetRef = useRef<CompleteTarget | null>(null);
  completeTargetRef.current = completeTarget;
  const [sheetSubmitError, setSheetSubmitError] = useState<string | null>(null);
  /** Gesto de cierre del usuario en el turno actual (Cancelar / X / Escape). Radix al recargar no lo marca. */
  const stopSheetUserDismissGestureRef = useRef(false);
  const [endpointDraft, setEndpointDraft] = useState<ComposerEndpointDraft>({});
  const [waypointDraftIds, setWaypointDraftIds] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [captureError, setCaptureError] = useState<string | null>(null);
  const [removeDialog, setRemoveDialog] = useState<RemoveWaypointDialog | null>(
    null,
  );
  const [fiscalConfirmOpen, setFiscalConfirmOpen] = useState(false);
  /** Síncrono: React aún no pinta `fiscalConfirmOpen` en el mismo tick que abre el diálogo. */
  const fiscalConfirmOpenRef = useRef(false);
  const [changingDestination, setChangingDestination] = useState(false);
  const pendingPersistRef = useRef<{
    execute: () => Promise<boolean>;
    syncKey: string;
  } | null>(null);
  const lastRouteMutationErrorRef = useRef<unknown>(null);

  const surfaceRouteSaveError = (error: unknown) => {
    if (isTripChangeBlockedError(error)) return;
    // La persona canceló: no es un fallo.
    if (isTripChangeDialogPendingError(error)) return;
    // D8 / m28: con el sheet abierto el Alert vive en el cuerpo; sin toast.
    // Sheet cerrado (p. ej. diálogo fiscal ya confirmado y hoja cerrada): toast m28.
    if (completeTargetRef.current != null) {
      setSheetSubmitError(
        isTransportSaveError(error)
          ? stopFormFlat.saveFailedBody
          : getErrorMessage(error),
      );
      return;
    }
    toast({
      title: copy.toast.stopSaveError,
      description: getErrorMessage(error),
      variant: "error",
    });
  };

  const routeDistances = useRouteDistances();
  /** Qué acción espera al mapa, para decirlo en su botón. */
  const [distancesFor, setDistancesFor] = useState<"fill" | "remove" | null>(
    null,
  );
  const isCalculatingDistances = routeDistances.isCalculating;
  // F0: espejo Destino→scheduledArrival lo hace la API en replace/replan/append.
  const isRouteMutationPending =
    replaceStops.isPending ||
    replanStops.isPending ||
    setAppointment.isPending ||
    isCalculatingDistances;
  const routeActionsDisabled = isRouteMutationPending || routeBlockedVisible;

  const needsFiscalConfirm = shouldFlagFiscalAttentionAfterTripMutation({
    invoiceStatus: trip.invoicing?.invoiceStatus ?? null,
    mutationKind: "stop_replan",
  });

  const stopsSyncKey = useMemo(
    () => orderedStops.map((stop) => stop.id).join("|"),
    [orderedStops],
  );
  const latestStopsSyncKeyRef = useRef(stopsSyncKey);
  latestStopsSyncKeyRef.current = stopsSyncKey;
  const prevStopsSyncKeyRef = useRef(stopsSyncKey);
  useEffect(() => {
    if (prevStopsSyncKeyRef.current === stopsSyncKey) return;
    prevStopsSyncKeyRef.current = stopsSyncKey;
    setEndpointDraft({});
    setWaypointDraftIds([]);
    setChangingDestination(false);
  }, [stopsSyncKey]);

  const { origin, destination, waypoints, ordered } =
    groupStopsForRouteDetail(orderedStops);

  const savedRoute = ordered.map((stop) => mapStopToReplaceStopInput(stop));

  /** Km de la ruta nueva; `null` si se canceló o la ruta cambió mientras tanto. */
  const withDistances = async (
    next: CreateStopInput[],
    options?: { fillMissing?: boolean; answered?: AnsweredDistances },
  ) => {
    const syncKey = stopsSyncKey;
    const resolved = await routeDistances.resolveDistances({
      previous: savedRoute,
      next,
      ...options,
    });
    if (resolved && latestStopsSyncKeyRef.current !== syncKey) {
      toast({
        title: copy.alert.routeChangedExternally,
        variant: "warning",
      });
      return null;
    }
    return resolved;
  };

  const originCityHint =
    trip.originCity?.trim() || legacyRoute?.originCity?.trim() || "";
  const destinationCityHint =
    trip.destinationCity?.trim() || legacyRoute?.destinationCity?.trim() || "";

  const composerOriginLabel = origin
    ? stopDisplayLabel(origin)
    : endpointDraft.origin
      ? pickerItemLabel(endpointDraft.origin)
      : null;
  const composerDestinationLabel = destination
    ? stopDisplayLabel(destination)
    : endpointDraft.destination
      ? pickerItemLabel(endpointDraft.destination)
      : null;

  const returnLabelMap = resolveReturnStopLabelMap(cargos ?? [], ordered);
  const returnRoleLabel = trackingCopy.planReturnSheet.stopReturnLabel;

  const masterRows = buildRouteMasterRowsFromOrdered({
    ordered,
    originDraftLabel: composerOriginLabel,
    destinationDraftLabel: composerDestinationLabel,
    originCityHint: originCityHint || null,
    destinationCityHint: destinationCityHint || null,
    waypointDraftIds,
  }).map((row) => ({
    ...row,
    locked:
      showMidTripReplan &&
      row.stop != null &&
      isTripStopImmutableMidTrip(row.stop),
    roleLabelOverride:
      row.stop != null && returnLabelMap.has(row.stop.id)
        ? returnRoleLabel
        : null,
  }));
  const masterRowIds = masterRows.map((row) => row.id).join("|");
  /** D-R1/D-R3 — Operate solo con ambos extremos; composer si falta origen o destino. */
  const hasBothPersistedEndpoints = Boolean(origin && destination);
  const hasAnyPersistedStop = orderedStops.length > 0;
  const resolvedViewId = useMemo(() => {
    // Legacy N=1 / tras capturar un extremo: preferir el slot vacío accionable.
    const preferred =
      selectedId ??
      (origin && !destination
        ? ROUTE_SLOT_DESTINATION_ID
        : !origin && destination
          ? ROUTE_SLOT_ORIGIN_ID
          : null);
    return resolveRouteMasterRowId(masterRows, preferred);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- masterRowIds cubre la identidad de las filas
  }, [masterRowIds, selectedId, origin?.id, destination?.id]);
  const selectedRow =
    masterRows.find((row) => row.id === resolvedViewId) ?? null;
  const selectedLocked = Boolean(selectedRow?.locked);

  // F9f — solo en edit: no usar selectedRow.stop (destino vigente) al create/replace.
  const editingStop =
    completeTarget?.kind === "edit"
      ? orderedStops.find((stop) => stop.id === completeTarget.stopId)
      : undefined;
  /** Quien no recibe la cita de la API no la ve ni la captura. */
  const showAppointment =
    !isDriverPortal &&
    (orderedStops.length === 0 || stopsReportAppointments(orderedStops));
  const removingStop =
    removeDialog?.kind === "confirm"
      ? orderedStops.find((stop) => stop.id === removeDialog.stopId)
      : undefined;
  const removingAppointment = getStopAppointment(removingStop);
  const previousStop = (() => {
    if (completeTarget?.kind === "create") {
      if (completeTarget.category === "destination") {
        // Origen / última parada antes del destino (no el destino vigente).
        const beforeDest = orderedStops.filter(
          (stop) => getRouteStopCategory(stop) !== "destination",
        );
        return beforeDest.length > 0
          ? beforeDest[beforeDest.length - 1]
          : undefined;
      }
      if (completeTarget.category === "origin") {
        return undefined;
      }
      return orderedStops.length > 0
        ? orderedStops[orderedStops.length - 1]
        : undefined;
    }
    if (editingStop) {
      const idx = orderedStops.findIndex((stop) => stop.id === editingStop.id);
      return idx > 0 ? orderedStops[idx - 1] : undefined;
    }
    return orderedStops.length > 0
      ? orderedStops[orderedStops.length - 1]
      : undefined;
  })();

  const mutableWaypoints = orderedStops.filter(
    (stop) =>
      getRouteStopCategory(stop) === "waypoint" &&
      !isTripStopImmutableMidTrip(stop),
  );

  const hasEndpointDraft = Boolean(
    endpointDraft.origin || endpointDraft.destination,
  );
  const hasWaypointDraft = waypointDraftIds.length > 0;
  const hasLocalDraft = hasEndpointDraft || hasWaypointDraft;
  const isEditingLocally = hasLocalDraft || completeTarget != null;

  useEffect(() => {
    onEditingChange?.(isEditingLocally);
    return () => onEditingChange?.(false);
  }, [isEditingLocally, onEditingChange]);

  useEffect(() => {
    if (completeTarget == null) {
      stopSheetUserDismissGestureRef.current = false;
      return;
    }
    let clearGestureTimer: number | undefined;
    const markUserDismissGesture = () => {
      stopSheetUserDismissGestureRef.current = true;
      window.clearTimeout(clearGestureTimer);
      // El clic de Cancelar llega en el mismo turno; un pointerdown de teclear no.
      clearGestureTimer = window.setTimeout(() => {
        stopSheetUserDismissGestureRef.current = false;
      }, 0);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") markUserDismissGesture();
    };
    document.addEventListener("pointerdown", markUserDismissGesture, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.clearTimeout(clearGestureTimer);
      document.removeEventListener("pointerdown", markUserDismissGesture, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [completeTarget]);

  const hasOriginEnd = Boolean(origin || endpointDraft.origin);
  const hasDestinationEnd = Boolean(destination || endpointDraft.destination);
  const canAddWaypoint = hasOriginEnd && hasDestinationEnd;

  const unsavedSummary = (() => {
    if (hasEndpointDraft && hasWaypointDraft) {
      return copy.unsaved.draftMixed(waypointDraftIds.length);
    }
    if (hasWaypointDraft) return copy.unsaved.draftWaypoint;
    if (hasEndpointDraft) return copy.unsaved.draftEndpoints;
    return "";
  })();

  const canSaveLocalDraft =
    hasEndpointDraft &&
    canPersistComposerStops(
      mergeComposerEndpointDraft({
        existingStops: orderedStops,
        draft: endpointDraft,
      }),
    ) &&
    areComposerEndpointDraftsPutReady(endpointDraft, orderedStops);

  const handleDiscardLocalDraft = () => {
    setEndpointDraft({});
    setWaypointDraftIds([]);
    setCompleteTarget(null);
    setCaptureError(null);
    setSelectedId(null);
    setChangingDestination(false);
  };

  /**
   * Si la API avisa que se perdería una cita, se pregunta antes de repetir. No se
   * pregunta otra vez por la que la persona acaba de aceptar (`accepted`), salvo
   * que ya sea otra.
   */
  const saveAskingForLostAppointments = async (
    save: (meta?: TripChangeMutationMeta) => Promise<unknown>,
    meta?: TripChangeMutationMeta,
    accepted?: StopAppointment | null,
  ) => {
    try {
      await save(meta);
    } catch (error) {
      if (!isAppointmentsWouldBeLostError(error)) throw error;
      const lost = readLostAppointments(error);
      if (lost.length === 0) throw error;
      const alreadyAccepted =
        accepted != null &&
        lost.length === 1 &&
        isSameAppointment(lost[0]!.appointment, accepted);
      if (!alreadyAccepted && !(await appointmentDialogs.askLost(lost))) {
        throw new TripChangeDialogPendingError();
      }
      await save({ ...meta, confirmLostAppointments: true });
    }
  };

  const runReplace = async (
    stops: CreateStopInput[],
    meta?: TripChangeMutationMeta,
    saved: { title: string; description?: string } = {
      title: copy.toast.stopsSaved,
    },
    acceptedLoss?: StopAppointment | null,
  ) => {
    if (replaceStops.isPending) return false;
    lastRouteMutationErrorRef.current = null;
    try {
      await saveAskingForLostAppointments(
        (saveMeta) =>
          replaceStops.mutateAsync(
            saveMeta ? { stops, meta: saveMeta } : stops,
          ),
        meta,
        acceptedLoss,
      );
      toast({ ...saved, ...savedToastTone(saved.description) });
      setEndpointDraft({});
      setCaptureError(null);
      return true;
    } catch (error) {
      lastRouteMutationErrorRef.current = error;
      surfaceRouteSaveError(error);
      return false;
    }
  };

  const runReplan = async (
    stops: CreateStopInput[],
    meta?: TripChangeMutationMeta,
    saved: { title: string; description?: string } = {
      title: copy.toast.stopsSaved,
    },
    acceptedLoss?: StopAppointment | null,
    editingStopId?: string | null,
  ) => {
    if (replanStops.isPending) return false;
    lastRouteMutationErrorRef.current = null;
    try {
      const pendingStops = toReplanPendingStops({
        next: stops,
        existing: orderedStops,
        editingStopId,
      });
      await saveAskingForLostAppointments(
        (saveMeta) =>
          replanStops.mutateAsync(
            saveMeta ? { pendingStops, meta: saveMeta } : pendingStops,
          ),
        meta,
        acceptedLoss,
      );
      toast({ ...saved, ...savedToastTone(saved.description) });
      setEndpointDraft({});
      setCaptureError(null);
      return true;
    } catch (error) {
      lastRouteMutationErrorRef.current = error;
      surfaceRouteSaveError(error);
      return false;
    }
  };

  const throwLastRouteMutationError = () => {
    const err = lastRouteMutationErrorRef.current;
    lastRouteMutationErrorRef.current = null;
    if (err != null) throw err;
    throw new Error(copy.toast.stopSaveError);
  };

  const openFiscalConfirm = () => {
    fiscalConfirmOpenRef.current = true;
    setFiscalConfirmOpen(true);
  };

  const closeFiscalConfirm = () => {
    fiscalConfirmOpenRef.current = false;
    setFiscalConfirmOpen(false);
  };

  const persistRouteChange = async (
    execute: (meta?: TripChangeMutationMeta) => Promise<boolean>,
    options?: {
      changeType?: "route_replace" | "route_replan";
      diffs?: Array<{ label: string; before: string; after: string }>;
      initialReason?: string;
    },
  ): Promise<boolean> => {
    if (engineOn) {
      const changeType =
        options?.changeType ??
        (showMidTripReplan ? "route_replan" : "route_replace");
      const opened = await changeFlow.run({
        kind: "route",
        changeType,
        expectedUpdatedAt: expectedUpdatedAtRef.current,
        initialReason: options?.initialReason,
        diffs: options?.diffs ?? [
          {
            label: "Ruta",
            before: `${orderedStops.length} paradas`,
            after: "Ruta actualizada",
          },
        ],
        execute: async (meta) => {
          const ok = await execute(meta);
          if (!ok) throwLastRouteMutationError();
        },
      });
      return opened;
    }
    if (showMidTripReplan && needsFiscalConfirm) {
      pendingPersistRef.current = {
        execute: () => execute(),
        syncKey: stopsSyncKey,
      };
      openFiscalConfirm();
      return false;
    }
    return execute();
  };

  const persistStops = async (
    stops: CreateStopInput[],
    options?: { fillMissing?: boolean; replan?: boolean },
  ) => {
    const { fillMissing, replan = showMidTripReplan } = options ?? {};
    const resolved = await withDistances(stops, { fillMissing });
    if (!resolved) return false;
    const saved = {
      title: copy.toast.stopsSaved,
      description: resolved.note,
    };
    const run = replan ? runReplan : runReplace;
    return persistRouteChange((meta) => run(resolved.stops, meta, saved), {
      changeType: replan ? "route_replan" : "route_replace",
    });
  };

  const handleSaveLocalDraft = () => {
    if (!canSaveLocalDraft) return;
    const stops = mergeComposerEndpointDraft({
      existingStops: orderedStops,
      draft: endpointDraft,
    });
    void persistStops(stops).then((ok) => {
      if (ok) {
        setEndpointDraft({});
        setWaypointDraftIds([]);
      }
    });
  };

  const handleCalculateDistances = () => {
    setDistancesFor("fill");
    void persistStops(finalizeReplaceStopsPayload(savedRoute), {
      fillMissing: true,
    }).finally(() => setDistancesFor(null));
  };

  const handleSelectRow = (id: string) => {
    setSelectedId(id);
    setCompleteTarget(null);
    setCaptureError(null);
    setChangingDestination(false);
  };

  const clearDestinationDraft = () => {
    setEndpointDraft((prev) => {
      if (!prev.destination) return prev;
      const { destination: _removed, ...rest } = prev;
      return rest;
    });
  };

  const handleChangeDestination = (stop: TripStop) => {
    setSelectedId(stop.id);
    setChangingDestination(true);
    setCompleteTarget(null);
    setCaptureError(null);
    // F9f — al reentrar, no arrastrar pick provisional sticky.
    clearDestinationDraft();
  };

  const handlePick = (
    category: RouteStopCategory,
    item: AddressSearchListItem,
    waypointOperations?: ComposerWaypointOperations,
  ) => {
    if (category === "origin" || category === "destination") {
      if (
        isDuplicateComposerEndpointAddress({
          category,
          catalogAddressId: item.id,
          existingStops: orderedStops,
          draft: endpointDraft,
        })
      ) {
        setCaptureError(copy.composer.duplicateEndpointAddress);
        return;
      }
    }

    if (category === "waypoint") {
      const withEndpoints = mergeComposerEndpointDraft({
        existingStops: orderedStops,
        draft: endpointDraft,
      });
      if (!canPersistComposerStops(withEndpoints) && orderedStops.length < 2) {
        setCaptureError(copy.composer.needBothEnds);
        return;
      }
      if (!waypointOperations?.pickup && !waypointOperations?.delivery) {
        setCaptureError(copy.composer.waypointOperationRequired);
        return;
      }
      const draftId = selectedRow?.id;
      void persistStops(
        upsertComposerStop({
          existingStops: orderedStops,
          category,
          item,
          waypointOperations,
        }),
      ).then((ok) => {
        if (ok && draftId && isDraftWaypointSlotId(draftId)) {
          setWaypointDraftIds((ids) => ids.filter((id) => id !== draftId));
        }
      });
      return;
    }

    const pick = item as ComposerEndpointPick;
    const nextDraft: ComposerEndpointDraft = {
      ...endpointDraft,
      [category]: pick,
    };
    // H1: always keep draft before any PUT attempt (survives remount / failed mutate).
    setEndpointDraft(nextDraft);
    setCaptureError(null);
    if (category === "destination") {
      setChangingDestination(false);
    }

    const openCompleteFromPick = (targetCategory: "origin" | "destination") => {
      const targetPick =
        targetCategory === "origin" ? nextDraft.origin : nextDraft.destination;
      if (!targetPick) return;
      const hasPersisted =
        targetCategory === "origin" ? Boolean(origin) : Boolean(destination);
      const emptySlotHint = endpointCityHintForEmptySlot(
        hasPersisted,
        targetCategory === "origin" ? originCityHint : destinationCityHint,
      );
      setCompleteTarget({
        kind: "create",
        category: targetCategory,
        locationName: targetPick.locationName?.trim() || undefined,
        // Solo hint UI de slot vacío; no contaminar city del stop.
        cityName: emptySlotHint || undefined,
        prefill: composerPickToStopFormData(targetCategory, targetPick),
        initialStep: "confirm",
      });
    };

    // F9b D58/D68 — en alta, todo pick de extremo abre el panel Confirmar
    // (sin LocationSheet ADR-0092 ni PUT directo desde Buscar).
    if (canEditStructural) {
      openCompleteFromPick(category);
      return;
    }

    const pickReady = isComposerPickPutReady(pick);
    const stops = mergeComposerEndpointDraft({
      existingStops: orderedStops,
      draft: nextDraft,
    });

    if (!canPersistComposerStops(stops)) {
      toast({
        title: pickReady
          ? category === "origin"
            ? copy.composer.pendingOriginSaved
            : copy.composer.pendingDestinationSaved
          : category === "origin"
            ? copy.composer.pendingOriginIncomplete
            : copy.composer.pendingDestinationIncomplete,
        variant: "default",
      });
      if (!pickReady) {
        openCompleteFromPick(category);
      } else if (category === "origin") {
        // D-R3 — destino accionable con LocationField; no publicar timeline.
        setSelectedId(ROUTE_SLOT_DESTINATION_ID);
      } else if (category === "destination") {
        setSelectedId(ROUTE_SLOT_ORIGIN_ID);
      }
      return;
    }

    if (!areComposerEndpointDraftsPutReady(nextDraft, orderedStops)) {
      toast({
        title: copy.composer.needCompleteAddressToSave,
        variant: "default",
      });
      const incompleteCategory: "origin" | "destination" = !pickReady
        ? category
        : nextDraft.origin && !isComposerPickPutReady(nextDraft.origin)
          ? "origin"
          : "destination";
      openCompleteFromPick(incompleteCategory);
      return;
    }

    void persistStops(stops);
  };

  const handleCorridorSelect = (corridor: ClientCorridor) => {
    setCaptureError(null);
    void persistStops(replaceStopsFromCorridor(corridor));
  };

  const handleAddWaypoint = () => {
    if (!origin || !destination) {
      setCaptureError(copy.composer.needBothEnds);
      return;
    }
    // F2: Buscar→Confirmar en el sheet. Cancelar no deja fila «Sin domicilio».
    setCaptureError(null);
    setSheetSubmitError(null);
    setCompleteTarget({
      kind: "create",
      category: "waypoint",
      initialStep: "search",
      prefill: {
        stopCategory: "waypoint",
        stopType: composerStopTypes("waypoint", {
          pickup: true,
          delivery: false,
        }),
        locationName: "",
      },
    });
  };

  const handleRemoveDraftWaypoint = (draftId: string) => {
    setWaypointDraftIds((ids) => ids.filter((id) => id !== draftId));
    setSelectedId((prev) => (prev === draftId ? null : prev));
    setCaptureError(null);
  };

  const handleRequestRemoveWaypoint = (stop: TripStop) => {
    if (stopHasLinkedCargoMovements(stop, ordered, cargos)) {
      setRemoveDialog({ kind: "blocked", stopId: stop.id });
      return;
    }
    setRemoveDialog({ kind: "confirm", stopId: stop.id });
  };

  const handleConfirmRemoveWaypoint = async () => {
    if (!removeDialog || removeDialog.kind !== "confirm") return;
    if (isRouteMutationPending) return;
    const stopId = removeDialog.stopId;
    // El diálogo ya dijo qué cita se pierde.
    const acceptedLoss = removingAppointment;
    // El diálogo espera al mapa; cancelarlo descarta la consulta.
    setDistancesFor("remove");
    const resolved = await withDistances(
      showMidTripReplan
        ? buildReplanAfterRemoveWaypoint(orderedStops, stopId)
        : removeWaypointFromReplaceStopsPayload(orderedStops, stopId),
    );
    setDistancesFor(null);
    setRemoveDialog(null);
    if (!resolved) return;

    const execute = async (meta?: TripChangeMutationMeta) => {
      const run = showMidTripReplan ? runReplan : runReplace;
      const ok = await run(
        resolved.stops,
        meta,
        { title: copy.toast.waypointRemoved, description: resolved.note },
        acceptedLoss,
      );
      if (ok) {
        setSelectedId((prev) => (prev === stopId ? null : prev));
        setCompleteTarget(null);
      }
      return ok;
    };

    try {
      await persistRouteChange(execute, {
        changeType: showMidTripReplan ? "route_replan" : "route_replace",
      });
    } catch {
      // `execute` ya mostró el error, o la persona canceló.
    }
  };

  const handleReorderWaypoint = (
    stop: TripStop,
    direction: "up" | "down",
  ) => {
    if (!canReplanPendingStops || isRouteMutationPending) return;
    const next = buildReplanAfterReorderWaypoint(
      orderedStops,
      stop.id,
      direction,
    );
    if (next) void persistStops(next, { replan: true });
  };

  const openStopForm = (stop: TripStop) => {
    if (showMidTripReplan && isTripStopImmutableMidTrip(stop)) return;
    setSelectedId((prev) => prev ?? stop.id);
    setSheetSubmitError(null);
    const { appointmentFrom, appointmentTo } = mapTripStopToStopFormData(stop);
    setCompleteTarget({
      kind: "edit",
      stopId: stop.id,
      loadedAppointment: { appointmentFrom, appointmentTo },
    });
  };

  const openCompleteLabel = (category: RouteStopCategory, locationName: string) => {
    const hasPersisted =
      category === "origin"
        ? Boolean(origin)
        : category === "destination"
          ? Boolean(destination)
          : false;
    const emptySlotHint =
      category === "origin" || category === "destination"
        ? endpointCityHintForEmptySlot(
            hasPersisted,
            category === "origin" ? originCityHint : destinationCityHint,
          )
        : "";
    setCompleteTarget({
      kind: "create",
      category,
      locationName,
      cityName: emptySlotHint || undefined,
      initialStep: "confirm",
    });
  };

  /** F8c — AmbosCiudad / RutaPrecargada: Elegir lugar → Sheet F9c Buscar. */
  const openChoosePlace = (rowId: string) => {
    const row = masterRows.find((item) => item.id === rowId);
    if (!row || row.stop) return;
    if (row.category !== "origin" && row.category !== "destination") return;
    const cityHint = endpointCityHintForEmptySlot(
      false,
      row.category === "origin" ? originCityHint : destinationCityHint,
    );
    setSelectedId(rowId);
    setChangingDestination(false);
    setCaptureError(null);
    setCompleteTarget({
      kind: "create",
      category: row.category,
      cityName: cityHint || undefined,
      initialStep: "search",
    });
  };

  /** `null` si se canceló; `undefined` si el viaje aún no pide motivo. */
  const askAppointmentReason = async (
    stop: TripStop,
    data: StopFormData,
  ): Promise<string | null | undefined> => {
    if (tripStatus === TripStatus.DRAFT) return undefined;
    const before = getStopAppointment(stop);
    const after = appointmentFromFormValues(data);
    return appointmentDialogs.askReason({
      place: stopDisplayLabel(stop),
      before: before ? formatAppointment(before) : stopFormFlat.summaryEmpty,
      after: after ? formatAppointment(after) : stopFormFlat.summaryEmpty,
    });
  };

  const saveOnlyAppointment = async (stop: TripStop, data: StopFormData) => {
    const reason = await askAppointmentReason(stop, data);
    if (reason === null) throw new TripChangeDialogPendingError();
    const next = appointmentFromFormValues(data);
    try {
      await setAppointment.mutateAsync({
        stopId: stop.id,
        appointmentFrom: next?.from.toISOString() ?? null,
        appointmentTo: next?.to?.toISOString() ?? null,
        ...(reason ? { reason } : {}),
      });
    } catch (error) {
      throw appointmentFieldError(error);
    }
    toast({
      title: next ? appointmentCopy.toast.saved : appointmentCopy.toast.removed,
      variant: "success",
    });
    setCompleteTarget(null);
  };

  const buildStopsFromSheet = (data: StopFormData) =>
    buildReplaceStopsPayload({
      existingStops: orderedStops,
      submitted: data,
      editingStopId:
        completeTarget?.kind === "edit" ? completeTarget.stopId : null,
      endpointDraft:
        completeTarget?.kind === "create" ? endpointDraft : undefined,
      loadedAppointment:
        completeTarget?.kind === "edit"
          ? completeTarget.loadedAppointment
          : undefined,
      preserveEditedSnapshotAddressId:
        showMidTripReplan && completeTarget?.kind === "edit",
    });

  const handleSheetSubmit = async (
    data: StopFormData,
    submitMeta?: StopFormSubmitMeta & { distances?: AnsweredDistances },
  ) => {
    if (isRouteMutationPending) return;
    setSheetSubmitError(null);

    if (submitMeta?.onlyAppointmentChanged && editingStop) {
      await saveOnlyAppointment(editingStop, data);
      return;
    }

    // F9g — Destino + ETA ≤ salida: bloquear antes de replace/replan (API también 400).
    const destinationEta = data.estimatedArrival?.trim() ?? "";
    if (
      data.stopCategory === "destination" &&
      destinationEta &&
      !isDestinationEtaAfterDeparture(
        destinationEta,
        trip.scheduledDeparture,
      )
    ) {
      throw new StopFormFieldValidationError({
        estimatedArrival: DESTINATION_ETA_MUST_BE_AFTER_DEPARTURE,
      });
    }

    const editingStopId =
      completeTarget?.kind === "edit" ? completeTarget.stopId : null;
    const loadedAppointment =
      completeTarget?.kind === "edit"
        ? completeTarget.loadedAppointment
        : undefined;
    const createTarget = completeTarget;
    const draftRowId =
      selectedRow && isDraftWaypointSlotId(selectedRow.id)
        ? selectedRow.id
        : null;
    const builtStops = buildStopsFromSheet(data);

    // Cambió la cita junto con otros datos: primero su motivo, luego la ruta.
    let appointmentReason: string | undefined;
    if (
      editingStop &&
      loadedAppointment &&
      isStopAppointmentEdited(loadedAppointment, data)
    ) {
      const reason = await askAppointmentReason(editingStop, data);
      if (reason === null) throw new TripChangeDialogPendingError();
      appointmentReason = reason;
    }
    const withAppointment = (
      meta?: TripChangeMutationMeta,
    ): TripChangeMutationMeta | undefined =>
      appointmentReason
        ? { ...meta, reason: meta?.reason ?? appointmentReason }
        : meta;

    const finishOk = () => {
      setCompleteTarget(null);
      if (createTarget?.kind === "create") {
        setEndpointDraft({});
      }
      if (createTarget?.kind === "create" && draftRowId) {
        setWaypointDraftIds((ids) => ids.filter((id) => id !== draftRowId));
      }
    };

    // Mismo gate que handlePick: no PUT de ruta incompleta (1 extremo).
    if (
      createTarget?.kind === "create" &&
      !showMidTripReplan &&
      !canPersistComposerStops(builtStops)
    ) {
      const category = createTarget.category;
      if (category === "waypoint") {
        setCaptureError(copy.composer.needBothEnds);
        setCompleteTarget(null);
        return;
      }
      const seed =
        category === "origin" ? endpointDraft.origin : endpointDraft.destination;
      const pick = stopFormDataToComposerEndpointPick(data, seed);
      setEndpointDraft((prev) => ({ ...prev, [category]: pick }));
      toast({
        title: isComposerPickPutReady(pick)
          ? category === "origin"
            ? copy.composer.pendingOriginSaved
            : copy.composer.pendingDestinationSaved
          : category === "origin"
            ? copy.composer.pendingOriginIncomplete
            : copy.composer.pendingDestinationIncomplete,
        variant: "default",
      });
      setCompleteTarget(null);
      setSelectedId(
        category === "origin"
          ? ROUTE_SLOT_DESTINATION_ID
          : ROUTE_SLOT_ORIGIN_ID,
      );
      return;
    }

    // El panel ya consultó y preguntó: aquí no se consulta de nuevo.
    const resolved = await withDistances(builtStops, {
      answered: submitMeta?.distances,
    });
    if (!resolved) throw new TripChangeDialogPendingError();
    const { stops, note } = resolved;
    const savedToast = { title: copy.toast.stopsSaved, description: note };

    if (showMidTripReplan) {
      const ok = await persistRouteChange(
        async (meta) => {
          const saved = await runReplan(
            stops,
            withAppointment(meta),
            savedToast,
            undefined,
            editingStopId,
          );
          if (saved) finishOk();
          return saved;
        },
        { changeType: "route_replan", initialReason: appointmentReason },
      );
      if (!ok && engineOn) {
        // Diálogo «Al confirmar» o preview blocked: StopFormSheet no debe cerrar.
        throw new TripChangeDialogPendingError();
      }
      if (!ok && !engineOn && !fiscalConfirmOpenRef.current) {
        throwLastRouteMutationError();
      }
      return;
    }

    const ok = await persistRouteChange(
      async (meta) => {
        const saved = await runReplace(
          stops,
          withAppointment(meta),
          savedToast,
        );
        if (saved) finishOk();
        return saved;
      },
      { changeType: "route_replace", initialReason: appointmentReason },
    );
    if (!ok && engineOn) {
      throw new TripChangeDialogPendingError();
    }
    if (!ok && !engineOn) {
      throwLastRouteMutationError();
    }
  };

  // F9f — create (p. ej. Cambiar destino) siembra con prefill del pick, no el stop persistido.
  // F9h — `completeTarget.cityName` es solo hint UI de slot vacío; no va a city del stop.
  const sheetInitialData: StopFormData | undefined =
    completeTarget?.kind === "create"
      ? {
          ...(completeTarget.prefill ?? {
            stopCategory: completeTarget.category,
            stopType: composerStopTypes(completeTarget.category),
            locationName: completeTarget.locationName,
          }),
          previousStopLatitude: previousStop?.latitude ?? undefined,
          previousStopLongitude: previousStop?.longitude ?? undefined,
          previousStopLabel:
            previousStop?.locationName || previousStop?.city || undefined,
        }
      : editingStop
        ? {
            ...mapTripStopToStopFormData(editingStop),
            previousStopLatitude: previousStop?.latitude ?? undefined,
            previousStopLongitude: previousStop?.longitude ?? undefined,
            previousStopLabel:
              previousStop?.locationName || previousStop?.city || undefined,
          }
        : previousStop
          ? {
              previousStopLatitude: previousStop.latitude ?? undefined,
              previousStopLongitude: previousStop.longitude ?? undefined,
              previousStopLabel:
                previousStop.locationName || previousStop.city || undefined,
            }
          : undefined;

  const editingCompleteStop =
    completeTarget?.kind === "edit" &&
    editingStop != null &&
    isStopDomicilioComplete(editingStop);
  const createCategory =
    completeTarget?.kind === "create" ? completeTarget.category : undefined;
  const completeHeading =
    completeTarget?.kind === "edit" && editingStop
      ? editingCompleteStop
        ? copy.format.editStopTitle(getDisplayOrder(editingStop, ordered))
        : copy.format.completeAddressTitle(getDisplayOrder(editingStop, ordered))
      : createCategory === "origin"
        ? copy.panel.chooseOrigin
        : createCategory === "destination"
          ? copy.panel.chooseDestination
          : createCategory === "waypoint"
            ? copy.panel.addWaypointTitle
            : copy.action.completeAddress;
  const completeDescription = editingCompleteStop
    ? copy.hint.sheetDescriptionEdit
    : createCategory === "waypoint"
      ? copy.panel.addWaypointDescription
      : copy.panel.chooseDescription;

  /** F9c — alta y mid-trip abren el mismo Sheet overlay (no inline). */
  const confirmInitialStep =
    completeTarget?.kind === "create"
      ? (completeTarget.initialStep ?? "confirm")
      : "confirm";

  const panelCategory: RouteStopCategory | undefined =
    completeTarget?.kind === "create"
      ? completeTarget.category
      : editingStop
        ? getRouteStopCategory(editingStop)
        : undefined;

  /**
   * F9i — solo vecinos para «Al usar como…». El lado editado lo arma el Sheet
   * desde confirmSeed/form; no pasar self-label ni total persistido.
   */
  const neighborOriginLabel = origin
    ? stopDisplayLabel(origin)
    : endpointDraft.origin
      ? pickerItemLabel(endpointDraft.origin)
      : composerOriginLabel || null;
  const neighborDestinationLabel = destination
    ? stopDisplayLabel(destination)
    : endpointDraft.destination
      ? pickerItemLabel(endpointDraft.destination)
      : composerDestinationLabel || null;
  const consequenceFromLabel =
    panelCategory === "origin" ? null : neighborOriginLabel;
  const consequenceToLabel =
    panelCategory === "destination" ? null : neighborDestinationLabel;

  const corridors = corridorsQuery.data ?? [];
  const matchingCorridors = filterCorridorsMatchingCityPair(
    corridors,
    originCityHint,
    destinationCityHint,
  );
  // D57 — corredor solo si el par de ciudades coincide.
  const showCorridorPicker =
    canEditStructural &&
    orderedStops.length === 0 &&
    Boolean(trip.clientId) &&
    Boolean(originCityHint && destinationCityHint) &&
    (corridorsQuery.isLoading || matchingCorridors.length > 0);

  const captureProximity = resolveRouteSearchProximity({
    category:
      selectedRow?.category === "origin" ||
      selectedRow?.category === "destination" ||
      selectedRow?.category === "waypoint"
        ? selectedRow.category
        : "destination",
    originStop: origin,
    destinationStop: destination,
    originPick: endpointDraft.origin,
    destinationPick: endpointDraft.destination,
  });
  const panelPosition =
    completeTarget != null
      ? resolvePanelStopPosition({
          completeTarget,
          ordered,
          editingStop,
          hasOrigin: Boolean(origin) || Boolean(endpointDraft.origin),
          hasDestination:
            Boolean(destination) || Boolean(endpointDraft.destination),
          waypointCount: waypoints.length + waypointDraftIds.length,
        })
      : null;
  const waypointInsertAfter =
    waypoints.length > 0 ? waypoints[waypoints.length - 1] : origin;
  const waypointAfterPlace = waypointInsertAfter
    ? stopDisplayLabel(waypointInsertAfter) || copy.composer.originSlot
    : copy.composer.originSlot;
  const waypointBeforePlace = destination
    ? stopDisplayLabel(destination) || copy.composer.destinationSlot
    : copy.composer.destinationSlot;
  const addingWaypoint =
    completeTarget?.kind === "create" && completeTarget.category === "waypoint";
  const panelContextLine = addingWaypoint
    ? copy.panel.contextBetween(
        trip.tripCode,
        waypointAfterPlace,
        waypointBeforePlace,
      )
    : panelPosition != null
      ? copy.panel.contextLine(
          trip.tripCode,
          panelPosition.index,
          panelPosition.total,
          panelPosition.role,
        )
      : null;
  const waypointPositionLabel = addingWaypoint
    ? copy.panel.positionBetween(
        waypointInsertAfter
          ? `${waypointAfterPlace} (${getDisplayOrder(waypointInsertAfter, ordered)})`
          : waypointAfterPlace,
        "del destino",
      )
    : null;

  const stopConfirmPanel =
    completeTarget != null ? (
      <TripStopSearchConfirmSheet
        key={
          completeTarget.kind === "edit"
            ? completeTarget.stopId
            : `new-${completeTarget.category}-${confirmInitialStep}`
        }
        open
        onOpenChange={(open) => {
          if (!open) {
            const userDismissed = stopSheetUserDismissGestureRef.current;
            stopSheetUserDismissGestureRef.current = false;
            // G-3: Radix puede disparar onOpenChange(false) al recargar el
            // timbrado. Conservar la hoja si el bloqueo es visible y el
            // usuario no canceló. Cancelar / X / Escape sí cierran.
            if (routeBlockedVisible && !userDismissed) {
              return;
            }
            const wasCreateDest =
              completeTarget?.kind === "create" &&
              completeTarget.category === "destination";
            const hadPersistedDest = Boolean(destination);
            setCompleteTarget(null);
            setSheetSubmitError(null);
            // F9f — dismiss sin Usar no deja draft sticky si ya hay destino en ruta.
            if (wasCreateDest && hadPersistedDest) {
              clearDestinationDraft();
            }
          }
        }}
        onSubmit={handleSheetSubmit}
        initialData={sheetInitialData}
        mode={completeTarget.kind === "edit" ? "edit" : "create"}
        heading={completeHeading}
        description={completeDescription}
        cfdiDocumentIntent={trip.cfdiDocumentIntent}
        tripContractingClientId={trip.clientId ?? undefined}
        originBranchId={trip.originBranchId ?? undefined}
        keepBillingCollapsed
        isPending={isRouteMutationPending}
        initialStep={confirmInitialStep}
        category={panelCategory}
        proximity={captureProximity}
        cityHint={
          completeTarget.kind === "create"
            ? completeTarget.cityName ??
              (completeTarget.category === "origin"
                ? endpointCityHintForEmptySlot(
                    Boolean(origin),
                    originCityHint,
                  ) || null
                : completeTarget.category === "destination"
                  ? endpointCityHintForEmptySlot(
                      Boolean(destination),
                      destinationCityHint,
                    ) || null
                  : null)
            : null
        }
        clientId={trip.clientId ?? null}
        consequenceFromLabel={consequenceFromLabel}
        consequenceToLabel={consequenceToLabel}
        planDistances={(stop) =>
          planSegmentDistances(savedRoute, buildStopsFromSheet(stop))
        }
        contextLine={panelContextLine}
        waypointPositionLabel={waypointPositionLabel}
        submitError={sheetSubmitError}
        showAppointment={showAppointment}
        appointmentLocked={Boolean(editingStop?.actualArrival)}
      />
    ) : null;

  if (orderedStops.length === 0 && !showRouteActions) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-dashed bg-card">
          <EmptyState
            icon={<Navigation />}
            title={copy.state.emptyTitle}
            description={copy.state.readOnlyEmpty}
            size="md"
          />
        </div>
      </div>
    );
  }

  const tripTimes = {
    scheduledDeparture: trip.scheduledDeparture,
    actualDeparture: trip.actualDeparture,
  };
  const showVisitState = tripStatus === "in_progress";
  const missingDomicilioCount = countStopsMissingDomicilio(ordered);
  const missingDistanceCount = countStopsMissingSegmentDistance(ordered);
  const fillableDistanceCount = countFillableMissingSegmentDistances(ordered);
  const missingDestinationMidTrip =
    showMidTripReplan && hasAnyPersistedStop && !destination;

  const captureLabel =
    selectedRow?.category === "origin"
      ? composerOriginLabel
      : selectedRow?.category === "destination"
        ? composerDestinationLabel
        : null;
  const captureHint =
    selectedRow?.category === "origin"
      ? endpointCityHintForEmptySlot(Boolean(origin), originCityHint)
      : selectedRow?.category === "destination"
        ? endpointCityHintForEmptySlot(
            // Cambiar destino: el stop viejo sigue en memoria → no hint comercial.
            Boolean(destination),
            destinationCityHint,
          )
        : "";

  const emptySlotMessage =
    selectedRow?.category === "origin"
      ? copy.state.noOrigin
      : selectedRow?.category === "destination"
        ? copy.state.noDestination
        : copy.composer.emptySlot;

  const showComposerCapture =
    selectedRow != null &&
    (!selectedRow.stop || changingDestination) &&
    showRouteActions &&
    !routeBlockedVisible;

  const detailPanel = (() => {
    // F9c — Confirmar / Completar domicilio vive en Sheet overlay (stopConfirmPanel).
    if (!selectedRow) {
      return (
        <p className="py-12 text-center text-sm text-muted-foreground">
          {copy.hint.selectRow}
        </p>
      );
    }

    if (!selectedRow.stop || changingDestination) {
      if (!canMutateRoute) {
        return (
          <p className="rounded-lg border border-dashed px-4 py-6 text-sm text-muted-foreground">
            {emptySlotMessage}
          </p>
        );
      }
      const captureCategory: RouteStopCategory = changingDestination
        ? "destination"
        : selectedRow.category;
      const isDraftWaypoint =
        selectedRow.category === "waypoint" &&
        isDraftWaypointSlotId(selectedRow.id);
      return (
        <div className="space-y-3">
          <TripRouteSlotCapture
            key={changingDestination ? `change-dest-${selectedRow.id}` : selectedRow.id}
            category={captureCategory}
            seedItem={
              captureCategory === "origin"
                ? endpointDraft.origin
                : captureCategory === "destination"
                  ? endpointDraft.destination
                  : null
            }
            selectedLabel={
              captureCategory === "origin"
                ? composerOriginLabel
                : captureCategory === "destination"
                  ? composerDestinationLabel
                  : captureLabel
            }
            cityHint={
              captureCategory === "origin"
                ? endpointCityHintForEmptySlot(
                    Boolean(origin),
                    originCityHint,
                  ) || null
                : captureCategory === "destination"
                  ? endpointCityHintForEmptySlot(
                      Boolean(destination),
                      destinationCityHint,
                    ) || null
                  : captureHint || null
            }
            proximity={captureProximity}
            clientId={trip.clientId ?? null}
            disabled={isRouteMutationPending}
            onPick={handlePick}
            onCompleteLabel={openCompleteLabel}
          />
          {isDraftWaypoint && !hasBothPersistedEndpoints ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="text-destructive hover:text-destructive"
              disabled={isRouteMutationPending}
              onClick={() => handleRemoveDraftWaypoint(selectedRow.id)}
            >
              {copy.action.removeDraftWaypoint}
            </Button>
          ) : null}
          {changingDestination ? (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={isRouteMutationPending}
              onClick={() => {
                setChangingDestination(false);
                clearDestinationDraft();
              }}
            >
              {copy.action.cancel}
            </Button>
          ) : null}
        </div>
      );
    }

    if (selectedLocked) {
      return (
        <TripDetailRouteStopCard stop={selectedRow.stop} />
      );
    }

    const canEditSelected = canMutateRoute;
    const wpIndex = mutableWaypoints.findIndex(
      (stop) => stop.id === selectedRow.stop!.id,
    );
    const canReorder =
      canReplanPendingStops &&
      getRouteStopCategory(selectedRow.stop) === "waypoint" &&
      wpIndex >= 0 &&
      mutableWaypoints.length >= 2;

    return (
      <TripDetailRouteStopCard
        stop={selectedRow.stop}
        onCompleteAddress={
          canEditSelected ? () => openStopForm(selectedRow.stop!) : undefined
        }
        onEditStop={
          canEditSelected ? () => openStopForm(selectedRow.stop!) : undefined
        }
        onRemoveWaypoint={
          canEditSelected && getRouteStopCategory(selectedRow.stop) === "waypoint"
            ? () => handleRequestRemoveWaypoint(selectedRow.stop!)
            : undefined
        }
        onReorderUp={
          canReorder ? () => handleReorderWaypoint(selectedRow.stop!, "up") : undefined
        }
        onReorderDown={
          canReorder
            ? () => handleReorderWaypoint(selectedRow.stop!, "down")
            : undefined
        }
        reorderUpDisabled={!canReorder || wpIndex <= 0 || isRouteMutationPending}
        reorderDownDisabled={
          !canReorder ||
          wpIndex < 0 ||
          wpIndex >= mutableWaypoints.length - 1 ||
          isRouteMutationPending
        }
      />
    );
  })();

  const distanceSegments = buildRouteDistanceSegments(ordered);
  const totalPlannedKm = sumRouteSegmentDistanceKm(ordered);
  const cargoCount = cargos?.length ?? 0;
  const footerKm =
    totalPlannedKm != null
      ? totalPlannedKm.toLocaleString("es-MX", { maximumFractionDigits: 1 })
      : null;
  const routeFooterText = copy.format.routeFooter(
    ordered.length,
    footerKm,
    cargoCount,
  );

  const orderAgainstAppointments =
    (tripStatus === TripStatus.DRAFT ||
      tripStatus === TripStatus.SCHEDULED ||
      tripStatus === TripStatus.IN_PROGRESS) &&
    isStopOrderAgainstAppointments(ordered.map(getStopAppointment));

  const isFillingDistances = isCalculatingDistances && distancesFor === "fill";
  const isRemovalWaiting = isCalculatingDistances && distancesFor === "remove";
  const routeAlerts = (
    <>
      {/* Siempre presente: así el lector de pantalla anuncia el cambio. */}
      <p
        role="status"
        className={cn(
          "flex items-center gap-2 text-sm",
          (!isCalculatingDistances || distancesFor) && "sr-only",
        )}
      >
        {isCalculatingDistances ? (
          <>
            <Loader2
              className="h-4 w-4 animate-spin motion-reduce:animate-none"
              aria-hidden
            />
            {copy.distance.calculating}
          </>
        ) : null}
      </p>
      {orderAgainstAppointments ? (
        <StopTimeNotice className="text-sm" role="note">
          {appointmentCopy.orderMismatch}
        </StopTimeNotice>
      ) : null}

      {missingDestinationMidTrip ? (
        <Alert variant="warning">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{copy.alert.noDestinationTitle}</AlertTitle>
          <AlertDescription>{copy.alert.noDestinationBody}</AlertDescription>
        </Alert>
      ) : null}

      {hasBothPersistedEndpoints && missingDomicilioCount > 0 ? (
        <Alert variant="warning">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{copy.alert.missingAddressTitle}</AlertTitle>
          <AlertDescription>
            {copy.alert.missingAddressBody(missingDomicilioCount)}
          </AlertDescription>
        </Alert>
      ) : null}

      {hasBothPersistedEndpoints && missingDistanceCount > 0 ? (
        <Alert variant="warning">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{copy.alert.missingDistanceTitle}</AlertTitle>
          <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <span>
              {fillableDistanceCount > 0
                ? (isDriverPortal
                    ? copy.alert.missingDistanceBodyDriver
                    : copy.alert.missingDistanceBody)(missingDistanceCount)
                : copy.alert.missingDistanceNeedsCoordsBody}
            </span>
            {fillableDistanceCount > 0 && showRouteActions ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className={cn(
                  "shrink-0 border-warning/40 bg-background",
                  isFillingDistances && "disabled:opacity-100",
                )}
                isLoading={isFillingDistances}
                disabled={routeActionsDisabled}
                onClick={handleCalculateDistances}
              >
                {isFillingDistances
                  ? copy.distance.calculating
                  : copy.action.calculateDistances}
              </Button>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}
    </>
  );

  const unsavedAndErrors = (
    <>
      {captureError ? (
        <FormValidationSummary
          title={copy.alert.captureTitle}
          messages={[captureError]}
        />
      ) : null}
      {hasLocalDraft ? (
        <TripRouteUnsavedBar
          summary={unsavedSummary}
          canSave={canSaveLocalDraft}
          isPending={isRouteMutationPending}
          onDiscard={handleDiscardLocalDraft}
          onSave={handleSaveLocalDraft}
        />
      ) : null}
    </>
  );

  const artboardLayout = hasBothPersistedEndpoints ? (
    <div className="space-y-3">
      {unsavedAndErrors}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,380px)]">
        <TripRouteTimeline
          rows={masterRows}
          selectedId={resolvedViewId}
          onSelect={handleSelectRow}
          onAddWaypoint={handleAddWaypoint}
          tripTimes={tripTimes}
          showVisitState={showVisitState}
          showMidTripReplan={showMidTripReplan}
          disabled={isRouteMutationPending}
          forceDisableActions={routeBlockedVisible}
          readOnly={!showRouteActions}
          canAddWaypoint={canAddWaypoint}
          addWaypointDisabledReason={copy.composer.needBothEnds}
          editingChip={hasLocalDraft}
          footerText={routeFooterText}
          onEditStop={showRouteActions ? openStopForm : undefined}
          onCompleteAddress={showRouteActions ? openStopForm : undefined}
          onChangeDestination={
            showRouteActions ? handleChangeDestination : undefined
          }
          onRemoveWaypoint={
            showRouteActions ? handleRequestRemoveWaypoint : undefined
          }
          onRemoveDraftWaypoint={
            showRouteActions ? handleRemoveDraftWaypoint : undefined
          }
          onReorderUp={
            canReplanPendingStops
              ? (stop) => handleReorderWaypoint(stop, "up")
              : undefined
          }
          onReorderDown={
            canReplanPendingStops
              ? (stop) => handleReorderWaypoint(stop, "down")
              : undefined
          }
          canReorderStop={(stop) => {
            const wpIndex = mutableWaypoints.findIndex(
              (item) => item.id === stop.id,
            );
            const canReorder =
              canReplanPendingStops &&
              getRouteStopCategory(stop) === "waypoint" &&
              wpIndex >= 0 &&
              mutableWaypoints.length >= 2;
            return {
              up: Boolean(canReorder && wpIndex > 0 && !isRouteMutationPending),
              down: Boolean(
                canReorder &&
                  wpIndex >= 0 &&
                  wpIndex < mutableWaypoints.length - 1 &&
                  !isRouteMutationPending,
              ),
            };
          }}
        />
        <div className="space-y-4">
          {showComposerCapture ? (
            <div className="rounded-xl border bg-card p-4">{detailPanel}</div>
          ) : (
            <TripRouteMapPanel stops={ordered} />
          )}
          <TripRouteDistancesCard
            segments={distanceSegments}
            totalKm={totalPlannedKm}
            isPortalView={isDriverPortal || isClientPortal}
          />
        </div>
      </div>
    </div>
  ) : null;

  const emptyComposerReadyCount = masterRows.filter((row) =>
    Boolean(row.stop),
  ).length;
  const emptyComposerFooter = `${copy.composer.composerFooter(emptyComposerReadyCount)} · ${copy.composer.composerFooterHint}`;

  const emptyComposerLayout = !hasBothPersistedEndpoints ? (
    <div className="space-y-3">
      {showMidTripReplan ? (
        <div>
          <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold">
            {copy.state.emptyMidTripTitle}
            {hasLocalDraft ? (
              <Badge variant="info" tone="soft" className="font-normal">
                {copy.chip.editing}
              </Badge>
            ) : null}
          </h3>
          <p className="text-sm text-muted-foreground">
            {hasLocalDraft ? copy.hint.midTripComposer : copy.hint.stopsMidTrip}
          </p>
        </div>
      ) : null}
      {unsavedAndErrors}
      {/* F8c — AmbosCiudad / RutaPrecargada: panel + mapa/distancias; Elegir lugar → F9c. */}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,380px)]">
        <TripRouteComposer
          rows={masterRows}
          selectedId={resolvedViewId}
          onSelect={handleSelectRow}
          onAddWaypoint={handleAddWaypoint}
          tripTimes={tripTimes}
          disabled={routeActionsDisabled}
          readOnly={!showRouteActions}
          canAddWaypoint={canAddWaypoint}
          addWaypointDisabledReason={copy.composer.needBothEnds}
          mode={showMidTripReplan ? "pending-only" : "full"}
          showVisitState={showVisitState}
          layout="panel"
          footerText={emptyComposerFooter}
          onChoosePlace={showRouteActions ? openChoosePlace : undefined}
          corridor={
            showCorridorPicker ? (
              <CorridorPicker
                corridors={matchingCorridors}
                isLoading={corridorsQuery.isLoading}
                disabled={replaceStops.isPending || routeBlockedVisible}
                onSelect={handleCorridorSelect}
              />
            ) : null
          }
        />
        <div className="space-y-4">
          {showMidTripReplan && showComposerCapture ? (
            <div className="rounded-xl border bg-card p-4">{detailPanel}</div>
          ) : (
            <TripRouteMapPanel stops={ordered} />
          )}
          <TripRouteDistancesCard
            segments={distanceSegments}
            totalKm={totalPlannedKm}
            isPortalView={isDriverPortal || isClientPortal}
          />
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className="space-y-6">
      <TripChangeControlBanner trip={trip} />
      {completedRouteBlockedReason ? (
        <p
          id="trip-route-completed-blocked-reason"
          className="text-sm text-muted-foreground"
        >
          {completedRouteBlockedReason}
        </p>
      ) : null}
      {routeAlerts}
      {artboardLayout}
      {emptyComposerLayout}

      {/* F9c — alta y mid-trip: mismo Sheet overlay (Buscar→Confirmar). */}
      {stopConfirmPanel}

      <AlertDialog
        open={removeDialog?.kind === "confirm" && !routeDistances.dialog}
        onOpenChange={(open) => {
          if (open) return;
          routeDistances.cancel();
          setRemoveDialog(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {copy.confirm.removeWaypointTitle}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {copy.confirm.removeWaypointBody}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {removingStop && removingAppointment ? (
            <LostAppointmentsNotice
              lost={[
                {
                  stopName: stopDisplayLabel(removingStop),
                  appointment: removingAppointment,
                },
              ]}
            />
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel
              disabled={isRouteMutationPending && !isRemovalWaiting}
            >
              {copy.action.keepWaypoint}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={isRouteMutationPending}
              className={cn(
                "gap-2 bg-destructive text-destructive-foreground hover:bg-destructive/90",
                isRemovalWaiting && "disabled:opacity-100",
              )}
              onClick={(event) => {
                event.preventDefault();
                void handleConfirmRemoveWaypoint();
              }}
            >
              {isRemovalWaiting ? (
                <Loader2
                  className="h-4 w-4 animate-spin motion-reduce:animate-none"
                  aria-hidden
                />
              ) : null}
              {isRemovalWaiting
                ? copy.distance.calculating
                : copy.action.confirmRemoveWaypoint}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={removeDialog?.kind === "blocked"}
        onOpenChange={(open) => {
          if (!open) setRemoveDialog(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {copy.confirm.removeWaypointBlockedTitle}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {copy.confirm.removeWaypointBlockedBody}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-col gap-2 sm:flex-row">
            <Button type="button" variant="outline" asChild>
              <Link
                to={`?tab=cargo`}
                onClick={() => setRemoveDialog(null)}
              >
                {copy.action.goToCargoTab}
              </Link>
            </Button>
            <AlertDialogAction onClick={() => setRemoveDialog(null)}>
              {copy.action.cancel}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {!engineOn ? (
        <AlertDialog
          open={fiscalConfirmOpen}
          onOpenChange={(open) => {
            if (!open) {
              closeFiscalConfirm();
              pendingPersistRef.current = null;
            }
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{copy.confirm.replanFiscalTitle}</AlertDialogTitle>
              <AlertDialogDescription>
                {copy.confirm.replanFiscalBody}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel
                disabled={isRouteMutationPending}
                onClick={() => {
                  pendingPersistRef.current = null;
                }}
              >
                {copy.action.cancel}
              </AlertDialogCancel>
              <AlertDialogAction
                disabled={isRouteMutationPending}
                onClick={(event) => {
                  event.preventDefault();
                  const entry = pendingPersistRef.current;
                  pendingPersistRef.current = null;
                  closeFiscalConfirm();
                  if (!entry) return;
                  if (entry.syncKey !== stopsSyncKey) {
                    toast({
                      title: copy.alert.routeChangedExternally,
                      variant: "warning",
                    });
                    return;
                  }
                  void entry.execute().then((ok) => {
                    if (ok) setCompleteTarget(null);
                  });
                }}
              >
                {copy.action.confirmFiscalReplan}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}

      {appointmentDialogs.dialogs}
      {routeDistances.dialog}

      <TripChangeConfirmDialog
        trip={trip}
        state={changeFlow.dialog}
        onReasonChange={changeFlow.setReason}
        onCancel={changeFlow.cancel}
        onConfirm={() => {
          void changeFlow.confirm().catch((error) => {
            surfaceRouteSaveError(error);
          });
        }}
        stopCount={orderedStops.length}
        totalDistKm={trip.totalDistRec}
      />
    </div>
  );
}
