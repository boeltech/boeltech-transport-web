import {

  TRIP_EXPENSE_POST_CLOSE_WINDOW_DAYS,

  canAppendTripCargo,

  canAppendTripStops,

  canCreateTripExpense,

  canEditTrip,

  canManageTripExpenses,

  canMutatePendingTripExpense,

  canMutateTripBaseRate,

  canReassignTripFleet,

  canReplanPendingTripStops,

  isTripExpensePostCloseWindowOpen,

  type TripStatusType,

} from "@features/trips";
import type { TripChangePolicy } from "@features/trips/domain";

import { ROLES, type UserRole } from "@shared/constants/roles";

import {
  resolveTripChangeControl,
  type TripChangeControlState,
} from "./resolveTripChangeControl";



/** Roles con CTA de alta post-cierre visible (PD-E; UI-only). */

const POST_CLOSE_EXPENSE_CREATE_ROLES = new Set<UserRole>([

  ROLES.ADMIN,

  ROLES.MANAGER,

  ROLES.ACCOUNTANT,

]);



export interface TripDetailAccessPermissions {

  canUpdateTrip: boolean;

  canCreateExpense: boolean;

  canUpdateExpense: boolean;

  canDeleteExpense: boolean;

  /** Instantánea de cierre (`trip.actualArrival`). */

  closedAt?: Date | string | null;

  now?: Date | string;

  /**

   * Rol del usuario para gates UI (PD-E: ocultar CTA alta a operator post-cierre).

   * No sustituye RBAC API.

   */

  role?: UserRole | string | null;

  /**
   * M2 — política del motor. Si viene, los controles operativos salen de
   * `types[tipo].outcome`. Ausente = reglas actuales (motor apagado).
   */
  changePolicy?: TripChangePolicy | null;

}



export interface TripDetailAccess {

  canEditStructural: boolean;

  /**
   * Programación (salida/llegada). Con motor: `controls.schedule` allowed/defer.
   * Sin motor: equivale a {@link canEditStructural}.
   */
  canEditSchedule: boolean;

  /** ADR-0093 PD1 — independiente de structural. */

  canEditBaseRate: boolean;

  /**
   * Clase de ruta (`route_type`): editable con trips.update hasta paid_lock (CEO-1).
   * El API responde 409 si ya hay liquidación pagada.
   */
  canEditRouteType: boolean;

  canAppendCargo: boolean;

  /**

   * ADR-0093 E1 — gate principal mid-trip de ruta (replan pending).

   */

  canReplanPendingStops: boolean;

  /**

   * @deprecated E1 — path de producto mid-trip = {@link canReplanPendingStops}.

   * Se mantiene por compat; no usar como gate de Tab Ruta.

   */

  canAppendStops: boolean;

  canReassignFleet: boolean;

  /** Alta de gastos (pre-cierre vía trips.update; post-cierre vía expenses.create + ventana). */

  canCreateExpenses: boolean;

  /**
   * Gate de página para editar gastos (RBAC + estado/ventana del viaje).
   * La UI reevalúa cada gasto con su estado (`canMutatePendingTripExpense`).
   */

  canUpdatePendingExpenses: boolean;

  /** Eliminar gastos pendientes: `expenses.delete` (pre- y post-cierre). */

  canDeletePendingExpenses: boolean;

  /**
   * ADR-0099 TEC-5: gate para corregir un gasto devuelto (sin ventana
   * post-cierre). La fila lo reevalúa con `returnedForCorrection`.
   */
  canUpdateReturnedExpenses: boolean;

  canDeleteReturnedExpenses: boolean;

  /**

   * Compat: hay alguna mutación de gastos habilitada.

   * @deprecated Prefer canCreateExpenses / canUpdatePendingExpenses / canDeletePendingExpenses.

   */

  canManageExpenses: boolean;

  /** Viaje completed y ventana post-cierre abierta. */

  expenseWindowOpen: boolean;

  /** Viaje completed y ventana ya cerrada (o sin closedAt). */

  expenseWindowClosed: boolean;

  /** Límite superior de la ventana (closedAt + 30d), si aplica. */

  expenseWindowClosesAt: Date | null;

  /**
   * Controles del motor (M2). Con motor apagado, `outcome: "legacy"` y los
   * booleanos de arriba mandan.
   */
  controls: {
    routeReplace: TripChangeControlState;
    routeReplan: TripChangeControlState;
    schedule: TripChangeControlState;
    fleet: TripChangeControlState;
    rate: TripChangeControlState;
    cargo: TripChangeControlState;
    routeType: TripChangeControlState;
  };

}



function toDate(value: Date | string | null | undefined): Date | null {

  if (value == null) return null;

  const date = typeof value === "string" ? new Date(value) : value;

  return Number.isNaN(date.getTime()) ? null : date;

}



function computeWindowClosesAt(

  closedAt: Date | string | null | undefined,

): Date | null {

  const closed = toDate(closedAt);

  if (!closed) return null;

  const deadline = new Date(closed.getTime());

  deadline.setUTCDate(deadline.getUTCDate() + TRIP_EXPENSE_POST_CLOSE_WINDOW_DAYS);

  return deadline;

}



function allowsPostCloseExpenseCreateUi(

  role: UserRole | string | null | undefined,

): boolean {

  if (role == null) return false;

  return POST_CLOSE_EXPENSE_CREATE_ROLES.has(role as UserRole);

}



export function getTripDetailAccess(

  status: TripStatusType | undefined,

  permissions: TripDetailAccessPermissions | boolean,

): TripDetailAccess {

  const emptyControls = {
    routeReplace: resolveTripChangeControl(null, "route_replace"),
    routeReplan: resolveTripChangeControl(null, "route_replan"),
    schedule: resolveTripChangeControl(null, "schedule"),
    fleet: resolveTripChangeControl(null, "fleet"),
    rate: resolveTripChangeControl(null, "rate"),
    cargo: resolveTripChangeControl(null, "cargo"),
    routeType: resolveTripChangeControl(null, "route_type"),
  };

  const empty: TripDetailAccess = {

    canEditStructural: false,

    canEditSchedule: false,

    canEditBaseRate: false,

    canEditRouteType: false,

    canAppendCargo: false,

    canReplanPendingStops: false,

    canAppendStops: false,

    canReassignFleet: false,

    canCreateExpenses: false,

    canUpdatePendingExpenses: false,

    canDeletePendingExpenses: false,

    canUpdateReturnedExpenses: false,

    canDeleteReturnedExpenses: false,

    canManageExpenses: false,

    expenseWindowOpen: false,

    expenseWindowClosed: false,

    expenseWindowClosesAt: null,

    controls: emptyControls,

  };



  if (!status) return empty;



  // Compat firma antigua: getTripDetailAccess(status, canUpdateTrip: boolean)

  const perms: TripDetailAccessPermissions =

    typeof permissions === "boolean"

      ? {

          canUpdateTrip: permissions,

          canCreateExpense: permissions,

          canUpdateExpense: permissions,

          canDeleteExpense: permissions,

        }

      : permissions;



  const closedAt = perms.closedAt ?? null;

  const now = perms.now;

  const windowClosesAt = computeWindowClosesAt(closedAt);

  const isCompleted = status === "completed";

  const expenseWindowOpen =

    isCompleted && isTripExpensePostCloseWindowOpen(closedAt, now);

  const expenseWindowClosed = isCompleted && !expenseWindowOpen;



  const changePolicy = perms.changePolicy;
  const controls = {
    routeReplace: resolveTripChangeControl(changePolicy, "route_replace"),
    routeReplan: resolveTripChangeControl(changePolicy, "route_replan"),
    schedule: resolveTripChangeControl(changePolicy, "schedule"),
    fleet: resolveTripChangeControl(changePolicy, "fleet"),
    rate: resolveTripChangeControl(changePolicy, "rate"),
    cargo: resolveTripChangeControl(changePolicy, "cargo"),
    routeType: resolveTripChangeControl(changePolicy, "route_type"),
  };

  const engineOn = changePolicy != null;

  let canEditStructural = perms.canUpdateTrip && canEditTrip(status);
  /** Sin motor: programación ≡ structural (legacy). */
  let canEditSchedule = canEditStructural;
  let canEditBaseRate = perms.canUpdateTrip && canMutateTripBaseRate(status);
  /** Hasta paid_lock (gate en API); UI muestra editor y maneja 409. */
  let canEditRouteType = perms.canUpdateTrip;
  let canAppendCargo = perms.canUpdateTrip && canAppendTripCargo(status);
  let canReplanPendingStops =
    perms.canUpdateTrip && canReplanPendingTripStops(status);
  /** @deprecated Compat — no gate de Tab Ruta mid-trip. */
  let canAppendStops = perms.canUpdateTrip && canAppendTripStops(status);
  let canReassignFleet = perms.canUpdateTrip && canReassignTripFleet(status);

  if (engineOn && perms.canUpdateTrip) {
    // Con motor: los booleanos reflejan «activo» (allowed/defer). blocked
    // permanece visible vía controls.*.visible/enabled; no redefinir canEdit*=true.
    canEditStructural =
      controls.routeReplace.visible &&
      (controls.routeReplace.outcome === "allowed" ||
        controls.routeReplace.outcome === "defer");
    canEditSchedule =
      controls.schedule.visible &&
      (controls.schedule.outcome === "allowed" ||
        controls.schedule.outcome === "defer");
    canEditBaseRate =
      controls.rate.visible &&
      (controls.rate.outcome === "allowed" || controls.rate.outcome === "defer");
    canEditRouteType =
      controls.routeType.visible &&
      (controls.routeType.outcome === "allowed" ||
        controls.routeType.outcome === "defer");
    canAppendCargo =
      controls.cargo.visible &&
      (controls.cargo.outcome === "allowed" ||
        controls.cargo.outcome === "defer");
    canReplanPendingStops =
      controls.routeReplan.visible &&
      (controls.routeReplan.outcome === "allowed" ||
        controls.routeReplan.outcome === "defer");
    canAppendStops = canReplanPendingStops;
    canReassignFleet =
      controls.fleet.visible &&
      (controls.fleet.outcome === "allowed" ||
        controls.fleet.outcome === "defer");
  }



  let canCreateExpenses = false;

  let canUpdatePendingExpenses = false;

  let canDeletePendingExpenses = false;

  let canUpdateReturnedExpenses = false;

  let canDeleteReturnedExpenses = false;



  if (canManageTripExpenses(status)) {

    // Pre-cierre: alta/edición = trips.update; eliminar = expenses.delete (D9).

    const openGate = perms.canUpdateTrip;

    canCreateExpenses = openGate;

    canUpdatePendingExpenses = openGate;

    canDeletePendingExpenses = perms.canDeleteExpense;

    canUpdateReturnedExpenses = canUpdatePendingExpenses;

    canDeleteReturnedExpenses = canDeletePendingExpenses;

  } else if (isCompleted) {

    const domainCreate = canCreateTripExpense({

      status,

      closedAt,

      now,

    });

    // Gate de página en el mejor caso (`pending`); cada fila se reevalúa con su estado real.
    const domainMutatePending = canMutatePendingTripExpense({

      status,

      expenseStatus: "pending",

      closedAt,

      now,

    });

    canCreateExpenses =

      perms.canCreateExpense &&

      domainCreate &&

      allowsPostCloseExpenseCreateUi(perms.role);

    canUpdatePendingExpenses = perms.canUpdateExpense && domainMutatePending;

    canDeletePendingExpenses = perms.canDeleteExpense && domainMutatePending;

    const domainMutateReturned = canMutatePendingTripExpense({
      status,
      expenseStatus: "pending",
      closedAt,
      now,
      returnedForCorrection: true,
    });

    canUpdateReturnedExpenses = perms.canUpdateExpense && domainMutateReturned;

    canDeleteReturnedExpenses = perms.canDeleteExpense && domainMutateReturned;

  }



  const canManageExpenses =

    canCreateExpenses || canUpdatePendingExpenses || canDeletePendingExpenses;



  return {

    canEditStructural,

    canEditSchedule,

    canEditBaseRate,

    canEditRouteType,

    canAppendCargo,

    canReplanPendingStops,

    canAppendStops,

    canReassignFleet,

    canCreateExpenses,

    canUpdatePendingExpenses,

    canDeletePendingExpenses,

    canUpdateReturnedExpenses,

    canDeleteReturnedExpenses,

    canManageExpenses,

    expenseWindowOpen,

    expenseWindowClosed,

    expenseWindowClosesAt: windowClosesAt,

    controls,

  };

}


