import {
  isStampsBagLow,
  isStopDomicilioIssueCode,
  resolveCartaPorteIssueAction,
  resolveStampPlanBlock,
  stampsRemainingInBag,
  type CartaPorteReadiness,
  type CartaPorteReadinessIssueAction,
  type StampingReadiness,
} from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";
import {
  formatCartaPortePendingHint,
  formatCartaPorteReadyHint,
} from "../utils/cartaPorteChecklistHints";

const copy = invoicingCopy.checklist;

/** Copy del CTA según `issues[].action` (A1-F1b / A1-F2 H-3). `null` → sin botón. */
export function cartaPorteChecklistActionLabel(
  action: CartaPorteReadinessIssueAction,
  issueCode?: string | null,
  targetId?: string | null,
): string | null {
  if (action === "open_trip_tab") return copy.cartaPorteFixInTrip;
  if (action === "fix_stop_fiscal") {
    return isStopDomicilioIssueCode(issueCode)
      ? copy.cartaPorteFixStopDomicilio
      : copy.cartaPorteFixStopFiscal;
  }
  if (action === "form_cargo_fiscal") {
    return targetId
      ? copy.cartaPorteFixCargoFiscalEdit
      : copy.cartaPorteFixCargoFiscalAdd;
  }
  if (action === "form_amount_fiscal") return copy.cartaPorteFixAmountFiscal;
  if (action === "form_fleet_fiscal") return copy.cartaPorteFixFleetFiscal;
  return null;
}

export type StampingChecklistItem = {
  key: "certificate" | "stamps";
  ok: boolean;
  warn: boolean;
  label: string;
  hint: string;
};

/**
 * W6: Sello y Timbres del riel salen de `GET /invoices/stamping-readiness`.
 * Sin datos (cargando o sin permiso) no se pintan: no se inventa estado.
 */
export function buildStampingChecklistItems(
  readiness: StampingReadiness | null | undefined,
): StampingChecklistItem[] {
  if (!readiness) return [];
  const { certificate, certificateDaysRemaining } = readiness.preparation;
  const certificateItem: StampingChecklistItem = {
    key: "certificate",
    ok:
      certificate === "ready" ||
      certificate === "expiring" ||
      certificate === "unverified",
    warn: certificate === "expiring" || certificate === "unverified",
    label: copy.certificate,
    hint:
      certificate === "ready"
        ? copy.certificateReady
        : certificate === "expiring"
          ? copy.certificateExpiring(certificateDaysRemaining)
          : certificate === "unverified"
            ? copy.certificateUnverified
            : certificate === "expired"
              ? copy.certificateExpired
              : copy.certificateMissing,
  };
  const stamps = readiness.stamps;
  const planBlocks = resolveStampPlanBlock(readiness) !== null;
  // W18 (E13): lo que queda de la bolsa es `included - used` (no el prepago);
  // pocos o ninguno → aviso ámbar «!», como el artboard (avisa, no bloquea).
  const stampsItem: StampingChecklistItem = stamps
    ? {
        key: "stamps",
        ok: !stamps.blocksStamping,
        warn: isStampsBagLow(stamps),
        label: copy.stamps,
        hint: stamps.blocksStamping
          ? copy.stampsBlocked
          : `${copy.stampsRemaining(
              stampsRemainingInBag(stamps),
              stamps.included,
            )} ${copy.stampsOverage}`,
      }
    : {
        key: "stamps",
        ok: false,
        warn: !planBlocks,
        label: copy.stamps,
        hint: planBlocks ? copy.stampsBlocked : copy.stampsNoAccess,
      };
  return [certificateItem, stampsItem];
}

export type CartaPorteChecklistItem = {
  key: "cartaPorte";
  ok: boolean;
  warn: boolean;
  label: string;
  doneHint: string;
  pendingHint: string;
  /** `null` = sin CTA (action null o sin stopId en fix_stop_fiscal). */
  actionLabel: string | null;
  action: CartaPorteReadinessIssueAction;
};

/**
 * A1-F1 / A1-F1b: fila Carta Porte solo si `applies`. Sin datos no se inventa fila.
 * CTA según `issues[0].action`; sin `action` → F1 (`open_trip_tab`).
 */
export function buildCartaPorteChecklistItem(
  readiness: CartaPorteReadiness | null | undefined,
): CartaPorteChecklistItem | null {
  if (!readiness?.applies) return null;
  const firstIssue = readiness.issues[0];
  const action = resolveCartaPorteIssueAction(firstIssue);
  const canFixStopFiscal =
    action === "fix_stop_fiscal" && Boolean(firstIssue?.target.id);
  const resolvedAction: CartaPorteReadinessIssueAction =
    action === "fix_stop_fiscal" && !canFixStopFiscal ? null : action;
  return {
    key: "cartaPorte",
    ok: readiness.ready,
    warn: !readiness.ready,
    label: copy.cartaPorte,
    doneHint: formatCartaPorteReadyHint(readiness),
    pendingHint: formatCartaPortePendingHint(readiness),
    actionLabel: readiness.ready
      ? null
      : cartaPorteChecklistActionLabel(
          resolvedAction,
          firstIssue?.code,
          firstIssue?.target.id,
        ),
    action: resolvedAction,
  };
}
