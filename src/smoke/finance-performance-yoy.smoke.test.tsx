/**
 * Smoke — Finanzas › Análisis › Mes a mes: comparativa mensual e interanual (mock API).
 * Vista por defecto de Análisis; KPIs solo con meses completos y el mes en curso
 * como fila extra sin variación (N5).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FinanceAnalysisPage } from "@features/finance/presentation/pages/FinanceAnalysisPage";
import type { MonthlyPerformance, PeriodFinancials } from "@features/finance/domain";

const mockGetMonthlyPerformance = vi.fn();

vi.mock("@features/finance/infrastructure/financeApi", () => ({
  financeApi: {
    getMonthlyPerformance: (...args: unknown[]) => mockGetMonthlyPerformance(...args),
  },
}));

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
    <div>{children}</div>
  ),
  ComposedChart: ({
    children,
    data,
  }: {
    children: React.ReactNode;
    data: unknown[];
  }) => (
    <div data-testid="composed-chart" data-points={data.length}>
      {children}
    </div>
  ),
  // Sparkline (KPI Mes a mes F4) — AreaChart / LineChart
  AreaChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="sparkline-area">{children}</div>
  ),
  LineChart: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="sparkline-line">{children}</div>
  ),
  Area: () => null,
  Bar: ({ dataKey }: { dataKey: string }) => <span data-testid={`bar-${dataKey}`} />,
  Line: ({ dataKey }: { dataKey: string }) => <span data-testid={`line-${dataKey}`} />,
  CartesianGrid: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
}));

function financials(
  period: string,
  revenue: number,
  cost: number,
  tripCount: number,
  provisional: Partial<
    Pick<
      PeriodFinancials,
      "incompleteTripCount" | "tripsWithPendingExpenses" | "provisional"
    >
  > = {},
): PeriodFinancials {
  return {
    period,
    actualRevenue: revenue,
    actualCost: cost,
    actualMargin: revenue - cost,
    tripCount,
    incompleteTripCount: provisional.incompleteTripCount ?? 0,
    tripsWithPendingExpenses: provisional.tripsWithPendingExpenses ?? 0,
    provisional: provisional.provisional ?? false,
  };
}

function performanceWithPreviousYear(): MonthlyPerformance {
  return {
    periods: ["2026-08", "2026-09", "2026-10"],
    current: [
      financials("2026-08", 1000, 600, 2),
      financials("2026-09", 2000, 1000, 3),
      financials("2026-10", 500, 100, 1),
    ],
    previous: [
      financials("2025-08", 800, 500, 1),
      financials("2025-09", 1500, 900, 2),
      financials("2025-10", 0, 0, 0),
    ],
  };
}

function performanceWithoutPreviousYear(): MonthlyPerformance {
  const data = performanceWithPreviousYear();
  return {
    ...data,
    previous: data.previous.map((row) => financials(row.period, 0, 0, 0)),
  };
}

/** Lo que manda el API: 12 meses completos y el mes en curso (oct 2025 a oct 2026). */
function performanceThirteenMonths(): MonthlyPerformance {
  const periods = Array.from({ length: 13 }, (_, index) =>
    new Date(Date.UTC(2025, 9 + index, 1)).toISOString().slice(0, 7),
  );
  const previousYear = (period: string) =>
    `${Number(period.slice(0, 4)) - 1}${period.slice(4)}`;
  return {
    periods,
    current: periods.map((period) => financials(period, 1000, 600, 2)),
    previous: periods.map((period) => financials(previousYear(period), 800, 500, 1)),
  };
}

function renderPage(path = "/finance/analysis?view=performance") {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <MemoryRouter initialEntries={[path]}>
      <QueryClientProvider client={queryClient}>
        <FinanceAnalysisPage />
      </QueryClientProvider>
    </MemoryRouter>,
  );
}

describe("finance performance YoY smoke", () => {
  beforeEach(() => {
    mockGetMonthlyPerformance.mockReset();
  });

  it("is the default view of Análisis, ordered Tendencia · Margen · Gasto de viaje", async () => {
    mockGetMonthlyPerformance.mockResolvedValue(performanceWithPreviousYear());
    renderPage("/finance/analysis");

    const nav = screen.getByRole("tablist", { name: "Tipo de análisis" });
    expect(
      screen.getByRole("tab", { name: "Tendencia", selected: true }),
    ).toBeInTheDocument();
    expect(
      within(nav)
        .getAllByRole("tab")
        .map((tab) => tab.textContent),
    ).toEqual(["Tendencia", "Margen", "Gasto de viaje"]);
    expect(
      await screen.findByText("Ingreso, costo operativo y margen mes a mes"),
    ).toBeInTheDocument();
    // D1/D3: periodo por defecto «Este mes» con fecha de corte en la franja fija
    expect(screen.getByRole("combobox", { name: "Periodo" })).toHaveTextContent("Este mes");
    expect(screen.getByRole("note", { name: "Alcance del análisis" })).toHaveTextContent(
      /mes en curso · datos al \d{2} \S+/,
    );
  });

  it("totals only complete months and shows the month in progress without comparison", async () => {
    mockGetMonthlyPerformance.mockResolvedValue(performanceWithPreviousYear());
    renderPage();

    expect(
      screen.getByRole("tab", { name: "Tendencia", selected: true }),
    ).toBeInTheDocument();
    // Mientras carga no hay totales en cero.
    expect(
      screen.queryByRole("region", { name: "Totales del rango" }),
    ).not.toBeInTheDocument();
    const kpis = await screen.findByRole("region", { name: "Totales del rango" });
    expect(await within(kpis).findByText("$3,000.00")).toBeInTheDocument();
    // Sin meta.margin_basis operativa no hay Resultado: las KPI siguen en Tendencia.
    expect(
      screen.queryByRole("region", { name: /^Resultado operativo/ }),
    ).not.toBeInTheDocument();
    // D5: la ventana de Tendencia es propia, no la del periodo del hub
    expect(screen.getByText(/^Ventana de la gráfica: .*No cambia con el periodo de arriba\.$/)).toBeInTheDocument();
    // F4: YoY va en subtitle compuesto (detalle · vs año ant. · Variation)
    expect(
      within(kpis).getByText(/vs \$2,300\.00 año anterior/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Totales de ago 2026 a sep 2026 · 2 meses completos. oct 2026 va en curso y se suma al terminar el mes.",
      ),
    ).toBeInTheDocument();

    expect(
      screen.getByText("Ingreso, costo operativo y margen mes a mes"),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId("composed-chart")).toHaveLength(2);
    expect(screen.getAllByTestId("bar-previousRevenue")).toHaveLength(1);
    expect(screen.getByTestId("line-previousMarginPct")).toBeInTheDocument();
    expect(screen.getByText("Ingreso año anterior")).toBeInTheDocument();

    expect(screen.getByRole("switch", { name: "Comparar con año anterior" })).toBeChecked();
    expect(screen.getAllByText("oct 2026 (en curso)").length).toBeGreaterThan(0);
    expect(screen.getByText("Se compara cuando termine el mes")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Ingreso vs año ant." })).toBeInTheDocument();
    expect(mockGetMonthlyPerformance).toHaveBeenCalledWith(13);
  });

  it("shows the Resultado operativo first with operational basis and drops duplicated KPIs", async () => {
    const base = performanceWithPreviousYear();
    const withSplit = (row: PeriodFinancials, expenses: number): PeriodFinancials => ({
      ...row,
      operationalCost: row.actualCost,
      operationalMargin: row.actualMargin,
      tripExpensesCost: expenses,
      tripCommissionCost: row.actualCost - expenses,
      periodPersonnelCost: 100,
    });
    mockGetMonthlyPerformance.mockResolvedValue({
      ...base,
      current: [
        withSplit(base.current[0]!, 450),
        withSplit(base.current[1]!, 800),
        withSplit(base.current[2]!, 100),
      ],
      previous: base.previous.map((row) => withSplit(row, row.actualCost)),
      marginBasis: "operational",
    } satisfies MonthlyPerformance);
    renderPage("/finance/analysis?view=performance&from=2026-08-01&to=2026-09-30");

    const result = await screen.findByRole("region", {
      name: "Resultado operativo · ago–sep 2026",
    });
    await within(result).findByText("$3,000.00");
    const row = (label: string) =>
      within(result).getByText(label).closest("[data-row]") as HTMLElement;
    // ago + sep: ingreso 3,000 · gasto 1,250 + comisión 350 = costo 1,600
    expect(within(row("Ingreso")).getByText("$3,000.00")).toBeInTheDocument();
    expect(within(row("Gasto de viaje")).getByText("$1,250.00")).toBeInTheDocument();
    expect(within(row("Comisión a operador")).getByText("$350.00")).toBeInTheDocument();
    expect(
      within(row("Conforman el costo operativo")).getByText("$1,600.00"),
    ).toBeInTheDocument();
    expect(within(row("Margen operativo")).getByText("$1,400.00")).toBeInTheDocument();
    expect(within(row("Costo de personal")).getByText("$200.00")).toBeInTheDocument();
    expect(within(row("Después de personal")).getByText("$1,200.00")).toBeInTheDocument();

    expect(
      screen.queryByRole("region", { name: "Totales del rango" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("Ingreso, costo operativo y margen mes a mes"),
    ).toBeInTheDocument();
    expect(
      result.compareDocumentPosition(
        screen.getByRole("switch", { name: "Comparar con año anterior" }),
      ) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("links each month to Rentabilidad for that month (D5)", async () => {
    mockGetMonthlyPerformance.mockResolvedValue(performanceWithPreviousYear());
    renderPage();

    expect(
      await screen.findByRole("link", { name: "Ver rentabilidad de sep 2026" }),
    ).toHaveAttribute("href", "/finance/analysis?view=margin&from=2026-09-01&to=2026-09-30");
  });

  it("toggles the previous-year comparison and changes the month window", async () => {
    const user = userEvent.setup();
    mockGetMonthlyPerformance.mockResolvedValue(performanceWithPreviousYear());
    renderPage();

    await screen.findByText("$3,000.00");
    const compare = screen.getByRole("switch", { name: "Comparar con año anterior" });

    await user.click(compare);

    expect(compare).not.toBeChecked();
    expect(screen.queryByTestId("bar-previousRevenue")).not.toBeInTheDocument();
    expect(screen.queryByText(/vs .* año anterior/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", { name: "Ingreso vs año ant." }),
    ).not.toBeInTheDocument();

  });

  it("asks for 13 months once and shows 7 when choosing 6 complete months", async () => {
    const user = userEvent.setup();
    mockGetMonthlyPerformance.mockResolvedValue(performanceThirteenMonths());
    renderPage();
    const months = () => screen.getAllByRole("link", { name: /^Ver rentabilidad de / });

    await screen.findByRole("link", { name: "Ver rentabilidad de oct 2025" });
    expect(months()).toHaveLength(13);

    await user.click(screen.getByRole("button", { name: "Últimos 6 meses completos" }));
    expect(months()).toHaveLength(7);
    expect(mockGetMonthlyPerformance).toHaveBeenCalledTimes(1);
    expect(mockGetMonthlyPerformance).toHaveBeenCalledWith(13);
  });

  it("disables the comparison and explains why when there is no previous-year data", async () => {
    mockGetMonthlyPerformance.mockResolvedValue(performanceWithoutPreviousYear());
    renderPage();

    const notice = await screen.findByText(
      "Aún no hay datos de ago 2025 a sep 2025 para comparar.",
    );
    const compare = screen.getByRole("switch", { name: "Comparar con año anterior" });
    expect(compare).not.toBeChecked();
    expect(compare).toBeDisabled();
    expect(compare).toHaveAccessibleDescription(notice.textContent ?? "");

    const kpis = screen.getByRole("region", { name: "Totales del rango" });
    expect(await within(kpis).findByText("$3,000.00")).toBeInTheDocument();
    expect(screen.queryByText(/vs .* año anterior/)).not.toBeInTheDocument();
    expect(screen.queryByText("Nuevo")).not.toBeInTheDocument();

    expect(screen.queryByTestId("bar-previousRevenue")).not.toBeInTheDocument();
    expect(screen.queryByTestId("line-previousMarginPct")).not.toBeInTheDocument();
    expect(screen.queryByText("Ingreso año anterior")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", { name: "Ingreso vs año ant." }),
    ).not.toBeInTheDocument();
  });

  it("shows the empty state when there are no completed trips in the range", async () => {
    mockGetMonthlyPerformance.mockResolvedValue({
      periods: ["2026-09", "2026-10"],
      current: [financials("2026-09", 0, 0, 0), financials("2026-10", 0, 0, 0)],
      previous: [financials("2025-09", 0, 0, 0), financials("2025-10", 0, 0, 0)],
    });
    renderPage();

    expect(
      await screen.findByText("Sin viajes completados en el rango"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("composed-chart")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Exportar CSV/ })).toBeDisabled();
  });

  it("with only the month in progress shows it in the KPIs and disables the comparison", async () => {
    mockGetMonthlyPerformance.mockResolvedValue({
      periods: ["2026-10"],
      current: [financials("2026-10", 700, 200, 2)],
      previous: [financials("2025-10", 900, 300, 3)],
    });
    renderPage();

    expect(
      await screen.findByText(
        "oct 2026 (en curso) · aún no hay meses completos para sumar ni comparar.",
      ),
    ).toBeInTheDocument();
    const kpis = screen.getByRole("region", { name: "Totales del rango" });
    expect(within(kpis).getByText("$700.00")).toBeInTheDocument();
    expect(screen.getByRole("switch", { name: "Comparar con año anterior" })).toBeDisabled();
    expect(screen.queryByText(/^vs .* año anterior$/)).not.toBeInTheDocument();
  });
});
