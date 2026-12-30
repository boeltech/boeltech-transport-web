import { Link } from "react-router-dom";
import { AlertCircle, Clock, Receipt } from "lucide-react";
import type { WayfindingLocationState } from "@shared/utils/listQueueFrom";
import { cn } from "@shared/lib/utils/cn";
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

/** HS-51 — la acción principal del cobro PUE es el único botón sólido del detalle. */
const SOLID_CTA_KINDS: ReadonlySet<InvoiceWhatNext["kind"]> = new Set([
  "pue_overdue_substitute",
  "pue_corrected_collect",
  "pue_approaching_collect",
]);

/** HS-51 — bloques dibujados con los botones a la derecha (en celular, apilados). */
const SIDE_ACTION_KINDS: ReadonlySet<InvoiceWhatNext["kind"]> = new Set([
  "pue_overdue_substitute",
  "pue_corrected_collect",
]);

/** Q-13 — cancelada: bloque neutro (gris), no azul primary. */
const CANCELLED_NEUTRAL_CLASS =
  "border-l-border bg-muted/40 [&_svg]:text-muted-foreground";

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

  const secondaryAction = whatNext.secondaryAction ?? "none";
  const showSecondary =
    Boolean(whatNext.secondaryCtaLabel) &&
    secondaryAction !== "none" &&
    typeof onAction === "function";

  const isCancelledNeutral = whatNext.kind === "cancelled_receipt";
  const sideActions = SIDE_ACTION_KINDS.has(whatNext.kind);
  const isCritical = whatNext.tone === "critical";
  const sideTextClass = isCritical
    ? "text-destructive-soft-foreground"
    : "text-warning-soft-foreground";
  const bodyClass = sideActions ? sideTextClass : undefined;

  const primaryButton = showCta ? (
    <Button
      key="primary"
      type="button"
      size="sm"
      variant={
        (whatNext.tone === "default" && !isCancelledNeutral) ||
        SOLID_CTA_KINDS.has(whatNext.kind)
          ? "default"
          : "outline"
      }
      disabled={
        busy ||
        (whatNext.action === "stamp" && Boolean(whatNext.stampDisabledReason))
      }
      onClick={() => onAction?.(whatNext.action)}
    >
      {whatNext.ctaLabel}
    </Button>
  ) : null;
  const secondaryButton = showSecondary ? (
    <Button
      key="secondary"
      type="button"
      size="sm"
      variant="outline"
      disabled={busy}
      onClick={() => onAction?.(secondaryAction)}
    >
      {whatNext.secondaryCtaLabel}
    </Button>
  ) : null;

  return (
    <DetailAlertCard
      severity={severityOf(whatNext.tone)}
      icon={sideActions ? undefined : iconOf(whatNext.tone)}
      title={whatNext.title}
      borderStyle={sideActions ? "full" : "leading"}
      stackActionOnMobile={sideActions}
      className={
        isCancelledNeutral
          ? CANCELLED_NEUTRAL_CLASS
          : sideActions
            ? isCritical
              ? "border-destructive bg-destructive-soft"
              : "border-warning"
            : undefined
      }
      action={
        showCta || showSecondary ? (
          <>
            {secondaryButton}
            {primaryButton}
          </>
        ) : null
      }
    >
      <p className={cn("break-words", bodyClass)}>{whatNext.body}</p>
      {whatNext.details?.map((detail) => (
        <p key={detail} className="mt-2 break-words text-foreground">
          {detail}
        </p>
      ))}
      {!showCta && whatNext.ownerHint ? (
        <p className={cn("mt-1 text-sm text-muted-foreground", bodyClass)}>
          {whatNext.ownerHint}
        </p>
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
