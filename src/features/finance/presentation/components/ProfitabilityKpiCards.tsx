import { MetricTrendCard } from "@shared/ui/data-display";
import { cn } from "@shared/lib/utils/cn";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type {
  ProfitabilityScope,
  ProfitabilityTripsResponse,
} from "@features/finance/domain";
import { financeCopy } from "../copy";
import { tripsUseOperationalBasis } from "../utils/operationalMarginDisplay";
import { tripCountLabel } from "../utils/profitabilityScopeHelpers";

const copy = financeCopy.profitability;

interface ProfitabilityKpiCardsProps {
  scope: ProfitabilityScope;
  trips?: ProfitabilityTripsResponse;
  isLoading?: boolean;
}

interface KpiCard {
  key: string;
  title: string;
  subtitle: string;
  value: string;
  tone: "primary" | "info" | "neutral" | "warning" | "success" | "destructive";
}

function buildCards(
  scope: ProfitabilityScope,
  trips?: ProfitabilityTripsResponse,
): KpiCard[] {
  const tripCount = trips?.pagination.total ?? trips?.data.length ?? 0;
  const agg = trips?.aggregates;

  if (scope === "pipeline") {
    return [
      {
        key: "projected",
        title: copy.metrics.projectedRevenue,
        subtitle: copy.context.projectedHint,
        value: formatMxCurrency(agg?.totalProjectedRevenue ?? 0),
        tone: "info",
      },
      {
        key: "trips",
        title: copy.metrics.tripCount,
        subtitle: copy.scope.pipeline,
        value: tripCountLabel(tripCount),
        tone: "neutral",
      },
    ];
  }

  if (scope === "cancelled") {
    const operational = tripsUseOperationalBasis(trips);
    return [
      {
        key: "loss",
        title: copy.metrics.cancellationLoss,
        subtitle: copy.context.cancellationLossHint,
        value: formatMxCurrency(agg?.totalCancellationLoss ?? 0),
        tone: "destructive",
      },
      {
        key: "actual",
        title: operational
          ? copy.metrics.operationalCost
          : copy.metrics.totalActual,
        subtitle: operational
          ? copy.metrics.operationalCostHint
          : copy.metrics.totalActualHint,
        value: formatMxCurrency(
          (operational ? agg?.totalOperationalCost : undefined) ??
            agg?.totalActual ??
            0,
        ),
        tone: "warning",
      },
      {
        key: "trips",
        title: copy.metrics.tripCount,
        subtitle: copy.scope.cancelled,
        value: tripCountLabel(tripCount),
        tone: "neutral",
      },
    ];
  }

  /** Costo de viajes sin completar: está en el total, pero no se resta del margen. */
  const unrealizedCost =
    scope === "operational" ? 0 : (agg?.unrealizedActualTotal ?? 0);
  const margin = agg?.blendedMargin ?? 0;
  const marginPct = agg?.blendedMarginPct;
  return [
    {
      key: "totalRevenue",
      title: copy.metrics.totalRevenue,
      subtitle: tripCountLabel(tripCount),
      value: formatMxCurrency(agg?.totalRevenue ?? 0),
      tone: "primary",
    },
    {
      key: "totalActual",
      title: copy.metrics.totalActual,
      subtitle:
        unrealizedCost > 0
          ? copy.metrics.unrealizedCostHint(formatMxCurrency(unrealizedCost))
          : copy.metrics.totalActualHint,
      value: formatMxCurrency(agg?.totalActual ?? 0),
      tone: "warning",
    },
    /** TD6 — monto primario; % en subtitle; tono semántico del margen. */
    {
      key: "blendedMargin",
      title: copy.metrics.blendedMargin,
      subtitle: copy.metrics.shareOfRevenue(
        marginPct == null ? "—" : `${marginPct.toFixed(2)}%`,
      ),
      value: formatMxCurrency(margin),
      tone: margin < 0 ? "destructive" : "success",
    },
  ];
}

export function ProfitabilityKpiCards({
  scope,
  trips,
  isLoading = false,
}: ProfitabilityKpiCardsProps) {
  const cards = buildCards(scope, trips);
  return (
    <section
      aria-label={copy.metrics.ariaLabel}
      className={cn(
        "grid grid-cols-1 gap-4 sm:grid-cols-2",
        cards.length >= 3 && "lg:grid-cols-3",
      )}
    >
      {cards.map((card) => (
        <MetricTrendCard
          key={card.key}
          title={card.title}
          subtitle={card.subtitle}
          value={card.value}
          tone={card.tone}
          isLoading={isLoading}
        />
      ))}
    </section>
  );
}
