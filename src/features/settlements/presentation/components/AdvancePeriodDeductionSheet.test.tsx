import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import type { DriverAdvance } from "../../domain/entities";
import { settlementsCopy } from "../copy/settlementsCopy";
import { AdvancePeriodDeductionSheet } from "./AdvancePeriodDeductionSheet";

const copy = settlementsCopy.advancesList.repartir;

const { mutateAsync } = vi.hoisted(() => ({ mutateAsync: vi.fn() }));

vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("../../application/hooks", () => ({
  useSetAdvancePeriodDeductionPlan: () => ({ mutateAsync, isPending: false }),
}));

function makeAdvance(overrides: Partial<DriverAdvance> = {}): DriverAdvance {
  return {
    id: "adv-1",
    tenantId: "tenant-1",
    folio: "ANT-1",
    employeeId: "emp-1",
    employeeFullName: "Pedro Infante",
    tripId: null,
    amount: 1000,
    balanceRemaining: 1000,
    reservedAmount: 0,
    availableBalance: 1000,
    currency: "MXN",
    category: "cash_advance",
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

function renderSheet(
  overrides: Partial<DriverAdvance>,
  periodCapacity?: number,
) {
  renderWithTheme(
    <AdvancePeriodDeductionSheet
      advance={makeAdvance(overrides)}
      open
      onOpenChange={vi.fn()}
      periodCapacity={periodCapacity}
    />,
  );
}

/** Valor junto a la etiqueta en el recuadro de montos. */
function amountFor(label: string) {
  return screen.getByText(label).nextElementSibling?.textContent;
}

describe("AdvancePeriodDeductionSheet · reserva (QA-1)", () => {
  it("CA6: reserva parcial → «Saldo sin reservar» y tope = pago estimado", async () => {
    const user = userEvent.setup();
    renderSheet({ reservedAmount: 400, availableBalance: 600 }, 500);

    expect(amountFor("Saldo sin reservar")).toBe("$600.00");
    expect(amountFor(copy.capLabel)).toBe("$500.00");
    expect(screen.getByText(/\(sin reservar \$600\.00\)/)).toBeInTheDocument();
    expect(screen.queryByText(copy.balanceLabel)).not.toBeInTheDocument();

    const input = screen.getByTestId("advance-repartir-amount");
    await user.clear(input);
    await user.type(input, "501");
    await user.click(screen.getByRole("button", { name: copy.confirm }));
    expect(screen.getByText(copy.amountExceedsCap("$500.00"))).toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("CA6: sin estimado, el tope es lo no reservado aunque falte availableBalance", () => {
    renderSheet({ reservedAmount: 400, availableBalance: undefined });

    expect(amountFor("Saldo sin reservar")).toBe("$600.00");
    expect(amountFor(copy.capLabel)).toBe("$600.00");
  });

  it("sin plan empieza vacío y el texto dice de dónde sale el tope", () => {
    renderSheet({}, 700);

    expect(screen.getByTestId("advance-repartir-amount")).toHaveValue("");
    expect(amountFor(copy.capLabel)).toBe("$700.00");
    expect(
      screen.getByText(
        "El tope es lo menor entre el saldo disponible y su próximo pago, estimado en $700.00. Si descuentas todo ese pago, queda en $0.00.",
      ),
    ).toBeInTheDocument();
  });

  it("con plan lo precarga", () => {
    renderSheet({ periodDeductionCap: 250 }, 700);

    expect(screen.getByTestId("advance-repartir-amount")).toHaveValue("250");
  });

  it("sin reserva conserva los textos de siempre", () => {
    renderSheet({ reservedAmount: undefined });

    expect(amountFor("Saldo pendiente")).toBe("$1,000.00");
    expect(amountFor(copy.capLabel)).toBe("$1,000.00");
    expect(screen.getByText(/\(saldo \$1,000\.00\)/)).toBeInTheDocument();
    expect(screen.queryByText(/sin reservar/i)).not.toBeInTheDocument();
  });
});

describe("AdvancePeriodDeductionSheet · desde la corrida (QA-16)", () => {
  function renderFromRun(overrides: Partial<DriverAdvance>, periodCapacity = 300) {
    renderWithTheme(
      <AdvancePeriodDeductionSheet
        advance={makeAdvance({ availableBalance: 800, ...overrides })}
        open
        onOpenChange={vi.fn()}
        periodCapacity={periodCapacity}
        paymentPeriodLabel="16 – 30 nov"
      />,
    );
    return screen.getByTestId("advance-repartir-amount");
  }

  it("empieza vacío y dice en cuánto queda el pago; pasarse del tope no guarda", async () => {
    const user = userEvent.setup();
    mutateAsync.mockClear();
    const input = renderFromRun({});
    expect(input).toHaveValue("");
    expect(amountFor(copy.capLabel)).toBe("$300.00");
    expect(screen.queryByText(/quedará en/)).not.toBeInTheDocument();

    await user.type(input, "100");
    expect(screen.getByText("Su pago 16 – 30 nov quedará en $200.00.")).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, "300");
    expect(screen.getByText("Su pago 16 – 30 nov quedará en $0.00.")).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, "301");
    expect(screen.queryByText(/quedará en/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: copy.confirm }));
    expect(screen.getByText(copy.amountExceedsCap("$300.00"))).toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("precarga el plan solo si cabe", () => {
    expect(renderFromRun({ periodDeductionCap: 100 })).toHaveValue("100");
  });

  it("un plan que no cabe empieza vacío", () => {
    expect(renderFromRun({ periodDeductionCap: 400 })).toHaveValue("");
  });
});
