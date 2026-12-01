/**
 * Destinatarios del grupo en Por enviar (EN1).
 * Reusa send-recipients de una factura o REP de muestra del grupo.
 */

import { Link } from "react-router-dom";
import {
  useInvoiceSendRecipients,
  usePaymentSendRecipients,
} from "@features/invoicing";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";

const howCopy = dispatchRunsCopy.workbench.howItSends;

export function DispatchGroupRecipientsHint({
  clientId,
  sampleInvoiceId,
  samplePaymentId,
}: {
  clientId: string | null;
  sampleInvoiceId: string | null;
  samplePaymentId: string | null;
}) {
  const invoiceQuery = useInvoiceSendRecipients(
    sampleInvoiceId ?? "",
    Boolean(sampleInvoiceId),
  );
  const paymentQuery = usePaymentSendRecipients(
    samplePaymentId ?? "",
    Boolean(samplePaymentId) && !sampleInvoiceId,
  );

  const query = sampleInvoiceId ? invoiceQuery : paymentQuery;
  if (query.isLoading) return null;
  if (query.isError || !query.data) return null;

  const emails = query.data.recipients
    .map((r) => r.email?.trim())
    .filter(Boolean) as string[];

  if (emails.length === 0) {
    return (
      <span className="text-destructive">
        {howCopy.noRecipients}
        {clientId ? (
          <>
            {" · "}
            <Link
              to={`/clients/${clientId}`}
              className="font-medium underline-offset-2 hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              {howCopy.noRecipientsCta}
            </Link>
          </>
        ) : null}
      </span>
    );
  }

  const shown = emails.slice(0, 2);
  const extra = emails.length - shown.length;
  return (
    <span className="text-muted-foreground">
      {shown.join(" · ")}
      {extra > 0 ? ` +${extra}` : ""}
    </span>
  );
}
