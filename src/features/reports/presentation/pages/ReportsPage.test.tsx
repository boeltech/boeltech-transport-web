import { describe, expect, it, vi, beforeEach } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockToast } from "@/test/mocks/toast";
import { renderWithTheme } from "@/test/renderWithTheme";
import { ReportsPage } from "./ReportsPage";

const { permissionsState, financeQueries, downloadCsv } = vi.hoisted(() => ({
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
  useExportTrips: () => ({
    exportTrips: vi.fn(),
    isExporting: false,
  }),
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
    mockToast.toast.mockClear();
  });

  const EXPORT_BUTTONS = [
    ["aging", "Antigüedad de saldos por cliente", "No hay saldos pendientes para exportar.", []],
    [
      "margin",
      "Viajes del mes con su margen (máx. 100, los más recientes)",
      "No hay viajes completados con salida este mes.",
      { data: [], pagination: { total: 0 }, aggregates: {} },
    ],
    [
      "expenses",
      "Gastos por unidad (mes en curso)",
      "No hay gastos aprobados en el mes en curso.",
      [],
    ],
  ] as const;

  it("opening Reportes runs no finance query (R3)", () => {
    renderWithTheme(<ReportsPage />, { route: ["/reports"] });
    for (const query of Object.values(financeQueries)) {
      expect(query.enabled).toBe(false);
      expect(query.refetch).not.toHaveBeenCalled();
    }
  });

  it.each(EXPORT_BUTTONS)(
    "%s: a failure is never read as «sin datos» (H8)",
    async (key, name, emptyText, emptyData) => {
      const user = userEvent.setup();
      renderWithTheme(<ReportsPage />, { route: ["/reports"] });

      // Falla con datos vacíos en caché: manda el error.
      financeQueries[key].refetch.mockResolvedValue({ data: emptyData, isError: true });
      await user.click(screen.getByRole("button", { name }));
      await waitFor(() => expect(mockToast.toast).toHaveBeenCalledTimes(1));
      expect(mockToast.toast).toHaveBeenLastCalledWith(
        expect.objectContaining({
          title: "No se pudo preparar el archivo",
          description: "Revisa tu conexión e intenta de nuevo.",
        }),
      );

      financeQueries[key].refetch.mockResolvedValue({ data: emptyData, isError: false });
      await user.click(screen.getByRole("button", { name }));
      await waitFor(() => expect(mockToast.toast).toHaveBeenCalledTimes(2));
      expect(mockToast.toast).toHaveBeenLastCalledWith(
        expect.objectContaining({ description: emptyText }),
      );
      expect(downloadCsv).not.toHaveBeenCalled();
    },
  );

  it.each(EXPORT_BUTTONS)("%s: disabled while its file loads", (key, name) => {
    financeQueries[key].fetchStatus = "fetching";
    renderWithTheme(<ReportsPage />, { route: ["/reports"] });
    for (const [otherKey, otherName] of EXPORT_BUTTONS) {
      const button = screen.getByRole("button", { name: otherName });
      if (otherKey === key) expect(button).toBeDisabled();
      else expect(button).toBeEnabled();
    }
    expect(
      screen.getByRole("button", { name }).querySelector(".animate-spin"),
    ).not.toBeNull();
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
    for (const [, name] of EXPORT_BUTTONS) {
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    }
    // Las tarjetas siguen dependiendo solo de finance.read.
    expect(screen.queryAllByText("Cartera y cobranza")).toHaveLength(
      deniedModule === "finance" ? 0 : 1,
    );
  });

  it("renders business intelligence catalog entries for finance roles", () => {
    renderWithTheme(<ReportsPage />, { route: ["/reports"] });

    expect(
      screen.getByRole("heading", { name: "Reportes" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Comparativa mensual e interanual")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ver comparativa$/i })).toHaveAttribute(
      "href",
      "/finance/analysis?view=performance",
    );
    expect(screen.getByText("Margen")).toBeInTheDocument();
    expect(screen.getByText("Cartera y cobranza")).toBeInTheDocument();
    expect(screen.getByText("Gastos por unidad, operador o ruta")).toBeInTheDocument();
    expect(screen.getByText("Operación y volumen de viajes")).toBeInTheDocument();
    expect(screen.getByText("Comparativa por sucursal")).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Ver análisis/i })).toHaveLength(2);
    expect(screen.getByRole("link", { name: /Ver cartera/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ver Inicio/i })).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Ver comparativa en Inicio/i }),
    ).toHaveAttribute("href", "/dashboard");
    expect(screen.getByRole("link", { name: /Ver cartera/i })).toHaveAttribute(
      "href",
      "/finance",
    );
  });

  it("hides finance catalog entries for operational roles without finance.read", () => {
    permissionsState.hasPermission = (module: string, action?: string) => {
      if (module === "finance" && action === "read") return false;
      if (module === "reports" && action === "export") return false;
      return true;
    };

    renderWithTheme(<ReportsPage />, { route: ["/reports"] });

    expect(
      screen.queryByText("Comparativa mensual e interanual"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Margen")).not.toBeInTheDocument();
    expect(screen.queryByText("Cartera y cobranza")).not.toBeInTheDocument();
    expect(screen.queryByText("Gastos por unidad, operador o ruta")).not.toBeInTheDocument();
    expect(screen.getByText("Operación y volumen de viajes")).toBeInTheDocument();
    expect(screen.getByText("Comparativa por sucursal")).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /Finanzas → Análisis/i }),
    ).not.toBeInTheDocument();
  });
});
