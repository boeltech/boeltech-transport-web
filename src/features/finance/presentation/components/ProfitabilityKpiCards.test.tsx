import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ProfitabilityTripsResponse } from "@features/finance/domain";
import {
  lossTripCount,
  showsProfitabilityKpis,
} from "../utils/profitabilityScopeHelpers";
import { ProfitabilityKpiCards } from "./ProfitabilityKpiCards";

function buildTrips(loss = 0, total = 120): ProfitabilityTripsResponse {
  return {
    data: [],
    pagination: { page: 1, limit: 100, total, totalPages: 2 },
    aggregates: {
      totalRevenue: 4000,
      totalActual: 1000,
      blendedMargin: 3000,
      blendedMarginPct: 75,
      totalProjectedRevenue: 3000,
      totalCancellationLoss: 250,
      totalCancelledInvoiceRevenue: 0,
      byProfitabilityStatus: {
        high: 1,
        medium: 0,
        low: 0,
        breakeven: 0,
        loss,
      },
    },
  };
}

describe("ProfitabilityKpiCards", () => {
  it("only shows when the Resultado does not give those figures", () => {
    const operational = buildTrips(1);
    operational.marginBasis = "operational";
    const tripExpenses = buildTrips(1);
    tripExpenses.marginBasis = "trip_expenses";
    expect(showsProfitabilityKpis("operational", operational)).toBe(false);
    expect(showsProfitabilityKpis("operational", undefined)).toBe(false);
    expect(showsProfitabilityKpis("operational", tripExpenses)).toBe(true);
    expect(showsProfitabilityKpis("pipeline", operational)).toBe(true);
    expect(showsProfitabilityKpis("cancelled", operational)).toBe(true);
  });

  it("shows revenue, actual cost and margin amount + % subtitle", () => {
    render(<ProfitabilityKpiCards scope="operational" trips={buildTrips(7)} />);
    expect(screen.getByText("Ingreso")).toBeInTheDocument();
    expect(screen.getByText("Gasto de viaje")).toBeInTheDocument();
    expect(screen.getByText("$3,000.00")).toBeInTheDocument();
    expect(screen.getByText("75.00% del ingreso")).toBeInTheDocument();
    expect(screen.getByText("$3,000.00")).toHaveClass("text-success");
  });

  it("counts the loss trips of the operational basis (losses caused only by the commission)", () => {
    const trips = buildTrips(1);
    trips.marginBasis = "operational";
    trips.aggregates.totalOperationalCost = 1500;
    trips.aggregates.byOperationalProfitabilityStatus = {
      high: 0,
      medium: 0,
      low: 0,
      breakeven: 0,
      loss: 4,
    };
    expect(lossTripCount(trips)).toBe(4);
    expect(lossTripCount({ ...trips, marginBasis: "trip_expenses" })).toBe(1);

    // API anterior: sin el conteo nuevo se usa el actual.
    expect(
      lossTripCount({
        ...trips,
        aggregates: { ...trips.aggregates, byOperationalProfitabilityStatus: undefined },
      }),
    ).toBe(1);
  });

  it("shows no figure with commission when the API reports trip_expenses", () => {
    const trips = buildTrips(1);
    trips.marginBasis = "trip_expenses";
    trips.aggregates.totalOperationalCost = 1500;
    trips.aggregates.blendedOperationalMargin = 2500;
    trips.aggregates.blendedOperationalMarginPct = 62.5;
    trips.aggregates.unrealizedActualTotal = 300;
    trips.aggregates.unrealizedOperationalCost = 450;
    trips.aggregates.byOperationalProfitabilityStatus = {
      high: 0,
      medium: 0,
      low: 0,
      breakeven: 0,
      loss: 4,
    };
    render(<ProfitabilityKpiCards scope="with_in_progress" trips={trips} />);
    expect(screen.getByText("$1,000.00")).toBeInTheDocument();
    expect(screen.getByText("$3,000.00")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Incluye $300.00 de viajes sin completar, que no se restan del margen.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("$1,500.00")).not.toBeInTheDocument();
    expect(screen.queryByText("$2,500.00")).not.toBeInTheDocument();
  });

  it("uses destructive tone when blended margin is negative", () => {
    const trips = buildTrips(3);
    trips.aggregates.blendedMargin = -200;
    trips.aggregates.blendedMarginPct = -5;
    render(<ProfitabilityKpiCards scope="operational" trips={trips} />);
    expect(screen.getByText("-$200.00")).toHaveClass("text-destructive");
    expect(screen.getByText("-5.00% del ingreso")).toBeInTheDocument();
  });

  it("no longer shows the «todo el histórico» caption or a sparkline", () => {
    render(<ProfitabilityKpiCards scope="operational" trips={buildTrips()} />);
    expect(screen.queryByText(/todo el histórico/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Top 20/)).not.toBeInTheDocument();
  });

  it("shows projected revenue without margin for pipeline scope", () => {
    render(<ProfitabilityKpiCards scope="pipeline" trips={buildTrips()} />);
    expect(screen.getByText("Ingreso estimado")).toBeInTheDocument();
    expect(screen.queryByText(/^Margen$/)).not.toBeInTheDocument();
  });

  it("shows cancellation loss for cancelled scope", () => {
    render(<ProfitabilityKpiCards scope="cancelled" trips={buildTrips()} />);
    expect(screen.getByText("Pérdida por cancelación")).toBeInTheDocument();
    expect(screen.queryByText(/^Margen$/)).not.toBeInTheDocument();
  });
});
