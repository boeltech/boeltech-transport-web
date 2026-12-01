import type { ClientInvoicePaymentListItem } from "@features/finance/domain";
import {
  EntityListTable,
  type EntityListColumnDef,
} from "@shared/ui/table";
import { formatDate } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { financeCopy } from "../copy";

const portalCopy = financeCopy.page.portal;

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
    accessor: (row) => row.paymentForm || "—",
  },
  {
    id: "reference",
    header: portalCopy.paymentsColumns.reference,
    kind: "text",
    accessor: (row) => row.reference?.trim() || "—",
  },
  {
    id: "rep",
    header: portalCopy.paymentsColumns.rep,
    kind: "text",
    accessor: (row) =>
      row.repCfdiUuid ? (
        <span className="font-mono text-xs tabular-nums">{row.repCfdiUuid}</span>
      ) : (
        <span className="text-muted-foreground">{row.repStatus ?? "—"}</span>
      ),
  },
];

export function PortalClientPaymentsTable({
  payments,
  isLoading,
}: {
  payments: ClientInvoicePaymentListItem[];
  isLoading: boolean;
}) {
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
