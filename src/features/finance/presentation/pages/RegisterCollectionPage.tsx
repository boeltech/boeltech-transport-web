/**
 * Formulario único «Registrar cobro» — `/finance/collections/new` (F1).
 */

import { HandCoins } from "lucide-react";
import { Link, Navigate, useSearchParams } from "react-router-dom";

import {
  FINANCE_COBROS_PATH,
  FINANCE_EFECTIVO_POR_COBRAR_PATH,
  FINANCE_INVOICES_PATH,
} from "@features/finance/application";
import { useInvoice } from "@features/invoicing/application";
import { usePermissions } from "@shared/permissions";
import { Button } from "@shared/ui/button";
import { EmptyState } from "@shared/ui/feedback-states";
import { FormPageShell } from "@shared/ui/page-shells/FormPageShell";
import { MODULE_LIST_PATH_LABELS } from "@shared/utils/masterWayfinding";

import { WithInvoiceCollectionForm } from "../components/WithInvoiceCollectionForm";
import { WithoutInvoiceCollectionForm } from "../components/WithoutInvoiceCollectionForm";
import { registerCollectionCopy } from "../copy/registerCollectionCopy";
import { canCollectPue } from "../utils/pueCollectionTerm";
import {
  parseRegisterCollectionSearch,
  type RegisterCollectionQuery,
} from "../utils/registerCollectionQuery";

const copy = registerCollectionCopy;

/** Una sola factura: de contado (PUE) se cobra sola; a crédito, junto con las del receptor. */
function SingleInvoiceCollection({
  invoiceId,
  query,
}: {
  readonly invoiceId: string;
  readonly query: RegisterCollectionQuery;
}) {
  const { hasPermission } = usePermissions();
  const invoiceQuery = useInvoice(invoiceId, { pausePolling: true });
  const invoice = invoiceQuery.data;

  if (invoice && invoice.paymentMethod !== "PUE") {
    return (
      <WithInvoiceCollectionForm
        receiverRfc={query.receiverRfc}
        from={query.from}
        premarkedInvoiceIds={query.invoiceIds}
      />
    );
  }

  if (invoice && !hasPermission("finance", "create")) {
    return <Navigate to="/forbidden" replace />;
  }

  if (invoice && canCollectPue(invoice)) {
    return (
      <WithInvoiceCollectionForm
        key={invoice.id}
        from={query.from}
        premarkedInvoiceIds={query.invoiceIds}
        pueInvoice={invoice}
        onReloadPueInvoice={() => void invoiceQuery.refetch()}
      />
    );
  }

  const text = copy.pue.notCollectable;
  const isPaid = invoice ? invoice.balanceDue <= 0.009 : false;
  return (
    <FormPageShell
      isLoading={invoiceQuery.isLoading}
      header={{
        crumbs: [
          {
            label: MODULE_LIST_PATH_LABELS[FINANCE_INVOICES_PATH] ?? "Facturas",
            to: FINANCE_INVOICES_PATH,
          },
          ...(invoice
            ? [
                {
                  label: `${invoice.serie}-${invoice.folio}`,
                  to: `/invoices/${invoice.id}`,
                },
              ]
            : []),
          { label: copy.title },
        ],
        title: copy.title,
      }}
    >
      {invoice ? (
        <EmptyState
          icon={<HandCoins className="h-8 w-8" />}
          title={isPaid ? text.paidTitle : text.partialTitle}
          description={isPaid ? text.paidDescription : text.partialDescription}
        />
      ) : (
        <EmptyState
          icon={<HandCoins className="h-8 w-8" />}
          title={copy.pue.loadErrorTitle}
          cta={{
            label: copy.loadErrorRetry,
            onClick: () => void invoiceQuery.refetch(),
            variant: "outline",
          }}
        />
      )}
      {invoice ? (
        <div className="mt-4 flex justify-center">
          <Button variant="outline" asChild>
            <Link to={`/invoices/${invoice.id}`}>{text.viewInvoice}</Link>
          </Button>
        </div>
      ) : null}
    </FormPageShell>
  );
}

export function RegisterCollectionPage() {
  const [searchParams] = useSearchParams();
  const query = parseRegisterCollectionSearch(searchParams);

  if (query.channel === "without_invoice" && query.clientId) {
    return (
      <WithoutInvoiceCollectionForm
        clientId={query.clientId}
        from={query.from}
        premarkedTripIds={query.tripIds}
      />
    );
  }

  const [singleInvoiceId] = query.invoiceIds;
  if (
    query.channel === "with_invoice" &&
    !query.clientId &&
    singleInvoiceId &&
    query.invoiceIds.length === 1
  ) {
    return <SingleInvoiceCollection invoiceId={singleInvoiceId} query={query} />;
  }

  if (
    query.channel === "with_invoice" &&
    (query.clientId || query.receiverRfc || query.invoiceIds.length > 0)
  ) {
    return (
      <WithInvoiceCollectionForm
        clientId={query.clientId}
        receiverRfc={query.receiverRfc}
        from={query.from}
        premarkedInvoiceIds={query.invoiceIds}
      />
    );
  }

  const fallbackHref =
    query.channel === "without_invoice"
      ? FINANCE_EFECTIVO_POR_COBRAR_PATH
      : FINANCE_COBROS_PATH;
  const listLabel =
    MODULE_LIST_PATH_LABELS[fallbackHref] ??
    (query.channel === "without_invoice"
      ? "Cobros sin factura"
      : "Facturas a crédito");

  return (
    <FormPageShell
      isLoading={false}
      header={{
        crumbs: [
          { label: listLabel, to: fallbackHref },
          { label: copy.title },
        ],
        title: copy.title,
      }}
    >
      <EmptyState
        icon={<HandCoins className="h-8 w-8" />}
        title={copy.missingClientTitle}
        description={copy.missingClientDescription}
      />
      <div className="mt-4 flex justify-center">
        <Button variant="outline" asChild>
          <Link to={fallbackHref}>{copy.cancel}</Link>
        </Button>
      </div>
    </FormPageShell>
  );
}
