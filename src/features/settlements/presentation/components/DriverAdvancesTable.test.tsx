import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import { formatDate } from "@shared/utils/dateUtils";
import { DISBURSEMENT_METHOD_LABELS } from "../../domain/enums";
import type { DriverAdvance } from "../../domain/entities";
import { settlementsCopy } from "../copy/settlementsCopy";
import { DriverAdvancesTable } from "./DriverAdvancesTable";

const advancesCopy = settlementsCopy.advancesList;
const fieldsCopy = settlementsCopy.fields;

const advanceActionsSpy = vi.fn();

vi.mock("./AdvanceActions", () => ({
  AdvanceActions: (props: {
    advance: DriverAdvance;
    onRepartir?: () => void;
  }) => {
    advanceActionsSpy(props);
    return (
      <button
        type="button"
        aria-label="Abrir menú de acciones"
        data-testid={`advance-actions-${props.advance.id}`}
        data-has-repartir={props.onRepartir ? "true" : "false"}
        onClick={() => props.onRepartir?.()}
      />
    );
  },
}));

vi.mock("@features/approvals/presentation/components", () => ({
  ApprovalFlowLines: () => <div data-testid="approval-flow-lines" />,
  SelfApprovedBadge: ({ label = "Autoaprobado" }: { label?: string }) => <span>{label}</span>,
}));

vi.mock("@features/approvals/domain", () => ({
  showsSelfApprovedBadge: (input: { selfSegregatedApproval?: boolean }) =>
    input.selfSegregatedApproval === true,
}));

function makeAdvance(overrides: Partial<DriverAdvance> = {}): DriverAdvance {
  return {
    id: "adv-1",
    tenantId: "tenant-1",
    folio: "ANT-202611-0001",
    employeeId: "emp-1",
    employeeFullName: "Pedro Infante García López",
    tripId: "trip-1",
    tripCode: "TRP-101",
    amount: 5000,
    balanceRemaining: 5000,
    availableBalance: 5000,
    currency: "MXN",
    category: "travel_advance",
    status: "disbursed",
    disbursedAt: "2026-11-01T12:00:00Z",
    paymentMethod: "bank_transfer",
    bankReference: "REF-99",
    notes: null,
    createdAt: "2026-11-01T10:00:00Z",
    updatedAt: "2026-11-01T12:00:00Z",
    ...overrides,
  };
}

describe("DriverAdvancesTable polish Conform (D1–D5)", () => {
  beforeEach(() => {
    advanceActionsSpy.mockClear();
  });

  it("D1: Folio es code puro (sin text-primary / font-semibold)", () => {
    renderWithTheme(
      <DriverAdvancesTable
        advances={[makeAdvance()]}
        isLoading={false}
        onRepartir={vi.fn()}
      />,
    );

    const row = screen.getByRole("row", { name: /ANT-202611-0001/i });
    const folioCell = within(row).getByText("ANT-202611-0001").closest("td");
    expect(folioCell?.className).not.toMatch(/text-primary/);
    expect(folioCell?.className).not.toMatch(/font-semibold/);
    expect(folioCell?.className).toMatch(/font-mono/);
  });

  it("D2: Saldo stacked normal; secundaria solo plan; sin entregado ni badge supera", () => {
    renderWithTheme(
      <DriverAdvancesTable
        advances={[
          makeAdvance({
            availableBalance: 9000,
            balanceRemaining: 9000,
            amount: 9000,
            periodDeductionCap: 1000,
          }),
        ]}
        isLoading={false}
        onRepartir={vi.fn()}
        estimatedByEmployee={new Map([["emp-1", 1000]])}
      />,
    );

    const row = screen.getByRole("row", { name: /ANT-202611-0001/i });
    const balanceCell = within(row)
      .getByText(/\$9,000\.00/)
      .closest("td");
    expect(balanceCell?.className).toMatch(/text-right/);

    const primary = within(balanceCell as HTMLElement).getByText(/\$9,000\.00/);
    expect(primary.className).toMatch(/font-mono/);
    expect(primary.className).toMatch(/tabular-nums/);
    expect(primary.className).not.toMatch(/font-medium|font-semibold/);

    expect(
      within(balanceCell as HTMLElement).getByText(
        advancesCopy.planPerPeriod("$1,000.00", 9),
      ),
    ).toBeInTheDocument();
    expect(
      within(balanceCell as HTMLElement).queryByText(/entregado/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(advancesCopy.exceedsBadge)).not.toBeInTheDocument();
  });

  it("marca «Autorregistrado» junto a «Autoaprobado» y solo en el anticipo que lo trae", () => {
    renderWithTheme(
      <DriverAdvancesTable
        advances={[
          makeAdvance({
            status: "disbursed",
            selfSegregatedApproval: true,
            selfSegregatedDisbursement: true,
          }),
          makeAdvance({ id: "adv-2", folio: "ANT-202611-0002", status: "disbursed" }),
        ]}
        isLoading={false}
      />,
    );
    const marked = within(screen.getByRole("row", { name: /ANT-202611-0001/i }));
    expect(marked.getByText("Autoaprobado")).toBeInTheDocument();
    expect(marked.getByText("Autorregistrado")).toBeInTheDocument();
    const plain = within(screen.getByRole("row", { name: /ANT-202611-0002/i }));
    expect(plain.queryByText("Autorregistrado")).not.toBeInTheDocument();
  });

  it("D2: sin plan → solo saldo", () => {
    renderWithTheme(
      <DriverAdvancesTable
        advances={[makeAdvance({ periodDeductionCap: null })]}
        isLoading={false}
      />,
    );

    const row = screen.getByRole("row", { name: /ANT-202611-0001/i });
    const balanceCell = within(row)
      .getByText(/\$5,000\.00/)
      .closest("td");
    expect(within(balanceCell as HTMLElement).getByText(/\$5,000\.00/)).toBeInTheDocument();
    expect(screen.queryByText(/por corte/i)).not.toBeInTheDocument();
    expect(
      within(balanceCell as HTMLElement).queryByText(/entregado/i),
    ).not.toBeInTheDocument();
  });

  it("D3: Categoría text 1 línea (truncate DS, sin line-clamp-2)", () => {
    renderWithTheme(
      <DriverAdvancesTable
        advances={[makeAdvance()]}
        isLoading={false}
        onRepartir={vi.fn()}
      />,
    );

    const row = screen.getByRole("row", { name: /ANT-202611-0001/i });
    const category = within(row).getByText("Anticipo de viaje");
    expect(category.className).toMatch(/truncate/);
    expect(category.className).not.toMatch(/line-clamp-2/);
  });

  it("D5: Acciones w-12 por defecto; amplía solo si hay Repartir inline", () => {
    const { rerender } = renderWithTheme(
      <DriverAdvancesTable
        advances={[makeAdvance({ availableBalance: 500, balanceRemaining: 500 })]}
        isLoading={false}
        onRepartir={vi.fn()}
        estimatedByEmployee={new Map([["emp-1", 2000]])}
      />,
    );

    const table = screen.getByRole("table", { name: /listado de anticipos/i });
    let headerRow = within(table).getAllByRole("row")[0]!;
    let actionHeader = within(headerRow).getAllByRole("columnheader").at(-1);
    expect(actionHeader?.className).toMatch(/w-12/);
    expect(actionHeader?.className).not.toMatch(/w-\[10rem\]/);

    rerender(
      <DriverAdvancesTable
        advances={[
          makeAdvance({
            id: "adv-exceeds",
            availableBalance: 8000,
            balanceRemaining: 8000,
          }),
        ]}
        isLoading={false}
        onRepartir={vi.fn()}
        estimatedByEmployee={new Map([["emp-1", 2000]])}
      />,
    );

    headerRow = within(
      screen.getByRole("table", { name: /listado de anticipos/i }),
    ).getAllByRole("row")[0]!;
    actionHeader = within(headerRow).getAllByRole("columnheader").at(-1);
    expect(actionHeader?.className).toMatch(/w-\[10rem\]/);
    expect(screen.getByTestId("advance-repartir-adv-exceeds")).toBeInTheDocument();
  });

  it("Operador usa max-width (no esponja table-fixed)", () => {
    renderWithTheme(
      <DriverAdvancesTable
        advances={[makeAdvance()]}
        isLoading={false}
        onRepartir={vi.fn()}
      />,
    );

    const row = screen.getByRole("row", { name: /ANT-202611-0001/i });
    const operatorCell = within(row).getByText("Pedro Infante García López").closest("td");
    expect(operatorCell?.className).toMatch(/max-w-\[20ch\]/);
  });

  it("Estado apila en columna; Repartir no vive ahí", () => {
    renderWithTheme(
      <DriverAdvancesTable
        advances={[makeAdvance({ selfSegregatedApproval: true })]}
        isLoading={false}
        onRepartir={vi.fn()}
        estimatedByEmployee={new Map([["emp-1", 1000]])}
      />,
    );

    const row = screen.getByRole("row", { name: /ANT-202611-0001/i });
    const statusStack = within(row)
      .getByTestId("approval-flow-lines")
      .closest("div.flex");
    expect(statusStack?.className).toMatch(/flex-col/);
    expect(
      within(statusStack as HTMLElement).queryByTestId("advance-repartir-adv-1"),
    ).not.toBeInTheDocument();
  });

  it("Repartir inline solo si supera pago estimado", () => {
    const onRepartir = vi.fn();
    const exceeds = makeAdvance({
      id: "adv-exceeds",
      availableBalance: 8000,
      balanceRemaining: 8000,
    });
    const withinCap = makeAdvance({
      id: "adv-ok",
      folio: "ANT-202611-0002",
      availableBalance: 500,
      balanceRemaining: 500,
    });

    renderWithTheme(
      <DriverAdvancesTable
        advances={[exceeds, withinCap]}
        isLoading={false}
        onRepartir={onRepartir}
        estimatedByEmployee={new Map([["emp-1", 2000]])}
      />,
    );

    expect(screen.getByTestId("advance-repartir-adv-exceeds")).toBeInTheDocument();
    expect(screen.queryByTestId("advance-repartir-adv-ok")).not.toBeInTheDocument();

    const calls = advanceActionsSpy.mock.calls.map(
      (c) => c[0] as { advance: DriverAdvance; onRepartir?: () => void },
    );
    const exceedsProps = calls.find((c) => c.advance.id === "adv-exceeds");
    const okProps = calls.find((c) => c.advance.id === "adv-ok");
    expect(exceedsProps?.onRepartir).toBeUndefined();
    expect(okProps?.onRepartir).toEqual(expect.any(Function));
  });

  it("callback de Repartir en ⋯ cuando no supera", async () => {
    const user = userEvent.setup();
    const onRepartir = vi.fn();
    const withinCap = makeAdvance({
      id: "adv-menu",
      availableBalance: 500,
      balanceRemaining: 500,
    });

    renderWithTheme(
      <DriverAdvancesTable
        advances={[withinCap]}
        isLoading={false}
        onRepartir={onRepartir}
        estimatedByEmployee={new Map([["emp-1", 2000]])}
      />,
    );

    expect(screen.queryByTestId("advance-repartir-adv-menu")).not.toBeInTheDocument();
    await user.click(screen.getByTestId("advance-actions-adv-menu"));
    expect(onRepartir).toHaveBeenCalledWith(
      expect.objectContaining({ id: "adv-menu" }),
    );
  });
});

describe("DriverAdvancesTable variant open (TEC-B F7 · Ant-Abiertos)", () => {
  it("columnas Operador · Entregado · Descontado · Saldo · Se descuenta en · Acción", () => {
    renderWithTheme(
      <DriverAdvancesTable
        advances={[
          makeAdvance({
            amount: 9500,
            balanceRemaining: 9500,
            availableBalance: 9500,
            tripCode: "TLX-2398",
            category: "travel_advance",
            nextDeductionPeriod: {
              start: "2026-11-30",
              end: "2026-12-06",
            },
          }),
        ]}
        isLoading={false}
        variant="open"
      />,
    );

    const table = screen.getByRole("table", { name: /listado de anticipos/i });
    const headerRow = within(table).getAllByRole("row")[0]!;
    expect(
      within(headerRow).getByRole("columnheader", { name: fieldsCopy.employee }),
    ).toBeInTheDocument();
    expect(
      within(headerRow).getByRole("columnheader", {
        name: advancesCopy.deliveredLabel,
      }),
    ).toBeInTheDocument();
    expect(
      within(headerRow).getByRole("columnheader", {
        name: advancesCopy.deductedLabel,
      }),
    ).toBeInTheDocument();
    expect(
      within(headerRow).getByRole("columnheader", {
        name: advancesCopy.balanceLabel,
      }),
    ).toBeInTheDocument();
    expect(
      within(headerRow).getByRole("columnheader", {
        name: advancesCopy.deductsInLabel,
      }),
    ).toBeInTheDocument();
    expect(
      within(headerRow).getByRole("columnheader", { name: fieldsCopy.action }),
    ).toBeInTheDocument();
    expect(
      within(headerRow).queryByRole("columnheader", { name: fieldsCopy.folio }),
    ).not.toBeInTheDocument();

    const row = screen.getByRole("row", { name: /Pedro Infante/i });
    expect(
      within(row).getByText(advancesCopy.operatorSecondary("Anticipo de viaje", "TLX-2398")),
    ).toBeInTheDocument();
    expect(within(row).getByText("Corte 30 nov – 6 dic")).toBeInTheDocument();
    expect(within(row).getAllByText(/\$9,500\.00/).length).toBeGreaterThanOrEqual(2);
    expect(within(row).getByText(/\$0\.00/)).toBeInTheDocument();
  });

  it("Se descuenta en: plan por corte o badge supera", () => {
    renderWithTheme(
      <DriverAdvancesTable
        advances={[
          makeAdvance({
            id: "adv-plan",
            employeeId: "emp-plan",
            amount: 8000,
            balanceRemaining: 4000,
            availableBalance: 4000,
            periodDeductionCap: 2000,
          }),
          makeAdvance({
            id: "adv-exceeds",
            folio: "ANT-EX",
            employeeId: "emp-1",
            employeeFullName: "Carlos Reyes",
            amount: 9500,
            balanceRemaining: 9500,
            availableBalance: 9500,
            periodDeductionCap: null,
            nextDeductionPeriod: {
              start: "2026-11-30",
              end: "2026-12-06",
            },
          }),
        ]}
        isLoading={false}
        variant="open"
        onRepartir={vi.fn()}
        estimatedByEmployee={
          new Map([
            ["emp-plan", 10_000],
            ["emp-1", 2000],
          ])
        }
      />,
    );

    expect(
      screen.getByText(advancesCopy.planPerPeriod("$2,000.00", 2)),
    ).toBeInTheDocument();
    expect(screen.getByText(advancesCopy.exceedsBadge)).toBeInTheDocument();
    expect(screen.getByTestId("advance-repartir-adv-exceeds")).toBeInTheDocument();
    expect(screen.getByText(advancesCopy.exceedsBadge)).toHaveClass("bg-warning-soft", "text-xs");
  });

  it("Abiertos en angosto: ancho mínimo, Operador fijo y «Se descuenta en» sin recorte", () => {
    renderWithTheme(
      <DriverAdvancesTable
        advances={[makeAdvance({ periodDeductionCap: 500 })]}
        isLoading={false}
        variant="open"
      />,
    );
    const table = screen.getByRole("table");
    expect(table.closest(".\\@container")?.className).toContain("[&_table]:min-w-[48rem]");
    const [operator, , , , deductsIn] = within(table).getAllByRole("columnheader");
    // Con table-fixed el ancho lo manda el encabezado.
    expect(operator).toHaveClass("sticky", "left-0", "w-[8.5rem]");
    expect(deductsIn).toHaveClass("w-[11rem]");
    const [operatorCell, , , , deductsInCell] = within(table).getAllByRole("cell");
    expect(operatorCell).toHaveClass("sticky", "left-0");
    expect(deductsInCell!.querySelector("span")).toHaveClass("whitespace-normal");
  });

  it("TB7-P3-2: nextDeductionPeriod null → Se descuenta en vacío (no inventa fecha)", () => {
    renderWithTheme(
      <DriverAdvancesTable
        advances={[
          makeAdvance({
            amount: 2000,
            balanceRemaining: 2000,
            availableBalance: 2000,
            nextDeductionPeriod: null,
            periodDeductionCap: null,
          }),
        ]}
        isLoading={false}
        variant="open"
      />,
    );

    const row = screen.getByRole("row", { name: /Pedro Infante/i });
    expect(within(row).getByText("—")).toBeInTheDocument();
    expect(within(row).queryByText(/Corte /)).not.toBeInTheDocument();
    expect(within(row).queryByText(/nov/)).not.toBeInTheDocument();
  });
});

describe("DriverAdvancesTable Entrega column (D1–D5)", () => {
  function deliveryCell(row: HTMLElement): HTMLElement {
    return within(row).getByText(fieldsCopy.deliveryPending).closest("td") as HTMLElement;
  }

  it("D3: header es «Entrega» (no «Fecha de entrega»)", () => {
    renderWithTheme(
      <DriverAdvancesTable advances={[makeAdvance()]} isLoading={false} />,
    );

    const table = screen.getByRole("table", { name: /listado de anticipos/i });
    const headerRow = within(table).getAllByRole("row")[0]!;
    expect(
      within(headerRow).getByRole("columnheader", { name: fieldsCopy.deliveryDate }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: /fecha de entrega/i })).not.toBeInTheDocument();
  });

  it("D1+D2+D4: sin disbursedAt → primary «Pendiente»; secondary método (+ ref); sin «—»", () => {
    renderWithTheme(
      <DriverAdvancesTable
        advances={[
          makeAdvance({
            status: "pending_approval",
            disbursedAt: null,
            paymentMethod: "cash",
            bankReference: null,
          }),
        ]}
        isLoading={false}
      />,
    );

    const row = screen.getByRole("row", { name: /ANT-202611-0001/i });
    const cell = deliveryCell(row);
    const primary = within(cell).getByText(fieldsCopy.deliveryPending);
    expect(primary).toBeInTheDocument();
    expect(within(cell).queryByText("—")).not.toBeInTheDocument();
    expect(
      within(cell).getByText(DISBURSEMENT_METHOD_LABELS.cash),
    ).toBeInTheDocument();
  });

  it("D2: secondary incluye método · ref SPEI cuando hay bankReference", () => {
    renderWithTheme(
      <DriverAdvancesTable
        advances={[
          makeAdvance({
            status: "pending_disbursement",
            disbursedAt: null,
            paymentMethod: "bank_transfer",
            bankReference: "SPEI-123",
          }),
        ]}
        isLoading={false}
      />,
    );

    const row = screen.getByRole("row", { name: /ANT-202611-0001/i });
    const cell = deliveryCell(row);
    expect(within(cell).getByText(fieldsCopy.deliveryPending)).toBeInTheDocument();
    expect(
      within(cell).getByText(
        `${DISBURSEMENT_METHOD_LABELS.bank_transfer} · SPEI-123`,
      ),
    ).toBeInTheDocument();
  });

  it("D5: con disbursedAt → primary formatDate; secondary método", () => {
    const disbursedAt = "2026-11-01T12:00:00Z";
    renderWithTheme(
      <DriverAdvancesTable
        advances={[
          makeAdvance({
            status: "disbursed",
            disbursedAt,
            paymentMethod: "bank_transfer",
            bankReference: "REF-99",
          }),
        ]}
        isLoading={false}
      />,
    );

    const row = screen.getByRole("row", { name: /ANT-202611-0001/i });
    const expectedDate = formatDate(disbursedAt);
    const cell = within(row).getByText(expectedDate).closest("td") as HTMLElement;
    expect(within(cell).getByText(expectedDate)).toBeInTheDocument();
    expect(within(cell).queryByText(fieldsCopy.deliveryPending)).not.toBeInTheDocument();
    expect(
      within(cell).getByText(
        `${DISBURSEMENT_METHOD_LABELS.bank_transfer} · REF-99`,
      ),
    ).toBeInTheDocument();
  });
});

describe("DriverAdvancesTable · saldo y reservado en Abiertos (QA-1)", () => {
  const estimated = new Map([["emp-1", 500]]);
  const nextDeductionPeriod = { start: "2026-11-30", end: "2026-12-06" };

  beforeEach(() => {
    advanceActionsSpy.mockClear();
  });

  function renderOpenRow(overrides: Partial<DriverAdvance>) {
    renderWithTheme(
      <DriverAdvancesTable
        advances={[makeAdvance(overrides)]}
        isLoading={false}
        variant="open"
        onRepartir={vi.fn()}
        estimatedByEmployee={estimated}
      />,
    );
    const row = screen.getByRole("row", { name: /Pedro Infante/i });
    const cells = within(row).getAllByRole("cell");
    return {
      delivered: cells[1]!.textContent,
      deducted: cells[2]!.textContent,
      balance: cells[3]!.textContent,
      deductsIn: cells[4]!,
      inlineRepartir: within(row).queryByTestId("advance-repartir-adv-1"),
      menuRepartir: within(row)
        .getByTestId("advance-actions-adv-1")
        .getAttribute("data-has-repartir"),
    };
  }

  it("CA1: sin reserva → corte, badge y Repartir en línea", () => {
    const row = renderOpenRow({
      amount: 1000,
      balanceRemaining: 1000,
      reservedAmount: 0,
      availableBalance: 1000,
      nextDeductionPeriod,
    });
    expect(row.delivered).toBe("$1,000.00");
    expect(row.deducted).toBe("$0.00");
    expect(row.balance).toBe("$1,000.00");
    expect(row.deductsIn).toHaveTextContent("Corte 30 nov – 6 dic");
    expect(row.deductsIn).toHaveTextContent(advancesCopy.exceedsBadge);
    expect(row.deductsIn).not.toHaveTextContent(/Reservado/);
    expect(row.inlineRepartir).toBeInTheDocument();
    expect(row.menuRepartir).toBe("false");
  });

  it("CA2: reserva parcial → saldo completo, sin corte ni badge; Repartir en ⋯", () => {
    const row = renderOpenRow({
      amount: 1000,
      balanceRemaining: 1000,
      reservedAmount: 400,
      availableBalance: 600,
      nextDeductionPeriod,
    });
    expect(row.delivered).toBe("$1,000.00");
    expect(row.deducted).toBe("$0.00");
    expect(row.balance).toBe("$1,000.00");
    expect(row.deductsIn.textContent).toBe(
      "Reservado: $400.00En un pago pendiente",
    );
    expect(row.inlineRepartir).not.toBeInTheDocument();
    expect(row.menuRepartir).toBe("true");
  });

  it("CA3: reserva total → no se ofrece Repartir", () => {
    const row = renderOpenRow({
      amount: 3000,
      balanceRemaining: 3000,
      reservedAmount: 3000,
      availableBalance: 0,
      nextDeductionPeriod: null,
    });
    expect(row.delivered).toBe("$3,000.00");
    expect(row.deducted).toBe("$0.00");
    expect(row.balance).toBe("$3,000.00");
    expect(row.deductsIn.textContent).toBe(
      "Reservado: $3,000.00En un pago pendiente",
    );
    expect(row.inlineRepartir).not.toBeInTheDocument();
    expect(row.menuRepartir).toBe("false");
  });

  it("CA4: descontado en parte + reserva + plan → no muestra plan ni badge", () => {
    const row = renderOpenRow({
      status: "partially_applied",
      amount: 8000,
      balanceRemaining: 4000,
      reservedAmount: 2000,
      availableBalance: 2000,
      periodDeductionCap: 2000,
      nextDeductionPeriod,
    });
    expect(row.delivered).toBe("$8,000.00");
    expect(row.deducted).toBe("$4,000.00");
    expect(row.balance).toBe("$4,000.00");
    expect(row.deductsIn.textContent).toBe(
      "Reservado: $2,000.00En un pago pendiente",
    );
    expect(row.inlineRepartir).not.toBeInTheDocument();
    expect(row.menuRepartir).toBe("true");
  });

  it("CA7: registrado el pago de CA2 → Descontado 400, Saldo 600, sin Reservado", () => {
    const row = renderOpenRow({
      status: "partially_applied",
      amount: 1000,
      balanceRemaining: 600,
      reservedAmount: 0,
      availableBalance: 600,
      nextDeductionPeriod,
    });
    expect(row.deducted).toBe("$400.00");
    expect(row.balance).toBe("$600.00");
    expect(row.deductsIn).toHaveTextContent("Corte 30 nov – 6 dic");
    expect(row.deductsIn).not.toHaveTextContent(/Reservado/);
  });
});
