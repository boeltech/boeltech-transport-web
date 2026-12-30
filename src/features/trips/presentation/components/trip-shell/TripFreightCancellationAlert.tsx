import { Receipt } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@shared/ui/button";
import { DetailAlertCard } from "@shared/ui/data-display";

import { tripDetailCopy } from "../../copy";
import type { FreightCancellation } from "../../helpers/resolveFreightCancellation";
import type { tripInvoiceNavState } from "../../utils/tripWayfinding";

export type TripFreightCancellationAlertProps = {
  cancellation: FreightCancellation;
  /** `null` si no hay factura o quien mira no puede abrirla. */
  invoiceId: string | null;
  linkState: ReturnType<typeof tripInvoiceNavState>;
};

/** Aviso del viaje en falso o cancelado con la factura de flete todavía vigente. */
export function TripFreightCancellationAlert({
  cancellation,
  invoiceId,
  linkState,
}: TripFreightCancellationAlertProps) {
  return (
    <DetailAlertCard
      severity={cancellation.tone}
      borderStyle="full"
      icon={<Receipt className="h-5 w-5" />}
      title={cancellation.title}
      action={
        invoiceId ? (
          <Button variant="outline" size="sm" asChild>
            <Link to={`/invoices/${invoiceId}`} state={linkState}>
              {tripDetailCopy.shell.alert.falseTripCancelCfdiCta}
            </Link>
          </Button>
        ) : null
      }
    >
      <p>{cancellation.text}</p>
    </DetailAlertCard>
  );
}
