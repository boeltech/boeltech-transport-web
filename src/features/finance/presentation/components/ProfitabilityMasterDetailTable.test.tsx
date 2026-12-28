import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import type {
  ProfitabilityAggregateItem,
  ProfitabilityTripItem,
  ProfitabilityTripsFilters,
} from "@features/finance/domain";
import { financeCopy } from "../copy";
import { ProfitabilityMasterDetailTable } from "./ProfitabilityMasterDetailTable";

const tripsQuery = vi.hoisted(() => ({
  data: undefined as
    | {
        data: ProfitabilityTripItem[];
        pagination: { total: number };
        aggregates: { totalOperationalCost?: number };
      }
    | undefined,
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
  lastFilters: undefined as ProfitabilityTripsFilters | undefined,
}));

vi.mock("@features/finance/application", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@features/finance/application")>();
  return {
    ...actual,
    useProfitabilityTrips: (filters: ProfitabilityTripsFilters) => {
      tripsQuery.lastFilters = filters;
      return {
        data: tripsQuery.data,
        isLoading: tripsQuery.isLoading,
        isError: tripsQuery.isError,
        refetch: tripsQuery.refetch,
      };
    },
  };
});

const copy = financeCopy.profitability.masterDetail;

function aggregateItem(
  overrides: Partial<ProfitabilityAggregateItem> = {},
): ProfitabilityAggregateItem {
  return {
    key: "client-1",
    label: "Cliente Uno",
    tripCount: 2,
    totalRevenue: 2000,
    totalActual: 1000,
    blendedMargin: 1000,
    blendedMarginPct: 50,
    ...overrides,
  };
}

function trip(index: number, clientName: string | null = null): ProfitabilityTripItem {
  return {
    tripId: `t${index}`,
    tripCode: `V-${index}`,
    clientName,
    vehicleId: "v1",
    driverId: "d1",
    originCity: "León",
    destinationCity: "Celaya",
    scheduledDeparture: "2026-01-10T10:00:00.000Z",
    revenue: 1000,
    actualTotal: 900,
    grossMargin: 100,
    grossMarginPct: 10,
    profitabilityStatus: "low",
    hasPendingExpenses: false,
  };
}

function resetTripsQuery() {
  tripsQuery.data = { data: [], pagination: { total: 0 }, aggregates: {} };
  tripsQuery.isLoading = false;
  tripsQuery.isError = false;
  tripsQuery.refetch.mockClear();
  tripsQuery.lastFilters = undefined;
}

describe("ProfitabilityMasterDetailTable — viajes del grupo", () => {
  beforeEach(resetTripsQuery);

  function renderOpened(
    props: Partial<ComponentProps<typeof ProfitabilityMasterDetailTable>> = {},
  ) {
    const item = props.aggregate?.[0] ?? aggregateItem();
    return renderWithTheme(
      <ProfitabilityMasterDetailTable
        scope="operational"
        dimension="client"
        onDimensionChange={vi.fn()}
        aggregate={[item]}
        aggregateLoading={false}
        emptyState={<p>vacío</p>}
        expandedKey={item.key}
        onExpandedKeyChange={vi.fn()}
        {...props}
      />,
      { route: ["/finance/analysis?view=margin"], resolvedTheme: "light" },
    );
  }

  it("una falla ofrece reintentar y no se lee como grupo vacío (H9)", async () => {
    const user = userEvent.setup();
    tripsQuery.data = undefined;
    tripsQuery.isError = true;
    renderOpened();

    expect(
      screen.getByText("No se pudieron cargar los viajes de este grupo."),
    ).toBeInTheDocument();
    expect(screen.queryByText(copy.detailEmpty)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(tripsQuery.refetch).toHaveBeenCalledTimes(1);
  });

  it("avisa cuando el grupo tiene más viajes que los recibidos (H10)", () => {
    tripsQuery.data = {
      data: [trip(1, "ACME"), trip(2, "ACME")],
      pagination: { total: 130 },
      aggregates: {},
    };
    const { unmount } = renderOpened();
    expect(
      screen.getByText("Mostramos 2 de 130 viajes, los de mayor margen %."),
    ).toBeInTheDocument();
    unmount();

    renderOpened({ lossOnly: true });
    expect(
      screen.getByText("Mostramos 2 de 130 viajes, los de mayor pérdida %."),
    ).toBeInTheDocument();
  });

  it.each(["pipeline", "cancelled"] as const)(
    "en alcance %s el aviso habla de salida, no de margen (QA 2)",
    (scope) => {
      tripsQuery.data = {
        data: [trip(1, "ACME"), trip(2, "ACME")],
        pagination: { total: 130 },
        aggregates: {},
      };
      renderOpened({ scope });
      expect(
        screen.getByText("Mostramos 2 de 130 viajes, los de salida más reciente."),
      ).toBeInTheDocument();
      expect(screen.queryByText(/mayor margen %/)).not.toBeInTheDocument();
    },
  );

  it("una recarga fallida no tapa los viajes ya visibles (QA 3)", () => {
    tripsQuery.data = {
      data: [trip(1, "ACME")],
      pagination: { total: 1 },
      aggregates: {},
    };
    tripsQuery.isError = true;
    renderOpened();
    expect(screen.getByText("V-1")).toBeInTheDocument();
    expect(screen.queryByText(copy.detailError)).not.toBeInTheDocument();
  });

  it("no avisa si están todos, ni si el filtro local quitó viajes (API anterior)", () => {
    tripsQuery.data = {
      data: [trip(1)],
      pagination: { total: 1 },
      aggregates: {},
    };
    const unassigned = aggregateItem({ key: "unassigned", label: "Sin cliente" });
    const { unmount } = renderOpened({ aggregate: [unassigned] });
    expect(tripsQuery.lastFilters).toMatchObject({ clientUnassigned: true });
    expect(screen.queryByText(/^Mostramos/)).not.toBeInTheDocument();
    unmount();

    tripsQuery.data = {
      data: [trip(1), trip(2, "ACME")],
      pagination: { total: 130 },
      aggregates: {},
    };
    renderOpened({ aggregate: [unassigned] });
    expect(screen.getByText("V-1")).toBeInTheDocument();
    expect(screen.queryByText("V-2")).not.toBeInTheDocument();
    expect(screen.queryByText(/^Mostramos/)).not.toBeInTheDocument();
  });

  it("la base que informa el API manda en columnas, orden y filtro de pérdida", () => {
    const item = aggregateItem({
      totalOperationalCost: 2500,
      blendedOperationalMargin: -500,
      blendedOperationalMarginPct: -25,
    });
    const { unmount } = renderOpened({
      aggregate: [item],
      marginBasis: "operational",
      lossOnly: true,
    });
    expect(screen.getByText("$2,500.00")).toBeInTheDocument();
    expect(tripsQuery.lastFilters).toMatchObject({
      sortBy: "operationalMarginPct",
      operationalProfitabilityStatus: ["loss"],
      profitabilityStatus: ["loss"],
    });
    unmount();

    renderOpened({ aggregate: [item], marginBasis: "trip_expenses", lossOnly: true });
    expect(screen.queryByText("$2,500.00")).not.toBeInTheDocument();
    expect(screen.queryByText("-25.00%")).not.toBeInTheDocument();
    expect(tripsQuery.lastFilters?.sortBy).toBe("grossMarginPct");
    expect(tripsQuery.lastFilters?.operationalProfitabilityStatus).toBeUndefined();
  });
});

describe("ProfitabilityMasterDetailTable — F3 a11y teclado", () => {
  beforeEach(resetTripsQuery);

  it("expande y colapsa con botón chevron (click y teclado Enter/Space)", async () => {
    const user = userEvent.setup();
    const onExpandedKeyChange = vi.fn();

    const { rerender } = renderWithTheme(
      <ProfitabilityMasterDetailTable
        scope="operational"
        dimension="client"
        onDimensionChange={vi.fn()}
        from="2026-01-01"
        to="2026-01-31"
        aggregate={[aggregateItem()]}
        aggregateLoading={false}
        emptyState={<p>vacío</p>}
        expandedKey={null}
        onExpandedKeyChange={onExpandedKeyChange}
      />,
      { route: ["/finance/analysis?view=margin"], resolvedTheme: "light" },
    );

    const expand = screen.getByRole("button", { name: copy.expandRow });
    expect(expand).toHaveAttribute("aria-expanded", "false");

    await user.click(expand);
    expect(onExpandedKeyChange).toHaveBeenCalledWith("client-1");

    onExpandedKeyChange.mockClear();
    rerender(
      <ProfitabilityMasterDetailTable
        scope="operational"
        dimension="client"
        onDimensionChange={vi.fn()}
        from="2026-01-01"
        to="2026-01-31"
        aggregate={[aggregateItem()]}
        aggregateLoading={false}
        emptyState={<p>vacío</p>}
        expandedKey="client-1"
        onExpandedKeyChange={onExpandedKeyChange}
      />,
    );

    const collapse = screen.getByRole("button", { name: copy.collapseRow });
    expect(collapse).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByText(copy.detailEmpty),
    ).toBeInTheDocument();

    collapse.focus();
    await user.keyboard("{Enter}");
    expect(onExpandedKeyChange).toHaveBeenCalledWith(null);

    onExpandedKeyChange.mockClear();
    collapse.focus();
    await user.keyboard(" ");
    expect(onExpandedKeyChange).toHaveBeenCalledWith(null);
  });

  it("click en la fila (fuera del botón) también expande", async () => {
    const user = userEvent.setup();
    const onExpandedKeyChange = vi.fn();

    renderWithTheme(
      <ProfitabilityMasterDetailTable
        scope="operational"
        dimension="client"
        onDimensionChange={vi.fn()}
        from="2026-01-01"
        to="2026-01-31"
        aggregate={[aggregateItem()]}
        aggregateLoading={false}
        emptyState={<p>vacío</p>}
        expandedKey={null}
        onExpandedKeyChange={onExpandedKeyChange}
      />,
      { route: ["/finance/analysis?view=margin"], resolvedTheme: "light" },
    );

    const row = screen.getByText("Cliente Uno").closest("tr");
    expect(row).toBeTruthy();
    await user.click(within(row as HTMLElement).getByText("Cliente Uno"));
    expect(onExpandedKeyChange).toHaveBeenCalledWith("client-1");
  });
});
