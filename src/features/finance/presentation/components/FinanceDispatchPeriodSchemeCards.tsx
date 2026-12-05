/**
 * EN6 — tarjetas por frecuencia en Correo del periodo.
 */

import { useMemo } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@shared/ui/card";
import { useBillingSchemeClients } from "@features/settings/application/hooks/useBillingSchemes";
import type { BillingScheme } from "@features/settings/domain/billingScheme.types";
import { formatBillingSchemeCadenceSummary } from "@features/settings/presentation/utils/formatBillingSchemeCadence";
import { useBillingDispatchPeriodPreview } from "../../application/hooks/useBillingDispatchRuns";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import { formatNextCutLabel } from "../utils/formatNextCutLabel";

const copy = dispatchRunsCopy.schemeCards;

function SchemeCard({ scheme }: { scheme: BillingScheme }) {
  const { data: preview } = useBillingDispatchPeriodPreview(scheme.id);
  const { data: clients = [] } = useBillingSchemeClients(scheme.id);
  const nextCut =
    scheme.cadenceKind === "event"
      ? copy.daily
      : copy.nextCut(
          formatNextCutLabel(
            preview?.nextCutAt ?? preview?.cutDate ?? preview?.inclusiveEnd,
          ) ??
            "—",
        );
  const autoCount = clients.filter(
    (c) => c.invoiceAutoDispatchEnabled || c.repAutoDispatchEnabled,
  ).length;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{scheme.name}</CardTitle>
        <CardDescription>
          {formatBillingSchemeCadenceSummary(scheme)}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-1 pt-0 text-sm">
        <p className="font-medium">{nextCut}</p>
        <p className="text-muted-foreground">
          {copy.clients(clients.length)}
          {clients.length > 0 ? `, ${copy.autoCount(autoCount)}` : null}
        </p>
      </CardContent>
    </Card>
  );
}

export function FinanceDispatchPeriodSchemeCards({
  schemes,
}: {
  schemes: BillingScheme[];
}) {
  const active = useMemo(
    () => schemes.filter((s) => s.isActive).slice(0, 4),
    [schemes],
  );

  if (active.length === 0) return null;

  return (
    <div className="space-y-2">
      <h2 className="text-sm font-semibold text-muted-foreground">
        {copy.title}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {active.map((scheme) => (
          <SchemeCard key={scheme.id} scheme={scheme} />
        ))}
      </div>
    </div>
  );
}
