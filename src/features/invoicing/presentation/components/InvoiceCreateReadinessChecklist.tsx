import { AlertCircle, CheckCircle2, Circle } from "lucide-react";
import type {
  CartaPorteReadiness,
  StampingReadiness,
} from "@features/invoicing/domain";
import { cn } from "@shared/lib/utils/cn";
import { invoicingCopy } from "../copy/invoicingCopy";
import type { InvoiceCreateReadiness } from "../invoiceCreateReadiness";
import {
  buildCartaPorteChecklistItem,
  buildStampingChecklistItems,
} from "./invoiceCreateReadinessChecklistBuilders";

const copy = invoicingCopy.checklist;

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
