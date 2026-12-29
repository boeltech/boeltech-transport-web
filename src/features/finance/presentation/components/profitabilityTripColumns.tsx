/* eslint-disable react-refresh/only-export-components */
/**
 * Columnas de los viajes de un grupo abierto en Margen: las de ADR-0116 (láminas A3,
 * A5 y B4) y las de siempre, para alcances sin margen, base sin comisión y API anterior.
 */

import { Link } from "react-router-dom";
import { Badge } from "@shared/ui/badge";
import type {
  EntityListColumnDef,
  EntityListStackedValue,
} from "@shared/ui/table";

import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { MarginAnalysisDimension } from "@features/finance/application";
import type {
  FinancialBucket,
  ProfitabilityScope,
  ProfitabilityTripItem,
} from "@features/finance/domain";
import { shouldShowMissingCommissionChip } from "@features/finance/domain";
import { financeCopy } from "../copy";
import { getProfitabilityStatusConfig } from "../config/profitabilityStatusConfig";
import {
  tripDisplayCost,
  tripDisplayMargin,
  tripDisplayMarginPct,
  tripDisplayStatus,
} from "../utils/operationalMarginDisplay";
import { formatKm } from "../utils/profitabilityCostView";

const tripsCopy = financeCopy.profitability.groupPanel.trips;

const FINANCIAL_BUCKET_LABELS: Record<FinancialBucket, string> = {
  realized: financeCopy.profitability.buckets.realized,
  in_progress: financeCopy.profitability.buckets.in_progress,
  pipeline: financeCopy.profitability.buckets.pipeline,
  cancellation_loss: financeCopy.profitability.buckets.cancellation_loss,
};

/** Código que abre el viaje; al volver, Margen queda como estaba. */
export function TripCodeLink({
  tripId,
  tripCode,
  returnTo,
}: {
  tripId: string;
  tripCode: string;
  returnTo: string;
}) {
  if (!tripId) return <span className="font-mono">{tripCode}</span>;
  return (
    <Link
      to={`/trips/${tripId}`}
      state={{ from: returnTo }}
      className="rounded-sm font-mono text-[13px] text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      aria-label={financeCopy.profitability.masterDetail.viewTrip(tripCode)}
    >
      {tripCode}
    </Link>
  );
}

function MissingCommissionChip() {
  return (
    <Badge
      variant="outline"
      className="text-[10px] font-normal"
      data-testid="missing-commission-chip"
    >
      {financeCopy.profitability.missingCommissionChip}
    </Badge>
  );
}

/** Etapa (si el alcance mezcla varias), viaje en falso y paradas intermedias. */
export function tripRemarks(
  row: ProfitabilityTripItem,
  scope: ProfitabilityScope,
): string[] {
  const remarks: string[] = [];
  if (scope !== "operational" && row.financialBucket) {
    remarks.push(FINANCIAL_BUCKET_LABELS[row.financialBucket]);
  }
  if (row.isFalseTrip) remarks.push(tripsCopy.falseTrip);
  const stops = row.route?.intermediateStops ?? 0;
  if (stops > 0) remarks.push(tripsCopy.stops(stops));
  return remarks;
}

/** «estimado» / «por revisar» / motivo por el que el viaje no cuenta por km. */
export function tripKmRemark(row: ProfitabilityTripItem): string | null {
  switch (row.km?.status) {
    case "estimated":
      return tripsCopy.estimated;
    case "to_review":
      return tripsCopy.toReview;
    case "excluded":
      return row.km.exclusionReason
        ? financeCopy.profitability.exclusionReasons[row.km.exclusionReason]
        : null;
    default:
      return null;
  }
}

function TripKmCell({ row }: { row: ProfitabilityTripItem }) {
  const remark = tripKmRemark(row);
  return (
    <span className="flex items-center justify-end gap-2">
      {remark ? (
        <span className="font-sans text-xs text-muted-foreground">{remark}</span>
      ) : null}
      {row.km?.value == null ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        formatKm(row.km.value)
      )}
    </span>
  );
}

export function buildCostTripColumns({
  dimension,
  scope,
  returnTo,
}: {
  dimension: MarginAnalysisDimension;
  scope: ProfitabilityScope;
  returnTo: string;
}): EntityListColumnDef<ProfitabilityTripItem>[] {
  const showsUnit = dimension !== "vehicle";
  const showsRoute = dimension !== "route";
  const showsKm = !(showsUnit && showsRoute);

  const columns: EntityListColumnDef<ProfitabilityTripItem>[] = [
    {
      id: "trip",
      header: financeCopy.profitability.table.trip,
      kind: "status",
      accessor: (row) => {
        const remarks = tripRemarks(row, scope).join(" · ");
        return (
          <div className="space-y-0.5">
            <TripCodeLink
              tripId={row.tripId}
              tripCode={row.tripCode}
              returnTo={returnTo}
            />
            {remarks ? (
              <p className="text-xs text-muted-foreground">{remarks}</p>
            ) : null}
            {shouldShowMissingCommissionChip(row) ? (
              <div>
                <MissingCommissionChip />
              </div>
            ) : null}
          </div>
        );
      },
    },
  ];
  if (showsRoute) {
    columns.push({
      id: "route",
      header: tripsCopy.route,
      kind: "status",
      accessor: (row) => row.route?.shortLabel,
    });
  }
  if (showsUnit) {
    columns.push({
      id: "unit",
      header: tripsCopy.unit,
      kind: "status",
      accessor: (row) => row.vehicleUnitNumber,
    });
  }
  if (showsKm) {
    columns.push({
      id: "km",
      header: tripsCopy.km,
      kind: "number",
      accessor: (row) => <TripKmCell row={row} />,
    });
  }
  columns.push(
    {
      id: "revenue",
      header: financeCopy.profitability.table.revenue,
      kind: "money",
      accessor: (row) => row.revenue,
    },
    {
      id: "cost",
      header: financeCopy.profitability.table.operationalCost,
      kind: "money",
      accessor: (row) => tripDisplayCost(row, true),
    },
    {
      id: "margin",
      header: financeCopy.profitability.table.operationalMargin,
      kind: "money",
      accessor: (row) => tripDisplayMargin(row, true),
    },
  );
  return columns;
}

function ProfitabilityRevenueCell({ row }: { row: ProfitabilityTripItem }) {
  const sourceLabel =
    row.revenueSource === "invoice_subtotal"
      ? financeCopy.profitability.table.revenueSourceInvoice
      : row.revenueSource === "trip_base_rate"
        ? financeCopy.profitability.table.revenueSourceBaseRate
        : null;

  return (
    <div className="flex flex-col items-end gap-1">
      <span>{formatMxCurrency(row.revenue)}</span>
      {sourceLabel ? (
        <Badge variant="outline" className="text-[10px] font-normal">
          {sourceLabel}
        </Badge>
      ) : null}
      {(row.cancelledInvoiceRevenue ?? 0) > 0 ? (
        <span className="text-[10px] text-muted-foreground">
          {financeCopy.profitability.table.cancelledInvoiceRevenue(
            formatMxCurrency(row.cancelledInvoiceRevenue ?? 0),
          )}
        </span>
      ) : null}
    </div>
  );
}

export function buildLegacyTripColumns(
  dimension: MarginAnalysisDimension,
  scope: ProfitabilityScope,
  operational: boolean,
  tripReturnFrom: string,
): EntityListColumnDef<ProfitabilityTripItem>[] {
  const showPipelineColumn = scope === "pipeline";
  const showMarginColumns = scope !== "pipeline" && scope !== "cancelled";
  const costLabel = operational
    ? financeCopy.profitability.table.operationalCost
    : financeCopy.profitability.table.actualTotal;
  const marginLabel = operational
    ? financeCopy.profitability.table.operationalMargin
    : financeCopy.profitability.table.margin;

  const columns: EntityListColumnDef<ProfitabilityTripItem>[] = [
    {
      id: "trip",
      header: financeCopy.profitability.table.trip,
      kind: "stacked",
      accessor: (row): EntityListStackedValue => {
        const missingCommission = shouldShowMissingCommissionChip(row);
        return {
          primary: row.tripId ? (
            <Link
              to={`/trips/${row.tripId}`}
              state={{ from: tripReturnFrom }}
              className="font-mono font-medium text-primary hover:underline"
              aria-label={financeCopy.profitability.masterDetail.viewTrip(
                row.tripCode,
              )}
            >
              {row.tripCode}
            </Link>
          ) : (
            <span className="font-mono font-medium">{row.tripCode}</span>
          ),
          secondary: missingCommission ? (
            <Badge
              variant="outline"
              className="text-[10px] font-normal"
              data-testid="missing-commission-chip"
            >
              {financeCopy.profitability.missingCommissionChip}
            </Badge>
          ) : undefined,
        };
      },
    },
  ];

  if (dimension !== "client") {
    columns.push({
      id: "client",
      header: financeCopy.profitability.table.client,
      kind: "text",
      accessor: (row) =>
        row.clientName ?? financeCopy.profitability.table.noClient,
    });
  }

  columns.push(
    {
      id: "bucket",
      header: financeCopy.profitability.table.bucket,
      kind: "status",
      accessor: (row) =>
        row.financialBucket ? (
          <Badge variant="outline" className="text-xs">
            {FINANCIAL_BUCKET_LABELS[row.financialBucket] ??
              row.financialBucket}
          </Badge>
        ) : null,
    },
    {
      id: "revenue",
      header: financeCopy.profitability.table.revenue,
      kind: "status",
      headerClassName: "text-right",
      className: "text-right",
      accessor: (row) => <ProfitabilityRevenueCell row={row} />,
    },
    {
      id: "cost",
      header: costLabel,
      kind: "money",
      accessor: (row) => tripDisplayCost(row, operational),
    },
  );

  if (showPipelineColumn) {
    columns.push({
      id: "projected",
      header: financeCopy.profitability.table.projected,
      kind: "money",
      accessor: (row) => row.projectedRevenue ?? 0,
    });
  }

  if (showMarginColumns) {
    columns.push(
      {
        id: "margin",
        header: marginLabel,
        kind: "money",
        accessor: (row) => tripDisplayMargin(row, operational),
      },
      {
        id: "marginPct",
        header: financeCopy.profitability.table.marginPct,
        kind: "meta",
        headerClassName: "text-right",
        className: "text-right",
        accessor: (row) => {
          const pct = tripDisplayMarginPct(row, operational);
          return pct == null ? null : `${pct.toFixed(2)}%`;
        },
      },
      {
        id: "status",
        header: financeCopy.profitability.table.status,
        kind: "status",
        headerClassName: "text-right",
        className: "text-right",
        accessor: (row) => {
          const displayStatus = tripDisplayStatus(row, operational);
          if (displayStatus == null) return null;
          const cfg = getProfitabilityStatusConfig(displayStatus);
          return (
            <Badge variant={cfg.badge.variant} tone={cfg.badge.tone}>
              {cfg.label ?? displayStatus}
            </Badge>
          );
        },
      },
    );
  }

  return columns;
}

