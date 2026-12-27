/**
 * Conexión del panel «¿Qué quieres hacer?» con los datos del viaje.
 *
 * Pura: recibe el viaje, los permisos y las consultas que ya hace la página, y
 * devuelve el estado del panel. Solo hay acciones con los datos completos: sin
 * cargas o facturas confirmadas el panel afirmaría algo que no sabe.
 */

import {
  CargoStatus,
  TripStatus,
  type Trip,
  type TripCargo,
  type TripLinkedInvoice,
  type TripRevenueSplit,
  type TripStatusType,
} from "@features/trips/domain";
import { resolvePostCloseCorrection } from "../components/trip-fiscal/resolvePostCloseCorrection";
import { canUpsertTripRevenueSplit } from "../components/trip-fiscal/tripFiscalHelpers";
import { resolveFalseTripBlockCode } from "../components/trip-tracking/canDeclareFalseTrip";
import { formatCurrency } from "../uiHelpers";
import {
  resolveTripQuickActions,
  type TripQuickAction,
  type TripQuickActionsContext,
} from "./resolveTripQuickActions";

export type TripQuickActionsState = "loading" | "error" | "ready";

export type TripQuickActionsPanel = {
  readonly state: TripQuickActionsState;
  /** Vacía mientras `state` no sea `ready`. */
  readonly actions: readonly TripQuickAction[];
};

/** Lo que se usa de una consulta de React Query. */
export type TripQuickActionsQuery<T> = {
  readonly data: T | undefined;
  readonly isSuccess: boolean;
  readonly isError: boolean;
  readonly isFetching: boolean;
  /** Petición detenida por falta de conexión. */
  readonly isPaused: boolean;
};

export type TripQuickActionsPanelInput = {
  readonly trip: Pick<
    Trip,
    | "status"
    | "stops"
    | "operationalOutcome"
    | "cfdiEmissionIntent"
    | "invoicing"
  >;
  readonly cargos: TripQuickActionsQuery<readonly TripCargo[]>;
  readonly linkedInvoices: TripQuickActionsQuery<readonly TripLinkedInvoice[]>;
  readonly revenueSplit: TripQuickActionsQuery<Pick<
    TripRevenueSplit,
    "status"
  > | null>;
  readonly routeReady: boolean;
  readonly canCreateFreightInvoice: boolean;
  /** Factura principal; `null` mientras carga, si falla o si no se consulta. */
  readonly invoice: {
    readonly canSubstitute: boolean;
    readonly totalPaid: number;
    readonly hasOpenReplacement: boolean;
  } | null;
  readonly permissions: TripQuickActionsContext["permissions"] & {
    /** Ve la pestaña Costos, donde se cambia la tarifa. */
    readonly readCosts: boolean;
    /** `trips_fiscal_edit.execute`. */
    readonly executeFiscalEdit: boolean;
  };
  readonly access: Omit<
    TripQuickActionsContext["access"],
    "canCorrectBeforeStamp" | "expenseWindowUntilLabel"
  > & {
    readonly expenseWindowClosesAt: Date | null;
  };
};

/** La página usa la misma condición para activar la consulta. */
export function needsTripQuickActionsLinkedInvoices(
  status: TripStatusType | undefined,
  canExecuteFiscalEdit: boolean,
): boolean {
  return status === TripStatus.COMPLETED && canExecuteFiscalEdit;
}

function resolveState({
  trip,
  cargos,
  linkedInvoices,
  revenueSplit,
  permissions,
}: TripQuickActionsPanelInput): TripQuickActionsState {
  const isCancelled = trip.status === TripStatus.CANCELLED;
  const required: TripQuickActionsQuery<unknown>[] = [];
  if (!isCancelled) required.push(cargos);
  if (
    needsTripQuickActionsLinkedInvoices(
      trip.status,
      permissions.executeFiscalEdit,
    )
  ) {
    required.push(linkedInvoices);
  }
  // En falso y «Sin factura» la página no consulta el reparto.
  if (
    !isCancelled &&
    trip.invoicing.hasActiveSplit &&
    permissions.createInvoice &&
    trip.operationalOutcome !== "false_trip" &&
    trip.cfdiEmissionIntent !== "sin_cfdi_efectivo"
  ) {
    required.push(revenueSplit);
  }

  if (required.some((query) => query.isError && !query.isFetching)) {
    return "error";
  }
  // En ruta la página vuelve a pedir las cargas al abrir. Las guardadas no
  // bastan: una devuelta o entregada impide el viaje en falso, que no se reabre.
  if (trip.status === TripStatus.IN_PROGRESS) {
    if (cargos.isPaused) return "error";
    if (cargos.isFetching) return "loading";
  }
  return required.every((query) => query.isSuccess) ? "ready" : "loading";
}

export function buildTripQuickActionsPanel(
  input: TripQuickActionsPanelInput,
): TripQuickActionsPanel {
  const state = resolveState(input);
  if (state !== "ready") return { state, actions: [] };

  const { trip, permissions, access, invoice } = input;
  const { expenseWindowClosesAt, ...tripAccess } = access;
  const cargos = input.cargos.data ?? [];

  const actions = resolveTripQuickActions({
    status: trip.status,
    isFalseTrip: trip.operationalOutcome === "false_trip",
    isSinFactura: trip.cfdiEmissionIntent === "sin_cfdi_efectivo",
    invoicing: trip.invoicing,
    cargoCount: cargos.filter((cargo) => cargo.status !== CargoStatus.CANCELLED)
      .length,
    routeReady: input.routeReady,
    hasArrival: (trip.stops ?? []).some((stop) => stop.actualArrival != null),
    hasDeliveredCargo: cargos.some(
      (cargo) => cargo.status === CargoStatus.DELIVERED,
    ),
    hasReturnedCargo: cargos.some(
      (cargo) => cargo.status === CargoStatus.RETURNED,
    ),
    falseTripBlockCode: resolveFalseTripBlockCode({
      tripStatus: trip.status,
      stops: trip.stops ?? [],
      cargos,
      hasActiveRevenueSplit: trip.invoicing.hasActiveSplit,
      cfdiEmissionIntent: trip.cfdiEmissionIntent,
      operationalOutcome: trip.operationalOutcome,
    }),
    hasDraftSplit: input.revenueSplit.data?.status === "draft",
    splitAllowed: canUpsertTripRevenueSplit(trip).allowed,
    canCreateFreightInvoice: input.canCreateFreightInvoice,
    invoice: invoice
      ? {
          canSubstitute: invoice.canSubstitute,
          totalPaidLabel:
            invoice.totalPaid > 0 ? formatCurrency(invoice.totalPaid) : null,
          hasOpenReplacement: invoice.hasOpenReplacement,
        }
      : null,
    permissions,
    access: {
      ...tripAccess,
      canEditBaseRate: access.canEditBaseRate && permissions.readCosts,
      /** Misma regla que la pestaña Cargas tras el cierre (paquete de dominio). */
      canCorrectBeforeStamp:
        resolvePostCloseCorrection({
          type: "cargo_fiscal",
          tripStatus: trip.status,
          operationalOutcome: trip.operationalOutcome,
          cfdiEmissionIntent: trip.cfdiEmissionIntent,
          hasActiveSplit: trip.invoicing.hasActiveSplit,
          canExecuteFiscalEdit: permissions.executeFiscalEdit,
          canAdminManagerFiscal: permissions.substituteInvoice,
          invoicesLoading: false,
          linkedInvoices: input.linkedInvoices.data ?? [],
        }).kind === "apply_now",
      expenseWindowUntilLabel:
        expenseWindowClosesAt?.toLocaleDateString("es-MX", {
          day: "numeric",
          month: "long",
          timeZone: "America/Mexico_City",
        }) ?? null,
    },
  });
  return { state, actions };
}
