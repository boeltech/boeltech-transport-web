import { useMemo } from "react";
import { Link } from "react-router-dom";
import { Route } from "lucide-react";
import {
  buildFinanceVehicleMarginHref,
  financeCopy,
  formatAnalysisPeriodRange,
  formatDayShort,
  formatKm,
  formatMarginPct,
  getCurrentMonthExpenseRange,
  provisionalText,
  useProfitabilityAggregate,
  type ProfitabilityAggregateItem,
} from "@features/finance";
import { useHasPermission } from "@shared/permissions";
import { AlertWithIcon } from "@shared/ui/alert";
import { Badge } from "@shared/ui/badge";
import { Button } from "@shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@shared/ui/card";
import { EmptyState } from "@shared/ui/feedback-states";
import { Skeleton } from "@shared/ui/skeleton";
import { cn } from "@shared/lib/utils/cn";
import { getTodayString } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { vehiclesCopy } from "../copy";
import { VehicleOperationalExpenseCard } from "./VehicleOperationalExpenseCard";

const copy = vehiclesCopy.detail.section.costMargin;

/** «2,382 km en 3 viajes · 1 estimado»; sin km, «Falta una lectura de km · 0 de 2 viajes». */
function kmText({ km, exclusions }: ProfitabilityAggregateItem): string | null {
  if (!km) return null;
  // Se lee aquí y no al cargar el módulo: finanzas y vehículos se importan en círculo.
  const marginCopy = financeCopy.profitability;
  const table = marginCopy.vehicleTable;
  if (km.totalKm == null) {
    return [
      ...(exclusions ?? []).map(
        ({ reason }) => marginCopy.exclusionReasons[reason],
      ),
      table.coverage(km.tripsCounted, km.tripsTotal),
    ].join(" · ");
  }
  return [
    copy.kmInTrips(formatKm(km.totalKm), km.tripsCounted, km.tripsTotal),
    km.tripsEstimated > 0 ? table.estimated(km.tripsEstimated) : null,
    km.tripsToReview > 0 ? table.toReview(km.tripsToReview) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

function MonthFigures({ item }: { item: ProfitabilityAggregateItem }) {
  const marginCopy = financeCopy.profitability;
  const margin = item.blendedOperationalMargin ?? item.blendedMargin;
  const costPerKm = item.perKm?.operationalCost;
  const provisional = provisionalText(item.pending ?? undefined);
  const rows = [
    { label: copy.margin, value: formatMxCurrency(margin), loss: margin < 0 },
    {
      label: copy.marginPct,
      value: formatMarginPct(margin, item.totalRevenue) ?? "—",
      loss: margin < 0,
    },
    { label: copy.tripExpenses, value: formatMxCurrency(item.totalActual) },
  ];
  return (
    <>
      <CardContent className="space-y-6 px-4 pb-4 lg:px-6">
        <div className="grid gap-6 lg:grid-cols-2">
          <div>
            <p className="text-sm text-muted-foreground">{copy.costPerKm}</p>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-mono text-3xl font-semibold tabular-nums">
                {costPerKm == null ? "—" : formatMxCurrency(costPerKm)}
              </p>
              {costPerKm != null && item.km?.lowCoverage ? (
                <Badge variant="warning" tone="soft">
                  {marginCopy.vehicleTable.lowCoverage}
                </Badge>
              ) : null}
            </div>
            <p className="text-sm text-muted-foreground">{kmText(item)}</p>
          </div>
          <dl className="divide-y text-sm">
            {rows.map((row) => (
              <div
                key={row.label}
                className="flex items-center justify-between gap-3 py-2"
              >
                <dt>{row.label}</dt>
                <dd
                  className={cn(
                    "font-mono tabular-nums",
                    row.loss && "text-destructive",
                  )}
                >
                  {row.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        {provisional ? (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Badge variant="warning" tone="soft">
              {marginCopy.vehicleTable.provisional}
            </Badge>
            <p>{provisional}</p>
          </div>
        ) : null}
      </CardContent>
      <p className="border-t px-4 py-3 text-xs text-muted-foreground lg:px-6">
        {marginCopy.vehicleTable.costNote}
      </p>
    </>
  );
}

/** Costo por km y margen de la unidad en el mes en curso (ADR-0116, lámina A8). */
export function VehicleCostMarginCard({ vehicleId }: { vehicleId: string }) {
  const marginCopy = financeCopy.profitability;
  const canViewFinance = useHasPermission("finance", "read");
  const today = getTodayString();
  const period = useMemo(() => getCurrentMonthExpenseRange(today), [today]);
  const { data, isLoading, isError, refetch } = useProfitabilityAggregate(
    { dimension: "vehicle", vehicleId, ...period },
    { enabled: canViewFinance && Boolean(vehicleId) },
  );

  if (!canViewFinance) return null;
  // API anterior o cifras por km apagadas: la tarjeta de siempre.
  if (data && !data.costAnalysis) {
    return <VehicleOperationalExpenseCard vehicleId={vehicleId} />;
  }

  // Un API anterior ignora `vehicleId`: el renglón se busca, no se toma el primero.
  const item = data?.items.find((row) => row.key === vehicleId);
  const isEmpty = data != null && !item?.completed?.trips;

  return (
    <Card>
      <CardHeader className="flex-row items-start justify-between gap-4 space-y-0 px-4 pb-4 lg:px-6">
        <div className="space-y-1">
          <CardTitle>{copy.title}</CardTitle>
          <CardDescription className="text-xs">
            {copy.asOf(
              formatAnalysisPeriodRange(period.from, period.to),
              formatDayShort(today),
            )}
          </CardDescription>
        </div>
        {isEmpty || isError ? null : (
          <Button asChild variant="outline" size="sm" className="h-11 shrink-0 sm:h-8">
            <Link to={buildFinanceVehicleMarginHref(vehicleId, period)}>
              {copy.viewAnalysis}
            </Link>
          </Button>
        )}
      </CardHeader>
      {isError && !data ? (
        <CardContent className="space-y-3 px-4 lg:px-6">
          <AlertWithIcon variant="destructive">
            <p className="font-medium">{marginCopy.error.title}</p>
            <p>{marginCopy.error.description}</p>
          </AlertWithIcon>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-11 sm:h-8"
            onClick={() => void refetch()}
          >
            {marginCopy.error.retry}
          </Button>
        </CardContent>
      ) : isLoading || !data ? (
        <CardContent
          className="grid gap-6 px-4 lg:grid-cols-2 lg:px-6"
          aria-busy="true"
        >
          <div className="space-y-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-9 w-32" />
            <Skeleton className="h-4 w-48" />
          </div>
          <div className="space-y-4">
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-5 w-full" />
            ))}
          </div>
        </CardContent>
      ) : isEmpty || !item ? (
        <CardContent className="border-t">
          <EmptyState
            icon={<Route />}
            title={copy.emptyTitle}
            description={copy.emptyDescription}
          />
        </CardContent>
      ) : (
        <MonthFigures item={item} />
      )}
    </Card>
  );
}
