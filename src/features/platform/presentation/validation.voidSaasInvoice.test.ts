import { describe, expect, it } from "vitest";
import { voidSaasInvoiceSchema } from "./validation";

describe("voidSaasInvoiceSchema (F11)", () => {
  it("requires voidReasonCode and confirmation", () => {
    const result = voidSaasInvoiceSchema.safeParse({
      voidReason: "",
      confirmed: false,
    });
    expect(result.success).toBe(false);
  });

  it("accepts amount_error with confirmation", () => {
    const result = voidSaasInvoiceSchema.safeParse({
      voidReasonCode: "amount_error",
      voidReason: "Se cobraron 64; eran 58.",
      confirmed: true,
    });
    expect(result.success).toBe(true);
  });

  it("requires detail when reason is other", () => {
    const result = voidSaasInvoiceSchema.safeParse({
      voidReasonCode: "other",
      voidReason: "  ",
      confirmed: true,
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(
        result.error.issues.some((issue) => issue.path[0] === "voidReason"),
      ).toBe(true);
    }
  });

  it("accepts service_not_provided without detail", () => {
    const result = voidSaasInvoiceSchema.safeParse({
      voidReasonCode: "service_not_provided",
      confirmed: true,
    });
    expect(result.success).toBe(true);
  });
});
