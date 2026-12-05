import { AlertCircle, CheckCircle2, Circle } from "lucide-react";
import {
  isStampsBagLow,
  stampsRemainingInBag,
  type StampingReadiness,
} from "@features/invoicing/domain";
import { cn } from "@shared/lib/utils/cn";
import { invoicingCopy } from "../copy/invoicingCopy";
import type { InvoiceCreateReadiness } from "../invoiceCreateReadiness";

const copy = invoicingCopy.checklist;

type ChecklistItemProps = {
  ok: boolean;
  /** Aviso (no bloquea): ícono «!» como el artboard. */
  warn?: boolean;
  label: string;
  doneHint: string;
  pendingHint: string;
  onAction?: () => void;
};

function ChecklistItem({
  ok,
  warn = false,
  label,
  doneHint,
  pendingHint,
  onAction,
}: ChecklistItemProps) {
  const Icon = warn ? AlertCircle : ok ? CheckCircle2 : Circle;
  const hint = ok ? doneHint : pendingHint;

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
        {onAction && !ok ? (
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

/**
 * FA5 — riel «Antes de timbrar». Siempre visible (incluso con todo OK).
 */
export function InvoiceCreateReadinessChecklist({
  readiness,
  stampingReadiness,
  onFixReceiver,
  onFixConcepts,
  className,
}: {
  readiness: InvoiceCreateReadiness;
  stampingReadiness?: StampingReadiness | null;
  onFixReceiver?: () => void;
  onFixConcepts?: () => void;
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
      {readiness.allOk && stampingReadiness?.canStamp !== false ? (
        <p className="mt-3 text-xs font-medium text-success">{copy.allReady}</p>
      ) : null}
    </div>
  );
}
