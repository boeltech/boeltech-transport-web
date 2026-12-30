import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import type { ProfitabilityAggregateItem } from "@features/finance";
import { vehiclesCopy } from "../copy";
import { VehicleCostMarginCard } from "./VehicleCostMarginCard";

const query = vi.hoisted(() => ({
  result: {} as Record<string, unknown>,
  calls: [] as { filters: Record<string, unknown>; enabled?: boolean }[],
  canRead: true,
}));

vi.mock("@shared/permissions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/permissions")>()),
  useHasPermission: () => query.canRead,
}));

vi.mock("@features/finance", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/finance")>()),
  useProfitabilityAggregate: (
    filters: Record<string, unknown>,
    options: { enabled?: boolean },
  ) => {
    query.calls.push({ filters, enabled: options.enabled });
    return query.result;
  },
}));

vi.mock("./VehicleOperationalExpenseCard", () => ({
  VehicleOperationalExpenseCard: () => <p>tarjeta de siempre</p>,
}));

const copy = vehiclesCopy.detail.section.costMargin;

const item: ProfitabilityAggregateItem = {
  key: "v1",
  label: "U-101",
  tripCount: 3,
  totalRevenue: 87000,
  totalActual: 39430,
  blendedMargin: 0,
  blendedMarginPct: null,
  totalOperationalCost: 41830,
  blendedOperationalMargin: 45170,
  completed: { trips: 3, revenue: 87000, operationalCost: 41830, operationalMargin: 45170 },
  km: {
    totalKm: 2382,
    avgKm: 794,
    tripsCounted: 3,
    tripsTotal: 3,
    tripsEstimated: 1,
    tripsToReview: 0,
    lowCoverage: false,
    revenue: 87000,
    operationalCost: 41830,
    operationalMargin: 45170,
  },
  perKm: { revenue: 36.52, operationalCost: 17.56, operationalMargin: 18.96 },
  exclusions: [],
  pending: { tripsWithoutCommission: 2, tripsWithPendingExpenses: 0, tripsProvisional: 2 },
};

function renderCard(result: Record<string, unknown>) {
  query.result = { isLoading: false, isError: false, refetch: vi.fn(), ...result };
  return renderWithTheme(<VehicleCostMarginCard vehicleId="v1" />, {
    route: ["/vehicles/v1"],
    resolvedTheme: "light",
  });
}

describe("VehicleCostMarginCard", () => {
  beforeEach(() => {
    query.calls = [];
    query.canRead = true;
  });

  it("sin finance.read no consulta ni se ve", () => {
    query.canRead = false;
    renderCard({ data: { items: [item], costAnalysis: true } });
    expect(screen.queryByText(copy.title)).not.toBeInTheDocument();
    expect(query.calls.every((call) => call.enabled === false)).toBe(true);
  });

  it("muestra las cifras de su unidad y abre su fila en Análisis con el mismo mes", () => {
    renderCard({
      data: { items: [{ ...item, key: "otra", totalActual: 1 }, item], costAnalysis: true },
    });
    expect(screen.getByText("$17.56")).toBeInTheDocument();
    expect(screen.getByText("2,382 km en 3 viajes · 1 estimado")).toBeInTheDocument();
    expect(screen.getByText("$45,170.00")).toBeInTheDocument();
    expect(screen.getByText("51.9%")).toBeInTheDocument();
    expect(screen.getByText("$39,430.00")).toBeInTheDocument();
    expect(
      screen.getByText("2 viajes sin comisión liquidada. El costo puede subir."),
    ).toBeInTheDocument();

    const href = screen.getByRole("link", { name: "Ver en Análisis" }).getAttribute("href")!;
    const params = new URL(href, "http://x").searchParams;
    const { from, to } = query.calls[0]!.filters;
    expect(Object.fromEntries(params)).toEqual({
      view: "margin",
      dimension: "vehicle",
      from,
      to,
      open: "v1",
    });
  });

  it("sin km da el motivo; sin viajes, el vacío y ningún enlace", () => {
    const noKm: ProfitabilityAggregateItem = {
      ...item,
      km: { ...item.km!, totalKm: null, tripsCounted: 0, tripsTotal: 2, tripsEstimated: 0 },
      perKm: null,
      exclusions: [
        { reason: "missing_reading", trips: 2, revenue: 0, operationalCost: 0, operationalMargin: 0, sample: [] },
      ],
    };
    const { unmount } = renderCard({ data: { items: [noKm], costAnalysis: true } });
    expect(screen.getByText("Falta una lectura de km · 0 de 2 viajes")).toBeInTheDocument();
    unmount();

    renderCard({ data: { items: [], costAnalysis: true } });
    expect(screen.getByText(copy.emptyTitle)).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("API anterior: la tarjeta de siempre; error: reintentar", async () => {
    const user = userEvent.setup();
    const { unmount } = renderCard({ data: { items: [item] } });
    expect(screen.getByText("tarjeta de siempre")).toBeInTheDocument();
    unmount();

    const refetch = vi.fn();
    renderCard({ data: undefined, isError: true, refetch });
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });
});
