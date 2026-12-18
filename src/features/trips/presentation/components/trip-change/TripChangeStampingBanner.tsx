import { Link } from "react-router-dom";
import { AlertCircle } from "lucide-react";

import type { TripChangePolicy } from "@features/trips/domain";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { tripChangeCopy } from "../../copy/tripChangeCopy";

const copy = tripChangeCopy.stamping;

export type TripChangeStampingBannerProps = {
  policy: TripChangePolicy;
  canConsultPac: boolean;
  canViewInvoice: boolean;
  onRetry: () => void;
  onConsultPac: () => void;
};

/**
 * Aviso de factura timbrando / colgada encima del control de edición.
 * Nunca muestra la palabra `stamping`.
 */
export function TripChangeStampingBanner({
  policy,
  canConsultPac,
  canViewInvoice,
  onRetry,
  onConsultPac,
}: TripChangeStampingBannerProps) {
  const { invoice } = policy;
  if (invoice.state !== "stamping") return null;

  const folio = invoice.folio ?? "la factura";
  const invoiceHref = invoice.id ? `/invoices/${invoice.id}` : null;

  if (invoice.stampingState === "in_progress" || invoice.stampingState == null) {
    return (
      <Alert variant="warning" className="mb-3">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Factura en proceso</AlertTitle>
        <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span>{copy.inProgress}</span>
          <Button type="button" size="sm" variant="outline" onClick={onRetry}>
            {copy.retry}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (canConsultPac) {
    return (
      <Alert variant="warning" className="mb-3">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Factura sin confirmar</AlertTitle>
        <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span>{copy.unresponsiveConsult(folio)}</span>
          <Button type="button" size="sm" variant="outline" onClick={onConsultPac}>
            {copy.consultPac}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (canViewInvoice && invoiceHref) {
    return (
      <Alert variant="warning" className="mb-3">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>Factura sin confirmar</AlertTitle>
        <AlertDescription className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span>{copy.unresponsiveAskBilling(folio)}</span>
          <Button asChild type="button" size="sm" variant="outline">
            <Link to={invoiceHref}>{copy.viewInvoice}</Link>
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <Alert variant="warning" className="mb-3">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>Factura sin confirmar</AlertTitle>
      <AlertDescription>{copy.unresponsiveOps}</AlertDescription>
    </Alert>
  );
}
