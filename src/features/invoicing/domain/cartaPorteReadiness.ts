/**
 * A1-F1 / A1-F1b — GET /invoices/carta-porte-readiness (Antes de timbrar).
 */

export type CartaPorteReadinessTargetKind =
  | "stop"
  | "cargo"
  | "vehicle"
  | "driver"
  | "route";

/** A1-F1b — CTA del checklist según estado del viaje/factura. */
export type CartaPorteReadinessIssueAction =
  | "open_trip_tab"
  | "fix_stop_fiscal"
  | null;

export interface CartaPorteReadinessTarget {
  readonly kind: CartaPorteReadinessTargetKind;
  readonly id: string | null;
  readonly label: string | null;
}

export interface CartaPorteReadinessIssue {
  readonly code: string;
  readonly message: string;
  readonly target: CartaPorteReadinessTarget;
  /**
   * Aditivo A1-F1b. `undefined` = API vieja → comportarse como F1 (`open_trip_tab`).
   * `null` = sin CTA.
   */
  readonly action?: CartaPorteReadinessIssueAction;
}

export interface CartaPorteReadinessSummary {
  readonly stopsTotal: number;
  readonly stopsReady: number;
  readonly cargosTotal: number;
  readonly cargosReady: number;
}

export interface CartaPorteReadiness {
  readonly applies: boolean;
  readonly ready: boolean;
  readonly summary: CartaPorteReadinessSummary;
  readonly issues: CartaPorteReadinessIssue[];
}

export type CartaPorteReadinessQuery =
  | {
      tripId: string;
      invoiceId?: never;
      billingScope?: string | null;
      attachCartaPorte?: boolean | null;
    }
  | {
      invoiceId: string;
      tripId?: never;
      billingScope?: string | null;
      attachCartaPorte?: boolean | null;
    };

/** Tab del detalle del viaje según el target del issue. */
export function resolveCartaPorteFixTripTab(
  kind: CartaPorteReadinessTargetKind | null | undefined,
): "route" | "cargo" | "overview" {
  switch (kind) {
    case "cargo":
      return "cargo";
    case "vehicle":
    case "driver":
      return "overview";
    case "stop":
    case "route":
    default:
      return "route";
  }
}

export function buildCartaPorteFixTripHref(
  tripId: string,
  kind: CartaPorteReadinessTargetKind | null | undefined,
): string {
  const tab = resolveCartaPorteFixTripTab(kind);
  return `/trips/${tripId}?tab=${tab}`;
}

/**
 * Resuelve el CTA del primer issue.
 * Sin `action` (API pre-F1b) → `open_trip_tab` (paridad F1).
 */
export function resolveCartaPorteIssueAction(
  issue: Pick<CartaPorteReadinessIssue, "action"> | null | undefined,
): CartaPorteReadinessIssueAction {
  if (!issue || issue.action === undefined) return "open_trip_tab";
  return issue.action;
}
