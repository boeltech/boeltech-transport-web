import { describe, expect, it } from "vitest";
import { isStampedIngresoView, voidFollowsWithReissue, voidReasonCodeLabel } from "./voidSaasInvoiceUi";

describe("voidSaasInvoiceUi F11", () => {
  it("detects stamped ingreso views", () => {
    expect(isStampedIngresoView("invoiced_cash")).toBe(true);
    expect(isStampedIngresoView("credit_open")).toBe(true);
    expect(isStampedIngresoView("waiting_receiver")).toBe(false);
    expect(isStampedIngresoView(null)).toBe(false);
  });

  it("volver a emitir: solo «Otro» y si el mes no tuvo factura", () => {
    expect(voidFollowsWithReissue(false, "other")).toBe(true);
    expect(voidFollowsWithReissue(false, "service_not_provided")).toBe(false);
    expect(voidFollowsWithReissue(false, "duplicate")).toBe(false);
    expect(voidFollowsWithReissue(false, undefined)).toBe(false);
    expect(voidFollowsWithReissue(true, "other")).toBe(false);
  });

  it("solo «El servicio no se dio» dice que no deja saldo", () => {
    const copy = {
      reasonCodes: { service_not_provided: "El servicio no se dio", duplicate: "Duplicado", other: "Otro" },
      reasonNoBalanceSuffix: " · no deja saldo a pagar",
    };
    expect(voidReasonCodeLabel("service_not_provided", copy)).toContain("no deja saldo a pagar");
    expect(voidReasonCodeLabel("duplicate", copy)).toBe("Duplicado");
  });
});
