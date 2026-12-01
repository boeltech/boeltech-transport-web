/**
 * FA11 — aviso de timbrado en Facturas / Por facturar (uno a la vez, el más grave).
 */

import { Link } from "react-router-dom";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { usePermissions } from "@shared/permissions";
import {
  useStampingReadiness,
  type StampingReadiness,
} from "@features/invoicing";
import { financeCopy } from "../copy";

const copy = financeCopy.invoices.readiness;

type AlertModel = {
  variant: "destructive" | "warning" | "default";
  title: string;
  body: string;
  actionLabel: string;
  actionHref: string;
  askAdminOnly?: boolean;
};

function resolveAlert(
  readiness: StampingReadiness,
  hasBillingRead: boolean,
): AlertModel | null {
  const { preparation, stamps, canStamp } = readiness;

  if (!canStamp || preparation.certificate === "expired") {
    let title: string = copy.cannotStampTitle;
    let body: string = copy.cannotStampBody;
    let actionLabel: string = copy.goBillingSettings;
    let actionHref = "/settings/billing";

    if (stamps?.blocksStamping) {
      title = copy.cannotStampTitle;
      body = copy.stampsBlocked;
      actionLabel = copy.viewPlan;
      actionHref = "/settings/subscription";
    } else if (preparation.certificate === "expired") {
      body = copy.certificateExpired;
    } else if (preparation.certificate === "missing") {
      body = copy.certificateMissing;
    } else if (preparation.identity === "pending" || preparation.identity === "blocked") {
      body = copy.identityPending;
    } else if (preparation.numbering === "pending") {
      body = copy.numberingPending;
    } else if (
      preparation.finkokEmitter === "blocked" ||
      preparation.finkokEmitter === "pending"
    ) {
      body = copy.finkokBlocked;
    } else if (preparation.pacPing === "fail") {
      body = copy.pacFail;
    }

    return {
      variant: "destructive",
      title,
      body,
      actionLabel,
      actionHref,
      askAdminOnly: !hasBillingRead,
    };
  }

  if (preparation.certificate === "expiring") {
    const days = preparation.certificateDaysRemaining ?? 0;
    return {
      variant: "warning",
      title: copy.certificateExpiring(days),
      body: copy.cannotStampBody,
      actionLabel: copy.goBillingSettings,
      actionHref: "/settings/billing",
      askAdminOnly: !hasBillingRead,
    };
  }

  if (stamps && !stamps.blocksStamping) {
    const remaining = Math.max(0, stamps.included - stamps.used);
    if (remaining <= Math.max(40, Math.floor(stamps.included * 0.1))) {
      return {
        variant: "default",
        title: copy.stampsRemaining(remaining, stamps.included),
        body: copy.stampsRemainingBody,
        actionLabel: copy.viewUsage,
        actionHref: "/settings/subscription",
        askAdminOnly: !hasBillingRead,
      };
    }
  }

  if (stamps == null && !hasBillingRead) {
    // Sin billing:read no inventamos conteo; solo aviso si canStamp false ya cubierto.
    return null;
  }

  return null;
}

export function StampingReadinessAlert() {
  const { hasPermission } = usePermissions();
  const hasBillingRead = hasPermission("billing", "read");
  const { data, isLoading, isError } = useStampingReadiness({
    enabled: true,
  });

  if (isLoading || isError || !data) return null;

  const model = resolveAlert(data, hasBillingRead);
  if (!model) return null;

  return (
    <Alert variant={model.variant} className="mb-0">
      <AlertTitle>{model.title}</AlertTitle>
      <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <span>{model.body}</span>
        {model.askAdminOnly ? (
          <span className="text-sm text-muted-foreground">{copy.askAdmin}</span>
        ) : (
          <Button asChild variant="outline" size="sm" className="shrink-0">
            <Link to={model.actionHref}>{model.actionLabel}</Link>
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
