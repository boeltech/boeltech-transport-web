import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Package, Plus, RefreshCw } from "lucide-react";
import { canDeleteTripCargo } from "@boeltech/cfdi-domain";

import {
  CargoError,
  TripChangeDialogPendingError,
  useAddCargo,
  useAddCargoMovement,
  useDeleteCargo,
  useReassignCargoMovementStop,
  useTripChange,
  useTripLinkedInvoices,
  useUpdateCargo,
} from "@features/trips/application";
import {
  CargoStatus,
  StopType,
  TripStatus,
  canEditTrip,
  isTripChangeBlockedError,
  isTripChangeEngineOn,
  type CfdiEmissionIntent,
  type Trip,
  type TripCargo,
  type TripOperationalOutcomeType,
  type TripStatusType,
  type TripStop,
  type UpdateCargoMovementStopInput,
} from "@features/trips/domain";
import { useVehicle } from "@features/vehicles";
import { useToast } from "@shared/hooks";
import { usePermissions, useRole } from "@shared/permissions";
import {
  isClientPortalRole,
  isDriverPortalRole,
  ROLES,
} from "@shared/constants/roles";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Card, CardContent } from "@shared/ui/card";
import { EmptyState } from "@shared/ui/feedback-states";
import { Skeleton } from "@shared/ui/skeleton";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { CargoFiscalCorrectionSheet } from "../trip-fiscal/CargoFiscalCorrectionSheet";
import { resolvePostCloseCorrection } from "../trip-fiscal/resolvePostCloseCorrection";
import { canShowFiscalSubstituteCta } from "../../helpers/resolveFiscalAttentionCta";
import { tripFiscalCopy } from "../../copy/tripFiscalCopy";
import {
  TripChangeConfirmDialog,
  TripChangeControlBanner,
} from "../trip-change";

import { tripDetailCopy } from "../../copy";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import {
  resolveTripChangeControl,
  resolveTripChangeControlChrome,
} from "../../pages/resolveTripChangeControl";
import { cfdiEmissionIntentCopy } from "../../copy/cfdiEmissionIntentCopy";
import {
  attachStopIdsToCreateCargoMovements,
  canShowAddDeliveryInCargoEdit,
  getCargoWeightKg,
  resolveCargoMutationErrorMessage,
  resolveCargoRemoveErrorToast,
  shouldWarnFiscalAttentionOnCargoAppend,
} from "./tripCargoDetailHelpers";
import {
  formValuesToInProgressCargoCorrectInput,
  formValuesToUpdateCargoInput,
  tripCargoToFormValues,
} from "./tripCargoFormBridge";
import { TripCargoSummaryStrip } from "./TripCargoSummaryStrip";
import { TripDetailCargoMasterDetail } from "./TripDetailCargoMasterDetail";
import {
  countCargoYardStatus,
  resolveSharedPickupLabel,
  sumCargoUnits,
} from "./tripCargoSummaryHelpers";
import { resolveStopForMovement } from "../../utils/stopCargoCorrelation";
import {
  applySingleDeliveryQtyInherit,
  normalizeMovementQty,
} from "../../utils/cargoDeliveryCoverage";
import {
  CargoMovementSheet,
  type CargoSheetDeliveryStop,
  type CargoSheetPickupStop,
} from "../../pages/create/components/CargoMovementSheet";
import type { TripCargoFormValues } from "../../pages/create/components/validation";
import { mapWizardCargosToCreateInput } from "../../pages/create/wizardCargoPayload";
import { hasStopType } from "../trip-route/tripRouteDetailHelpers";

const copy = tripDetailCopy.cargo;

function CargosSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-[5.5rem] w-full rounded-xl" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,21rem)]">
        <Skeleton className="h-72 w-full rounded-xl" />
        <Skeleton className="hidden h-72 w-full rounded-xl lg:block" />
      </div>
    </div>
  );
}

function CargoLoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <Card className="border-destructive/50">
      <CardContent className="py-6 text-center">
        <AlertCircle
          className="h-10 w-10 mx-auto text-destructive mb-3"
          aria-hidden
        />
        <p className="text-sm text-muted-foreground mb-3">{copy.state.loadError}</p>
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RefreshCw className="mr-2 h-4 w-4" /> {copy.action.retry}
        </Button>
      </CardContent>
    </Card>
  );
}

export interface TripDetailCargoTabProps {
  tripId: string;
  tripStatus: TripStatusType;
  /** M2-3b — motor de edición (preview/motivo/banner). */
  trip?: Trip | null;
  tripCode?: string;
  tripUpdatedAt?: string | Date | null;
  operationalOutcome?: TripOperationalOutcomeType;
  hasActiveSplit?: boolean;
  cargos: TripCargo[];
  orderedStops: TripStop[];
  pickupStops: TripStop[];
  isLoading: boolean;
  isError: boolean;
  canEditStructural: boolean;
  /** ADR-0093 — append carga mid-trip. */
  canAppendCargo?: boolean;
  /** ADR-0096 — empty advisory cuando liquidación sin CFDI. */
  cfdiEmissionIntent?: CfdiEmissionIntent;
  /** Q6: primaria de flete activa stamped|cancellation_pending. */
  hasActivePrimaryInvoice?: boolean;
  invoiceStatus?: string | null;
  /** Unidad asignada — capacidad advisory (loadCapacity t→kg). */
  vehicleId?: string | null;
  /**
   * D44 — avisa al shell cuando el Sheet de carga está abierto
   * (Qué sigue → outline).
   */
  onEditingChange?: (editing: boolean) => void;
  onRetry: () => void;
  onCargosChanged?: () => void;
}

function toPickupSheetStop(
  stop: TripStop,
  orderedStops: TripStop[],
): CargoSheetPickupStop {
  return {
    index: Math.max(
      0,
      orderedStops.findIndex((item) => item.id === stop.id),
    ),
    address: stop.address,
    city: stop.city,
    state: stop.state ?? undefined,
    locationName: stop.locationName ?? undefined,
  };
}

function toDeliverySheetStops(
  orderedStops: TripStop[],
  pickupIndex: number,
): CargoSheetDeliveryStop[] {
  return orderedStops.flatMap((stop, index) => {
    if (index <= pickupIndex) return [];
    const isDelivery =
      hasStopType(stop.stopType, StopType.DELIVERY) ||
      hasStopType(stop.stopType, StopType.DESTINATION);
    if (!isDelivery) return [];
    return [
      {
        index,
        address: stop.address,
        city: stop.city,
        locationName: stop.locationName ?? undefined,
      },
    ];
  });
}

export function TripDetailCargoTab({
  tripId,
  tripStatus,
  trip = null,
  tripCode = "",
  tripUpdatedAt = null,
  operationalOutcome = "standard",
  hasActiveSplit = false,
  cargos,
  orderedStops,
  pickupStops,
  isLoading,
  isError,
  canEditStructural,
  canAppendCargo = false,
  cfdiEmissionIntent,
  hasActivePrimaryInvoice = false,
  invoiceStatus = null,
  vehicleId = null,
  onEditingChange,
  onRetry,
  onCargosChanged,
}: TripDetailCargoTabProps) {
  const { toast } = useToast();
  const { hasPermission } = usePermissions();
  const role = useRole();
  const navigate = useNavigate();
  const addCargo = useAddCargo(tripId);
  const updateCargo = useUpdateCargo(tripId);
  const deleteCargo = useDeleteCargo(tripId);
  const addCargoMovement = useAddCargoMovement(tripId);
  const reassignMovementStop = useReassignCargoMovementStop(tripId);
  const changeFlow = useTripChange(trip);
  const engineOn = isTripChangeEngineOn(trip?.changePolicy);
  const expectedUpdatedAtRef = useRef(
    trip?.updatedAt?.toISOString() ??
      (tripUpdatedAt instanceof Date
        ? tripUpdatedAt.toISOString()
        : tripUpdatedAt
          ? String(tripUpdatedAt)
          : new Date().toISOString()),
  );
  const pendingCargoConfirmIsAddRef = useRef(false);
  const concurrentStampHoldRef = useRef<string | null>(null);
  useEffect(() => {
    if (changeFlow.dialog.open || deleteCargo.isPending) return;
    const held = concurrentStampHoldRef.current;
    const tripStamp = trip?.updatedAt?.toISOString();
    if (held && tripStamp !== held) {
      expectedUpdatedAtRef.current = held;
      return;
    }
    concurrentStampHoldRef.current = null;
    if (tripStamp) {
      expectedUpdatedAtRef.current = tripStamp;
    }
  }, [trip?.updatedAt, changeFlow.dialog.open, deleteCargo.isPending]);

  const isConcurrentTripChangeError = (error: unknown): boolean => {
    if (error == null || typeof error !== "object" || !("code" in error)) {
      return false;
    }
    return (
      String((error as { code?: unknown }).code) === "TRIP_CHANGED_CONCURRENTLY"
    );
  };

  const refreshExpectedUpdatedAtAfterConcurrent = async () => {
    const next = await changeFlow.refreshExpectedUpdatedAt();
    if (!next) return;
    concurrentStampHoldRef.current = next;
    expectedUpdatedAtRef.current = next;
  };
  const canDeleteCargoByPermission = hasPermission("trips", "delete");
  const isInProgress = tripStatus === TripStatus.IN_PROGRESS;
  /**
   * G-2: En Ruta la corrección sale de `types.cargo` (visible / `canAppendCargo`),
   * no de `canEditStructural` (`route_replace`, bloqueado mid-trip).
   * FORBIDDEN deja el tipo invisible: la superficie no se enciende.
   */
  const cargoTypeControl = resolveTripChangeControl(trip?.changePolicy, "cargo");
  const inProgressCargoCorrectionSurface =
    engineOn && isInProgress && cargoTypeControl.visible;
  const canCorrectInProgressCargo =
    inProgressCargoCorrectionSurface && canAppendCargo;
  const canDeleteCargo =
    canDeleteCargoByPermission &&
    (canEditStructural || canCorrectInProgressCargo);
  const resolveCanDeleteCargoItem = (cargo: TripCargo) =>
    canDeleteTripCargo(tripStatus, {
      status: cargo.status,
      pickedUpAt: cargo.pickedUpAt,
    });
  const inProgressEditLabel = isInProgress
    ? tripChangeCopy.control.correctCargo
    : undefined;
  const removeLabel = isInProgress
    ? tripChangeCopy.control.removeCargo
    : copy.action.removeCargo;
  const { data: vehicle, isLoading: isLoadingVehicle } = useVehicle(
    vehicleId ?? "",
    { enabled: Boolean(vehicleId) },
  );
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editingCargoId, setEditingCargoId] = useState<string | null>(null);
  const [fiscalSheetOpen, setFiscalSheetOpen] = useState(false);
  const [fiscalIntent, setFiscalIntent] = useState<"create" | "edit">("create");
  const [fiscalCargoId, setFiscalCargoId] = useState<string | null>(null);

  const isCompleted = tripStatus === TripStatus.COMPLETED;
  const canExecuteFiscalEdit = hasPermission("trips_fiscal_edit", "execute");
  const canAdminManagerFiscal =
    role === ROLES.ADMIN || role === ROLES.MANAGER;
  const canSubstituteFiscal = canShowFiscalSubstituteCta({
    canAdminManagerFiscal,
  });

  const { data: linkedInvoices = [], isLoading: invoicesLoading } =
    useTripLinkedInvoices(tripId, { enabled: isCompleted && canExecuteFiscalEdit });

  const postCloseUi = useMemo(() => {
    if (!isCompleted) return null;
    const governing = linkedInvoices
      .filter(
        (inv) =>
          inv.billingScope !== "accessory" && inv.status !== "cancelled",
      )
      .sort((a, b) => {
        const rank = (status: string) =>
          status === "stamping"
            ? 0
            : status === "stamped" || status === "cancellation_pending"
              ? 1
              : 2;
        const diff = rank(a.status) - rank(b.status);
        if (diff !== 0) return diff;
        return b.createdAt.localeCompare(a.createdAt);
      })[0];
    return resolvePostCloseCorrection({
      type: "cargo_fiscal",
      tripStatus,
      operationalOutcome,
      cfdiEmissionIntent,
      hasActiveSplit,
      canExecuteFiscalEdit,
      canAdminManagerFiscal,
      invoicesLoading,
      linkedInvoices,
      // K-7: con cobros → explicar + abrir factura (eco Q-5).
      canSubstituteInvoice: governing ? (governing.totalPaid ?? 0) <= 0 : true,
    });
  }, [
    isCompleted,
    tripStatus,
    operationalOutcome,
    cfdiEmissionIntent,
    hasActiveSplit,
    canExecuteFiscalEdit,
    canAdminManagerFiscal,
    invoicesLoading,
    linkedInvoices,
  ]);

  const canPostCloseApply = postCloseUi?.kind === "apply_now";
  const postCloseDefer = postCloseUi?.kind === "defer" ? postCloseUi : null;
  const canCorrectCargo =
    canEditStructural || canCorrectInProgressCargo || canPostCloseApply;
  const canMutateCargo = canCorrectCargo || canAppendCargo;
  const cargoChrome = resolveTripChangeControlChrome(
    trip?.changePolicy,
    "cargo",
    canMutateCargo,
  );
  /**
   * Superficie de corrección: Reserva/Programado, post-cierre, o En Ruta con
   * `types.cargo` visible. El timbrado conserva Corregir/Quitar deshabilitados.
   */
  const cargoStructuralSurface =
    canEditTrip(tripStatus) ||
    canPostCloseApply ||
    inProgressCargoCorrectionSurface;
  const cargoStructuralActionsBlockedVisible =
    cargoChrome.blockedVisible && cargoStructuralSurface;

  useEffect(() => {
    onEditingChange?.(sheetOpen || fiscalSheetOpen);
    return () => onEditingChange?.(false);
  }, [onEditingChange, sheetOpen, fiscalSheetOpen]);
  /** Pickup elegido en alta cuando el viaje tiene varias recogidas. */
  const [createPickupStopId, setCreatePickupStopId] = useState<string | null>(
    null,
  );
  /** Pickup elegido en edición (reasignación). */
  const [editPickupStopId, setEditPickupStopId] = useState<string | null>(null);

  const editingCargo =
    editingCargoId != null
      ? (cargos.find((cargo) => cargo.id === editingCargoId) ?? null)
      : null;

  const resolvePickupStopForCargo = (
    cargo: TripCargo | null,
  ): TripStop | null => {
    if (cargo) {
      const pickupMovement = cargo.movements?.find(
        (movement) => movement.movementType === "pickup",
      );
      if (pickupMovement) {
        const resolved = resolveStopForMovement(pickupMovement, orderedStops);
        if (resolved) return resolved;
      }
    }
    return null;
  };

  const createPickupStop =
    (createPickupStopId
      ? pickupStops.find((stop) => stop.id === createPickupStopId)
      : null) ??
    pickupStops[0] ??
    null;

  const editPickupStop = editPickupStopId
    ? (pickupStops.find((stop) => stop.id === editPickupStopId) ?? null)
    : null;

  const activePickupStop = editingCargo
    ? (editPickupStop ??
      resolvePickupStopForCargo(editingCargo) ??
      createPickupStop)
    : createPickupStop;

  const pickupSheetStop = activePickupStop
    ? toPickupSheetStop(activePickupStop, orderedStops)
    : null;
  const availablePickupSheetStops = pickupStops.map((stop) =>
    toPickupSheetStop(stop, orderedStops),
  );
  const deliverySheetStops = pickupSheetStop
    ? toDeliverySheetStops(orderedStops, pickupSheetStop.index)
    : [];

  const editingWeightKg = editingCargo ? getCargoWeightKg(editingCargo) : 0;
  // K-12: peso sin canceladas/devueltas.
  const totalWeightKg = cargos.reduce((sum, cargo) => {
    if (
      cargo.status === CargoStatus.CANCELLED ||
      cargo.status === CargoStatus.RETURNED
    ) {
      return sum;
    }
    return sum + getCargoWeightKg(cargo);
  }, 0);
  const baselineWeightKg = totalWeightKg - editingWeightKg;

  const vehicleCapacityKg = useMemo(() => {
    const tons = vehicle?.capacities?.loadCapacity;
    if (tons == null) return null;
    return tons * 1000;
  }, [vehicle]);

  const isCapacityUnknown =
    Boolean(vehicleId) &&
    !isLoadingVehicle &&
    (vehicleCapacityKg == null || vehicleCapacityKg === 0);

  const capacityMutable =
    tripStatus === TripStatus.DRAFT ||
    tripStatus === TripStatus.SCHEDULED ||
    tripStatus === TripStatus.IN_PROGRESS;

  // HS-61: el conductor no ve el valor declarado, aunque el API aún lo mande.
  const hidesDeclaredValue = isDriverPortalRole(role);
  const listedCargos = useMemo(
    () =>
      hidesDeclaredValue
        ? cargos.map((cargo) => ({ ...cargo, declaredValue: null }))
        : cargos,
    [cargos, hidesDeclaredValue],
  );
  const yardCounts = useMemo(() => countCargoYardStatus(cargos), [cargos]);
  const totalUnits = useMemo(() => sumCargoUnits(cargos), [cargos]);
  const pickupSummaryLabel = useMemo(
    () => resolveSharedPickupLabel(cargos, orderedStops),
    [cargos, orderedStops],
  );

  const summaryStrip = (
    <TripCargoSummaryStrip
      capacityKg={vehicleCapacityKg}
      loadedKg={totalWeightKg}
      unitNumber={vehicle?.unitNumber ?? trip?.vehicle?.unitNumber ?? null}
      portal={
        isClientPortalRole(role)
          ? "client"
          : isDriverPortalRole(role)
            ? "driver"
            : null
      }
      isCapacityUnknown={isCapacityUnknown}
      capacityMutable={capacityMutable}
      cargoCount={cargos.length}
      totalUnits={totalUnits}
      pickupSummaryLabel={pickupSummaryLabel}
      inTransitCount={yardCounts.inTransit}
      deliveredCount={yardCounts.delivered}
    />
  );

  const cargosAtActivePickup = activePickupStop
    ? cargos.filter((cargo) =>
        cargo.movements?.some((movement) => {
          if (movement.movementType !== "pickup") return false;
          const resolved = resolveStopForMovement(movement, orderedStops);
          return resolved?.id === activePickupStop.id;
        }),
      )
    : cargos;

  const closeSheet = () => {
    setSheetOpen(false);
    setEditingCargoId(null);
    setCreatePickupStopId(null);
    setEditPickupStopId(null);
  };

  // K-6: versión viva del viaje (no congelar al abrir el sheet).
  // El sheet recarga detail/cargos y lee updatedAt del cache al «Ver datos actuales».
  const liveExpectedUpdatedAt = (() => {
    if (!tripUpdatedAt) return new Date().toISOString();
    if (typeof tripUpdatedAt === "string") return tripUpdatedAt;
    return tripUpdatedAt.toISOString();
  })();

  const openFiscalCreate = () => {
    setFiscalIntent("create");
    setFiscalCargoId(null);
    setFiscalSheetOpen(true);
  };

  const openFiscalEdit = (cargoId: string) => {
    const cargo = cargos.find((item) => item.id === cargoId) ?? null;
    if (
      !cargo ||
      cargo.status === CargoStatus.CANCELLED ||
      cargo.status === CargoStatus.RETURNED
    ) {
      return;
    }
    setFiscalIntent("edit");
    setFiscalCargoId(cargoId);
    setFiscalSheetOpen(true);
  };

  const openAddCargo = (pickupStopId?: string) => {
    if (canPostCloseApply) {
      openFiscalCreate();
      return;
    }
    if (!(canAppendCargo || canCorrectCargo)) {
      return;
    }
    setEditingCargoId(null);
    setEditPickupStopId(null);
    setCreatePickupStopId(
      pickupStopId ?? pickupStops[0]?.id ?? null,
    );
    setSheetOpen(true);
  };

  const openEditCargo = (cargoId: string) => {
    if (canPostCloseApply) {
      openFiscalEdit(cargoId);
      return;
    }
    if (!(canAppendCargo || canCorrectCargo)) {
      return;
    }
    setCreatePickupStopId(null);
    setEditingCargoId(cargoId);
    const cargo = cargos.find((item) => item.id === cargoId) ?? null;
    setEditPickupStopId(resolvePickupStopForCargo(cargo)?.id ?? null);
    setSheetOpen(true);
  };

  const fiscalCargo =
    fiscalCargoId != null
      ? (cargos.find((item) => item.id === fiscalCargoId) ?? null)
      : null;
  const fiscalOtherWeightKg = cargos.reduce((sum, item) => {
    if (fiscalCargoId && item.id === fiscalCargoId) return sum;
    if (
      item.status === CargoStatus.CANCELLED ||
      item.status === CargoStatus.RETURNED
    ) {
      return sum;
    }
    return sum + getCargoWeightKg(item);
  }, 0);

  const postCloseBanner =
    postCloseDefer || postCloseUi?.kind === "blocked" ? (
      <Alert className="border-warning/50 bg-warning/5">
        <AlertTitle>
          {postCloseDefer
            ? tripFiscalCopy.postClose.defer.stampedTitle(postCloseDefer.folio)
            : postCloseUi?.kind === "blocked" &&
                postCloseUi.reason === "INVOICE_STAMPING"
              ? tripFiscalCopy.postClose.defer.stampingTitle(postCloseUi.folio)
              : tripFiscalCopy.postClose.defer.splitTitle}
        </AlertTitle>
        <AlertDescription className="space-y-2">
          <p>
            {postCloseDefer
              ? postCloseDefer.canSubstitute
                ? tripFiscalCopy.postClose.defer.stampedBody
                : tripFiscalCopy.postClose.defer.cannotSubstituteBody
              : postCloseUi?.kind === "blocked" &&
                  postCloseUi.reason === "INVOICE_STAMPING"
                ? tripFiscalCopy.postClose.defer.stampingBody
                : tripFiscalCopy.postClose.defer.splitBody}
          </p>
          {postCloseDefer?.askAdminHint ? (
            <p className="text-xs text-muted-foreground">
              {tripFiscalCopy.postClose.defer.askAdmin}
            </p>
          ) : null}
          {postCloseDefer &&
          postCloseDefer.canSubstitute &&
          canSubstituteFiscal &&
          postCloseDefer.invoiceId ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() =>
                navigate(`/invoices/${postCloseDefer.invoiceId}`, {
                  state: {
                    openSubstitute: true,
                    substituteFocus: "cargo",
                  },
                })
              }
            >
              {tripFiscalCopy.postClose.defer.substituteCta}
            </Button>
          ) : null}
          {postCloseDefer && !postCloseDefer.canSubstitute && postCloseDefer.invoiceId ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => navigate(`/invoices/${postCloseDefer.invoiceId}`)}
            >
              {tripFiscalCopy.postClose.defer.openInvoice}
            </Button>
          ) : null}
        </AlertDescription>
      </Alert>
    ) : null;

  const fiscalSheet = canPostCloseApply ? (
    <CargoFiscalCorrectionSheet
      mode="apply-now"
      intent={fiscalIntent}
      tripId={tripId}
      tripCode={tripCode || tripId}
      expectedUpdatedAt={liveExpectedUpdatedAt}
      stops={orderedStops}
      cargo={fiscalCargo}
      otherCargosWeightKg={fiscalOtherWeightKg}
      vehicleCapacityKg={vehicleCapacityKg}
      vehicleUnitNumber={vehicle?.unitNumber ?? null}
      open={fiscalSheetOpen}
      onOpenChange={(open) => {
        setFiscalSheetOpen(open);
        if (!open) setFiscalCargoId(null);
      }}
      onSuccess={() => {
        onCargosChanged?.();
      }}
    />
  ) : null;

  const handlePickupStopChange = (stop: CargoSheetPickupStop) => {
    const matched = orderedStops[stop.index];
    if (!matched?.id) return;
    if (editingCargoId) {
      setEditPickupStopId(matched.id);
      return;
    }
    setCreatePickupStopId(matched.id);
  };

  const finishRemoveCargo = async (
    cargoId: string,
    meta?: { reason?: string; expectedUpdatedAt?: string },
  ) => {
    try {
      await deleteCargo.mutateAsync(
        meta ? { cargoId, meta } : cargoId,
      );
      toast({ title: copy.toast.cargoRemoved, variant: "success" });
      if (editingCargoId === cargoId) {
        closeSheet();
      }
      onCargosChanged?.();
    } catch (error) {
      // Con motor, confirm pasa meta. Relanzar el 409 para que useTripChange
      // avise, recargue y no trate el diálogo como guardado. Concurrente igual.
      if (meta != null && isTripChangeBlockedError(error)) {
        throw error;
      }
      const cargoError = error as CargoError;
      const resolved = resolveCargoRemoveErrorToast({
        code: cargoError.code,
        message: cargoError.message,
      });
      toast({
        title: resolved.title,
        description: resolved.description,
        variant: "destructive",
      });
    }
  };

  const handleRemoveCargo = (cargoId: string) => {
    if (cargoChrome.disabled) {
      return;
    }
    if (!engineOn || !trip) {
      void finishRemoveCargo(cargoId);
      return;
    }

    pendingCargoConfirmIsAddRef.current = false;
    const cargo = cargos.find((item) => item.id === cargoId);
    void changeFlow.run({
      kind: "cargo",
      changeType: "cargo",
      op: "delete",
      cargoId,
      forceDialog: true,
      expectedUpdatedAt: expectedUpdatedAtRef.current,
      diffs: [
        {
          label: "Carga",
          before: cargo?.description ?? cargoId,
          after: "—",
        },
      ],
      execute: async (meta) => {
        await finishRemoveCargo(cargoId, meta);
      },
    });
  };

  // Sheet cierra / keepOpen; editingIndex no aplica en detalle (estado vía editingCargoId).
  const handleCargoSubmit = async (values: TripCargoFormValues) => {
    if (cargoChrome.disabled) {
      return;
    }
    if (editingCargoId) {
      const persistCargoEdit = async (meta?: {
        reason?: string;
        expectedUpdatedAt?: string;
      }) => {
        const restrictInProgressCorrection = engineOn && isInProgress;
        if (!restrictInProgressCorrection) {
          const originalPickup = resolvePickupStopForCargo(editingCargo);
          const nextPickup =
            editPickupStop ??
            (pickupSheetStop
              ? orderedStops[pickupSheetStop.index] ?? null
              : null);
          const existingPickupMovement = editingCargo?.movements?.find(
            (movement) => movement.movementType === "pickup",
          );
          const pickupChanged =
            nextPickup != null &&
            originalPickup != null &&
            nextPickup.id !== originalPickup.id;

          // T-SC2 / C6: sin movimiento de recogida → POST pickup (endpoint existente).
          if (!existingPickupMovement && nextPickup) {
            const nextIndex = orderedStops.findIndex(
              (stop) => stop.id === nextPickup.id,
            );
            if (nextIndex < 0) {
              throw new Error(copy.toast.cargoStopUnresolved);
            }
            await addCargoMovement.mutateAsync({
              cargoId: editingCargoId,
              data: {
                stopId: nextPickup.id,
                stopIndex: nextIndex,
                movementType: "pickup",
              },
            });
          } else if (pickupChanged) {
            if (!existingPickupMovement?.id) {
              throw new Error(copy.toast.cargoPickupMovementMissing);
            }
            const nextIndex = orderedStops.findIndex(
              (stop) => stop.id === nextPickup.id,
            );
            if (nextIndex < 0) {
              throw new Error(copy.toast.cargoStopUnresolved);
            }
            await reassignMovementStop.mutateAsync({
              cargoId: editingCargoId,
              movementId: existingPickupMovement.id,
              data: { stopId: nextPickup.id, stopIndex: nextIndex },
            });
          }

          const originalDeliveries =
            editingCargo?.movements?.filter(
              (movement) => movement.movementType === "delivery",
            ) ?? [];
          // D-F7-8: 1 delivery vacío hereda totales antes de PATCH/POST.
          const nextDeliveries = applySingleDeliveryQtyInherit({
            cargoWeightKg: values.weightInKg ?? values.weight,
            cargoUnits: values.units,
            deliveries: (values.movements ?? []).filter(
              (movement) => movement.movementType === "delivery",
            ),
          });

          // Existentes: PATCH parada y/o qty (F1 body weight/units).
          for (let i = 0; i < originalDeliveries.length; i += 1) {
            const deliveryMovement = originalDeliveries[i];
            if (!deliveryMovement?.id || deliveryMovement.completedAt) continue;
            const nextDelivery = nextDeliveries[i];
            if (!nextDelivery || nextDelivery.stopIndex < 0) continue;

            const stopChanged =
              nextDelivery.stopIndex !== deliveryMovement.stopIndex;
            const nextWeight = normalizeMovementQty(nextDelivery.weight);
            const nextUnits = normalizeMovementQty(nextDelivery.units);
            const weightChanged =
              nextWeight !== normalizeMovementQty(deliveryMovement.weight);
            const unitsChanged =
              nextUnits !== normalizeMovementQty(deliveryMovement.units);

            if (!stopChanged && !weightChanged && !unitsChanged) continue;

            const data: UpdateCargoMovementStopInput = {};
            if (stopChanged) {
              const nextStop = orderedStops[nextDelivery.stopIndex];
              if (!nextStop?.id) {
                throw new Error(copy.toast.cargoStopUnresolved);
              }
              data.stopId = nextStop.id;
              data.stopIndex = nextDelivery.stopIndex;
            }
            if (weightChanged) data.weight = nextWeight;
            if (unitsChanged) data.units = nextUnits;

            await reassignMovementStop.mutateAsync({
              cargoId: editingCargoId,
              movementId: deliveryMovement.id,
              data,
            });
          }

          // Altas de entrega en edición → POST …/movements (F3).
          for (let i = originalDeliveries.length; i < nextDeliveries.length; i += 1) {
            const delivery = nextDeliveries[i];
            if (!delivery || delivery.stopIndex < 0) {
              throw new Error(copy.toast.cargoStopUnresolved);
            }
            const stop = orderedStops[delivery.stopIndex];
            if (!stop?.id) {
              throw new Error(copy.toast.cargoStopUnresolved);
            }
            await addCargoMovement.mutateAsync({
              cargoId: editingCargoId,
              data: {
                stopId: stop.id,
                stopIndex: delivery.stopIndex,
                movementType: "delivery",
                weight: delivery.weight,
                units: delivery.units,
                notes: delivery.notes,
              },
            });
          }
        }

        await updateCargo.mutateAsync({
          cargoId: editingCargoId,
          data: {
            ...(restrictInProgressCorrection
              ? formValuesToInProgressCargoCorrectInput(values)
              : formValuesToUpdateCargoInput(values)),
            ...(meta?.reason !== undefined ? { reason: meta.reason } : {}),
            ...(meta?.expectedUpdatedAt !== undefined
              ? { expectedUpdatedAt: meta.expectedUpdatedAt }
              : {}),
          },
        });
        toast({ title: copy.toast.cargoUpdated, variant: "success" });
        onCargosChanged?.();
      };

      try {
        if (engineOn && trip) {
          pendingCargoConfirmIsAddRef.current = false;
          const executed = await changeFlow.run({
            kind: "cargo",
            changeType: "cargo",
            op: "correct",
            cargoId: editingCargoId,
            expectedUpdatedAt: expectedUpdatedAtRef.current,
            diffs: [
              {
                label: "Carga",
                before: editingCargo?.description ?? editingCargoId,
                after: values.description?.trim() || editingCargo?.description || "—",
              },
            ],
            execute: async (meta) => {
              await persistCargoEdit(meta);
            },
          });
          if (!executed) {
            throw new TripChangeDialogPendingError();
          }
          return;
        }

        await persistCargoEdit();
      } catch (error) {
        if (error instanceof TripChangeDialogPendingError) throw error;
        throw new Error(
          resolveCargoMutationErrorMessage(error, copy.toast.cargoUpdateError),
        );
      }
      return;
    }

    const mapped = mapWizardCargosToCreateInput([values]);
    const payload = mapped?.[0];
    if (!payload) {
      throw new Error(copy.toast.cargoAddError);
    }

    const withStopIds = attachStopIdsToCreateCargoMovements(
      payload,
      orderedStops,
    );
    if (!withStopIds.ok) {
      throw new Error(copy.toast.cargoStopUnresolved);
    }

    const persistCargoAdd = async (meta?: {
      reason?: string;
      expectedUpdatedAt?: string;
    }) => {
      await addCargo.mutateAsync({
        ...withStopIds.cargo,
        ...(meta?.reason !== undefined ? { reason: meta.reason } : {}),
        ...(meta?.expectedUpdatedAt !== undefined
          ? { expectedUpdatedAt: meta.expectedUpdatedAt }
          : {}),
      });
      toast({ title: copy.toast.cargoAdded, variant: "success" });
      onCargosChanged?.();
    };

    try {
      if (engineOn && trip) {
        pendingCargoConfirmIsAddRef.current = true;
        const executed = await changeFlow.run({
          kind: "cargo",
          changeType: "cargo",
          op: "append",
          expectedUpdatedAt: expectedUpdatedAtRef.current,
          diffs: [
            {
              label: "Carga",
              before: "—",
              after:
                values.description?.trim() ||
                withStopIds.cargo.description ||
                "—",
            },
          ],
          execute: async (meta) => {
            await persistCargoAdd(meta);
          },
        });
        if (!executed) {
          throw new TripChangeDialogPendingError();
        }
        return;
      }

      await persistCargoAdd();
    } catch (error) {
      if (error instanceof TripChangeDialogPendingError) throw error;
      if (isConcurrentTripChangeError(error)) {
        await refreshExpectedUpdatedAtAfterConcurrent();
      }
      throw new Error(
        resolveCargoMutationErrorMessage(error, copy.toast.cargoAddError),
      );
    }
  };

  const toastCargoConfirmError = (error: unknown) => {
    toast({
      title: pendingCargoConfirmIsAddRef.current
        ? copy.toast.cargoAddError
        : copy.toast.cargoUpdateError,
      description: getErrorMessage(error),
      variant: "error",
    });
  };

  const handleCargoConfirmError = async (error: unknown) => {
    if (
      pendingCargoConfirmIsAddRef.current &&
      isConcurrentTripChangeError(error)
    ) {
      await refreshExpectedUpdatedAtAfterConcurrent();
    }
    toastCargoConfirmError(error);
  };

  const cargoSheet =
    pickupSheetStop &&
    (canAppendCargo ||
      canCorrectCargo ||
      (sheetOpen && cargoChrome.blockedVisible)) ? (
      <CargoMovementSheet
        open={sheetOpen}
        onOpenChange={(open) => {
          setSheetOpen(open);
          if (!open) {
            setEditingCargoId(null);
            setCreatePickupStopId(null);
            setEditPickupStopId(null);
          }
        }}
        pickupStop={sheetOpen ? pickupSheetStop : null}
        availablePickupStops={availablePickupSheetStops}
        onPickupStopChange={handlePickupStopChange}
        availableDeliveryStops={deliverySheetStops}
        initialValues={
          editingCargo ? tripCargoToFormValues(editingCargo) : null
        }
        editingIndex={editingCargoId ? 0 : null}
        missingPickupMovement={
          editingCargoId != null &&
          !(
            editingCargo?.movements?.some(
              (movement) => movement.movementType === "pickup",
            ) ?? false
          )
        }
        deliveriesReadOnly={
          editingCargoId != null &&
          Boolean(
            editingCargo?.movements?.some(
              (movement) =>
                movement.movementType === "delivery" &&
                movement.completedAt != null,
            ),
          )
        }
        inProgressFiscalCorrection={
          editingCargoId != null && engineOn && isInProgress
        }
        inProgressCorrectionAllowed={canCorrectInProgressCargo}
        allowAddDelivery={
          editingCargoId != null && engineOn && isInProgress
            ? false
            : editingCargoId == null
              ? true
              : canShowAddDeliveryInCargoEdit(orderedStops)
        }
        vehicleCapacityKg={vehicleCapacityKg}
        baselineWeightKg={baselineWeightKg}
        stopCargoCount={cargosAtActivePickup.length}
        tripPhase={
          tripStatus === TripStatus.IN_PROGRESS
            ? "in_progress"
            : "draft_or_scheduled"
        }
        vehicleUnitNumber={vehicle?.unitNumber ?? null}
        showConfirmEffects={
          canAppendCargo &&
          !canEditStructural &&
          editingCargoId == null
        }
        confirmEffectsIncludeFiscal={shouldWarnFiscalAttentionOnCargoAppend({
          cfdiEmissionIntent,
          hasActivePrimaryInvoice,
          invoiceStatus,
        })}
        submitErrorTitle={
          editingCargoId
            ? copy.toast.cargoUpdateError
            : copy.toast.cargoAddError
        }
        onSubmit={handleCargoSubmit}
      />
    ) : null;

  if (isLoading) {
    return <CargosSkeleton />;
  }

  if (isError) {
    return <CargoLoadError onRetry={onRetry} />;
  }

  if (cargos.length === 0) {
    const hasPickup = pickupStops.length > 0;
    const isSinCfdiEmpty =
      hasPickup && cfdiEmissionIntent === "sin_cfdi_efectivo";
    const usePostCloseEmpty = isCompleted && canPostCloseApply;
    const emptyTitle = usePostCloseEmpty
      ? tripFiscalCopy.postClose.emptyCompleted.title
      : hasPickup
        ? isSinCfdiEmpty
          ? cfdiEmissionIntentCopy.cargoGate.emptyTitle
          : copy.state.emptyTitle
        : copy.state.emptyNoPickupTitle;
    const emptyDescription = usePostCloseEmpty
      ? tripFiscalCopy.postClose.emptyCompleted.body
      : hasPickup
        ? isSinCfdiEmpty
          ? cfdiEmissionIntentCopy.cargoGate.emptyBody
          : copy.state.emptyDescription
        : copy.state.emptyNoPickupDescription;
    return (
      <>
        <div className="space-y-4">
          <TripChangeControlBanner trip={trip} />
          {summaryStrip}
          {postCloseBanner}
          <div className="rounded-xl border border-dashed bg-card">
            <EmptyState
              icon={<Package />}
              title={emptyTitle}
              description={emptyDescription}
              size="md"
              cta={
                cargoChrome.show && (hasPickup || usePostCloseEmpty)
                  ? {
                      label: usePostCloseEmpty
                        ? tripFiscalCopy.postClose.emptyCompleted.cta
                        : copy.action.addCargo,
                      icon: <Plus />,
                      disabled: cargoChrome.disabled,
                      onClick: () => {
                        if (cargoChrome.disabled) return;
                        openAddCargo();
                      },
                    }
                  : canMutateCargo && !hasPickup
                    ? {
                        label: copy.action.goToRoute,
                        onClick: () => navigate(`/trips/${tripId}?tab=route`),
                      }
                    : undefined
              }
            />
            {isSinCfdiEmpty && !usePostCloseEmpty ? (
              <p className="px-6 pb-6 -mt-2 text-center text-xs text-muted-foreground">
                {cfdiEmissionIntentCopy.cargoGate.emptyHint}
              </p>
            ) : null}
          </div>
        </div>
        {fiscalSheet}
        {cargoSheet}
        {trip ? (
          <TripChangeConfirmDialog
            trip={trip}
            state={changeFlow.dialog}
            onReasonChange={changeFlow.setReason}
            onCancel={changeFlow.cancel}
            onConfirm={() => {
              void changeFlow
                .confirm()
                .then((ok) => {
                  if (ok) closeSheet();
                })
                .catch((error) => {
                  void handleCargoConfirmError(error);
                });
            }}
          />
        ) : null}
      </>
    );
  }

  return (
    <>
      <div className="space-y-4">
        <TripChangeControlBanner trip={trip} />
        {summaryStrip}
        {postCloseBanner}
        <TripDetailCargoMasterDetail
          cargos={listedCargos}
          orderedStops={orderedStops}
          tripStatus={tripStatus}
          canEditStructural={canCorrectCargo}
          canDeleteCargo={
            isCompleted
              ? false
              : canDeleteCargo ||
                (cargoStructuralActionsBlockedVisible &&
                  canDeleteCargoByPermission)
          }
          canDeleteCargoItem={resolveCanDeleteCargoItem}
          deleteBlockedReason={tripChangeCopy.blocked.cargoPickedUp}
          removeCargoLabel={removeLabel}
          confirmRemoveExternally={engineOn}
          canAppendCargo={canCorrectCargo || canAppendCargo}
          cargoActionsBlockedVisible={cargoChrome.blockedVisible}
          cargoStructuralActionsBlockedVisible={
            cargoStructuralActionsBlockedVisible
          }
          showAppendOnlyBanner={
            !isCompleted && canAppendCargo && !canCorrectCargo
          }
          appendMarksFiscalAttention={shouldWarnFiscalAttentionOnCargoAppend({
            cfdiEmissionIntent,
            hasActivePrimaryInvoice,
            invoiceStatus,
          })}
          editCargoLabel={
            canPostCloseApply
              ? tripFiscalCopy.postClose.correctCargo.title
              : (inProgressEditLabel ?? undefined)
          }
          canEditCargo={
            canPostCloseApply
              ? (cargo) =>
                  cargo.status !== CargoStatus.CANCELLED &&
                  cargo.status !== CargoStatus.RETURNED
              : undefined
          }
          onAddCargo={() => openAddCargo()}
          onEditCargo={openEditCargo}
          onRemoveCargo={handleRemoveCargo}
          onGoToRoute={() => navigate(`/trips/${tripId}?tab=route`)}
          isRemoving={deleteCargo.isPending || changeFlow.dialog.confirming}
        />
      </div>
      {fiscalSheet}
      {cargoSheet}
      {trip ? (
        <TripChangeConfirmDialog
          trip={trip}
          state={changeFlow.dialog}
          onReasonChange={changeFlow.setReason}
          onCancel={changeFlow.cancel}
          onConfirm={() => {
            void changeFlow
              .confirm()
              .then((ok) => {
                if (ok) closeSheet();
              })
              .catch((error) => {
                void handleCargoConfirmError(error);
              });
          }}
        />
      ) : null}
    </>
  );
}
