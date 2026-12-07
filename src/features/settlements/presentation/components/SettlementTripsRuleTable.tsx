/**
 * SettlementTripsRuleTable — viajes del detalle de liquidación (`EntityListTable`).
 *
 * Viaje · Ruta (con clase y km debajo) · Regla · Pago (A1-3). density compact · framed false (card host).
 * Empty → null.
 */

import { Link } from "react-router-dom";
import {
  EntityListTable,
  type EntityListColumnDef,
} from "@shared/ui/table";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { SettlementItem } from "../../domain/entities";
import { TRIP_ROUTE_TYPE_LABELS, type TripRouteType } from "../../domain/enums";
import { settlementsCopy } from "../copy/settlementsCopy";
import { shortAppliedRule } from "../utils/shortAppliedRule";

const copy = settlementsCopy.detailPage.tripsSection;

const RULE_COPY = {
  kmTimesRate: copy.ruleKmTimesRate,
  fixedRoute: copy.ruleFixedRoute,
  fixedPerTrip: copy.ruleFixedPerTrip,
  percentOfFreight: copy.rulePercentOfFreight,
  minimumGuaranteed: copy.ruleMinimumGuaranteed,
  noRule: copy.ruleNoRule,
  noTripPay: copy.ruleNoTripPay,
  fallback: copy.ruleFallback,
};

interface SettlementTripsRuleTableProps {
  items: readonly SettlementItem[];
  tripLinkFrom?: string;
}

function buildColumns(
  tripLinkFrom?: string,
): EntityListColumnDef<SettlementItem>[] {
  return [
    {
      id: "trip",
      header: copy.colTrip,
      kind: "code",
      // A1-3: el folio no se parte.
      className: "whitespace-nowrap",
      accessor: (item) => {
        if (item.tripId) {
          return (
            <Link
              to={`/trips/${item.tripId}`}
              state={tripLinkFrom ? { from: tripLinkFrom } : undefined}
              className="text-primary hover:underline"
            >
              {item.tripCode ?? "—"}
            </Link>
          );
        }
        return item.tripCode ?? "—";
      },
    },
    {
      id: "route",
      header: copy.colRoute,
      kind: "text",
      accessor: (item) => {
        let routeDesc = item.description;
        const parenMatch = item.description.match(
          /\(([^·)]+)(?:·\s*([^)]+))?\)/,
        );
        if (parenMatch?.[1]) routeDesc = parenMatch[1].trim();
        const routeType = item.calculationDetails?.routeType as
          | TripRouteType
          | undefined;
        const km = item.calculationDetails?.distanceKm;
        // A1-3: clase y km van bajo la ruta (antes eran dos columnas más y la tabla se salía de la tarjeta).
        const meta = [
          routeType ? (TRIP_ROUTE_TYPE_LABELS[routeType] ?? routeType) : null,
          km != null ? `${Number(km).toLocaleString("es-MX")} km` : null,
        ]
          .filter(Boolean)
          .join(" · ");
        // A1-3: máximo dos renglones; el texto completo queda en el title.
        return (
          <span className="block min-w-[12rem] max-w-[28rem] whitespace-normal py-1">
            <span className="line-clamp-2" title={routeDesc}>
              {routeDesc}
            </span>
            {meta ? (
              <span className="block text-xs text-muted-foreground">{meta}</span>
            ) : null}
          </span>
        );
      },
    },
    {
      id: "rule",
      header: copy.colRule,
      kind: "text",
      className: "whitespace-nowrap",
      accessor: (item) => shortAppliedRule(item.calculationDetails, formatMxCurrency, RULE_COPY),
    },
    {
      id: "pay",
      header: copy.colPay,
      kind: "money",
      className: "whitespace-nowrap",
      accessor: (item) => item.amount,
    },
  ];
}

/** Tabla de viajes con columna Regla aplicada (CA F4.8). */
export function SettlementTripsRuleTable({
  items,
  tripLinkFrom,
}: SettlementTripsRuleTableProps) {
  const trips = items.filter((i) => i.itemType === "trip_commission");
  if (trips.length === 0) return null;

  return (
    <div
      className="rounded-2xl border bg-card"
      data-testid="settlement-trips-rule-table"
    >
      <div className="px-5 pt-4 pb-1">
        <h2 className="text-base font-semibold leading-6">
          {copy.title(trips.length)}
        </h2>
        <p className="text-sm text-muted-foreground">{copy.subtitle}</p>
      </div>
      <div className="overflow-x-auto px-2 pb-3">
        <EntityListTable
          framed={false}
          density="compact"
          columns={buildColumns(tripLinkFrom)}
          rows={[...trips]}
          getRowId={(row) => row.id}
          aria-label={copy.title(trips.length)}
        />
      </div>
    </div>
  );
}
