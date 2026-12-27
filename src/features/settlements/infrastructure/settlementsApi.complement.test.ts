import { beforeEach, expect, it, vi } from "vitest";

const post = vi.hoisted(() => vi.fn());
vi.mock("@shared/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/api")>()),
  apiClient: { post },
}));

import { settlementsApi } from "./settlementsApi";

beforeEach(() => {
  post.mockReset();
  post.mockRejectedValue(new Error("fin"));
});

it("complemento: solo conceptos `bonus`, con la llave en el encabezado", async () => {
  await expect(
    settlementsApi.createComplementSettlement(
      {
        employeeId: "emp-1",
        periodStart: "2026-12-14",
        periodEnd: "2026-12-20",
        motive: null,
        items: [
          { description: "Bono", amount: 1500, tripId: null },
          { description: "Estadía", amount: 900, tripId: "trip-1" },
        ],
        notes: null,
        submitForApproval: true,
      },
      "11111111-1111-4111-8111-111111111111",
    ),
  ).rejects.toThrow("fin");

  const [, body, config] = post.mock.calls[0]!;
  expect(body).toEqual({
    settlement_kind: "complement",
    employee_id: "emp-1",
    period_start: "2026-12-14",
    period_end: "2026-12-20",
    motive: null,
    custom_items: [
      { item_type: "bonus", description: "Bono", amount: 1500 },
      { item_type: "bonus", description: "Estadía", amount: 900, trip_id: "trip-1" },
    ],
    submit_for_approval: true,
  });
  expect(config.headers).toEqual({ "Idempotency-Key": "11111111-1111-4111-8111-111111111111" });
});
