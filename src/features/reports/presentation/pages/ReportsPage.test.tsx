import { describe, expect, it, vi, beforeEach } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockToast } from "@/test/mocks/toast";
import { renderWithTheme } from "@/test/renderWithTheme";
import { ReportsPage } from "./ReportsPage";

const { permissionsState, financeQueries, downloadCsv, exportTrips } = vi.hoisted(() => ({
  exportTrips: vi.fn(),
  downloadCsv: vi.fn(),
  financeQueries: {
    aging: { refetch: vi.fn(), fetchStatus: "idle", enabled: undefined as unknown },
    margin: {
      refetch: vi.fn(),
      fetchStatus: "idle",
      enabled: undefined as unknown,
      filters: undefined as unknown,
    },
    expenses: { refetch: vi.fn(), fetchStatus: "idle", enabled: undefined as unknown },
  },
  permissionsState: {
    hasPermission: (_module: string, _action?: string): boolean => true,
  },
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => permissionsState,
}));

vi.mock("@features/finance", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@features/finance")>();
  return {
    ...actual,
    useAgingByClient: (options?: { enabled?: boolean }) => {
      financeQueries.aging.enabled = options?.enabled;
      return financeQueries.aging;
    },
    useProfitabilityTrips: (filters: unknown, options?: { enabled?: boolean }) => {
      financeQueries.margin.enabled = options?.enabled;
      financeQueries.margin.filters = filters;
      return financeQueries.margin;
    },
    useExpensesByDimension: (_filters: unknown, options?: { enabled?: boolean }) => {
      financeQueries.expenses.enabled = options?.enabled;
      return financeQueries.expenses;
    },
  };
});

vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  ...(await import("@/test/mocks/toast")).toastHooksMock(),
}));

vi.mock("@shared/utils/exportCsv", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/utils/exportCsv")>()),
  downloadCsv,
}));

vi.mock("../hooks/useExportTrips", () => ({
  useExportTrips: () => exportTrips,
}));

describe("ReportsPage", () => {
  beforeEach(() => {
    permissionsState.hasPermission = () => true;
    for (const query of Object.values(financeQueries)) {
      query.refetch.mockReset();
      query.fetchStatus = "idle";
      query.enabled = undefined;
    }
    downloadCsv.mockClear();
    exportTrips.mockReset();
    mockToast.toast.mockClear();
  });

  const EXPORTS = [
    ["aging", "Antigüedad de saldos por cliente", "No hay saldos pendientes para exportar.", []],
    [
      "margin",
      "Viajes del mes con su margen",
      "No hay viajes completados con salida este mes.",
      { data: [], pagination: { total: 0 }, aggregates: {} },
    ],
    ["expenses", "Gastos por unidad", "No hay gastos aprobados en el mes en curso.", []],
  ] as const;

  const button = (action: string, subject: string) =>
    screen.getByRole("button", { name: `${action}: ${subject}` });

  it("opening Reportes runs no finance query (R3)", () => {
    renderWithTheme(<ReportsPage />, { route: ["/reports"] });
    for (const query of Object.values(financeQueries)) {
      expect(query.enabled).toBe(false);
      expect(query.refetch).not.toHaveBeenCalled();
    }
  });

  it.each(EXPORTS)(
    "%s: a failure stays in its row with Reintentar and is never read as «sin datos» (H8)",
    async (key, subject, emptyText, emptyData) => {
      const user = userEvent.setup();
      renderWithTheme(<ReportsPage />, { route: ["/reports"] });

      // Falla con datos vacíos en caché: manda el error.
      financeQueries[key].refetch.mockResolvedValue({ data: emptyData, isError: true });
      await user.click(button("Descargar CSV", subject));
      const retry = await screen.findByRole("button", { name: `Reintentar: ${subject}` });
      const row = within(retry.closest("li")!);
      expect(row.getByRole("alert")).toHaveTextContent("No se pudo preparar el archivo");
      expect(screen.queryByText(emptyText)).not.toBeInTheDocument();
      expect(retry).toHaveFocus();
      for (const [otherKey, other] of EXPORTS) {
        if (otherKey !== key) expect(button("Descargar CSV", other)).toBeEnabled();
      }

      financeQueries[key].refetch.mockResolvedValue({ data: emptyData, isError: false });
      await user.click(retry);
      expect(await row.findByText(emptyText)).toBeInTheDocument();
      expect(row.queryByRole("alert")).not.toBeInTheDocument();
      expect(button("Descargar CSV", subject)).toBeDisabled();
      expect(downloadCsv).not.toHaveBeenCalled();
    },
  );

  it.each(EXPORTS)("%s: only its button is blocked while its file loads", (key, subject) => {
    financeQueries[key].fetchStatus = "fetching";
    renderWithTheme(<ReportsPage />, { route: ["/reports"] });
    expect(button("Preparando…", subject)).toBeDisabled();
    for (const [otherKey, other] of EXPORTS) {
      if (otherKey !== key) expect(button("Descargar CSV", other)).toBeEnabled();
    }
  });

  it("Viajes: «sin datos» goes away when the filters change", async () => {
    const user = userEvent.setup();
    const emptyText = "No hay viajes para exportar con los filtros actuales.";
    renderWithTheme(<ReportsPage />, { route: ["/reports"] });

    exportTrips.mockResolvedValue("empty");
    await user.type(screen.getByLabelText("Buscar viaje"), "TRP");
    await user.click(button("Descargar CSV", "Viajes"));
    expect(await screen.findByText(emptyText)).toBeInTheDocument();
    expect(exportTrips).toHaveBeenLastCalledWith(expect.objectContaining({ search: "TRP" }));

    await user.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    expect(screen.queryByText(emptyText)).not.toBeInTheDocument();
    expect(button("Descargar CSV", "Viajes")).toBeEnabled();
  });

  it("Viajes: an answer for the previous filters is not shown for the new ones", async () => {
    const user = userEvent.setup();
    let answer: (outcome: string) => void = () => {};
    exportTrips.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    renderWithTheme(<ReportsPage />, { route: ["/reports"] });

    await user.click(button("Descargar CSV", "Viajes"));
    await user.type(screen.getByLabelText("Buscar viaje"), "TRP");
    answer("empty");

    await waitFor(() => expect(button("Descargar CSV", "Viajes")).toBeEnabled());
    expect(screen.queryByText(/No hay viajes para exportar/)).not.toBeInTheDocument();
  });

  it("Viajes: a rejected request shows the failure in its card", async () => {
    const user = userEvent.setup();
    exportTrips.mockRejectedValue(new Error("network"));
    renderWithTheme(<ReportsPage />, { route: ["/reports"] });
    await user.click(button("Descargar CSV", "Viajes"));
    expect(await screen.findByRole("alert")).toHaveTextContent("No se pudo preparar el archivo");
    expect(button("Reintentar", "Viajes")).toBeEnabled();
  });

  it("the margin CSV asks for the current month, most recent departures first (H6)", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-06T18:00:00Z"));
    try {
      renderWithTheme(<ReportsPage />, { route: ["/reports"] });
      expect(financeQueries.margin.filters).toMatchObject({
        limit: 100,
        from: "2026-10-01",
        to: "2026-10-31",
        sortBy: "scheduledDeparture",
        sortOrder: "desc",
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ["finance.read", "reports", "export"],
    ["reports.export", "finance", "read"],
  ])("only %s is not enough for the finance CSV (C11)", (_has, deniedModule, deniedAction) => {
    permissionsState.hasPermission = (module: string, action?: string) =>
      !(module === deniedModule && action === deniedAction);
    renderWithTheme(<ReportsPage />, { route: ["/reports"] });
    for (const [, subject] of EXPORTS) {
      expect(
        screen.queryByRole("button", { name: `Descargar CSV: ${subject}` }),
      ).not.toBeInTheDocument();
    }
    // Los accesos siguen dependiendo solo de finance.read.
    expect(screen.queryAllByRole("link", { name: /^Cartera/ })).toHaveLength(
      deniedModule === "finance" ? 0 : 1,
    );
  });

  it("without exports nor finance.read: shows Inicio and who does the downloads", () => {
    permissionsState.hasPermission = (module: string) =>
      module !== "finance" && module !== "reports";
    renderWithTheme(<ReportsPage />, { route: ["/reports"] });

    expect(screen.getAllByRole("link", { name: /^(Inicio|Tendencia|Margen|Cartera)/ })).toHaveLength(1);
    expect(screen.getByRole("link", { name: /^Inicio/ })).toHaveAttribute("href", "/dashboard");
    expect(
      screen.getByText("Las descargas las hace un administrador, gerente o contador."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });
});
