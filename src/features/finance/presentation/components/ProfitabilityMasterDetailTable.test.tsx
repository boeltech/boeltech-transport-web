import type { ComponentProps } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import type {
  ProfitabilityAggregateItem,
  ProfitabilityCostTotals,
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
    const total = screen.getByText("Total").closest("tr")!;
    expect(within(total).getByText("$2,500.00")).toBeInTheDocument();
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

    const expand = screen.getByRole("button", { name: copy.expandRow("Cliente Uno") });
    expect(expand).toHaveAttribute("aria-expanded", "false");

    await user.click(expand);
    expect(onExpandedKeyChange).toHaveBeenCalledWith("client-1");

    onExpandedKeyChange.mockClear();
    rerender(
      <ProfitabilityMasterDetailTable
        scope="operational"
        dimension="client"
        from="2026-01-01"
        to="2026-01-31"
        aggregate={[aggregateItem()]}
        aggregateLoading={false}
        emptyState={<p>vacío</p>}
        expandedKey="client-1"
        onExpandedKeyChange={onExpandedKeyChange}
      />,
    );

    const collapse = screen.getByRole("button", { name: copy.collapseRow("Cliente Uno") });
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

describe("ProfitabilityMasterDetailTable — costo por km de cada unidad (A1)", () => {
  beforeEach(resetTripsQuery);

  const vehicleCopy = financeCopy.profitability.vehicleTable;

  /** Datos de handoff-vis.md §7.1; U-900 no tiene km. */
  function unit(
    name: string,
    margin: number,
    counted: number,
    total: number,
    km: number | null,
    cost: number | null,
    overrides: Partial<ProfitabilityAggregateItem> = {},
  ): ProfitabilityAggregateItem {
    return aggregateItem({
      key: name,
      label: name,
      tripCount: total,
      // 1 decimal desde los importes, no desde el % ya redondeado del API (E2).
      totalRevenue: margin / 0.60845,
      totalOperationalCost: 1,
      blendedOperationalMargin: margin,
      blendedOperationalMarginPct: 60.85,
      vehicle: { unitNumber: name, licensePlate: null, type: "torton" },
      km: {
        totalKm: km,
        avgKm: null,
        tripsCounted: counted,
        tripsTotal: total,
        tripsEstimated: 0,
        tripsToReview: 0,
        lowCoverage: counted > 0 && counted / total < 0.8,
        revenue: 0,
        operationalCost: 0,
        operationalMargin: 0,
      },
      perKm:
        cost == null
          ? null
          : { revenue: 34.41, operationalCost: cost, operationalMargin: 14.67 },
      exclusions: [],
      ...overrides,
    });
  }

  const units = [
    unit("U-101", 93380, 8, 8, 6365, 19.74, {
      vehicle: { unitNumber: "U-101", licensePlate: null, type: "truck" },
    }),
    unit("U-102", 83790, 7, 7, 5150, 19.46),
    unit("U-104", 26820, 5, 7, 880, 17.72),
    unit("U-900", 8640, 0, 2, null, null, {
      exclusions: [
        {
          reason: "missing_reading",
          trips: 2,
          revenue: 0,
          operationalCost: 0,
          operationalMargin: 0,
          sample: [],
        },
      ],
    }),
  ];

  const totals: ProfitabilityCostTotals = {
    groups: 4,
    tripCount: 24,
    totalRevenue: 0,
    totalOperationalCost: 0,
    blendedOperationalMargin: 212630,
    blendedOperationalMarginPct: 44.45,
    km: { ...units[0]!.km!, totalKm: 12395, tripsCounted: 20, tripsTotal: 24 },
    perKm: { revenue: 34.91, operationalCost: 19.47, operationalMargin: 15.44 },
    pending: null,
  };

  function renderUnits(
    props: Partial<ComponentProps<typeof ProfitabilityMasterDetailTable>> = {},
  ) {
    return renderWithTheme(
      <ProfitabilityMasterDetailTable
        scope="operational"
        dimension="vehicle"
        aggregate={units}
        marginBasis="operational"
        costAnalysis
        totals={totals}
        aggregateLoading={false}
        emptyState={<p>vacío</p>}
        expandedKey={null}
        onExpandedKeyChange={vi.fn()}
        unrealizedCostNote="costo sin completar"
        {...props}
      />,
      { route: ["/finance/analysis?view=margin"], resolvedTheme: "light" },
    );
  }

  const headers = () =>
    screen.getAllByRole("columnheader").map((header) => header.textContent);

  it("muestra columnas, nota, cobertura, total y pie", () => {
    renderUnits();
    expect(screen.getByText(vehicleCopy.title)).toBeInTheDocument();
    expect(screen.getByText(vehicleCopy.costNote)).toBeInTheDocument();
    expect(headers()).toEqual([...Object.values(vehicleCopy.columns), ""]);

    const first = screen.getByRole("link", { name: "U-101" }).closest("tr")!;
    expect(within(first).getByText("Tractocamión")).toBeInTheDocument();
    expect(within(first).getByText("6,365")).toBeInTheDocument();
    expect(within(first).getByText("8 de 8 viajes")).toBeInTheDocument();
    expect(within(first).getByText("$19.74")).toBeInTheDocument();
    expect(within(first).getByText("60.8%")).toBeInTheDocument();
    expect(within(first).queryByText(vehicleCopy.lowCoverage)).not.toBeInTheDocument();

    const low = screen.getByRole("link", { name: "U-104" }).closest("tr")!;
    expect(within(low).getByText(vehicleCopy.lowCoverage)).toBeInTheDocument();

    const total = screen.getByText(vehicleCopy.total).closest("tr")!;
    expect(within(total).getByText("20 de 24 viajes")).toBeInTheDocument();
    expect(within(total).getByText("$19.47")).toBeInTheDocument();
    expect(
      screen.getByText("4 unidades · Viajes por fecha de salida programada"),
    ).toBeInTheDocument();
    // Estas columnas solo muestran costo de completados.
    expect(screen.queryByText("costo sin completar")).not.toBeInTheDocument();
  });

  it("sin km muestra «—» con el motivo, nunca $0.00", () => {
    renderUnits();
    const row = screen.getByRole("link", { name: "U-900" }).closest("tr")!;
    expect(
      within(row).getByText("0 de 2 viajes · Falta una lectura de km"),
    ).toBeInTheDocument();
    expect(within(row).getAllByText("—")).toHaveLength(3);
    expect(within(row).queryByText("$0.00")).not.toBeInTheDocument();
  });

  it("el total de la flota avisa si su cobertura es baja", () => {
    renderUnits({ totals: { ...totals, km: { ...totals.km!, lowCoverage: true } } });
    const total = screen.getByText(vehicleCopy.total).closest("tr")!;
    expect(within(total).getByText(vehicleCopy.lowCoverage)).toBeInTheDocument();
  });

  it("al ordenar por costo por km, el pie explica por qué van al final", () => {
    renderUnits({ sort: { field: "costPerKm", direction: "asc" } });
    expect(
      screen.getByText(/Las unidades con cobertura baja van al final/),
    ).toBeInTheDocument();
  });

  it("los encabezados piden el orden y dicen cuál está activo", async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    renderUnits({ onSortChange });
    expect(
      screen.getByRole("columnheader", { name: vehicleCopy.columns.margin }),
    ).toHaveAttribute("aria-sort", "descending");
    await user.click(
      screen.getByRole("button", { name: vehicleCopy.columns.costPerKm }),
    );
    expect(onSortChange).toHaveBeenCalledWith(
      expect.objectContaining({ field: "costPerKm" }),
    );
  });

  it("al abrir dice cuánto deja, en qué se va el costo y sus viajes", () => {
    const totalsBlock = { revenue: 219000, operationalCost: 125620, operationalMargin: 93380 };
    tripsQuery.data = {
      data: [
        {
          ...trip(1),
          operationalCost: 15600,
          operationalMargin: 14900,
          route: { key: "r", label: "Monterrey, NL → León, GTO", shortLabel: "Monterrey → León", intermediateStops: 0 },
          km: { value: 790, status: "estimated", exclusionReason: null },
        },
      ],
      pagination: { total: 1 },
      aggregates: { totalOperationalCost: 15600 },
    };
    const open = unit("U-101", 93380, 8, 8, 6365, 19.74, {
      completed: { trips: 8, ...totalsBlock },
      costBreakdown: [{ category: "fuel", total: 72320, perUnit: 11.36, pct: 57.6 }],
    });
    renderUnits({ aggregate: [open], expandedKey: "U-101" });
    expect(screen.getByText("$219,000.00")).toBeInTheDocument();
    expect(screen.getByText("$14.67 por km")).toBeInTheDocument();
    const breakdown = screen.getByRole("table", { name: "En qué se va el costo" });
    expect(within(breakdown).getByText("Combustible")).toBeInTheDocument();
    expect(within(breakdown).getByText("57.6%")).toBeInTheDocument();
    const trips = screen.getByRole("table", { name: "Viajes de U-101" });
    expect(within(trips).getByText("Monterrey → León")).toBeInTheDocument();
    expect(within(trips).getByText("estimado")).toBeInTheDocument();
    expect(within(trips).getByRole("link", { name: copy.viewTrip("V-1") })).toHaveAttribute(
      "href",
      "/trips/t1",
    );
  });

  it("si hay viajes que no cuentan, dice cuáles y el total cuadra", () => {
    const open = unit("U-104", 26820, 5, 7, 880, 17.72, {
      completed: { trips: 7, revenue: 48700, operationalCost: 21880, operationalMargin: 26820 },
      exclusions: [
        {
          reason: "missing_reading",
          trips: 2,
          revenue: 13800,
          operationalCost: 6290,
          operationalMargin: 7510,
          sample: [{ tripId: "t9", tripCode: "TRP-9" }],
        },
      ],
    });
    renderUnits({ aggregate: [open], expandedKey: "U-104" });
    const title = "Solo 5 de 7 viajes cuentan por km. Los otros 2 sí suman en el margen.";
    const table = screen.getByRole("table", { name: title });
    expect(within(table).getByRole("link")).toHaveAttribute("href", "/trips/t9");
    expect(within(table).getByText("y 1 más")).toBeInTheDocument();
    const total = within(table).getByText("Total de la unidad").closest("tr")!;
    expect(within(total).getByText("$48,700.00")).toBeInTheDocument();
    expect(within(total).getByText("$26,820.00")).toBeInTheDocument();
  });

  it("carga con los encabezados puestos y sin total", () => {
    renderUnits({ aggregate: undefined, aggregateLoading: true, costAnalysis: undefined });
    expect(headers()).toEqual([...Object.values(vehicleCopy.columns), ""]);
    expect(screen.queryByText(vehicleCopy.total)).not.toBeInTheDocument();
  });

  it("una falla se ve en la tarjeta con «Reintentar», no como vacío", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    renderUnits({ aggregate: undefined, isError: true, onRetry });
    expect(screen.getByRole("alert")).toHaveTextContent(
      financeCopy.profitability.error.title,
    );
    expect(screen.queryByText("vacío")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("«Provisional» dice por qué puede subir el costo", () => {
    renderUnits({
      pending: { tripsWithoutCommission: 3, tripsWithPendingExpenses: 0, tripsProvisional: 3 },
      missingCommissionNote: "sin comisión",
    });
    expect(
      screen.getByText("3 viajes sin comisión liquidada. El costo puede subir."),
    ).toBeInTheDocument();
    expect(screen.queryByText("sin comisión")).not.toBeInTheDocument();
  });

  it("el nombre abre la ficha y el botón, con el nombre de la unidad, la fila", async () => {
    const user = userEvent.setup();
    const onExpandedKeyChange = vi.fn();
    renderUnits({ onExpandedKeyChange });
    expect(screen.getByRole("link", { name: "U-101" })).toHaveAttribute(
      "href",
      "/vehicles/U-101",
    );
    screen.getByRole("button", { name: "Ver el costo de U-101" }).focus();
    await user.keyboard("{Enter}");
    expect(onExpandedKeyChange).toHaveBeenCalledWith("U-101");
    onExpandedKeyChange.mockClear();
    await user.click(screen.getByText("6,365"));
    expect(onExpandedKeyChange).toHaveBeenCalledWith("U-101");
  });

  it.each([
    ["API anterior", { costAnalysis: undefined, totals: undefined }],
    ["bandera apagada", { costAnalysis: false, totals: null }],
    ["alcance sin margen", { scope: "pipeline" as const }],
  ])("%s: columnas de siempre, sin cifras por km", (_name, props) => {
    renderUnits(props);
    expect(headers()).not.toContain(vehicleCopy.columns.costPerKm);
    expect(screen.queryByText("$19.74")).not.toBeInTheDocument();
    expect(screen.queryByText(vehicleCopy.total)).not.toBeInTheDocument();
    expect(
      screen.getByText(financeCopy.profitability.aggregateTable.title),
    ).toBeInTheDocument();
    expect(screen.getByText("costo sin completar")).toBeInTheDocument();
  });

  it("en angosto la cifra por km va junto a la unidad y los viajes dentro de ella", () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      ...original(query),
      matches: query.includes("max-width"),
    })) as typeof window.matchMedia;
    try {
      renderUnits();
      expect(headers()).toEqual([
        "Unidad",
        "Costo operativo por km",
        "Ingreso por km",
        "Km",
        "Margen operativo",
        "Margen %",
      ]);
      const row = screen.getByRole("link", { name: "U-101" }).closest("tr")!;
      expect(within(row).getByText("8 viajes")).toBeInTheDocument();
      expect(
        within(row).getByRole("button", { name: "Ver el costo de U-101" }),
      ).toBeInTheDocument();
      // Km queda fuera de vista: el motivo va también bajo el «—» del costo.
      const missing = screen.getByRole("link", { name: "U-900" }).closest("tr")!;
      expect(within(missing).getByText("Falta una lectura de km")).toBeInTheDocument();
    } finally {
      window.matchMedia = original;
    }
  });
});

describe("ProfitabilityMasterDetailTable — pie", () => {
  beforeEach(resetTripsQuery);

  it("dice la base de fechas, la hora de las cifras y los avisos (D6, R2)", () => {
    renderWithTheme(
      <ProfitabilityMasterDetailTable
        scope="with_in_progress"
        dimension="client"
        aggregate={[aggregateItem()]}
        aggregateLoading={false}
        emptyState={<p>vacío</p>}
        expandedKey={null}
        onExpandedKeyChange={vi.fn()}
        refreshedAtLabel="Cifras actualizadas: 28 dic"
        unrealizedCostNote="costo sin completar"
        missingCommissionNote="sin comisión"
      />,
      { route: ["/finance/analysis?view=margin"], resolvedTheme: "light" },
    );
    expect(
      screen.getByText(
        "Viajes por fecha de salida programada · Cifras actualizadas: 28 dic",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("costo sin completar")).toBeInTheDocument();
    expect(screen.getByText("sin comisión")).toBeInTheDocument();
  });
});
