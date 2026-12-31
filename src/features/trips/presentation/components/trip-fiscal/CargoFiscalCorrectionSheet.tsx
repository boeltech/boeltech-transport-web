import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Minus } from "lucide-react";
import {
  useCreateCargoFiscal,
  usePatchCargoFiscal,
} from "@features/trips/application";
import {
  CargoStatus,
  StopStatus,
  StopType,
  tripQueryKeys,
  type TripCargo,
  type TripStop,
} from "@features/trips/domain";
import type { TripCorrectionFormEntry } from "@features/invoicing/presentation/validation/substitutionCorrectionsSchema";
import { usePermissions } from "@shared/permissions";
import { useOverlayMutationFeedback, useToast } from "@shared/hooks";
import {
  getErrorMessage,
  isApiError,
} from "@shared/api/interceptors/error-handler";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Label } from "@shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { FormValidationSummary } from "@shared/ui/form/FormValidationSummary";
import { FormSectionCard } from "@shared/ui/form-section-card";
import { formatDateTime } from "@shared/utils/dateUtils";
import { tripFiscalCopy } from "../../copy/tripFiscalCopy";
import { tripCargoToFormValues } from "../trip-cargos/tripCargoFormBridge";
import { resolveStopTimeDisplay } from "../../helpers/stopTimeDisplay";
import { resolveStopForMovement } from "../../utils/stopCargoCorrelation";
import { resolveCargoWhereLabel } from "./resolveCargoWhereLabel";
import { toFiscalStopDisplayOrder } from "./tripFiscalHelpers";
import {
  CargoMovementSheetProductSection,
  CargoMovementSheetQuantityWeightSection,
  CargoProductRequirementsSection,
} from "../../pages/create/components/cargo-movement";
import { CargoOptionalSection } from "../../pages/create/components/cargo-movement/CargoOptionalSection";
import {
  getMissingSectorRequiredFields,
  isHazmatRequired,
} from "../../pages/create/components/cargoRegulatory";
import {
  tripCargoSchema,
  type TripCargoFormValues,
} from "../../pages/create/components/validation";
import { V1_CARGO_PLACEHOLDER_CLIENT_SENTINEL } from "@features/trips/domain/v1CargoPlaceholderClient";
import { hasStopType } from "../trip-route/tripRouteDetailHelpers";
import {
  FiscalCorrectionReasonField,
  isFiscalCorrectionReasonValid,
} from "./sections/FiscalCorrectionReasonField";
import {
  formValuesToCreateCargoFiscalPayload,
  formValuesToPatchCargoFiscalPayload,
  formValuesToSubstitutionCargoCreate,
  formValuesToSubstitutionCargoPatch,
} from "./cargoFiscalFormBridge";
import {
  FISCAL_CORRECTION_SHEET_BODY_CLASS,
  FISCAL_CORRECTION_SHEET_CONTENT_CLASS,
  FISCAL_CORRECTION_SHEET_FOOTER_CLASS,
  FISCAL_CORRECTION_SHEET_HEADER_CLASS,
  FISCAL_CORRECTION_SHEET_PRIMARY_BUTTON_CLASS,
} from "./fiscalCorrectionSheetLayout";

const copy = tripFiscalCopy.postClose;

function buildEmptyCargoForm(): TripCargoFormValues {
  return {
    id: undefined,
    clientId: V1_CARGO_PLACEHOLDER_CLIENT_SENTINEL,
    description: "",
    weight: undefined,
    units: undefined,
    weightInKg: undefined,
    currency: "MXN",
    isInsured: false,
    declaredValue: undefined,
    aseguraCarga: undefined,
    polizaCarga: undefined,
    satProductCode: "",
    satProductDescription: "",
    satUnitCode: "H87",
    satUnitName: "Pieza",
    hazardousMaterial: false,
    requiresHazmat: false,
    hazardousMaterialCode: "",
    packagingType: "",
    packagingDescription: "",
    sectorRequirements: {},
    sectorCofepris: "",
    nombreIngredienteActivo: "",
    nomQuimico: "",
    denominacionGenericaProd: "",
    denominacionDistintivaProd: "",
    fabricante: "",
    fechaCaducidad: "",
    loteMedicamento: "",
    formaFarmaceutica: "",
    condicionesEspTransp: "",
    registroSanitarioFolioAutorizacion: "",
    permisoImportacion: "",
    folioImpoVucem: "",
    numCas: "",
    razonSocialEmpImp: "",
    numRegSanPlagCofepris: "",
    datosFabricante: "",
    datosFormulador: "",
    datosMaquilador: "",
    usoAutorizado: "",
    movements: [],
    notes: "",
    specialInstructions: "",
  };
}

function isEligibleStop(stop: TripStop): boolean {
  return stop.status !== StopStatus.SKIPPED;
}

function isPickupStop(stop: TripStop): boolean {
  return (
    isEligibleStop(stop) &&
    (hasStopType(stop.stopType, StopType.PICKUP) ||
      hasStopType(stop.stopType, StopType.ORIGIN))
  );
}

function isDeliveryStop(stop: TripStop): boolean {
  return (
    isEligibleStop(stop) &&
    (hasStopType(stop.stopType, StopType.DELIVERY) ||
      hasStopType(stop.stopType, StopType.DESTINATION))
  );
}

function stopPlaceLabel(stop: TripStop): string {
  const place =
    stop.locationName?.trim() ||
    [stop.city, stop.state].filter(Boolean).join(", ") ||
    stop.address ||
    "Sin lugar";
  // L-5: sequence_order ya es 1-based; no sumar +1.
  return `${toFiscalStopDisplayOrder(stop.sequenceOrder)} · ${place}`;
}

/** Con `times`, solo la hora registrada de ese movimiento; sin él, como venga. */
function stopActualTime(stop: TripStop, kind: "pickup" | "delivery"): string | null {
  const time = resolveStopTimeDisplay(
    stop,
    kind === "pickup" ? "departure" : "arrival",
  );
  if (time && time.state !== "registered") return null;
  const raw =
    time?.at ??
    (kind === "pickup"
      ? stop.actualDeparture ?? stop.actualArrival
      : stop.actualArrival ?? stop.actualDeparture);
  if (!raw) return null;
  try {
    const iso = raw instanceof Date ? raw.toISOString() : String(raw);
    return formatDateTime(iso);
  } catch {
    return null;
  }
}

function formatWeight(value: number): string {
  return Math.round(value).toLocaleString("es-MX");
}

export interface CargoFiscalCorrectionSheetProps {
  mode: "apply-now" | "defer";
  intent: "create" | "edit";
  tripId: string;
  tripCode: string;
  /** Instantáneo ISO leído al abrir el sheet. */
  expectedUpdatedAt: string;
  stops: readonly TripStop[];
  cargo?: TripCargo | null;
  /** Peso de otras cargas (kg) para el medidor. */
  otherCargosWeightKg?: number;
  vehicleCapacityKg?: number | null;
  vehicleUnitNumber?: string | null;
  /** Issues de readiness de esta carga → sección ámbar (V4). */
  highlightMissing?: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  onDeferSave?: (entry: TripCorrectionFormEntry) => void;
  /** Tras alta apply-now: mantener sheet abierto con formulario vacío. */
  onSavedAndAddAnother?: () => void;
  canExecute?: boolean;
  /** K-6: refresca viaje; puede devolver el nuevo expected_updated_at. */
  onReloadCurrent?: () => void | Promise<string | void>;
  /** K-9: valores ya corregidos (defer) para precargar al editar de nuevo. */
  deferredBaselineValues?: import("../../pages/create/components/validation").TripCargoFormValues | null;
  /** L-1: motivo de la corrección previa (defer) al editar de nuevo. */
  deferredReason?: string | null;
}

type SheetBodyProps = Omit<CargoFiscalCorrectionSheetProps, "open">;

function CargoFiscalCorrectionSheetBody({
  mode,
  intent,
  tripId,
  tripCode,
  expectedUpdatedAt,
  stops,
  cargo,
  otherCargosWeightKg = 0,
  vehicleCapacityKg = null,
  vehicleUnitNumber = null,
  highlightMissing = false,
  onOpenChange,
  onSuccess,
  onDeferSave,
  onSavedAndAddAnother,
  canExecute: canExecuteOverride,
  onReloadCurrent,
  deferredBaselineValues = null,
  deferredReason = null,
}: SheetBodyProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const canExecute =
    canExecuteOverride ?? hasPermission("trips_fiscal_edit", "execute");
  const isCreate = intent === "create";
  const sheetCopy = isCreate ? copy.addCargo : copy.correctCargo;

  // M-1: carga de referencia y versión esperada se fijan al abrir. Solo cambian con
  // «Ver datos actuales» o tras un guardado propio; los props vivos no las pisan.
  const [referenceCargo, setReferenceCargo] = useState(cargo);

  /** Formulario: precarga lo corregido (K-9). Diff de patch: siempre vs original (L-1). */
  const formBaseline = useMemo(
    () =>
      deferredBaselineValues ??
      (referenceCargo
        ? tripCargoToFormValues(referenceCargo)
        : buildEmptyCargoForm()),
    [referenceCargo, deferredBaselineValues],
  );
  const originalBaseline = useMemo(
    () => (referenceCargo ? tripCargoToFormValues(referenceCargo) : formBaseline),
    [referenceCargo, formBaseline],
  );

  const pickupStops = useMemo(() => stops.filter(isPickupStop), [stops]);
  const deliveryStops = useMemo(() => stops.filter(isDeliveryStop), [stops]);

  const singlePickup = pickupStops.length === 1 ? pickupStops[0] : null;
  const singleDelivery = deliveryStops.length === 1 ? deliveryStops[0] : null;

  const [pickupStopId, setPickupStopId] = useState<string>(
    singlePickup?.id ?? "",
  );
  const [deliveryStopId, setDeliveryStopId] = useState<string>(
    singleDelivery?.id ?? "",
  );
  const [pickupError, setPickupError] = useState<string | null>(null);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const [reason, setReason] = useState(deferredReason?.trim() ?? "");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const [expectedAt, setExpectedAt] = useState(expectedUpdatedAt);
  const [concurrentMode, setConcurrentMode] = useState(false);
  const [reloading, setReloading] = useState(false);
  const requirementsForceOpen = highlightMissing;

  const { submissionError, showOverlayError, clearOverlayError } =
    useOverlayMutationFeedback({
      // K-18: no «Error al timbrar» en corrección.
      errorTitle: copy.correctCargoErrorTitle,
      seeInlineCopy: tripFiscalCopy.overlayErrorSeeInline,
      toast,
    });

  // K-6/M-1: los props vivos solo se leen al pedir «Ver datos actuales»; nunca se aplican solos.
  const liveRef = useRef({ expectedUpdatedAt, cargo });
  useEffect(() => {
    liveRef.current = { expectedUpdatedAt, cargo };
  });

  const form = useForm<TripCargoFormValues>({
    // Zod input ≠ output: cast del resolver (misma pauta que CargoMovementSheet).
    resolver: zodResolver(tripCargoSchema) as Resolver<TripCargoFormValues>,
    defaultValues: formBaseline,
    mode: "onSubmit",
  });

  const {
    control,
    setValue,
    getValues,
    reset,
    trigger,
    formState: { errors, isSubmitted, dirtyFields },
  } = form;

  const weightInKgWatch = useWatch({ control, name: "weightInKg" });
  const hazardousMaterial = useWatch({ control, name: "hazardousMaterial" });
  const requiresHazmat = useWatch({ control, name: "requiresHazmat" });
  const sectorRequirements = useWatch({ control, name: "sectorRequirements" });
  const satProductCode = useWatch({ control, name: "satProductCode" });
  const sectorCofepris = useWatch({ control, name: "sectorCofepris" });
  const nombreIngredienteActivo = useWatch({
    control,
    name: "nombreIngredienteActivo",
  });
  const nomQuimico = useWatch({ control, name: "nomQuimico" });
  const denominacionGenericaProd = useWatch({
    control,
    name: "denominacionGenericaProd",
  });
  const denominacionDistintivaProd = useWatch({
    control,
    name: "denominacionDistintivaProd",
  });
  const fabricante = useWatch({ control, name: "fabricante" });
  const fechaCaducidad = useWatch({ control, name: "fechaCaducidad" });
  const loteMedicamento = useWatch({ control, name: "loteMedicamento" });
  const formaFarmaceutica = useWatch({ control, name: "formaFarmaceutica" });
  const condicionesEspTransp = useWatch({
    control,
    name: "condicionesEspTransp",
  });
  const registroSanitarioFolioAutorizacion = useWatch({
    control,
    name: "registroSanitarioFolioAutorizacion",
  });
  const permisoImportacion = useWatch({ control, name: "permisoImportacion" });
  const folioImpoVucem = useWatch({ control, name: "folioImpoVucem" });
  const numCas = useWatch({ control, name: "numCas" });
  const razonSocialEmpImp = useWatch({ control, name: "razonSocialEmpImp" });
  const numRegSanPlagCofepris = useWatch({
    control,
    name: "numRegSanPlagCofepris",
  });
  const datosFabricante = useWatch({ control, name: "datosFabricante" });
  const datosFormulador = useWatch({ control, name: "datosFormulador" });
  const datosMaquilador = useWatch({ control, name: "datosMaquilador" });
  const usoAutorizado = useWatch({ control, name: "usoAutorizado" });

  const missingSectorFields = useMemo(
    () =>
      getMissingSectorRequiredFields({
        requirements: sectorRequirements ?? {},
        values: {
          sectorCofepris,
          nombreIngredienteActivo,
          nomQuimico,
          denominacionGenericaProd,
          denominacionDistintivaProd,
          fabricante,
          fechaCaducidad,
          loteMedicamento,
          formaFarmaceutica,
          condicionesEspTransp,
          registroSanitarioFolioAutorizacion,
          permisoImportacion,
          folioImpoVucem,
          numCas,
          razonSocialEmpImp,
          numRegSanPlagCofepris,
          datosFabricante,
          datosFormulador,
          datosMaquilador,
          usoAutorizado,
        },
      }),
    [
      sectorRequirements,
      sectorCofepris,
      nombreIngredienteActivo,
      nomQuimico,
      denominacionGenericaProd,
      denominacionDistintivaProd,
      fabricante,
      fechaCaducidad,
      loteMedicamento,
      formaFarmaceutica,
      condicionesEspTransp,
      registroSanitarioFolioAutorizacion,
      permisoImportacion,
      folioImpoVucem,
      numCas,
      razonSocialEmpImp,
      numRegSanPlagCofepris,
      datosFabricante,
      datosFormulador,
      datosMaquilador,
      usoAutorizado,
      satProductCode,
      hazardousMaterial,
    ],
  );

  const hazmatRequired = isHazmatRequired({
    hazardousMaterial: Boolean(hazardousMaterial),
    requiresHazmat: Boolean(requiresHazmat),
  });
  const showHazmatFields = Boolean(hazardousMaterial) || hazmatRequired;

  const createMutation = useCreateCargoFiscal(tripId, {
    onSuccess: () => {
      toast({ variant: "success", title: copy.addCargo.successTitle });
      onSuccess?.();
    },
    onError: (error) => handleMutationError(error),
  });

  const patchMutation = usePatchCargoFiscal(tripId, cargo?.id ?? "", {
    onSuccess: () => {
      toast({ variant: "success", title: copy.correctCargo.successTitle });
      onSuccess?.();
      onOpenChange(false);
    },
    onError: (error) => handleMutationError(error),
  });

  const isPending = createMutation.isPending || patchMutation.isPending;

  function handleMutationError(error: unknown) {
    if (isApiError(error) && error.code === "TRIP_CHANGED_CONCURRENTLY") {
      setConcurrentMode(true);
      showOverlayError(copy.concurrent.body);
      return;
    }
    if (isApiError(error) && error.code === "CARGO_STOP_AMBIGUOUS") {
      setPickupError(copy.whereSection.pickupRequired);
      setDeliveryError(copy.whereSection.deliveryRequired);
      showOverlayError(getErrorMessage(error));
      return;
    }
    // K-17: error inesperado visible (no solo consola).
    showOverlayError(getErrorMessage(error));
  }

  const projectedWeight =
    otherCargosWeightKg +
    (typeof weightInKgWatch === "number" ? weightInKgWatch : 0);
  const hasCapacity = vehicleCapacityKg != null && vehicleCapacityKg > 0;
  const wouldExceedCapacity =
    hasCapacity &&
    typeof weightInKgWatch === "number" &&
    weightInKgWatch > 0 &&
    projectedWeight > vehicleCapacityKg;
  const isNearCapacityProjection =
    hasCapacity &&
    typeof weightInKgWatch === "number" &&
    weightInKgWatch > 0 &&
    !wouldExceedCapacity &&
    projectedWeight / vehicleCapacityKg! >= 0.9;
  const availableKg = hasCapacity
    ? vehicleCapacityKg! - otherCargosWeightKg
    : null;

  const validationMessages = useMemo(() => {
    const messages: string[] = [];
    for (const key of Object.keys(errors)) {
      const msg = (errors as Record<string, { message?: string }>)[key]
        ?.message;
      if (msg) messages.push(msg);
    }
    if (pickupError) messages.push(pickupError);
    if (deliveryError) messages.push(deliveryError);
    if (reasonError) messages.push(reasonError);
    return messages;
  }, [errors, pickupError, deliveryError, reasonError]);

  const resolveStopsForCreate = (): {
    pickupStopId?: string;
    deliveryStopId?: string;
  } | null => {
    if (!isCreate) return {};
    const pickup = singlePickup?.id ?? pickupStopId;
    const delivery = singleDelivery?.id ?? deliveryStopId;
    let ok = true;
    if (pickupStops.length > 1 && !pickup) {
      setPickupError(copy.whereSection.pickupRequired);
      ok = false;
    }
    if (deliveryStops.length > 1 && !delivery) {
      setDeliveryError(copy.whereSection.deliveryRequired);
      ok = false;
    }
    if (!ok) return null;
    return {
      pickupStopId: pickup || undefined,
      deliveryStopId: delivery || undefined,
    };
  };

  /** Pide datos frescos y devuelve la versión viva del viaje (caché; si no, el prop vivo). */
  const fetchLiveVersion = async (): Promise<string> => {
    let next: string | void | undefined;
    if (onReloadCurrent) {
      next = await onReloadCurrent();
    } else {
      await queryClient.refetchQueries({
        queryKey: tripQueryKeys.detail(tripId),
      });
      await queryClient.refetchQueries({
        queryKey: tripQueryKeys.cargos(tripId),
      });
      const trip = queryClient.getQueryData<{ updatedAt?: Date | string }>(
        tripQueryKeys.detail(tripId),
      );
      if (trip?.updatedAt) {
        next =
          typeof trip.updatedAt === "string"
            ? trip.updatedAt
            : trip.updatedAt.toISOString();
      }
    }
    return typeof next === "string" && next.trim()
      ? next
      : liveRef.current.expectedUpdatedAt;
  };

  const handleReloadCurrent = async () => {
    setReloading(true);
    try {
      const nextExpected = await fetchLiveVersion();
      if (nextExpected) setExpectedAt(nextExpected);
      // K-6b: refrescar campos no tocados desde la carga viva; conservar dirty.
      if (!isCreate && cargo?.id) {
        const cachedCargos = queryClient.getQueryData<TripCargo[]>(
          tripQueryKeys.cargos(tripId),
        );
        const freshCargo =
          cachedCargos?.find((item) => item.id === cargo.id) ??
          liveRef.current.cargo ??
          cargo;
        // M-1: la carga de referencia pasa a ser la recargada; el diff se calcula contra ella.
        setReferenceCargo(freshCargo);
        const serverValues = tripCargoToFormValues(freshCargo);
        const current = getValues();
        const merged = { ...serverValues } as TripCargoFormValues;
        for (const key of Object.keys(dirtyFields) as (keyof TripCargoFormValues)[]) {
          if (dirtyFields[key]) {
            (merged as Record<string, unknown>)[key as string] = current[key];
          }
        }
        reset(merged, { keepDirty: true, keepTouched: true });
      }
      setConcurrentMode(false);
      clearOverlayError();
    } catch (error) {
      showOverlayError(getErrorMessage(error));
    } finally {
      setReloading(false);
    }
  };

  const buildDeferEntry = (
    values: TripCargoFormValues,
    stopIds: { pickupStopId?: string; deliveryStopId?: string },
  ): TripCorrectionFormEntry | null => {
    if (isCreate) {
      return {
        trip_id: tripId,
        reason: reason.trim(),
        cargo: formValuesToSubstitutionCargoCreate(values, stopIds) as TripCorrectionFormEntry["cargo"],
      };
    }
    if (!cargo?.id) return null;
    // L-1: diff vs carga original del viaje (no vs lo ya corregido en defer).
    const patchCargo = formValuesToSubstitutionCargoPatch(
      values,
      originalBaseline,
      cargo.id,
    );
    if (!patchCargo) return null;
    return {
      trip_id: tripId,
      reason: reason.trim(),
      cargo: patchCargo as TripCorrectionFormEntry["cargo"],
    };
  };

  const submit = async (andAnother: boolean) => {
    clearOverlayError();
    setPickupError(null);
    setDeliveryError(null);
    setReasonError(null);

    const ok = await trigger();
    if (!isFiscalCorrectionReasonValid(reason)) {
      setReasonError(copy.reason.tooShort);
      return;
    }
    const stopIds = resolveStopsForCreate();
    if (!ok || stopIds === null) return;

    const values = getValues();

    if (mode === "defer") {
      const entry = buildDeferEntry(values, stopIds);
      if (!entry) {
        showOverlayError("No hay cambios fiscales en la carga.");
        return;
      }
      onDeferSave?.(entry);
      onOpenChange(false);
      return;
    }

    if (isCreate) {
      const payload = formValuesToCreateCargoFiscalPayload(values, {
        reason: reason.trim(),
        expectedUpdatedAt: expectedAt,
        pickupStopId: stopIds.pickupStopId,
        deliveryStopId: stopIds.deliveryStopId,
      });
      await createMutation.mutateAsync(payload);
      if (andAnother) {
        // M-1: tras un guardado propio la versión esperada avanza; si falla la lectura,
        // queda la anterior y el siguiente guardado pedirá «Ver datos actuales».
        try {
          setExpectedAt(await fetchLiveVersion());
        } catch {
          /* se conserva la versión previa */
        }
        form.reset(buildEmptyCargoForm());
        setReason("");
        onSavedAndAddAnother?.();
        return;
      }
      onOpenChange(false);
      return;
    }

    const patch = formValuesToPatchCargoFiscalPayload(values, originalBaseline, {
      reason: reason.trim(),
      expectedUpdatedAt: expectedAt,
    });
    if (!patch) {
      showOverlayError("No hay cambios fiscales en la carga.");
      return;
    }
    await patchMutation.mutateAsync(patch);
  };

  const editWhereLabel = useMemo(() => {
    if (isCreate) return null;
    const pickupMv = cargo?.movements?.find((m) => m.movementType === "pickup");
    const deliveryMv = cargo?.movements?.find(
      (m) => m.movementType === "delivery",
    );
    // K-12: resolver por stopId o stopIndex; fallback a única recogida/entrega.
    let pickup = pickupMv
      ? resolveStopForMovement(pickupMv, stops) ??
        stops.find((s) => s.id === pickupMv.stopId) ??
        null
      : null;
    let delivery = deliveryMv
      ? resolveStopForMovement(deliveryMv, stops) ??
        stops.find((s) => s.id === deliveryMv.stopId) ??
        null
      : null;
    if (!pickup && singlePickup) pickup = singlePickup;
    if (!delivery && singleDelivery) delivery = singleDelivery;
    return resolveCargoWhereLabel(
      pickup ? stopPlaceLabel(pickup) : null,
      delivery ? stopPlaceLabel(delivery) : null,
    );
  }, [isCreate, cargo, stops, singlePickup, singleDelivery]);

  if (!canExecute) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <SheetHeader className={FISCAL_CORRECTION_SHEET_HEADER_CLASS}>
          <SheetTitle>{sheetCopy.title}</SheetTitle>
        </SheetHeader>
        <div className={FISCAL_CORRECTION_SHEET_BODY_CLASS}>
          <p className="text-sm text-muted-foreground">
            Tu rol no permite corregir cargas del viaje.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <SheetHeader className={FISCAL_CORRECTION_SHEET_HEADER_CLASS}>
        <p className="text-xs text-muted-foreground">
          {isCreate
            ? copy.addCargo.context(tripCode)
            : copy.correctCargo.context(
                tripCode,
                cargo?.description?.trim() || "Carga",
              )}
        </p>
        <SheetTitle className="pr-8">{sheetCopy.title}</SheetTitle>
        <SheetDescription>{sheetCopy.description}</SheetDescription>
      </SheetHeader>

      {/* N-2: el aviso concurrente no va en el cuerpo con scroll; si la persona
          está al final del formulario, «Ver datos actuales» seguiría fuera de vista. */}
      {concurrentMode && submissionError ? (
        <div
          className="shrink-0 border-b px-6 py-3"
          data-testid="cargo-fiscal-concurrent-notice"
        >
          <Alert variant="destructive">
            <AlertTitle>{copy.concurrent.title}</AlertTitle>
            <AlertDescription className="select-text whitespace-pre-wrap break-words">
              {submissionError}
            </AlertDescription>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-3"
              disabled={reloading}
              onClick={() => void handleReloadCurrent()}
            >
              {copy.concurrent.reload}
            </Button>
          </Alert>
        </div>
      ) : null}

      <div
        className={FISCAL_CORRECTION_SHEET_BODY_CLASS}
        data-testid="cargo-fiscal-correction-body"
      >
        {submissionError && !concurrentMode ? (
          <Alert variant="destructive">
            <AlertTitle>{copy.correctCargoErrorTitle}</AlertTitle>
            <AlertDescription className="select-text whitespace-pre-wrap break-words">
              {submissionError}
            </AlertDescription>
          </Alert>
        ) : null}

        {isSubmitted && validationMessages.length > 0 ? (
          <FormValidationSummary messages={validationMessages} />
        ) : null}

        {highlightMissing ? (
          <Alert className="border-warning/50 bg-warning/5">
            <AlertTitle className="text-warning-foreground">
              Falta un dato para timbrar
            </AlertTitle>
            <AlertDescription>
              Completa los requisitos del producto marcados abajo.
            </AlertDescription>
          </Alert>
        ) : null}

        <CargoOptionalSection
          title="Requisitos del producto"
          summary={
            missingSectorFields.length > 0 || showHazmatFields
              ? "Completa los datos exigidos por el producto"
              : "El producto no exige datos extra"
          }
          forceOpen={requirementsForceOpen || missingSectorFields.length > 0}
          tone={
            highlightMissing || missingSectorFields.length > 0
              ? "warning"
              : "default"
          }
          defaultOpen={highlightMissing}
        >
          <CargoProductRequirementsSection
            control={control}
            sectorRequirements={sectorRequirements ?? {}}
            missingSectorFields={missingSectorFields}
            showHazmatFields={showHazmatFields}
            hazardousMaterial={Boolean(hazardousMaterial)}
            hazmatSwitchDisabled={hazmatRequired}
            onHazmatChange={(checked) =>
              setValue("hazardousMaterial", checked, { shouldDirty: true })
            }
            catalogHint={null}
            catalogRequirementUnknown={false}
          />
        </CargoOptionalSection>

        <CargoMovementSheetProductSection
          control={control}
          setValue={setValue}
          getValues={getValues}
        />

        <CargoMovementSheetQuantityWeightSection
          control={control}
          setValue={setValue}
          wouldExceedCapacity={wouldExceedCapacity}
          isNearCapacityProjection={isNearCapacityProjection}
          vehicleCapacityKg={vehicleCapacityKg ?? undefined}
          vehicleUnitNumber={vehicleUnitNumber}
          projectedWeight={projectedWeight}
          availableKg={availableKg}
          formatWeight={formatWeight}
        />

        <FormSectionCard
          title={copy.whereSection.title}
          contentClassName="space-y-3"
        >
          {isCreate ? (
            <>
              <p className="text-xs text-muted-foreground">
                {copy.whereSection.hint}
              </p>
              {singlePickup ? (
                <p className="text-sm">
                  <span className="font-medium">
                    {copy.whereSection.pickupLabel} ·{" "}
                  </span>
                  {stopPlaceLabel(singlePickup)}
                  {stopActualTime(singlePickup, "pickup")
                    ? ` · ${stopActualTime(singlePickup, "pickup")}`
                    : ""}
                </p>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="cargo-fiscal-pickup">
                    {copy.whereSection.pickupLabel}
                  </Label>
                  <Select
                    value={pickupStopId || undefined}
                    onValueChange={(value) => {
                      setPickupStopId(value);
                      setPickupError(null);
                    }}
                  >
                    <SelectTrigger id="cargo-fiscal-pickup">
                      <SelectValue placeholder="Selecciona recogida" />
                    </SelectTrigger>
                    <SelectContent>
                      {pickupStops.map((stop) => (
                        <SelectItem key={stop.id} value={stop.id}>
                          {stopPlaceLabel(stop)}
                          {stopActualTime(stop, "pickup")
                            ? ` · ${stopActualTime(stop, "pickup")}`
                            : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {pickupError ? (
                    <p className="text-xs text-destructive">{pickupError}</p>
                  ) : null}
                </div>
              )}
              {singleDelivery ? (
                <p className="text-sm">
                  <span className="font-medium">
                    {copy.whereSection.deliveryLabel} ·{" "}
                  </span>
                  {stopPlaceLabel(singleDelivery)}
                  {stopActualTime(singleDelivery, "delivery")
                    ? ` · ${stopActualTime(singleDelivery, "delivery")}`
                    : ""}
                </p>
              ) : (
                <div className="space-y-2">
                  <Label htmlFor="cargo-fiscal-delivery">
                    {copy.whereSection.deliveryLabel}
                  </Label>
                  <Select
                    value={deliveryStopId || undefined}
                    onValueChange={(value) => {
                      setDeliveryStopId(value);
                      setDeliveryError(null);
                    }}
                  >
                    <SelectTrigger id="cargo-fiscal-delivery">
                      <SelectValue placeholder="Selecciona entrega" />
                    </SelectTrigger>
                    <SelectContent>
                      {deliveryStops.map((stop) => (
                        <SelectItem key={stop.id} value={stop.id}>
                          {stopPlaceLabel(stop)}
                          {stopActualTime(stop, "delivery")
                            ? ` · ${stopActualTime(stop, "delivery")}`
                            : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {deliveryError ? (
                    <p className="text-xs text-destructive">{deliveryError}</p>
                  ) : null}
                </div>
              )}
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{editWhereLabel}</p>
          )}
        </FormSectionCard>

        <FiscalCorrectionReasonField
          id="cargo-fiscal-reason"
          value={reason}
          onChange={setReason}
          error={reasonError}
          label={copy.reason.label}
          placeholder={copy.reason.placeholder}
          onBlur={() => {
            if (reason.trim().length > 0 && !isFiscalCorrectionReasonValid(reason)) {
              setReasonError(copy.reason.tooShort);
            }
          }}
        />
        <p className="text-xs text-muted-foreground">{copy.reason.hint}</p>

        <div className="space-y-2 rounded-lg border bg-muted/30 p-3">
          <p className="text-sm font-medium">{copy.impact.title}</p>
          <ul className="space-y-2 text-sm">
            {isCreate ? (
              <>
                <li className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <span>{copy.impact.cargoDelivered}</span>
                </li>
                <li className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                  <span>{copy.impact.cargoInCp}</span>
                </li>
              </>
            ) : (
              <li className="flex gap-2">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                <span>{copy.impact.cargoEditInCp}</span>
              </li>
            )}
            <li className="flex gap-2 text-muted-foreground">
              <Minus className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{copy.impact.cargoNoOps}</span>
            </li>
          </ul>
        </div>
      </div>

      <SheetFooter className={FISCAL_CORRECTION_SHEET_FOOTER_CLASS}>
        <Button
          type="button"
          variant="outline"
          className={FISCAL_CORRECTION_SHEET_PRIMARY_BUTTON_CLASS}
          disabled={isPending}
          onClick={() => onOpenChange(false)}
        >
          {copy.cancel}
        </Button>
        {isCreate && mode === "apply-now" ? (
          <Button
            type="button"
            variant="outline"
            className={FISCAL_CORRECTION_SHEET_PRIMARY_BUTTON_CLASS}
            disabled={isPending}
            onClick={() => void submit(true)}
          >
            {copy.addCargo.submitAndAnother}
          </Button>
        ) : null}
        <Button
          type="button"
          className={FISCAL_CORRECTION_SHEET_PRIMARY_BUTTON_CLASS}
          disabled={isPending}
          onClick={() => void submit(false)}
        >
          {isCreate ? copy.addCargo.submit : copy.correctCargo.submit}
        </Button>
      </SheetFooter>
    </div>
  );
}

export function CargoFiscalCorrectionSheet({
  open,
  cargo,
  intent,
  ...props
}: CargoFiscalCorrectionSheetProps) {
  if (intent === "edit" && cargo && (cargo.status === CargoStatus.CANCELLED || cargo.status === CargoStatus.RETURNED)) {
    return null;
  }

  return (
    <Sheet open={open} onOpenChange={props.onOpenChange}>
      <SheetContent side="right" className={FISCAL_CORRECTION_SHEET_CONTENT_CLASS}>
        {open ? (
          // K-6: versión fuera de la key — conservar capturado al refrescar.
          <CargoFiscalCorrectionSheetBody
            key={`${intent}-${cargo?.id ?? "new"}`}
            intent={intent}
            cargo={cargo}
            {...props}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
