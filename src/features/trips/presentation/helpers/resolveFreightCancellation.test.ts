import { describe, expect, it } from "vitest";

import { tripInvoicingFixture } from "../../test/tripInvoicingFixture";
import { resolveFreightCancellation } from "./resolveFreightCancellation";

const invoicing = (overrides: Parameters<typeof tripInvoicingFixture>[0] = {}) =>
  tripInvoicingFixture({
    hasActiveInvoice: true,
    invoiceId: "inv-1",
    invoiceFolio: "F-12",
    invoiceStatus: "stamped",
    ...overrides,
  });

describe("resolveFreightCancellation", () => {
  it("sin factura de flete vigente no hay aviso", () => {
    expect(resolveFreightCancellation(tripInvoicingFixture(), true)).toBeNull();
  });

  it.each([
    [
      "requesting",
      "Cancelación en curso",
      "Estamos enviando la solicitud de cancelación de la factura F-12. No la pidas otra vez.",
      "warning",
    ],
    [
      "in_process",
      "Cancelación pedida",
      "Ya se pidió cancelar la factura F-12 y falta que el cliente responda en el SAT. No la pidas otra vez.",
      "warning",
    ],
    [
      "unconfirmed",
      "Cancelación pedida",
      "Ya se pidió cancelar la factura F-12, pero el SAT todavía no la muestra. Abre la factura para consultar el estado.",
      "warning",
    ],
    [
      "rejected",
      "El cliente rechazó la cancelación",
      "La factura F-12 sigue vigente. Abre la factura para ver qué sigue.",
      "critical",
    ],
  ] as const)("%s", (state, title, text, tone) => {
    const input = invoicing({ primaryTransportCancellation: state });
    expect(resolveFreightCancellation(input, true)).toMatchObject({ title, text, tone });
    expect(resolveFreightCancellation(input, false)!.text).not.toMatch(/No la pidas|Abre/);
  });

  it("API anterior: solo distingue «en cancelación»", () => {
    expect(
      resolveFreightCancellation(invoicing({ invoiceStatus: "cancellation_pending" }), true),
    ).toMatchObject({ state: "in_process" });
    expect(resolveFreightCancellation(invoicing(), true)).toMatchObject({
      state: "not_requested",
      title: "Cancela la factura de flete",
      tone: "critical",
    });
  });

  it("sin permiso ni solicitud: dice a quién pedirlo", () => {
    expect(resolveFreightCancellation(invoicing(), false)!.text).toBe(
      "Pídelo a un Administrador o Gerente.",
    );
  });

  it("no toma el folio de otra factura", () => {
    const text = resolveFreightCancellation(
      invoicing({
        invoiceId: "inv-falso",
        primaryTransportInvoiceId: "inv-1",
        primaryTransportCancellation: "in_process",
      }),
      true,
    )!.text;
    expect(text).toContain("cancelar la factura de flete y");
  });
});
