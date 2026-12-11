/**
 * A1-F1 — GET /invoices/carta-porte-readiness (Antes de timbrar).
 */

export type CartaPorteReadinessTargetKind =
  | "stop"
  | "cargo"
  | "vehicle"
  | "driver"
  | "route";

export interface CartaPorteReadinessTarget {
  readonly kind: CartaPorteReadinessTargetKind;
  readonly id: string | null;
  readonly label: string | null;
}

export interface CartaPorteReadinessIssue {
  readonly code: string;
  readonly message: string;
  readonly target: CartaPorteReadinessTarget;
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
