import { beforeEach, expect, it, vi } from "vitest";

const post = vi.hoisted(() => vi.fn());
const patch = vi.hoisted(() => vi.fn());
vi.mock("@shared/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/api")>()),
  apiClient: { post, patch },
}));

import { settlementsApi } from "./settlementsApi";

const KEY = "11111111-1111-4111-8111-111111111111";
const amounts = {
  baselineRevision: "rev-1",
  lines: [{ itemId: "i-1", correctedAmount: 1800 }],
  newItems: [{ description: "Maniobra", amount: 80, tripId: "trip-1" }],
};

beforeEach(() => {
  post.mockReset().mockRejectedValue(new Error("fin"));
  patch.mockReset().mockRejectedValue(new Error("fin"));
});

it("pagado de más: manda tope, acuerdo y aviso visto, con la llave en el encabezado", async () => {
  await expect(
    settlementsApi.createAdjustment(
      "set-1",
      {
        ...amounts,
        resolution: "deduct",
        periodDeductionCap: null,
        reason: "Se capturó mal",
        agreedOn: "2026-12-24",
        deductionNoticeSeen: { code: "employee_110_I", version: "2026-12-26" },
        submitForApproval: true,
      },
      KEY,
    ),
  ).rejects.toThrow("fin");

  const [url, body, config] = post.mock.calls[0]!;
  expect(url).toMatch(/\/set-1\/adjustments$/);
  expect(body).toEqual({
    baseline_revision: "rev-1",
    lines: [{ item_id: "i-1", corrected_amount: 1800 }],
    new_items: [{ description: "Maniobra", amount: 80, trip_id: "trip-1" }],
    resolution: "deduct",
    period_deduction_cap: null,
    reason: "Se capturó mal",
    agreed_on: "2026-12-24",
    deduction_notice_seen: { code: "employee_110_I", version: "2026-12-26" },
    submit_for_approval: true,
  });
  expect(config.headers).toEqual({ "Idempotency-Key": KEY });
});

it("le faltó: sin tope ni acuerdo, que el API rechaza fuera de un descuento", async () => {
  await expect(
    settlementsApi.updateAdjustment("adj-1", {
      ...amounts,
      resolution: "next_cut",
      reason: "Faltó la maniobra",
      submitForApproval: false,
    }),
  ).rejects.toThrow("fin");
  const [url, body] = patch.mock.calls[0]!;
  expect(url).toMatch(/\/adj-1\/adjustment$/);
  expect(Object.keys(body).sort()).toEqual([
    "baseline_revision",
    "lines",
    "new_items",
    "reason",
    "resolution",
    "submit_for_approval",
  ]);
});

it("vista previa: importes en texto a número y plan de descuento", async () => {
  post.mockResolvedValue({
    data: {
      delta: "-1200.00",
      corrected_net: "2650.00",
      offset_amount: 0,
      resolution: "deduct",
      deduction_plan: [
        {
          period_start: "2026-12-14",
          period_end: "2026-12-20",
          amount: "500.00",
          estimated_net_before: "2000.00",
          estimated_net_after: null,
        },
      ],
    },
  });
  await expect(
    settlementsApi.previewAdjustment("set-1", {
      ...amounts,
      resolution: "deduct",
      periodDeductionCap: 500,
    }),
  ).resolves.toEqual({
    delta: -1200,
    correctedNet: 2650,
    offsetAmount: 0,
    resolution: "deduct",
    deductionPlan: [
      {
        periodStart: "2026-12-14",
        periodEnd: "2026-12-20",
        amount: 500,
        estimatedNetBefore: 2000,
        estimatedNetAfter: null,
      },
    ],
    otherOpenBalances: { count: 0, total: 0 },
    startsInLaterCut: false,
  });
});
