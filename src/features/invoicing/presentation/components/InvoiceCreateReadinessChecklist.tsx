import { AlertCircle, CheckCircle2, Circle } from "lucide-react";
import {
  isStampsBagLow,
  isStopDomicilioIssueCode,
  resolveCartaPorteIssueAction,
  stampsRemainingInBag,
  type CartaPorteReadiness,
  type CartaPorteReadinessIssueAction,
  type StampingReadiness,
} from "@features/invoicing/domain";
import { cn } from "@shared/lib/utils/cn";
import { invoicingCopy } from "../copy/invoicingCopy";
import type { InvoiceCreateReadiness } from "../invoiceCreateReadiness";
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

type ChecklistItemProps = {
  ok: boolean;
  /** Aviso (no bloquea): ícono «!» como el artboard. */
  warn?: boolean;
  label: string;
  doneHint: string;
  pendingHint: string;
  onAction?: () => void;
  /**
   * Si hay onAction y actionLabel, el hint queda como texto y el enlace
   * usa actionLabel (A1-F1 «Corregir en el viaje»).
   */
  actionLabel?: string;
};

function ChecklistItem({
  ok,
  warn = false,
  label,
  doneHint,
  pendingHint,
  onAction,
  actionLabel,
}: ChecklistItemProps) {
  const Icon = warn ? AlertCircle : ok ? CheckCircle2 : Circle;
  const hint = ok ? doneHint : pendingHint;
  const showSeparateAction = Boolean(onAction && !ok && actionLabel);

  return (
    <li className="flex items-start gap-2">
      <Icon
        className={cn(
          "mt-0.5 h-4 w-4 shrink-0",
          warn
            ? "text-warning"
            : ok
              ? "text-success"
              : "text-muted-foreground",
        )}
        aria-hidden
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-none">{label}</p>
        {showSeparateAction ? (
          <>
            <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
            <button
              type="button"
              onClick={onAction}
              className="mt-1 text-left text-xs text-primary underline-offset-4 hover:underline"
            >
              {actionLabel}
            </button>
          </>
        ) : onAction && !ok ? (
          <button
            type="button"
            onClick={onAction}
            className="mt-1 text-left text-xs text-primary underline-offset-4 hover:underline"
          >
            {hint}
          </button>
        ) : (
          <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
        )}
      </div>
    </li>
  );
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
        warn: true,
        label: copy.stamps,
        hint: copy.stampsNoAccess,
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

/**
 * FA5 — riel «Antes de timbrar». Siempre visible (incluso con todo OK).
 */
export function InvoiceCreateReadinessChecklist({
  readiness,
  stampingReadiness,
  cartaPorteReadiness,
  onFixReceiver,
  onFixConcepts,
  onFixCartaPorte,
  className,
}: {
  readiness: InvoiceCreateReadiness;
  stampingReadiness?: StampingReadiness | null;
  cartaPorteReadiness?: CartaPorteReadiness | null;
  onFixReceiver?: () => void;
  onFixConcepts?: () => void;
  onFixCartaPorte?: () => void;
  className?: string;
}) {
  const items = [
    {
      key: "receiver",
      ok: readiness.receiverOk,
      label: copy.receiver,
      doneHint: copy.receiverDone,
      pendingHint: copy.receiverPending,
      onAction: onFixReceiver,
    },
    {
      key: "concepts",
      ok: readiness.conceptsOk,
      label: copy.concepts,
      doneHint: copy.conceptsDone,
      pendingHint: copy.conceptsPending,
      onAction: onFixConcepts,
    },
    {
      key: "total",
      ok: readiness.totalOk,
      label: copy.total,
      doneHint: copy.totalDone,
      pendingHint: copy.totalPending,
    },
  ];

  const cartaPorteItem = buildCartaPorteChecklistItem(cartaPorteReadiness);
  const cartaPorteBlocks =
    cartaPorteReadiness?.applies === true && cartaPorteReadiness.ready === false;
  const allReady =
    readiness.allOk &&
    stampingReadiness?.canStamp !== false &&
    !cartaPorteBlocks;

  return (
    <div
      className={cn(
        "rounded-lg border border-border bg-card p-4 shadow-sm",
        className,
      )}
      aria-label={copy.title}
    >
      <p className="text-sm font-semibold">{copy.title}</p>
      <p className="mb-3 mt-0.5 text-xs text-muted-foreground">
        {copy.description}
      </p>
      <ul className="space-y-3">
        {items.map((item) => (
          <ChecklistItem
            key={item.key}
            ok={item.ok}
            label={item.label}
            doneHint={item.doneHint}
            pendingHint={item.pendingHint}
            onAction={item.onAction}
          />
        ))}
        {cartaPorteItem ? (
          <ChecklistItem
            key={cartaPorteItem.key}
            ok={cartaPorteItem.ok}
            warn={cartaPorteItem.warn}
            label={cartaPorteItem.label}
            doneHint={cartaPorteItem.doneHint}
            pendingHint={cartaPorteItem.pendingHint}
            onAction={
              cartaPorteItem.actionLabel ? onFixCartaPorte : undefined
            }
            actionLabel={cartaPorteItem.actionLabel ?? undefined}
          />
        ) : null}
        {buildStampingChecklistItems(stampingReadiness).map((item) => (
          <ChecklistItem
            key={item.key}
            ok={item.ok}
            warn={item.warn}
            label={item.label}
            doneHint={item.hint}
            pendingHint={item.hint}
          />
        ))}
      </ul>
      {allReady ? (
        <p className="mt-3 text-xs font-medium text-success">{copy.allReady}</p>
      ) : null}
    </div>
  );
}
