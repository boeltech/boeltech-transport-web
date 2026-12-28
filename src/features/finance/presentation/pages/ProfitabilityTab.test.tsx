import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { useLocation } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { mockToast } from "@/test/mocks/toast";
import { renderWithTheme } from "@/test/renderWithTheme";
import type {
  MarginBasis,
  ProfitabilityAggregateFilters,
  ProfitabilityAggregateResponse,
  ProfitabilityTripItem,
  ProfitabilityTripsFilters,
} from "@features/finance/domain";
import { financeCopy } from "../copy";
import { ProfitabilityTab } from "./ProfitabilityTab";

interface TripsData {
  data: ProfitabilityTripItem[];
  pagination: { total: number };
  aggregates: { totalOperationalCost?: number };
  marginBasis?: MarginBasis;
  snapshotRefreshedAt?: string;
}

const tripsQuery = vi.hoisted(() => ({
  data: undefined as TripsData | undefined,
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
  calls: [] as ProfitabilityTripsFilters[],
}));

/** Muestra del CSV: se pide al pulsar. */
const fetchSample = vi.hoisted(() => vi.fn());

const aggregateQuery = vi.hoisted(() => ({
  data: { items: [] } as ProfitabilityAggregateResponse,
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
  lastFilters: undefined as ProfitabilityAggregateFilters | undefined,
}));

const downloadCsv = vi.hoisted(() => vi.fn());
vi.mock("@shared/utils/exportCsv", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/utils/exportCsv")>()),
  downloadCsv,
}));

vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  ...(await import("@/test/mocks/toast")).toastHooksMock(),
}));

vi.mock("@features/finance/application", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@features/finance/application")>();
  return {
    ...actual,
    useFetchProfitabilityTrips: () => fetchSample,
    useProfitabilityTrips: (filters: ProfitabilityTripsFilters) => {
      tripsQuery.calls.push(filters);
      return {
        data: tripsQuery.data,
        isLoading: tripsQuery.isLoading,
        isError: tripsQuery.isError,
        refetch: tripsQuery.refetch,
      };
    },
    useProfitabilityAggregate: (filters: ProfitabilityAggregateFilters) => {
      aggregateQuery.lastFilters = filters;
      return {
        data: aggregateQuery.data,
        isLoading: aggregateQuery.isLoading,
        isError: aggregateQuery.isError,
        refetch: aggregateQuery.refetch,
      };
    },
  };
});

vi.mock("../components", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../components")>();
  return {
    ...actual,
    ProfitabilityKpiCards: () => <div data-testid="margin-kpis" />,
    ProfitabilityMasterDetailTable: ({
      emptyState,
    }: {
      emptyState: ReactNode;
    }) => <div data-testid="margin-table">{emptyState}</div>,
    ProfitabilityScopeToolbar: () => <div data-testid="margin-scope" />,
  };
});

const copy = financeCopy.profitability;

function LocationProbe() {
  const location = useLocation();
  return <div data-testid="location">{location.search}</div>;
}

function renderTab(search: string) {
  return renderWithTheme(
    <>
      <ProfitabilityTab />
      <LocationProbe />
    </>,
    { route: [`/finance/analysis${search}`], resolvedTheme: "light" },
  );
}

function currentSearch(): URLSearchParams {
  return new URLSearchParams(screen.getByTestId("location").textContent ?? "");
}

describe("ProfitabilityTab — F2 empty/error + F3 chips/toolbar", () => {
  beforeEach(() => {
    tripsQuery.data = { data: [], pagination: { total: 0 }, aggregates: {} };
    tripsQuery.isLoading = false;
    tripsQuery.isError = false;
    tripsQuery.calls = [];
    fetchSample.mockReset();
    downloadCsv.mockClear();
    mockToast.toast.mockClear();
    aggregateQuery.data = { items: [] };
    aggregateQuery.isLoading = false;
    aggregateQuery.isError = false;
    tripsQuery.refetch.mockClear();
    aggregateQuery.refetch.mockClear();
  });

  describe("with today fixed at 2026-10-06", () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-10-06T18:00:00Z"));
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it("empty en «Este mes» (default): ofrece mes anterior y ampliar a 12 meses (P1-a)", async () => {
      const user = userEvent.setup();
      renderTab("?view=margin");

      expect(screen.getByText(copy.empty.currentMonthTitle)).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: copy.empty.viewPreviousMonth }));
      expect(currentSearch().get("from")).toBe("2026-09-01");
      expect(currentSearch().get("to")).toBe("2026-09-30");
    });

    it("«Ampliar a 12 meses» escribe last_12 explícito en la URL (D9)", async () => {
      const user = userEvent.setup();
      renderTab("?view=margin");

      await user.click(screen.getByRole("button", { name: copy.empty.widenPeriod }));
      expect(currentSearch().get("from")).toBe("2025-10-01");
      expect(currentSearch().get("to")).toBe("2026-09-30");
    });

    it("empty en 12 meses: sin ampliar, con CTA a Tendencia", () => {
      renderTab("?view=margin&from=2025-10-01&to=2026-09-30");

      expect(screen.getByText(copy.empty.absoluteTitle)).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: copy.empty.widenPeriod }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: copy.empty.viewPerformance }),
      ).toHaveAttribute(
        "href",
        "/finance/analysis?from=2025-10-01&to=2026-09-30&view=performance",
      );
    });
  });

  it("muestra la base de fechas de la vista (D6)", () => {
    renderTab("?view=margin");
    expect(screen.getByText(copy.dateBasis)).toBeInTheDocument();
  });

  it("muestra la hora de los datos solo cuando el API la informa (R2)", () => {
    const { unmount } = renderTab("?view=margin");
    expect(screen.queryByText(/Cifras actualizadas/)).not.toBeInTheDocument();
    unmount();

    tripsQuery.data = {
      data: [],
      pagination: { total: 3 },
      aggregates: {},
      snapshotRefreshedAt: "2026-12-28T16:42:00.000Z",
    };
    renderTab("?view=margin");
    const line = screen.getByText(/Cifras actualizadas/);
    expect(line).toHaveTextContent(/28 dic 2026, 10:42/);
    expect(line.textContent).toMatch(/[^.]\.$/);
  });

  it("no pide 100 viajes ni manda orden de grupos al abrir (R5, H3)", () => {
    renderTab("?view=margin");
    expect(tripsQuery.calls.length).toBeGreaterThan(0);
    expect(tripsQuery.calls.every((filters) => filters.limit === 1)).toBe(true);
    expect(fetchSample).not.toHaveBeenCalled();
    expect(aggregateQuery.lastFilters).not.toHaveProperty("sortBy");
  });

  describe("CSV de muestra (R5)", () => {
    const sampleTrip: ProfitabilityTripItem = {
      tripId: "t1",
      tripCode: "V-1",
      clientName: "ACME",
      vehicleId: "v1",
      driverId: "d1",
      originCity: "León",
      destinationCity: "Celaya",
      scheduledDeparture: "2026-10-01T10:00:00.000Z",
      revenue: 1000,
      actualTotal: 900,
      grossMargin: 100,
      grossMarginPct: 10,
      profitabilityStatus: "low",
      hasPendingExpenses: false,
    };

    beforeEach(() => {
      tripsQuery.data = {
        data: [],
        pagination: { total: 130 },
        aggregates: { totalOperationalCost: 10 },
        marginBasis: "operational",
      };
    });

    async function exportSample() {
      const user = userEvent.setup();
      renderTab("?view=margin");
      await user.click(screen.getByRole("button", { name: copy.exportMenu.trigger }));
      await user.click(
        await screen.findByRole("menuitem", { name: copy.exportMenu.trips(100) }),
      );
    }

    it("pide los 100 viajes al pulsar, con el orden de la base activa", async () => {
      fetchSample.mockResolvedValue({ ...tripsQuery.data!, data: [sampleTrip] });
      await exportSample();

      await waitFor(() => expect(downloadCsv).toHaveBeenCalledTimes(1));
      expect(fetchSample).toHaveBeenCalledWith(
        expect.objectContaining({
          limit: 100,
          sortBy: "operationalMarginPct",
          sortOrder: "desc",
        }),
      );
      expect(mockToast.toast).toHaveBeenCalledWith(
        expect.objectContaining({
          description: financeCopy.exports.toasts.profitabilityTruncated(1, 130),
        }),
      );
    });

    it("el botón gira y se deshabilita mientras se prepara la muestra (QA 5)", async () => {
      let resolveSample: (value: TripsData) => void = () => {};
      fetchSample.mockReturnValue(
        new Promise<TripsData>((resolve) => {
          resolveSample = resolve;
        }),
      );
      await exportSample();

      const trigger = await screen.findByRole("button", {
        name: copy.exportMenu.trigger,
      });
      expect(trigger).toBeDisabled();
      expect(trigger.querySelector(".animate-spin")).not.toBeNull();

      resolveSample({ ...tripsQuery.data!, data: [sampleTrip] });
      await waitFor(() => expect(trigger).toBeEnabled());
      expect(trigger.querySelector(".animate-spin")).toBeNull();
    });

    it("una falla se avisa y no descarga un archivo vacío", async () => {
      fetchSample.mockRejectedValue(new Error("network"));
      await exportSample();

      await waitFor(() =>
        expect(mockToast.toast).toHaveBeenCalledWith(
          expect.objectContaining({ title: "No se pudo preparar el archivo" }),
        ),
      );
      expect(downloadCsv).not.toHaveBeenCalled();
    });
  });

  it("no muestra leyenda suelta de costo operativo bajo KPIs (D2)", () => {
    renderTab("?view=margin");
    expect(
      screen.queryByText(financeCopy.performance.operationalCostLegend),
    ).not.toBeInTheDocument();
  });

  it("error de carga usa DetailAlertCard con Reintentar en action", async () => {
    const user = userEvent.setup();
    aggregateQuery.isError = true;

    renderWithTheme(<ProfitabilityTab />, {
      route: ["/finance/analysis?view=margin"],
      resolvedTheme: "light",
    });

    expect(screen.getByText(copy.error.title)).toBeInTheDocument();
    expect(screen.queryByTestId("margin-table")).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: copy.error.retry }),
    );
    expect(tripsQuery.refetch).toHaveBeenCalled();
    expect(aggregateQuery.refetch).toHaveBeenCalled();
  });

  it("toolbar de alcance sin selector de periodo; chips + Limpiar conserva from/to (D2/D9)", async () => {
    const user = userEvent.setup();
    renderTab(
      "?view=margin&scope=pipeline&dimension=vehicle&from=2026-07-01&to=2026-09-30",
    );

    expect(
      screen.queryByRole("combobox", { name: financeCopy.analysisPeriod.label }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("margin-scope")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Filtros/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByText("Filtros activos:")).toBeInTheDocument();
    expect(screen.getByText(copy.filters.chipScope("pipeline"))).toBeInTheDocument();
    expect(
      screen.getByText(copy.filters.chipDimension("vehicle")),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: financeCopy.page.clearFilters }),
    );
    expect(screen.queryByText("Filtros activos:")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: financeCopy.page.clearFilters }),
    ).not.toBeInTheDocument();
    expect(currentSearch().get("scope")).toBeNull();
    expect(currentSearch().get("from")).toBe("2026-07-01");
    expect(currentSearch().get("to")).toBe("2026-09-30");
  });

  it("export CSV usa variante outline", () => {
    aggregateQuery.data = {
      items: [
        {
          key: "c1",
          label: "ACME",
          tripCount: 1,
          totalRevenue: 1,
          totalActual: 0,
          blendedMargin: 1,
          blendedMarginPct: 100,
        },
      ],
    };

    renderWithTheme(<ProfitabilityTab />, {
      route: ["/finance/analysis?view=margin"],
      resolvedTheme: "light",
    });

    const exportBtn = screen.getByRole("button", {
      name: copy.exportMenu.trigger,
    });
    expect(exportBtn.className).toMatch(/border/);
    expect(exportBtn.className).not.toMatch(/bg-primary(?!\/)/);
  });
});
