import { useMemo } from "react";
import { Loader2 } from "lucide-react";
import type { ClientInvoicePaymentListItem } from "@features/finance/domain";
import {
  useDownloadRepXml,
  useOpenRepPdf,
} from "@features/invoicing/application";
import { useToast } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { Button } from "@shared/ui/button";
import {
  EntityListTable,
  type EntityListColumnDef,
} from "@shared/ui/table";
import { formatDate } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { financeCopy } from "../copy";

const portalCopy = financeCopy.page.portal;

/** CP4 W4: «03» → «Transferencia»; código desconocido se muestra tal cual. */
export function formatPortalPaymentFormLabel(paymentForm: string): string {
  const code = paymentForm.trim();
  if (!code) return "—";
  return portalCopy.paymentFormLabels[code] ?? code;
}

function repFilename(row: ClientInvoicePaymentListItem, ext: "pdf" | "xml") {
  const folio = row.invoiceFolioLabel || row.invoiceId;
  return `rep-${folio}-${row.paymentDate}.${ext}`;
}

/** CP4 W4: el comprobante de pago se ofrece como PDF · XML, sin UUID ni estado técnico. */
function PortalPaymentRepDownloads({
  row,
}: {
  row: ClientInvoicePaymentListItem;
}) {
  const { toast } = useToast();
  const onError = (err: Error) =>
    toast({
      variant: "destructive",
      title: portalCopy.paymentRepError,
      description: getErrorMessage(err),
    });
  const { mutate: openPdf, isPending: pdfPending } = useOpenRepPdf({
    onError,
  });
  const { mutate: downloadXml, isPending: xmlPending } = useDownloadRepXml({
    onError,
  });
  const folio = row.invoiceFolioLabel || "—";

  return (
    <div className="flex items-center gap-1 whitespace-nowrap">
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 px-2"
        disabled={pdfPending}
        aria-label={portalCopy.paymentRepPdfAria(folio)}
        onClick={() =>
          openPdf({
            invoiceId: row.invoiceId,
            paymentId: row.id,
            filename: repFilename(row, "pdf"),
          })
        }
      >
        {pdfPending ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
        {portalCopy.paymentRepPdf}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 px-2"
        disabled={xmlPending}
        aria-label={portalCopy.paymentRepXmlAria(folio)}
        onClick={() =>
          downloadXml({
            invoiceId: row.invoiceId,
            paymentId: row.id,
            filename: repFilename(row, "xml"),
          })
        }
      >
        {xmlPending ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : null}
        {portalCopy.paymentRepXml}
      </Button>
    </div>
  );
}

function buildColumns(
  showReference: boolean,
): EntityListColumnDef<ClientInvoicePaymentListItem>[] {
  const columns: EntityListColumnDef<ClientInvoicePaymentListItem>[] = [
    {
      id: "date",
      header: portalCopy.paymentsColumns.date,
      kind: "text",
      accessor: (row) => formatDate(row.paymentDate),
    },
    {
      id: "invoice",
      header: portalCopy.paymentsColumns.invoice,
      kind: "primary",
      accessor: (row) => row.invoiceFolioLabel || "—",
    },
    {
      id: "amount",
      header: portalCopy.paymentsColumns.amount,
      kind: "money",
      accessor: (row) => row.amount,
    },
    {
      id: "form",
      header: portalCopy.paymentsColumns.form,
      kind: "text",
      accessor: (row) => formatPortalPaymentFormLabel(row.paymentForm),
    },
  ];
  if (showReference) {
    columns.push({
      id: "reference",
      header: portalCopy.paymentsColumns.reference,
      kind: "text",
      accessor: (row) => row.reference?.trim() || "—",
    });
  }
  columns.push({
    id: "rep",
    header: portalCopy.paymentsColumns.rep,
    kind: "text",
    accessor: (row) =>
      row.repCfdiUuid ? (
        <PortalPaymentRepDownloads row={row} />
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  });
  return columns;
}

export function PortalClientPaymentsTable({
  payments,
  isLoading,
}: {
  payments: ClientInvoicePaymentListItem[];
  isLoading: boolean;
}) {
  const showReference = payments.some((row) => Boolean(row.reference?.trim()));
  const columns = useMemo(() => buildColumns(showReference), [showReference]);

  return (
    <EntityListTable
      density="list"
      aria-label={portalCopy.paymentsTab}
      columns={columns}
      rows={payments}
      getRowId={(row) => row.id}
      isLoading={isLoading}
      primaryTo={(row) => `/invoices/${row.invoiceId}`}
    />
  );
}

export function formatPortalPaymentAmount(amount: number): string {
  return formatMxCurrency(amount);
}
