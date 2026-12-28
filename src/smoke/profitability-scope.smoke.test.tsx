/**
 * Smoke — Análisis › Rentabilidad (ADR-0050 alcance + F1 consolidación, mock API):
 * periodo del hub («Este mes» por defecto), sin gráfica mensual, tabla por Margen $,
 * tarjeta «Viajes con pérdida» que solo filtra los viajes de un grupo abierto.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Link, MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProfitabilityTab } from "@features/finance/presentation/pages/ProfitabilityTab";
import type { ProfitabilityTripsResponse } from "@features/finance/domain";
import { mockToast } from "@/test/mocks/toast";

const mockGetProfitabilityTrips = vi.fn();
const mockGetProfitabilityAggregate = vi.fn();
const downloadCsv = vi.hoisted(() => vi.fn());

vi.mock("@shared/utils/exportCsv", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/utils/exportCsv")>()),
  downloadCsv,
}));

vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  ...(await import("@/test/mocks/toast")).toastHooksMock(),
}));

vi.mock("@features/finance/infrastructure/financeApi", () => ({
  financeApi: {
    getProfitabilityTrips: (...args: unknown[]) =>
      mockGetProfitabilityTrips(...args),
    getProfitabilityAggregate: (...args: unknown[]) =>
      mockGetProfitabilityAggregate(...args),
  },
}));

vi.mock(
  "@features/finance/presentation/components/ProfitabilityMasterDetailTable",
  () => ({
    ProfitabilityMasterDetailTable: (props: {
      lossOnly?: boolean;
      from?: string;
      to?: string;
    }) => (
      <div
        data-testid="profitability-table-stub"
        data-loss-only={String(Boolean(props.lossOnly))}
        data-from={props.from}
        data-to={props.to}
      />
    ),
  }),
);

function operationalResponse(loss = 7): ProfitabilityTripsResponse {
  return {
    data: [],
    pagination: { page: 1, limit: 100, total: 120, totalPages: 2 },
    aggregates: {
      totalRevenue: 4000,
      totalActual: 1000,
      blendedMargin: 3000,
      blendedMarginPct: 75,
      totalProjectedRevenue: 3000,
      totalCancellationLoss: 250,
      totalCancelledInvoiceRevenue: 0,
      byProfitabilityStatus: {
        high: 100,
        medium: 10,
        low: 3,
        breakeven: 0,
        loss,
      },
    },
  };
}

function renderTab(path = "/finance/analysis?view=margin") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={queryClient}>
        <ProfitabilityTab />
        <Link to="/finance/analysis?view=margin&from=2026-08-01&to=2026-08-31">
          Otro periodo
        </Link>
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

type TripsCall = {
  limit?: number;
  scope?: string;
  from?: string;
  to?: string;
  profitabilityStatus?: string[];
};
type AggregateCall = TripsCall & { dimension?: string; sortBy?: string; sortOrder?: string };

describe("profitability scope smoke", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-06T18:00:00Z"));
    mockGetProfitabilityTrips.mockReset();
    mockGetProfitabilityAggregate.mockReset();
    mockGetProfitabilityAggregate.mockResolvedValue({ items: [] });
    mockGetProfitabilityTrips.mockResolvedValue(operationalResponse());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("defaults to «Este mes» (hub period) with the date basis next to the KPIs", async () => {
    renderTab();

    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: "Alcance" })).toBeInTheDocument();
      expect(screen.getByText("Ingreso")).toBeInTheDocument();
      // TD6: monto primario + % en subtitle (no «$ · %» en un solo nodo)
      expect(screen.getByText("$3,000.00")).toBeInTheDocument();
      expect(screen.getByText("75.00% del ingreso")).toBeInTheDocument();
    });

    expect(screen.getByText("Viajes por fecha de salida programada.")).toBeInTheDocument();
    // El selector de periodo vive en la franja del hub, no en la vista (D2).
    expect(screen.queryByRole("combobox", { name: "Periodo" })).not.toBeInTheDocument();
    expect(screen.queryByText(/todo el histórico/i)).not.toBeInTheDocument();

    const tripsCalls = mockGetProfitabilityTrips.mock.calls.map(
      (call) => call[0] as TripsCall,
    );
    expect(tripsCalls).toContainEqual(
      expect.objectContaining({
        scope: "operational",
        from: "2026-10-01",
        to: "2026-10-31",
      }),
    );
    expect(tripsCalls.map((call) => call.scope)).not.toContain("all");
    expect(tripsCalls.map((call) => call.scope)).not.toContain("with_in_progress");
  });

  it("has no monthly chart, sparkline nor «Mes» grouping, and lets the API sort the groups", async () => {
    renderTab();
    await screen.findByTestId("profitability-table-stub");

    expect(screen.queryByText("Ingreso vs gasto real por mes")).not.toBeInTheDocument();
    expect(screen.queryByTestId("profitability-charts-stub")).not.toBeInTheDocument();

    await waitFor(() => expect(mockGetProfitabilityAggregate).toHaveBeenCalled());
    const aggregateCalls = mockGetProfitabilityAggregate.mock.calls.map(
      (call) => call[0] as AggregateCall,
    );
    expect(aggregateCalls.map((call) => call.dimension)).not.toContain("month");
    expect(aggregateCalls).toContainEqual(
      expect.objectContaining({
        dimension: "client",
        sortOrder: "desc",
        from: "2026-10-01",
        to: "2026-10-31",
      }),
    );
    expect(aggregateCalls.every((call) => call.sortBy == null)).toBe(true);
  });

  it("offers the grouped table as the default CSV and the trip sample with its limit", async () => {
    const user = userEvent.setup();
    mockGetProfitabilityAggregate.mockResolvedValue({
      items: [
        {
          key: "c1",
          label: "ACME",
          tripCount: 3,
          totalRevenue: 3000,
          totalActual: 1000,
          blendedMargin: 2000,
          blendedMarginPct: 66.67,
        },
      ],
      marginBasis: "trip_expenses",
    });
    renderTab();

    const trigger = await screen.findByRole("button", { name: /Exportar CSV/ });
    await waitFor(() => expect(trigger).toBeEnabled());
    expect(screen.queryByRole("button", { name: /Exportar muestra/i })).not.toBeInTheDocument();

    await user.click(trigger);
    const items = await screen.findAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual([
      "Tabla por cliente del periodo",
      "Muestra de viajes (máx. 100)",
    ]);

    // Los 100 viajes se piden solo al exportar la muestra.
    const limits = () =>
      mockGetProfitabilityTrips.mock.calls.map((call) => (call[0] as TripsCall).limit);
    expect(limits().every((limit) => limit === 1)).toBe(true);
    await user.click(items[1]!);
    await waitFor(() => expect(limits()).toContain(100));
  });

  it("exports the sample of the clicked period even if the period changes meanwhile (QA 1)", async () => {
    const user = userEvent.setup();
    downloadCsv.mockClear();
    mockToast.toast.mockClear();
    let resolveSample: (value: ProfitabilityTripsResponse) => void = () => {};
    mockGetProfitabilityTrips.mockImplementation((filters: TripsCall) =>
      filters.limit === 100
        ? new Promise<ProfitabilityTripsResponse>((resolve) => {
            resolveSample = resolve;
          })
        : Promise.resolve(operationalResponse()),
    );
    renderTab("/finance/analysis?view=margin&from=2026-09-01&to=2026-09-30");

    const trigger = await screen.findByRole("button", { name: /Exportar CSV/ });
    await waitFor(() => expect(trigger).toBeEnabled());
    await user.click(trigger);
    await user.click(await screen.findByRole("menuitem", { name: /Muestra de viajes/ }));
    await user.click(screen.getByRole("link", { name: "Otro periodo" }));
    await waitFor(() =>
      expect(screen.getByTestId("profitability-table-stub")).toHaveAttribute(
        "data-from",
        "2026-08-01",
      ),
    );

    const response = operationalResponse();
    resolveSample({
      ...response,
      data: [
        {
          tripId: "t1",
          tripCode: "V-SEP",
          clientName: "ACME",
          vehicleId: "v1",
          driverId: "d1",
          originCity: "León",
          destinationCity: "Celaya",
          scheduledDeparture: "2026-09-10T10:00:00.000Z",
          revenue: 1000,
          actualTotal: 900,
          grossMargin: 100,
          grossMarginPct: 10,
          profitabilityStatus: "low",
          hasPendingExpenses: false,
        },
      ],
    });

    await waitFor(() => expect(mockToast.toast).toHaveBeenCalledTimes(1));
    expect(mockToast.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Archivo exportado",
        description: "Muestra de 1 de 120 viajes (CSV).",
      }),
    );
    expect(downloadCsv).toHaveBeenCalledTimes(1);
    expect(downloadCsv.mock.calls[0]?.[2]).toEqual([
      expect.arrayContaining(["V-SEP"]),
    ]);
    const sampleCalls = mockGetProfitabilityTrips.mock.calls
      .map((call) => call[0] as TripsCall)
      .filter((call) => call.limit === 100);
    expect(sampleCalls).toEqual([
      expect.objectContaining({ from: "2026-09-01", to: "2026-09-30" }),
    ]);
  });

  it("the loss card only filters the trips of an opened group, not the totals", async () => {
    const user = userEvent.setup();
    renderTab();

    expect(await screen.findByText("7 de 120")).toBeInTheDocument();
    const table = screen.getByTestId("profitability-table-stub");
    expect(table).toHaveAttribute("data-loss-only", "false");

    await user.click(
      screen.getByRole("button", { name: "Ver solo estos al abrir un grupo" }),
    );

    await waitFor(() =>
      expect(screen.getByTestId("profitability-table-stub")).toHaveAttribute(
        "data-loss-only",
        "true",
      ),
    );
    expect(screen.getByText(/Los totales no cambian/)).toBeInTheDocument();
    expect(screen.getByText("Viajes del grupo: solo con pérdida")).toBeInTheDocument();
    const tripsCalls = mockGetProfitabilityTrips.mock.calls.map(
      (call) => call[0] as TripsCall,
    );
    expect(tripsCalls.every((call) => call.profitabilityStatus == null)).toBe(true);
  });

  it("opens a single month from «Cifras por mes» as the period (D5)", async () => {
    renderTab("/finance/analysis?view=margin&from=2026-09-01&to=2026-09-30");

    expect(await screen.findByTestId("profitability-table-stub")).toHaveAttribute(
      "data-from",
      "2026-09-01",
    );
    await waitFor(() =>
      expect(mockGetProfitabilityTrips).toHaveBeenCalledWith(
        expect.objectContaining({ from: "2026-09-01", to: "2026-09-30" }),
      ),
    );
  });
});
