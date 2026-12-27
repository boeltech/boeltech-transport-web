import { expect, it } from "vitest";
import type { AdjustmentResolution } from "../../domain/settlementAdjustments";
import {
  adjustmentRowStatusLabel,
  adjustmentStatusLabel,
  advanceCategoryLabel,
  payRunCreditLabel,
} from "./adjustmentLabels";
import { settlementDocument } from "./settlementEditing";

const adjustment = (resolution: AdjustmentResolution, status: "approved" | "disbursed" = "approved") => ({
  status,
  settlementKind: "adjustment" as const,
  adjustment: { delta: 100, resolution, reason: null, periodCap: null, agreedOn: null },
});

it("un ajuste autorizado que no entrega dinero nunca dice que está por pagar", () => {
  expect(adjustmentStatusLabel(adjustment("next_cut"))).toBe("Por sumar");
  expect(adjustmentStatusLabel(adjustment("deduct"))).toBe("Por descontar");
  expect(adjustmentStatusLabel(adjustment("separate_payment"))).toBeNull();
});

it("en la lista del original dice si ya se tomó o se descontó", () => {
  const row = {
    id: "a",
    settlementNumber: "LIQ-2",
    status: "approved" as const,
    delta: 100,
    reason: null,
    takenBy: null,
    balanceRemaining: null,
  };
  expect(
    adjustmentRowStatusLabel({
      ...row,
      resolution: "next_cut",
      takenBy: { id: "b", settlementNumber: "LIQ-3" },
    }),
  ).toBe("Sumado");
  expect(adjustmentRowStatusLabel({ ...row, resolution: "deduct", balanceRemaining: 0 })).toBe(
    "Descontado",
  );
});

it("cada resolución da su documento; el descuento nunca un recibo", () => {
  expect(settlementDocument(adjustment("deduct"))).toBe("agreement");
  expect(settlementDocument(adjustment("next_cut"))).toBe("notice");
  expect(settlementDocument(adjustment("offset"))).toBe("notice");
  expect(settlementDocument(adjustment("separate_payment", "disbursed"))).toBe("receipt");
});

it("el saldo dice «Pago de más» y el crédito del corte nombra el pago que corrige", () => {
  expect(advanceCategoryLabel({ category: "overpayment", folio: "ANT-1" })).toMatch(/[Pp]ago de más/);
  expect(
    payRunCreditLabel({
      id: "a",
      settlementNumber: "LIQ-9",
      adjusts: { id: "o", settlementNumber: "LIQ-1" },
      amount: 80,
    }),
  ).toBe("Ajuste de LIQ-1");
});
