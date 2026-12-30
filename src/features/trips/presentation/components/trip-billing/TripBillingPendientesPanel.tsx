import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";

import type { Trip, TripFiscalAttentionDetail } from "@features/trips/domain";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@shared/ui/card";
import { cn } from "@shared/lib/utils/cn";
import { formatDateTime } from "@shared/utils/dateUtils";

import { billingCopy } from "../../copy/tripDetail/billingCopy";
import { fiscalAttentionMutationTitle } from "../../helpers/fiscalAttentionMutationCopy";
import { resolveFiscalAttentionCta } from "../../helpers/resolveFiscalAttentionCta";
import { resolveFreightCancellation } from "../../helpers/resolveFreightCancellation";
import { tripInvoiceNavState } from "../../utils/tripWayfinding";
import type { TripBillingSubstitutionState } from "./resolveTripBillingSubstitution";

const copy = billingCopy.pendientes;

export interface TripBillingPendientesPanelProps {
  trip: Trip;
  fiscalAttention: TripFiscalAttentionDetail | null;
  canSubstitute: boolean;
  canCancel: boolean;
  /** M-2: la factura vigente tiene cobros; el texto explica en vez de pedir sustituir. */
  substituteBlockedByPayments?: boolean;
  /** D27: sustituta vigente + original sin cancelar. */
  substitution?: TripBillingSubstitutionState | null;
}

export function TripBillingPendientesPanel({
  trip,
  fiscalAttention,
  canSubstitute,
  canCancel,
  substituteBlockedByPayments = false,
  substitution = null,
}: TripBillingPendientesPanelProps) {
  const partial = Boolean(substitution?.hasPartialSubstitution);
  const hasAttention =
    trip.requiresFiscalAttention && fiscalAttention != null;

  const freightInvoiceId =
    trip.invoicing.primaryTransportInvoiceId ?? trip.invoicing.invoiceId;
  const freightCancellation = resolveFreightCancellation(
    trip.invoicing,
    canCancel,
  );
  // La original de una sustitución solo cuenta si es la factura de flete consultada.
  const isFreightPending = partial
    ? substitution?.originalInvoiceId === freightInvoiceId
    : trip.requiresFiscalAttention;

  if (
    freightCancellation &&
    isFreightPending &&
    (freightCancellation.state !== "not_requested" ||
      (!partial && trip.operationalOutcome === "false_trip"))
  ) {
    const isCritical = freightCancellation.tone === "critical";
    return (
      <Card data-testid="trip-billing-pendientes">
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-base">{copy.title}</CardTitle>
            <Badge variant={isCritical ? "destructive" : "warning"} tone="soft">
              {copy.attentionTitle}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div
            className={cn(
              "flex gap-2 rounded-md border px-3 py-2",
              isCritical
                ? "border-destructive/40 bg-destructive-soft"
                : "border-warning/40 bg-warning-soft",
            )}
          >
            <AlertTriangle
              className={cn(
                "mt-0.5 h-4 w-4 shrink-0",
                isCritical ? "text-destructive" : "text-warning",
              )}
            />
            <div className="min-w-0 space-y-2">
              <p
                className={cn(
                  "font-medium",
                  isCritical
                    ? "text-destructive-soft-foreground"
                    : "text-warning-soft-foreground",
                )}
              >
                {freightCancellation.title}
              </p>
              <p className="text-xs text-muted-foreground">
                {freightCancellation.text}
              </p>
            </div>
          </div>
          {freightInvoiceId ? (
            <Button asChild variant="outline" size="sm">
              <Link
                to={`/invoices/${freightInvoiceId}`}
                state={tripInvoiceNavState(trip.id, trip.tripCode)}
              >
                {copy.openInvoiceCta}
              </Link>
            </Button>
          ) : null}
        </CardContent>
      </Card>
    );
  }

  if (!partial && !hasAttention) {
    return (
      <Card data-testid="trip-billing-pendientes">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{copy.title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm font-medium text-foreground">{copy.emptyTitle}</p>
          <p className="text-xs text-muted-foreground">{copy.emptyBody}</p>
        </CardContent>
      </Card>
    );
  }

  // D27: pendiente = cancelar original; no CTA Sustituir.
  if (
    partial &&
    substitution?.originalInvoiceId &&
    substitution.originalFolio &&
    substitution.substituteFolio
  ) {
    return (
      <Card data-testid="trip-billing-pendientes">
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle className="text-base">{copy.title}</CardTitle>
            <Badge variant="warning" tone="soft">
              {copy.cancelOriginalBadge}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
            <div className="min-w-0 space-y-2">
              <p className="font-medium text-warning-soft-foreground">
                {copy.cancelOriginalTitle(substitution.originalFolio)}
              </p>
              <p className="text-xs text-muted-foreground">
                {copy.cancelOriginalBody(
                  substitution.originalFolio,
                  substitution.substituteFolio,
                )}
              </p>
            </div>
          </div>
          <Button asChild size="sm">
            <Link
              to={`/invoices/${substitution.originalInvoiceId}`}
              state={tripInvoiceNavState(trip.id, trip.tripCode)}
            >
              {copy.cancelOriginalCta}
            </Link>
          </Button>
        </CardContent>
      </Card>
    );
  }

  const detail = fiscalAttention!;
  const whatChanged = fiscalAttentionMutationTitle(detail.mutationKind);
  const actionBody = trip.invoicing.hasActiveSplit
    ? copy.actionBodySplit
    : substituteBlockedByPayments
      ? copy.actionBodyBlockedByPayments
      : copy.actionBody;
  const cta = resolveFiscalAttentionCta({
    requiresFiscalAttention: true,
    hasActiveSplit: trip.invoicing.hasActiveSplit,
    principalInvoiceId: trip.invoicing.invoiceId,
    splitLegsReady: true,
    splitLegs: [],
  });

  const invoiceHref =
    cta.kind === "primary" && cta.invoiceId
      ? `/invoices/${cta.invoiceId}`
      : trip.invoicing.invoiceId
        ? `/invoices/${trip.invoicing.invoiceId}`
        : null;

  return (
    <Card data-testid="trip-billing-pendientes">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="text-base">{copy.title}</CardTitle>
          <Badge variant="warning" tone="soft">
            {copy.attentionTitle}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="flex gap-2 rounded-md border border-warning/40 bg-warning-soft px-3 py-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
          <div className="min-w-0 space-y-2">
            <div>
              <p className="text-xs text-muted-foreground">{copy.whatLabel}</p>
              <p className="font-medium text-warning-soft-foreground">
                {whatChanged}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{actionBody}</p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <p className="text-xs text-muted-foreground">{copy.whenLabel}</p>
                <p>{formatDateTime(detail.flaggedAt)}</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">{copy.whoLabel}</p>
                <p>
                  {detail.flaggedByName?.trim() || copy.whoUnknown}
                </p>
              </div>
            </div>
          </div>
        </div>

        {invoiceHref ? (
          <Button asChild variant="outline" size="sm">
            <Link
              to={invoiceHref}
              state={tripInvoiceNavState(trip.id, trip.tripCode)}
            >
              {canSubstitute ? copy.substituteCta : copy.openInvoiceCta}
            </Link>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}
