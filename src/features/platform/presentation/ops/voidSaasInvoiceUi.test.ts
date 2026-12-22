import { describe, expect, it } from "vitest";
import {
  buildVoidSaasInvoicePayload,
  isStampedIngresoView,
  previewReplacementTotals,
  voidChangeBullets,
  voidFollowsWithReissue,
  voidNeedsReplacement,
  voidReasonCodeLabel,
  voidSatHint,
} from "./voidSaasInvoiceUi";

const changes = {
  voided: "voided",
  stripeStops: "stripe",
  discardPending: "discard",
  cancelSubstitute: "sub",
  cancelNoOp: "noop",
};

describe("voidSaasInvoiceUi F11", () => {
  it("detects stamped ingreso views", () => {
    expect(isStampedIngresoView("invoiced_cash")).toBe(true);
    expect(isStampedIngresoView("credit_open")).toBe(true);
    expect(isStampedIngresoView("waiting_receiver")).toBe(false);
    expect(isStampedIngresoView(null)).toBe(false);
  });

  it("requires replacement only for stamped + amount/data error (H11)", () => {
    expect(voidNeedsReplacement(true, "amount_error")).toBe(true);
    expect(voidNeedsReplacement(true, "data_error")).toBe(true);
    expect(voidNeedsReplacement(true, "duplicate")).toBe(false);
    expect(voidNeedsReplacement(true, "other")).toBe(false);
    expect(voidNeedsReplacement(true, "other", true)).toBe(true);
    expect(voidNeedsReplacement(true, "service_not_provided")).toBe(false);
    expect(voidNeedsReplacement(false, "amount_error")).toBe(false);
  });

  it("picks SAT hints 01 vs 03", () => {
    expect(
      voidSatHint({
        hasStampedIngreso: true,
        voidReasonCode: "amount_error",
        satHint01: "01",
        satHint03: "03",
      }),
    ).toBe("01");
    expect(
      voidSatHint({
        hasStampedIngreso: true,
        voidReasonCode: "service_not_provided",
        satHint01: "01",
        satHint03: "03",
      }),
    ).toBe("03");
    expect(
      voidSatHint({
        hasStampedIngreso: false,
        voidReasonCode: "amount_error",
        satHint01: "01",
        satHint03: "03",
      }),
    ).toBeNull();
  });

  it("builds change bullets for stamped / unstamped", () => {
    expect(
      voidChangeBullets({
        hasStampedIngreso: false,
        voidReasonCode: undefined,
        copy: changes,
      }),
    ).toEqual(["voided", "stripe", "discard"]);
    expect(
      voidChangeBullets({
        hasStampedIngreso: true,
        voidReasonCode: "service_not_provided",
        copy: changes,
      }),
    ).toEqual(["voided", "stripe", "noop"]);
    expect(
      voidChangeBullets({
        hasStampedIngreso: true,
        voidReasonCode: "duplicate",
        copy: changes,
      }),
    ).toEqual(["voided", "stripe", "noop"]);
    expect(
      voidChangeBullets({
        hasStampedIngreso: true,
        voidReasonCode: "other",
        wantsReplacement: true,
        copy: changes,
      }),
    ).toEqual(["voided", "stripe", "sub"]);
  });

  it("builds API payload with replacement when stamped error", () => {
    const payload = buildVoidSaasInvoicePayload(
      {
        voidReasonCode: "amount_error",
        voidReason: "Ajuste de motrices",
        replacementItems: [
          {
            kind: "subscription",
            code: "FLOTA-S",
            description: "FLOTA-S · oct 2026",
            quantity: 1,
            unitPriceCents: 221000,
          },
        ],
      },
      { hasStampedIngreso: true },
    );
    expect(payload.voidReasonCode).toBe("amount_error");
    expect(payload.replacement?.items).toHaveLength(1);
    expect(payload.replacement?.items[0].unitPriceCents).toBe(221000);
  });

  it("omits replacement for service_not_provided", () => {
    const payload = buildVoidSaasInvoicePayload(
      {
        voidReasonCode: "service_not_provided",
        voidReason: "",
        replacementItems: [
          {
            kind: "subscription",
            description: "x",
            quantity: 1,
            unitPriceCents: 1,
          },
        ],
      },
      { hasStampedIngreso: true },
    );
    expect(payload.replacement).toBeUndefined();
  });

  it("previews replacement as subtotal + 16% display-only", () => {
    expect(previewReplacementTotals(1, 190000)).toEqual({
      subtotalCents: 190000,
      taxCents: 30400,
      totalCents: 220400,
    });
    expect(previewReplacementTotals(2, 100000).subtotalCents).toBe(200000);
  });

  it("follows with reissue only on unstamped amount correction", () => {
    expect(voidFollowsWithReissue(false, "amount_error")).toBe(true);
    expect(voidFollowsWithReissue(false, "service_not_provided")).toBe(false);
    expect(voidFollowsWithReissue(false, "duplicate")).toBe(false);
    expect(voidFollowsWithReissue(true, "amount_error")).toBe(false);
  });

  it("promises corrected cobro only on stamped substitute reasons", () => {
    const copy = {
      reasonCodes: {
        amount_error: "Error en el monto",
        data_error: "Error en los datos",
        service_not_provided: "El servicio no se dio",
        duplicate: "Duplicado",
        other: "Otro",
      },
      reasonSubstituteSuffix: " · se emite el cobro corregido",
      reasonNoBalanceSuffix: " · no deja saldo a pagar",
    };
    expect(voidReasonCodeLabel("amount_error", true, copy)).toContain(
      "se emite el cobro corregido",
    );
    expect(voidReasonCodeLabel("amount_error", false, copy)).toBe(
      "Error en el monto",
    );
    expect(voidReasonCodeLabel("duplicate", true, copy)).toBe("Duplicado");
    expect(voidReasonCodeLabel("service_not_provided", false, copy)).toContain(
      "no deja saldo a pagar",
    );
  });
});
