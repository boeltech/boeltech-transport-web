import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { useLocation } from "react-router-dom";
import userEvent from "@testing-library/user-event";
import { mockToast } from "@/test/mocks/toast";
import { renderWithTheme } from "@/test/renderWithTheme";
import type { EntityListSortState } from "@shared/ui/table";
import type { FrequentRoutesFilter } from "../components/ProfitabilityMasterDetailTable";
import type {
  MarginBasis,
  ProfitabilityAggregateFilters,
  ProfitabilityAggregateItem,
  ProfitabilityAggregateResponse,
  ProfitabilityTripItem,
  ProfitabilityTripsFilters,
} from "@features/finance/domain";
import { financeCopy } from "../copy";
import { ProfitabilityTab } from "./ProfitabilityTab";

interface TripsData {
  data: ProfitabilityTripItem[];
  pagination: { total: number };
  aggregates: {
    totalOperationalCost?: number;
    unrealizedOperationalCost?: number;
    totalTripCommission?: number;
    byOperationalProfitabilityStatus?: { loss: number };
  };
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
      lossOnly,
      refreshedAtLabel,
      unrealizedCostNote,
      missingCommissionNote,
      aggregate,
      aggregateLoading,
      isError,
      onRetry,
      sort,
      onSortChange,
      frequentRoutes,
      expandedKey,
      onExpandedKeyChange,
    }: {
      aggregate?: ProfitabilityAggregateItem[];
      aggregateLoading: boolean;
      isError?: boolean;
      onRetry?: () => void;
      sort?: EntityListSortState;
      onSortChange?: (next: EntityListSortState) => void;
      frequentRoutes?: FrequentRoutesFilter;
      expandedKey: string | null;
      onExpandedKeyChange: (key: string | null) => void;
      emptyState: ReactNode;
      lossOnly?: boolean;
      refreshedAtLabel?: string;
      unrealizedCostNote?: string;
      missingCommissionNote?: string;
    }) => (
      <div
        data-testid="margin-table"
        data-loss-only={String(Boolean(lossOnly))}
        data-rows={aggregate?.map((item) => item.label).join(",")}
        data-sort={`${sort?.field} ${sort?.direction}`}
        data-open={expandedKey ?? ""}
      >
        {isError ? (
          <button type="button" onClick={onRetry}>
            retry
          </button>
        ) : aggregateLoading || aggregate?.length ? null : (
          emptyState
        )}
        {frequentRoutes ? (
          <button
            type="button"
            aria-pressed={frequentRoutes.enabled}
            onClick={() => frequentRoutes.onChange(!frequentRoutes.enabled)}
          >
            frequent {frequentRoutes.hidden?.groups ?? 0} {frequentRoutes.hidden?.margin ?? 0}
          </button>
        ) : null}
        <button
          type="button"
          onClick={() =>
            onSortChange?.({ field: "marginPerTrip", direction: "asc" })
          }
        >
          sort
        </button>
        <button type="button" onClick={() => onExpandedKeyChange("g1")}>
          open
        </button>
        <p>{refreshedAtLabel}</p>
        <p>{unrealizedCostNote}</p>
        <p>{missingCommissionNote}</p>
      </div>
    ),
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

describe("ProfitabilityTab — F2 empty/error + barra", () => {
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
    expect(screen.getByText(/Cifras actualizadas/)).toHaveTextContent(
      /28 dic 2026, 10:42/,
    );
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

  it("un error de carga pasa a la tarjeta y «Reintentar» repite ambas consultas", async () => {
    const user = userEvent.setup();
    aggregateQuery.isError = true;

    renderWithTheme(<ProfitabilityTab />, {
      route: ["/finance/analysis?view=margin"],
      resolvedTheme: "light",
    });

    expect(screen.queryByTestId("margin-kpis")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "retry" }));
    expect(tripsQuery.refetch).toHaveBeenCalled();
    expect(aggregateQuery.refetch).toHaveBeenCalled();
  });

  it("«Agrupar por» marca la opción de la URL y la cambia sin perder el periodo", async () => {
    const user = userEvent.setup();
    renderTab("?view=margin&dimension=vehicle&from=2026-07-01&to=2026-09-30");

    expect(
      screen.queryByRole("combobox", { name: financeCopy.analysisPeriod.label }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("margin-scope")).toBeInTheDocument();
    const group = screen.getByRole("radiogroup", { name: "Agrupar por" });
    expect(
      within(group)
        .getAllByRole("radio")
        .map((option) => option.textContent),
    ).toEqual(["Cliente", "Ruta", "Unidad", "Operador"]);
    expect(within(group).getByRole("radio", { name: "Unidad" })).toBeChecked();
    // La barra ya dice alcance, agrupación y pérdida: sin chips repetidos.
    expect(screen.queryByText("Filtros activos:")).not.toBeInTheDocument();

    within(group).getByRole("radio", { name: "Ruta" }).focus();
    await user.keyboard("{Enter}");
    expect(currentSearch().get("dimension")).toBe("route");
    expect(currentSearch().get("from")).toBe("2026-07-01");
    expect(aggregateQuery.lastFilters?.dimension).toBe("route");
  });

  describe("«Solo frecuentes» y estado en la URL", () => {
    const route = (
      label: string,
      isFrequent: boolean,
      tripCount: number,
      perTrip: number,
    ): ProfitabilityAggregateItem => ({
      key: label,
      label,
      tripCount,
      totalRevenue: 10000,
      totalActual: 1,
      blendedMargin: 1,
      blendedMarginPct: 1,
      totalOperationalCost: 1,
      blendedOperationalMargin: perTrip * tripCount,
      route: {
        kind: "municipality",
        origin: null,
        destination: null,
        isFrequent,
        frequencyTrips: tripCount,
      },
      perTrip: {
        revenue: 1,
        operationalCost: 1,
        operationalMargin: perTrip,
        tripsCounted: tripCount,
        typicalCost: null,
        mostExpensive: null,
        cheapest: null,
      },
    });
    const response = (items: ProfitabilityAggregateItem[]): ProfitabilityAggregateResponse => ({
      items,
      marginBasis: "operational",
      costAnalysis: true,
      frequentMinTrips: 3,
    });
    const rows = () => screen.getByTestId("margin-table").getAttribute("data-rows");

    it("llega encendido, dice qué queda fuera y se apaga en la URL", async () => {
      const user = userEvent.setup();
      // Es la liga de «Rutas frecuentes» en Reportes.
      aggregateQuery.data = response([
        route("A", true, 5, 100),
        route("B", false, 2, 300),
        route("C", true, 4, 200),
      ]);
      renderTab("?dimension=route&view=margin");
      expect(rows()).toBe("C,A");
      const toggle = screen.getByRole("button", { name: "frequent 1 600" });
      expect(toggle).toHaveAttribute("aria-pressed", "true");

      await user.click(toggle);
      expect(currentSearch().get("routes")).toBe("all");
      expect(rows()).toBe("C,B,A");
    });

    it("el CSV lleva las filas visibles", async () => {
      const user = userEvent.setup();
      aggregateQuery.data = response([route("A", true, 5, 100), route("B", false, 2, 300)]);
      renderTab("?view=margin&dimension=route");
      await user.click(screen.getByRole("button", { name: copy.exportMenu.trigger }));
      await user.click((await screen.findAllByRole("menuitem"))[0]!);
      const csvRows = downloadCsv.mock.calls[0]!.find(
        (arg: unknown) => Array.isArray(arg) && Array.isArray(arg[0]),
      ) as unknown[][];
      expect(csvRows).toHaveLength(1);
      expect(csvRows[0]).toContain("A");
    });

    it("sin rutas frecuentes ofrece ampliar o ver todas, sin cambiar el periodo solo", async () => {
      const user = userEvent.setup();
      aggregateQuery.data = response([route("A", false, 2, 100), route("B", false, 1, 300)]);
      renderTab("?view=margin&dimension=route");
      expect(
        screen.getByText("Ninguna ruta llega a 3 viajes este mes"),
      ).toBeInTheDocument();
      expect(
        screen.getByText("Hay 3 viajes en 2 rutas. Amplía el periodo o ve todas las rutas."),
      ).toBeInTheDocument();
      expect(currentSearch().get("from")).toBeNull();
      expect(
        screen.getByRole("button", { name: copy.empty.widenPeriod }),
      ).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: copy.routeTable.showAll }));
      expect(rows()).toBe("B,A");
    });

    it("un API anterior no tiene interruptor ni pierde rutas", () => {
      const { route: _route, ...old } = route("A", false, 2, 100);
      aggregateQuery.data = { items: [old] };
      renderTab("?view=margin&dimension=route");
      expect(rows()).toBe("A");
      expect(screen.queryByRole("button", { name: /^frequent/ })).not.toBeInTheDocument();
    });

    it("orden y fila abierta van en la URL y se limpian al cambiar la agrupación", async () => {
      const user = userEvent.setup();
      aggregateQuery.data = response([route("A", true, 5, 100), route("C", true, 4, 200)]);
      renderTab("?view=margin&dimension=route");
      await user.click(screen.getByRole("button", { name: "sort" }));
      // Primer clic en un margen: de mayor a menor.
      expect(currentSearch().get("sortBy")).toBe("marginPerTrip");
      expect(currentSearch().get("sortOrder")).toBe("desc");
      await user.click(screen.getByRole("button", { name: "open" }));
      expect(screen.getByTestId("margin-table")).toHaveAttribute("data-open", "g1");
      expect(currentSearch().get("open")).toBe("g1");

      await user.click(screen.getByRole("radio", { name: "Unidad" }));
      expect(currentSearch().get("dimension")).toBe("vehicle");
      for (const param of ["open", "sortBy", "sortOrder"]) {
        expect(currentSearch().get(param)).toBeNull();
      }
    });
  });

  describe("«Con pérdida»", () => {
    const operationalTrips = (loss: number): TripsData => ({
      data: [],
      pagination: { total: 34 },
      aggregates: {
        totalOperationalCost: 318720,
        totalTripCommission: 51200,
        byOperationalProfitabilityStatus: { loss },
      },
      marginBasis: "operational",
    });

    it("dice cuántos, se activa y se quita", async () => {
      const user = userEvent.setup();
      tripsQuery.data = operationalTrips(3);
      renderTab("?view=margin&dimension=vehicle");
      const button = screen.getByRole("button", { name: "Con pérdida · 3 de 34" });
      expect(button).toHaveAttribute("aria-pressed", "false");

      await user.click(button);
      expect(button).toHaveAttribute("aria-pressed", "true");
      expect(currentSearch().get("status")).toBe("loss");
      expect(screen.getByText(copy.lossFilter.activeHint)).toBeInTheDocument();
      expect(screen.getByTestId("margin-table")).toHaveAttribute(
        "data-loss-only",
        "true",
      );

      await user.click(button);
      expect(currentSearch().get("status")).toBeNull();
    });

    it("sin pérdidas se deshabilita, salvo que siga activo", () => {
      tripsQuery.data = operationalTrips(0);
      const { unmount } = renderTab("?view=margin");
      const name = "Con pérdida · 0 de 34";
      expect(screen.getByRole("button", { name })).toBeDisabled();
      unmount();
      renderTab("?view=margin&status=loss");
      expect(screen.getByRole("button", { name })).toBeEnabled();
    });

    it("no aparece en alcances sin margen", () => {
      tripsQuery.data = operationalTrips(3);
      renderTab("?view=margin&scope=pipeline");
      expect(
        screen.queryByRole("button", { name: /Con pérdida/ }),
      ).not.toBeInTheDocument();
    });
  });

  it("tarjetas solo donde el Resultado no da la cifra; sus avisos pasan a la tabla", () => {
    tripsQuery.data = {
      data: [],
      pagination: { total: 3 },
      aggregates: { totalOperationalCost: 1500, unrealizedOperationalCost: 450 },
      marginBasis: "operational",
    };
    const note = copy.metrics.unrealizedCostHint("$450.00");
    const { unmount } = renderTab("?view=margin&scope=with_in_progress");
    expect(screen.queryByTestId("margin-kpis")).not.toBeInTheDocument();
    expect(screen.getByText(note)).toBeInTheDocument();
    expect(screen.getByText(copy.metrics.missingCommissionHint)).toBeInTheDocument();
    unmount();

    const pipeline = renderTab("?view=margin&scope=pipeline");
    expect(screen.getByTestId("margin-kpis")).toBeInTheDocument();
    pipeline.unmount();

    // Bandera apagada: no hay Resultado, las tarjetas siguen y dan el aviso.
    tripsQuery.data = { ...tripsQuery.data, marginBasis: "trip_expenses" };
    renderTab("?view=margin&scope=with_in_progress");
    expect(screen.getByTestId("margin-kpis")).toBeInTheDocument();
    expect(screen.queryByText(note)).not.toBeInTheDocument();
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
