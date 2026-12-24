import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import { SettlementsAdvancesPage } from "./SettlementsAdvancesPage";
import { settlementsCopy } from "../copy/settlementsCopy";
import type { DriverAdvance } from "../../domain/entities";

const advancesCopy = settlementsCopy.advancesList;

type AdvancesPageData = {
  data: DriverAdvance[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

const { advancesQuery, countByStatus, mockPermissions, useDriverAdvancesCalls } =
  vi.hoisted(() => ({
    useDriverAdvancesCalls: [] as Array<Record<string, unknown> | undefined>,
    advancesQuery: {
      data: undefined as AdvancesPageData | undefined,
      isLoading: false,
      isFetching: false,
      isError: false,
      refetch: vi.fn(),
    },
    countByStatus: {
      disbursed: 0,
      partially_applied: 0,
      pending_approval: 0,
      pending_disbursement: 0,
      fully_applied: 0,
    } as Record<string, number>,
    mockPermissions: { granted: new Set<string>() },
  }));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: (module: string, action: string) =>
      mockPermissions.granted.has(`${module}.${action}`),
  }),
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: vi.fn() }),
  };
});

vi.mock("@shared/ui/employee-async-combobox", () => ({
  EmployeeAsyncCombobox: ({
    id,
    placeholder,
  }: {
    id?: string;
    placeholder?: string;
  }) => <div data-testid={id ?? "employee-combobox"}>{placeholder}</div>,
}));

vi.mock("@features/employees/application", () => ({
  useEmployeeBasic: (employeeId: string, enabled = true) => ({
    data:
      enabled && employeeId
        ? {
            id: employeeId,
            fullName: "Pedro Infante",
            firstName: "Pedro",
            lastName: "Infante",
            secondLastName: null,
            employeeNumber: "E-1",
          }
        : undefined,
  }),
}));

vi.mock("../components/AdvanceActions", () => ({
  AdvanceActions: ({
    advance,
    onRepartir,
  }: {
    advance: { id: string };
    onRepartir?: () => void;
  }) => (
    <>
      <button type="button" aria-label="Abrir menú de acciones" />
      {onRepartir ? (
        <button
          type="button"
          data-testid={`menu-repartir-${advance.id}`}
          onClick={onRepartir}
        />
      ) : null}
    </>
  ),
}));

const { workbenchQuery } = vi.hoisted(() => ({
  workbenchQuery: {
    data: {
      backlog: [] as Array<{
        employeeId: string;
        employeeFullName: string;
        branchId: string | null;
        branchName: string | null;
        periodStart: string;
        periodEnd: string;
        pendingTripsCount: number;
        oldestTripAgeDays: number;
        estimatedNetAmount: number | null;
        rowType: string;
        warnings: string[];
        periodOverlap: null;
      }>,
      summary: {
        pending: 0,
        draft: 0,
        approval: 0,
        payable: 0,
        closed: 0,
        openAdvances: 0,
        advancesDeductibleEstimate: undefined as number | undefined,
      },
    },
    isLoading: false,
  },
}));

vi.mock("../../application/hooks", () => ({
  useDriverAdvances: (params?: {
    status?: string;
    pageSize?: number;
    search?: string;
  }) => {
    useDriverAdvancesCalls.push(params);
    // KPI probes (pageSize 1) → totales por status; listado principal → advancesQuery.
    if (params?.pageSize === 1 && params.status) {
      const total = countByStatus[params.status] ?? 0;
      return {
        data: {
          data: [],
          pagination: { page: 1, limit: 1, total, totalPages: total > 0 ? 1 : 0 },
        },
        isLoading: false,
        isFetching: false,
        isError: false,
        refetch: vi.fn(),
      };
    }
    return advancesQuery;
  },
  useSettlementWorkbench: () => workbenchQuery,
  useSetAdvancePeriodDeductionPlan: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

function makeAdvance(overrides: Partial<DriverAdvance> = {}): DriverAdvance {
  return {
    id: "adv-1",
    tenantId: "tenant-1",
    folio: "ANT-202611-0001",
    employeeId: "emp-1",
    employeeFullName: "Pedro Infante",
    tripId: null,
    tripCode: null,
    amount: 1000,
    balanceRemaining: 1000,
    availableBalance: 1000,
    currency: "MXN",
    category: "travel_advance",
    status: "disbursed",
    disbursedAt: "2026-11-01T12:00:00Z",
    paymentMethod: "cash",
    bankReference: null,
    notes: null,
    createdAt: "2026-11-01T10:00:00Z",
    updatedAt: "2026-11-01T12:00:00Z",
    ...overrides,
  };
}

/** Anticipo sin descuentos previos; `payment` = pago del corte antes de anticipos. */
function openAdvance({
  balance,
  payment,
  ...overrides
}: { balance: number; payment: number | null } & Partial<DriverAdvance>) {
  return makeAdvance({
    employeeFullName: "Carlos Reyes",
    amount: balance,
    balanceRemaining: balance,
    availableBalance: balance,
    nextDeductionPeriod: { start: "2026-11-16", end: "2026-11-30" },
    nextPaymentBeforeAdvances: payment,
    ...overrides,
  });
}

function backlogRow(employeeId: string, estimatedNetAmount: number) {
  return {
    employeeId,
    employeeFullName: "Carlos Reyes",
    branchId: null,
    branchName: null,
    periodStart: "2026-11-16",
    periodEnd: "2026-11-30",
    pendingTripsCount: 1,
    oldestTripAgeDays: 2,
    estimatedNetAmount,
    rowType: "trips_pending",
    warnings: [],
    periodOverlap: null,
  };
}

/** Abiertos con `rows`; el backlog lleva el neto ya descontado, como lo manda el API. */
function renderOpen(rows: DriverAdvance[], { totalPages = 1 } = {}) {
  const netByEmployee = new Map<string, number>();
  for (const row of rows) {
    if (row.nextPaymentBeforeAdvances == null) continue;
    const net =
      netByEmployee.get(row.employeeId) ?? row.nextPaymentBeforeAdvances;
    const deduction = Math.min(
      row.availableBalance ?? row.balanceRemaining,
      row.periodDeductionCap ?? Infinity,
    );
    netByEmployee.set(row.employeeId, Math.max(0, net - deduction));
  }
  if (netByEmployee.size > 0) {
    workbenchQuery.data.backlog = [...netByEmployee].map(([id, net]) =>
      backlogRow(id, net),
    );
  }
  advancesQuery.data = {
    data: rows,
    pagination: {
      page: 1,
      limit: 25,
      total: totalPages > 1 ? 25 * totalPages : rows.length,
      totalPages,
    },
  };
  return renderWithTheme(<SettlementsAdvancesPage />, {
    route: ["/finance/operator-payments/advances?stage=open"],
  });
}

function sheetCap() {
  return screen.getByText(advancesCopy.repartir.capLabel).nextElementSibling
    ?.textContent;
}

describe("SettlementsAdvancesPage F4", () => {
  beforeEach(() => {
    useDriverAdvancesCalls.length = 0;
    mockPermissions.granted = new Set([
      "settlements.read",
      "settlements.create",
      "settlements.update",
    ]);
    advancesQuery.data = {
      data: [],
      pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
    };
    advancesQuery.isLoading = false;
    advancesQuery.isFetching = false;
    advancesQuery.isError = false;
    advancesQuery.refetch.mockClear();
    countByStatus.disbursed = 0;
    countByStatus.partially_applied = 0;
    countByStatus.pending_approval = 0;
    countByStatus.pending_disbursement = 0;
    countByStatus.fully_applied = 0;
    workbenchQuery.data.backlog = [];
    workbenchQuery.data.summary.advancesDeductibleEstimate = undefined;
  });

  it("muestra pipeline 4 etapas en Abiertos, sin aviso azul", () => {
    renderWithTheme(<SettlementsAdvancesPage />);
    expect(screen.getByTestId("settlement-pipeline-chevrons")).toBeInTheDocument();
    expect(screen.getByText(advancesCopy.pipeline.pendingApproval)).toBeInTheDocument();
    expect(screen.getByText(advancesCopy.pipeline.open)).toBeInTheDocument();
    expect(
      screen.queryByTestId("advance-not-reimbursement-alert"),
    ).not.toBeInTheDocument();
    // V-M7: Operate fija tabla; sin toggle lista/grid en toolbar.
    expect(screen.queryByTitle("Vista de tabla")).not.toBeInTheDocument();
    expect(screen.queryByTitle("Vista de tarjetas")).not.toBeInTheDocument();
  });

  it("primaria Nuevo anticipo (CA F4.14)", () => {
    renderWithTheme(<SettlementsAdvancesPage />);
    // Header + EmptyState CTA cuando la lista está vacía.
    expect(
      screen.getAllByRole("button", { name: advancesCopy.primaryAction }).length,
    ).toBeGreaterThanOrEqual(1);
  });

  it("F5 R1: sin settlements.create no muestra Nuevo anticipo", () => {
    mockPermissions.granted = new Set(["settlements.read"]);
    renderWithTheme(<SettlementsAdvancesPage />);
    expect(
      screen.queryByRole("button", { name: advancesCopy.primaryAction }),
    ).not.toBeInTheDocument();
  });

  it("mantiene un filtro toolbar (operador) sin ListingFilterPanel vacío", () => {
    renderWithTheme(<SettlementsAdvancesPage />);

    expect(
      screen.getByTestId("settlements-advances-employee-filter"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Filtros/ }),
    ).not.toBeInTheDocument();
  });

  it("error de carga usa DetailAlertCard con Reintentar en action", () => {
    advancesQuery.isError = true;
    advancesQuery.data = undefined;

    renderWithTheme(<SettlementsAdvancesPage />);

    expect(screen.getByText(advancesCopy.loadErrorTitle)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: advancesCopy.retry }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(settlementsCopy.empty.advancesTitle),
    ).not.toBeInTheDocument();
  });

  it("lista vacía usa EmptyState", () => {
    renderWithTheme(<SettlementsAdvancesPage />);

    expect(
      screen.getByText(settlementsCopy.empty.advancesTitle),
    ).toBeInTheDocument();
  });

  it("CA8: vacío nombra «Nuevo anticipo» solo si está el botón, y ese botón no compite", () => {
    const { unmount } = renderWithTheme(<SettlementsAdvancesPage />);
    expect(screen.getByText(settlementsCopy.empty.advances)).toBeInTheDocument();
    const [header, empty] = screen.getAllByRole("button", { name: advancesCopy.primaryAction });
    expect(header).toHaveClass("bg-primary");
    expect(empty).not.toHaveClass("bg-primary");
    unmount();

    mockPermissions.granted = new Set(["settlements.read"]);
    renderWithTheme(<SettlementsAdvancesPage />);
    expect(screen.getByText(settlementsCopy.empty.advancesReadOnly)).toBeInTheDocument();
    expect(screen.queryByText(/Nuevo anticipo/)).not.toBeInTheDocument();
  });

  it("H-02: chip de operador usa nombre resuelto (sin UUID)", () => {
    renderWithTheme(<SettlementsAdvancesPage />, {
      route: ["/finance/operator-payments/advances?employeeId=emp-1"],
    });

    expect(
      screen.getByText(settlementsCopy.workbench.chip.employee("Pedro Infante")),
    ).toBeInTheDocument();
    expect(screen.queryByText(/emp-1/i)).not.toBeInTheDocument();
    expect(screen.getByText(advancesCopy.operatorAll)).toBeInTheDocument();
  });

  it("D4 / WEB-10: Abiertos pide los dos estados y el pie usa total y páginas del API", () => {
    // El conteo del riel difiere a propósito: el pie no debe salir de ahí.
    countByStatus.disbursed = 4;
    countByStatus.partially_applied = 2;
    advancesQuery.data = {
      data: [makeAdvance({ status: "partially_applied" })],
      pagination: { page: 1, limit: 25, total: 30, totalPages: 2 },
    };

    renderWithTheme(<SettlementsAdvancesPage />);

    const listCall = useDriverAdvancesCalls.find((call) => call?.pageSize !== 1);
    expect(listCall?.status).toBe("disbursed,partially_applied");
    expect(screen.getByText(/Mostrando/i).textContent).toMatch(
      /Mostrando\s+1-25\s+de\s+30/,
    );
    expect(screen.getByRole("button", { name: "2" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "3" })).not.toBeInTheDocument();
  });

  it("H5: search de URL llega a useDriverAdvances (API)", () => {
    renderWithTheme(<SettlementsAdvancesPage />, {
      route: ["/finance/operator-payments/advances?search=adriana"],
    });

    const listCalls = useDriverAdvancesCalls.filter(
      (call) => call?.pageSize !== 1,
    );
    expect(listCalls.some((call) => call?.search === "adriana")).toBe(true);
  });

  it("F7: ?stage=open honra Abiertos (default también open)", () => {
    renderWithTheme(<SettlementsAdvancesPage />, {
      route: ["/finance/operator-payments/advances?stage=open"],
    });

    const openTab = screen.getByRole("tab", {
      name: new RegExp(advancesCopy.pipeline.open, "i"),
    });
    expect(openTab).toHaveAttribute("aria-selected", "true");
  });

  it("F7: ?stage=pending_approval selecciona Por autorizar", () => {
    renderWithTheme(<SettlementsAdvancesPage />, {
      route: ["/finance/operator-payments/advances?stage=pending_approval"],
    });

    const tab = screen.getByRole("tab", {
      name: new RegExp(advancesCopy.pipeline.pendingApproval, "i"),
    });
    expect(tab).toHaveAttribute("aria-selected", "true");
  });

  it("CA9: si el anticipo que superaría el pago tiene reserva, no hay aviso", () => {
    renderOpen([
      openAdvance({
        balance: 1000,
        payment: 500,
        reservedAmount: 400,
        availableBalance: 600,
      }),
    ]);

    expect(screen.getByText("Reservado: $400.00")).toBeInTheDocument();
    expect(screen.queryByTestId("advance-exceeds-alert")).not.toBeInTheDocument();
  });

  it("CA10: el texto del riel explica que el monto no incluye lo reservado", () => {
    renderWithTheme(<SettlementsAdvancesPage />);
    expect(
      screen.getByText(/no incluye lo reservado en pagos pendientes/),
    ).toBeInTheDocument();
  });

  it("WEB-1: anticipo que cabe en el pago → sin marca ni aviso; tope de Repartir = saldo", async () => {
    const user = userEvent.setup();
    renderOpen([openAdvance({ balance: 600, payment: 1000 })]);

    expect(workbenchQuery.data.backlog[0]?.estimatedNetAmount).toBe(400);
    expect(screen.queryByTestId("advance-exceeds-alert")).not.toBeInTheDocument();
    expect(screen.queryByText(advancesCopy.exceedsBadge)).not.toBeInTheDocument();

    await user.click(screen.getByTestId("menu-repartir-adv-1"));
    expect(sheetCap()).toBe("$600.00");
  });

  it("WEB-2: supera el pago → monto del corte, lo que falta y «Repartir en varios cortes»", async () => {
    const user = userEvent.setup();
    renderOpen([openAdvance({ balance: 1500, payment: 1000 })]);

    const alert = screen.getByTestId("advance-exceeds-alert");
    expect(alert).toHaveTextContent("El anticipo de Carlos Reyes supera su pago");
    expect(alert).toHaveTextContent(
      "Su pago estimado del corte 16 – 30 nov es $1,000.00; no alcanza para descontarlo todo: faltan $500.00.",
    );
    expect(screen.getByText(advancesCopy.exceedsBadge)).toBeInTheDocument();
    expect(screen.getByTestId("advance-repartir-adv-1")).toHaveTextContent(
      /^Repartir$/,
    );

    await user.click(
      within(alert).getByRole("button", { name: "Repartir en varios cortes" }),
    );
    expect(sheetCap()).toBe("$1,000.00");
    expect(screen.getByTestId("advance-repartir-amount")).toHaveValue("");
  });

  it("CA1: sin settlements.update el aviso no ofrece repartir", () => {
    mockPermissions.granted = new Set(["settlements.read"]);
    renderOpen([openAdvance({ balance: 1500, payment: 1000 })]);

    const alert = screen.getByTestId("advance-exceeds-alert");
    expect(within(alert).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByTestId("advance-repartir-adv-1")).not.toBeInTheDocument();
    expect(screen.queryByTestId("menu-repartir-adv-1")).not.toBeInTheDocument();
  });

  it("WEB-3: plan que cabe en el pago → sin marca; Repartir en ⋯", () => {
    renderOpen([
      openAdvance({ balance: 1500, payment: 600, periodDeductionCap: 500 }),
    ]);

    expect(screen.queryByTestId("advance-exceeds-alert")).not.toBeInTheDocument();
    expect(screen.queryByText(advancesCopy.exceedsBadge)).not.toBeInTheDocument();
    expect(screen.getByTestId("menu-repartir-adv-1")).toBeInTheDocument();
  });

  it("WEB-4: plan que no cabe → el aviso habla del monto del plan", () => {
    renderOpen([
      openAdvance({ balance: 1500, payment: 400, periodDeductionCap: 500 }),
    ]);

    expect(screen.getByTestId("advance-exceeds-alert")).toHaveTextContent(
      "no alcanza para los $500.00 por corte de su plan: faltan $100.00.",
    );
    expect(screen.getByText(advancesCopy.exceedsBadge)).toBeInTheDocument();
  });

  it("WEB-5: igual al pago, y otro del mismo operador → no se suman ni se marcan", () => {
    renderOpen([
      openAdvance({ id: "a1", balance: 1000, payment: 1000 }),
      openAdvance({ id: "a2", balance: 400, payment: 1000 }),
    ]);

    expect(screen.queryByTestId("advance-exceeds-alert")).not.toBeInTheDocument();
    expect(screen.queryByText(advancesCopy.exceedsBadge)).not.toBeInTheDocument();
  });

  it("WEB-6: un pago de $0.00 es un dato, no «sin dato»", () => {
    renderOpen([openAdvance({ balance: 1500, payment: 0 })]);

    expect(screen.getByTestId("advance-exceeds-alert")).toHaveTextContent(
      "es $0.00; no alcanza para descontarlo todo: faltan $1,500.00.",
    );
    expect(screen.getByText(advancesCopy.exceedsBadge)).toBeInTheDocument();
  });

  it("WEB-7 / TB7-P3-2: sin dato del corte no hay aviso ni se usa el backlog", async () => {
    const user = userEvent.setup();
    workbenchQuery.data.backlog = [backlogRow("emp-1", 500)];
    renderOpen([
      openAdvance({ balance: 1500, payment: null, nextDeductionPeriod: null }),
    ]);

    expect(screen.queryByTestId("advance-exceeds-alert")).not.toBeInTheDocument();
    expect(screen.queryByText(advancesCopy.exceedsBadge)).not.toBeInTheDocument();
    await user.click(screen.getByTestId("menu-repartir-adv-1"));
    expect(sheetCap()).toBe("$1,500.00");
    expect(
      screen.getByText(advancesCopy.repartir.capHintNoEstimate),
    ).toBeInTheDocument();
  });

  describe("WEB-8: dos o más superan su pago", () => {
    const exceeding = (id: string, employeeId: string, employeeFullName: string) =>
      openAdvance({ id, employeeId, employeeFullName, balance: 1500, payment: 1000 });
    const three = [
      exceeding("a1", "e1", "Carlos Reyes"),
      exceeding("a2", "e2", "Ana Méndez"),
      exceeding("a3", "e3", "Juan Pérez"),
    ];

    it("tres: cuántos, los tres nombres y sin botón", () => {
      renderOpen(three);

      const alert = screen.getByTestId("advance-exceeds-alert");
      expect(alert).toHaveTextContent(
        "3 anticipos superan el pago de su operador",
      );
      expect(alert).toHaveTextContent(
        "Carlos Reyes, Ana Méndez y Juan Pérez. Repártelos desde su fila.",
      );
      expect(within(alert).queryByRole("button")).not.toBeInTheDocument();
      expect(screen.getAllByText(advancesCopy.exceedsBadge)).toHaveLength(3);
    });

    it("cuatro operadores: tres nombres «y 1 más»; con 2 páginas, «de esta página»", () => {
      renderOpen([...three, exceeding("a4", "e4", "Luis Soto")], {
        totalPages: 2,
      });

      const alert = screen.getByTestId("advance-exceeds-alert");
      expect(alert).toHaveTextContent(
        "4 anticipos de esta página superan el pago de su operador",
      );
      expect(alert).toHaveTextContent(
        "Carlos Reyes, Ana Méndez, Juan Pérez y 1 más.",
      );
      expect(alert).not.toHaveTextContent("Luis Soto");
    });

    it("dos del mismo operador: el nombre una vez; sin permiso no manda a la fila", () => {
      mockPermissions.granted = new Set(["settlements.read"]);
      renderOpen([
        exceeding("a1", "e1", "Carlos Reyes"),
        exceeding("a2", "e1", "Carlos Reyes"),
      ]);

      const alert = screen.getByTestId("advance-exceeds-alert");
      expect(alert.textContent).toBe(
        "2 anticipos superan el pago de su operadorCarlos Reyes.",
      );
    });
  });

  it("al guardar un plan que cabe, la marca y el aviso desaparecen con el refetch", () => {
    const { rerender } = renderOpen([
      openAdvance({ balance: 1500, payment: 1000 }),
    ]);
    expect(screen.getByTestId("advance-exceeds-alert")).toBeInTheDocument();

    advancesQuery.data = {
      ...advancesQuery.data!,
      data: [
        openAdvance({ balance: 1500, payment: 1000, periodDeductionCap: 500 }),
      ],
    };
    rerender(<SettlementsAdvancesPage />);

    expect(screen.queryByTestId("advance-exceeds-alert")).not.toBeInTheDocument();
    expect(screen.queryByText(advancesCopy.exceedsBadge)).not.toBeInTheDocument();
  });

  describe("WEB-9: nota de reembolso", () => {
    const note = () => screen.queryByTestId("advance-not-reimbursement-note");
    const blueAlert = () =>
      screen.queryByTestId("advance-not-reimbursement-alert");

    it("Abiertos con filas: nota después de la tabla, sin aviso azul", () => {
      renderOpen([openAdvance({ balance: 600, payment: 1000 })]);

      expect(note()).toHaveTextContent(
        advancesCopy.notReimbursementAlert.description,
      );
      expect(
        screen.getByRole("table").compareDocumentPosition(note()!) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(blueAlert()).not.toBeInTheDocument();
    });

    it.each(["vacío", "cargando", "error"])("Abiertos %s: nada", (state) => {
      advancesQuery.isLoading = state === "cargando";
      advancesQuery.isError = state === "error";
      if (state !== "vacío") advancesQuery.data = undefined;
      renderWithTheme(<SettlementsAdvancesPage />);

      expect(note()).not.toBeInTheDocument();
      expect(blueAlert()).not.toBeInTheDocument();
    });

    it("otra etapa: aviso azul como hoy y sin nota", () => {
      advancesQuery.data = {
        data: [makeAdvance({ status: "pending_approval" })],
        pagination: { page: 1, limit: 25, total: 1, totalPages: 1 },
      };
      renderWithTheme(<SettlementsAdvancesPage />, {
        route: ["/finance/operator-payments/advances?stage=pending_approval"],
      });

      expect(blueAlert()).toHaveTextContent(
        advancesCopy.notReimbursementAlert.title,
      );
      expect(note()).not.toBeInTheDocument();
    });
  });
});
