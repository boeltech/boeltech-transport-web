import { beforeEach, describe, expect, it, vi } from "vitest";
import { platformApi } from "./platformApi";

const post = vi.hoisted(() => vi.fn());
vi.mock("@shared/api", () => ({ apiClient: { post } }));

describe("platformApi.issueSaasInvoice · ajuste", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Basta ver qué se envía; la respuesta no se mapea.
    post.mockRejectedValue(new Error("fin"));
  });
  const base = { periodKey: "2026-11", status: "open" as const, notes: null, dueDays: 5 };
  const wire = { period_key: "2026-11", status: "open", notes: null, due_days: 5 };
  const sent = async (payload: Parameters<typeof platformApi.issueSaasInvoice>[1]) => {
    await expect(platformApi.issueSaasInvoice("t-1", payload)).rejects.toThrow("fin");
    return post.mock.calls[0]![1] as Record<string, unknown>;
  };

  it("sin ajuste el cuerpo es el de siempre", async () => {
    expect(Object.keys(await sent(base))).toEqual(Object.keys(wire));
    expect(post.mock.calls[0]![1]).toEqual(wire);
  });

  it("con ajuste manda el contrato en snake_case", async () => {
    expect(
      await sent({
        ...base,
        adjustment: {
          billedMotrices: 8,
          discountPercent: 15,
          reason: "Tenant piloto",
          expectedTotalCents: 251627,
        },
      }),
    ).toStrictEqual({
      ...wire,
      adjustment: {
        billed_motrices: 8,
        discount_percent: 15,
        reason: "Tenant piloto",
        expected_total_cents: 251627,
      },
    });
  });

  it("omite el campo que no se usó", async () => {
    const body = await sent({
      ...base,
      adjustment: { discountPercent: 15, reason: "Tenant piloto", expectedTotalCents: 1 },
    });
    expect(body.adjustment).not.toHaveProperty("billed_motrices");
  });
});
