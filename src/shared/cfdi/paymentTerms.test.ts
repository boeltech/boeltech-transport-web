import { describe, expect, it } from "vitest";
import {
  excludedPaymentForms,
  isRealPaymentForm,
  paymentFormOnMethodChange,
  toPaymentFormField,
  toStoredPaymentForm,
} from "./paymentTerms";

describe("forma de pago según el método (HS-52)", () => {
  it.each([
    ["PUE", "99", ""],
    ["PUE", null, ""],
    ["PUE", "03", "03"],
    ["PPD", "99", "99"],
    ["PPD", null, "99"],
    ["PPD", "03", "03"],
  ])("%s guardada con %s se muestra como «%s»", (method, stored, field) => {
    expect(toPaymentFormField(method, stored)).toBe(field);
  });

  it("un campo vacío se guarda como 99", () => {
    expect(toStoredPaymentForm("")).toBe("99");
    expect(toStoredPaymentForm("03")).toBe("03");
  });

  it("al cambiar de método no queda una forma que no le toca", () => {
    expect(paymentFormOnMethodChange("PPD", "03")).toBe("99");
    expect(paymentFormOnMethodChange("PUE", "99")).toBe("");
    expect(paymentFormOnMethodChange("PUE", "03")).toBe("03");
  });

  it.each([["", false], ["99", false], ["03", true]] as const)(
    "un cobro recibido con «%s» tiene forma real: %s",
    (form, real) => expect(isRealPaymentForm(form)).toBe(real),
  );

  it("99 no se ofrece con PUE", () => {
    expect(excludedPaymentForms("PUE")).toEqual(["99"]);
    expect(excludedPaymentForms("PPD")).toBeUndefined();
  });
});
