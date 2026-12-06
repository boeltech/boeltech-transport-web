import { Link } from "react-router-dom";
import { AlertCircle, Clock, Receipt } from "lucide-react";
import type { WayfindingLocationState } from "@shared/utils/listQueueFrom";
import { Button } from "@shared/ui/button";
import { DetailAlertCard } from "@shared/ui/data-display";
import type { InvoiceWhatNext } from "../helpers/resolveInvoiceWhatNext";

export interface InvoiceWhatNextAlertProps {
  whatNext: InvoiceWhatNext;
  onAction?: (action: InvoiceWhatNext["action"]) => void;
  busy?: boolean;
  /** D3 — estado de wayfinding para el enlace secundario a la ficha (regreso a la factura). */
  clientLinkState?: WayfindingLocationState;
}

function severityOf(
  tone: InvoiceWhatNext["tone"],
): "critical" | "warning" | "info" {
  if (tone === "critical") return "critical";
  if (tone === "warning") return "warning";
  return "info";
}

function iconOf(tone: InvoiceWhatNext["tone"]) {
  if (tone === "critical") {
    return <AlertCircle className="h-5 w-5" />;
  }
  if (tone === "warning") {
    return <Clock className="h-5 w-5" />;
  }
  return <Receipt className="h-5 w-5" />;
}

/**
 * FA6 — un solo bloque «Qué sigue» (X5).
 */
export function InvoiceWhatNextAlert({
  whatNext,
  onAction,
  busy = false,
  clientLinkState,
}: InvoiceWhatNextAlertProps) {
  if (whatNext.kind === "none" && !whatNext.ctaLabel && !whatNext.note) {
    return null;
  }

  const showCta =
    Boolean(whatNext.ctaLabel) &&
    whatNext.action !== "none" &&
    typeof onAction === "function";

  return (
    <DetailAlertCard
      severity={severityOf(whatNext.tone)}
      icon={iconOf(whatNext.tone)}
      title={whatNext.title}
      action={
        showCta ? (
          <Button
            type="button"
            size="sm"
            variant={whatNext.tone === "default" ? "default" : "outline"}
            disabled={busy}
            onClick={() => onAction?.(whatNext.action)}
          >
            {whatNext.ctaLabel}
          </Button>
        ) : null
      }
    >
      <p>{whatNext.body}</p>
      {!showCta && whatNext.ownerHint ? (
        <p className="mt-1 text-sm text-muted-foreground">{whatNext.ownerHint}</p>
      ) : null}
      {whatNext.secondaryLinkLabel && whatNext.clientId ? (
        <p className="mt-1 text-sm">
          <Link
            to={`/clients/${whatNext.clientId}`}
            state={clientLinkState}
            className="font-medium underline-offset-4 hover:underline"
          >
            {whatNext.secondaryLinkLabel}
          </Link>
        </p>
      ) : null}
      {whatNext.note ? (
        <p className="mt-1 text-sm text-muted-foreground">{whatNext.note}</p>
      ) : null}
    </DetailAlertCard>
  );
}
