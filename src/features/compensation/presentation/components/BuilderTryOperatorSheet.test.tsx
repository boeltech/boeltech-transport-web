import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SettlementPreview } from "@features/settlements";
import { BuilderTryOperatorSheet } from "./BuilderTryOperatorSheet";
import type { TemplateVersionPreview } from "../../domain/entities";
import { VERSION_3 } from "../utils/tariffVersionFixtures";

const { mockUsePreview } = vi.hoisted(() => ({ mockUsePreview: vi.fn() }));

vi.mock("../../application/hooks", () => ({
  usePreviewCompensationTemplateVersion: () => mockUsePreview(),
}));

type Summary = SettlementPreview["summary"];

const BASE: Summary = {
  totalCommissions: 1_000,
  totalBaseSalary: 0,
  totalFixedAllowances: 500,
  totalReimbursements: 120,
  totalDeductions: 250,
  suggestedAdvanceDeduction: 400,
  grossAmount: 1_620,
  netAmount: 970,
};
const CANDIDATE: Summary = {
  ...BASE,
  totalCommissions: 1_184,
  totalFixedAllowances: 400,
  totalDeductions: 0,
  grossAmount: 1_704,
  netAmount: 1_304,
};

function preview(summary: Summary): SettlementPreview {
  return {
    employeeId: "emp-1",
    employeeName: "Luis Ñuzco",
    periodStart: "2026-12-14",
    periodEnd: "2026-12-20",
    agreement: {} as SettlementPreview["agreement"],
    eligibleTrips: [],
    openAdvances: [],
    summary,
  };
}

function renderRows(
  current: Summary | null,
  candidate: Summary,
  block?: Partial<NonNullable<SettlementPreview["periodicBlock"]>>,
  periodPayment?: Partial<NonNullable<TemplateVersionPreview["periodPayment"]>> | null,
) {
  const periodicBlock = block
    ? { status: "included", settlement: null, suggestedPeriodStart: null, ...block }
    : undefined;
  mockUsePreview.mockReturnValue({
    mutate: vi.fn(),
    reset: vi.fn(),
    isPending: false,
    isError: false,
    data: {
      current: current ? preview(current) : null,
      candidate: { ...preview(candidate), periodicBlock },
      periodPayment,
    },
  });
  render(
    <BuilderTryOperatorSheet
      open
      onOpenChange={vi.fn()}
      template={VERSION_3}
      activeVersion={2}
      operators={[{ employeeId: "emp-1", fullName: "Luis Ñuzco", currentVersion: 2 }]}
    />,
  );
  return within(screen.getByTestId("builder-try-preview-table"))
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("cell").map((cell) => cell.textContent));
}

describe("BuilderTryOperatorSheet", () => {
  beforeEach(() => mockUsePreview.mockReset());

  it("siete filas que suman «Recibe», con «−» en lo que se resta", () => {
    expect(renderRows(BASE, CANDIDATE)).toEqual([
      ["Viajes", "$1,000.00", "$1,184.00"],
      ["Sueldo", "$0.00", "$0.00"],
      ["Fijos", "$500.00", "$400.00"],
      ["Reembolsos", "$120.00", "$120.00"],
      ["Descuentos", "−$250.00", "$0.00"],
      ["Anticipos", "−$400.00", "−$400.00"],
      ["Recibe", "$970.00", "$1,304.00"],
    ]);
    expect(screen.getByText("+$334.00 en el periodo.")).toBeInTheDocument();
  });

  it("«Recibe» es el total: pesa más en las dos columnas", () => {
    renderRows(BASE, CANDIDATE);
    const total = screen.getByRole("row", { name: /^Recibe/ });
    expect(total).toHaveClass("font-semibold");
    expect(within(total).getAllByRole("cell")[1]).not.toHaveClass("text-muted-foreground");
    expect(screen.getByRole("row", { name: /^Viajes/ })).not.toHaveClass("font-semibold");
  });

  it("la diferencia negativa usa el mismo «−»", () => {
    renderRows(CANDIDATE, BASE);
    expect(screen.getByText("−$334.00 en el periodo.")).toBeInTheDocument();
  });

  it.each([
    ["en cero en las dos: ocultas", 0, 0, false],
    ["con valor en una sola: visibles", 0, 120, true],
  ])("Reembolsos y Anticipos %s", (_label, before, after, visible) => {
    const optional = (value: number) => ({
      totalReimbursements: value,
      suggestedAdvanceDeduction: value,
    });
    const labels = renderRows(
      { ...BASE, ...optional(before) },
      { ...CANDIDATE, ...optional(after) },
    ).map(([label]) => label);
    expect(labels.includes("Reembolsos")).toBe(visible);
    expect(labels.includes("Anticipos")).toBe(visible);
  });

  it("sin tarifa en uso: «—» en la primera columna y decide el borrador", () => {
    const rows = renderRows(null, { ...CANDIDATE, suggestedAdvanceDeduction: 0 });
    expect(rows.map(([label]) => label)).toEqual([
      "Viajes",
      "Sueldo",
      "Fijos",
      "Reembolsos",
      "Descuentos",
      "Recibe",
    ]);
    expect(rows.every(([, current]) => current === "—")).toBe(true);
  });

  it("los descuentos que no cupieron no se restan ni se muestran", () => {
    const rows = renderRows(BASE, { ...CANDIDATE, totalDeductionsOmitted: 50 });
    expect(rows).toHaveLength(7);
    expect(screen.queryByText(/\$50\.00/)).not.toBeInTheDocument();
  });

  describe("ST-11: por qué sale en ceros", () => {
    const ZERO: Summary = {
      totalCommissions: 0,
      totalBaseSalary: 0,
      totalFixedAllowances: 0,
      totalReimbursements: 0,
      totalDeductions: 0,
      suggestedAdvanceDeduction: 0,
      grossAmount: 0,
      netAmount: 0,
    };
    const PAID = "El periodo 14 – 20 dic ya se le pagó, por eso el cálculo sale en ceros.";
    const UNREGISTERED =
      "El periodo 14 – 20 dic ya tiene un pago creado sin registrar, por eso el cálculo sale en ceros.";
    const ONLY_TRIPS =
      "Ingresó el 21 dic 2026, después de este periodo: solo se pagan sus viajes y gastos.";
    const beforeHire = {
      status: "not_applicable",
      hireDate: "2026-12-21",
      notOwedReason: "before_hire",
    } as const;
    const hirePeriod = {
      hireDate: "2026-12-17",
      proration: { workedDays: 4, divisorDays: 7 },
      concepts: [{ concept: "base_salary", amount: 1_600, included: true }],
    } as const;
    const contained = { status: "excluded_contained" } as const;

    it.each([
      ["sueldo ya pagado", ZERO, contained, { status: "disbursed" }, PAID],
      ["pagado fuera de Tlamx", ZERO, { status: "excluded_external" }, null, PAID],
      ["pago en borrador", ZERO, contained, { status: "draft" }, UNREGISTERED],
      ["pagado y anterior al ingreso: gana el pago", ZERO, beforeHire, { status: "disbursed" }, PAID],
      [
        "anterior al ingreso",
        ZERO,
        beforeHire,
        null,
        "Ingresó el 21 dic 2026, después del periodo 14 – 20 dic, por eso el cálculo sale en ceros.",
      ],
      [
        "anterior al ingreso, con un viaje",
        { ...ZERO, totalCommissions: 900, grossAmount: 900, netAmount: 900 },
        beforeHire,
        null,
        ONLY_TRIPS,
      ],
      [
        "anterior al ingreso, con gastos",
        { ...ZERO, totalReimbursements: 120, netAmount: 120 },
        beforeHire,
        null,
        ONLY_TRIPS,
      ],
      [
        "periodo del ingreso",
        CANDIDATE,
        hirePeriod,
        null,
        "Ingresó el 17 dic 2026: se pagan 4 de 7 días.",
      ],
    ] as const)("%s", (_case, summary, block, payment, expected) => {
      renderRows(summary, summary, block, payment);
      expect(screen.getByTestId("builder-try-notice")).toHaveTextContent(expected);
    });

    it.each([
      ["solo los viajes ya pagados: el sueldo sí sale", CANDIDATE, {}, null],
      ["pagado, pero con viajes por pagar", CANDIDATE, contained, { status: "disbursed" }],
      ["en ceros sin causa conocida", ZERO, {}, undefined],
    ] as const)("sin aviso: %s", (_case, summary, block, payment) => {
      renderRows(summary, summary, block, payment);
      expect(screen.queryByTestId("builder-try-notice")).not.toBeInTheDocument();
    });
  });

  it("muestra el periodo en corto y de quiénes es la lista", () => {
    renderRows(BASE, CANDIDATE);
    expect(
      screen.getByText("Solo muestra operadores que cobran con esta tarifa."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/\d{4}-\d{2}-\d{2}/)).not.toBeInTheDocument();
  });
});
