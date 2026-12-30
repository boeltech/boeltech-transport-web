import { describe, expect, it } from "vitest";
import { mapAdjustmentContext, mapAdjustmentPreview, type ApiAdjustmentContextRaw } from "./adjustmentsMappers";

const raw = (next_cut?: ApiAdjustmentContextRaw["next_cut"]): ApiAdjustmentContextRaw => ({
  settlement: {
    id: "s1",
    settlement_number: "LIQ-1",
    period_start: "2026-11-23",
    period_end: "2026-11-29",
    net_amount: "3000.00",
  },
  baseline_revision: "rev-1",
  current_net: "3000.00",
  lines: [],
  adjustments: [],
  in_process: null,
  overpay_balance: "0",
  deduction_notice: { code: "contractor", version: "v1" },
  ...(next_cut ? { next_cut } : {}),
});

describe("mapAdjustmentContext · siguiente corte", () => {
  it("lee si está disponible y por qué no", () => {
    expect(mapAdjustmentContext(raw({ available: false, reason: "contractor" })).nextCut).toEqual({
      available: false,
      reason: "contractor",
    });
  });

  it("con el API anterior se ofrece; un motivo desconocido no se inventa", () => {
    expect(mapAdjustmentContext(raw()).nextCut).toEqual({ available: true, reason: null });
    expect(mapAdjustmentContext(raw({ available: false, reason: "otro" })).nextCut).toEqual({
      available: false,
      reason: null,
    });
  });
});

describe("mapAdjustmentPreview · un solo saldo por corte (ST-8)", () => {
  const preview = { delta: "-250.35", corrected_net: "2750", resolution: "deduct" } as Parameters<
    typeof mapAdjustmentPreview
  >[0];

  it("lee los otros saldos y si empieza después; con el API anterior, ninguno", () => {
    expect(
      mapAdjustmentPreview({
        ...preview,
        other_open_balances: { count: 1, total: "1000.00" },
        starts_in_later_cut: true,
      }),
    ).toMatchObject({ otherOpenBalances: { count: 1, total: 1000 }, startsInLaterCut: true });
    expect(mapAdjustmentPreview(preview)).toMatchObject({
      otherOpenBalances: { count: 0, total: 0 },
      startsInLaterCut: false,
    });
  });
});
