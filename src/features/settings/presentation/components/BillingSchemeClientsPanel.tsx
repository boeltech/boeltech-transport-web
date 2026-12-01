/**
 * EN9 — clientes con esta frecuencia (GET /billing-schemes/:id/clients).
 */

import { Link } from "react-router-dom";
import { Users } from "lucide-react";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import { EmptyState } from "@shared/ui/feedback-states";
import {
  EntityListTable,
  type EntityListColumnDef,
} from "@shared/ui/table";
import { useBillingSchemeClients } from "../../application/hooks/useBillingSchemes";
import type { BillingSchemeClient } from "../../domain/billingScheme.types";
import { billingSchemesCopy } from "../copy/billingSchemesCopy";

const copy = billingSchemesCopy.clients;

function HowBadge({ auto }: { auto: boolean }) {
  if (auto) {
    return (
      <Badge variant="info" tone="soft" className="text-xs font-medium">
        {copy.saleSolo}
      </Badge>
    );
  }
  return (
    <span className="text-sm text-muted-foreground">{copy.loConfirmas}</span>
  );
}

const columns: EntityListColumnDef<BillingSchemeClient>[] = [
  {
    id: "client",
    header: copy.columns.client,
    kind: "text",
    className: "font-medium",
    accessor: (row) => (
      <Link
        to={`/clients/${row.id}`}
        className="text-primary hover:underline"
      >
        {row.legalName}
      </Link>
    ),
  },
  {
    id: "invoices",
    header: copy.columns.invoices,
    kind: "text",
    accessor: (row) => (
      <HowBadge auto={row.invoiceAutoDispatchEnabled} />
    ),
  },
  {
    id: "reps",
    header: copy.columns.reps,
    kind: "text",
    accessor: (row) => <HowBadge auto={row.repAutoDispatchEnabled} />,
  },
];

export function BillingSchemeClientsPanel({
  schemeId,
}: {
  schemeId: string;
}) {
  const { data = [], isLoading, isError, refetch } = useBillingSchemeClients(
    schemeId,
  );

  if (isError) {
    return (
      <div className="space-y-2 rounded-md border border-destructive/30 p-3">
        <p className="text-sm text-destructive">{copy.loadError}</p>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            void refetch();
          }}
        >
          {copy.retry}
        </Button>
      </div>
    );
  }

  if (!isLoading && data.length === 0) {
    return (
      <EmptyState
        size="sm"
        icon={<Users className="h-8 w-8 text-muted-foreground" />}
        title={copy.emptyTitle}
        description={copy.emptyDescription}
      />
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{copy.title}</h3>
          <p className="text-xs text-muted-foreground">
            {copy.subtitle(data.length)}
          </p>
        </div>
      </div>
      <EntityListTable
        framed={false}
        density="list"
        aria-label={copy.title}
        columns={columns}
        rows={data}
        getRowId={(row) => row.id}
        isLoading={isLoading}
      />
    </div>
  );
}
