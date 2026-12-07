import { describe, expect, it } from "vitest";
import {
  clientPrefillFromInvoice,
  parseFromInvoiceParam,
  type ClientInvoicePrefillSource,
} from "./clientPrefillFromInvoice";

function invoice(
  overrides: Partial<ClientInvoicePrefillSource> = {},
): ClientInvoicePrefillSource {
  return {
    serie: "A",
    folio: 120,
    receiverRfc: "L&O950913MSA",
    receiverName: "LUCES & OBRAS SA DE CV",
    receiverTaxRegime: "601",
    receiverPostalCode: "44100",
    ...overrides,
  };
}

describe("clientPrefillFromInvoice (P10)", () => {
  it("RFC de 12 caracteres → persona moral con razón social, régimen, perfil y CP", () => {
    expect(clientPrefillFromInvoice(invoice())).toEqual({
      client: {
        type: "company",
        taxId: "L&O950913MSA",
        legalName: "LUCES & OBRAS SA DE CV",
        taxRegime: "601",
        cfdiReceptorProfile: "receptor_cfdi",
      },
      address: { postalCode: "44100" },
      folioLabel: "A-120",
    });
  });

  it("RFC de 13 caracteres → persona física; normaliza mayúsculas y espacios", () => {
    const prefill = clientPrefillFromInvoice(
      invoice({
        receiverRfc: " gode561231gr8 ",
        receiverName: " JUAN PEREZ ",
        receiverTaxRegime: "612",
      }),
    );
    expect(prefill?.client).toMatchObject({
      type: "individual",
      taxId: "GODE561231GR8",
      legalName: "JUAN PEREZ",
      taxRegime: "612",
    });
  });

  it("régimen no válido para el tipo de persona → vacío (criterio 15)", () => {
    // 605 (sueldos y salarios) solo aplica a persona física.
    expect(
      clientPrefillFromInvoice(invoice({ receiverTaxRegime: "605" }))?.client
        .taxRegime,
    ).toBe("");
    // 601 (general de ley PM) no aplica a persona física.
    expect(
      clientPrefillFromInvoice(
        invoice({ receiverRfc: "GODE561231GR8", receiverTaxRegime: "601" }),
      )?.client.taxRegime,
    ).toBe("");
    expect(
      clientPrefillFromInvoice(invoice({ receiverTaxRegime: "" }))?.client
        .taxRegime,
    ).toBe("");
  });

  it("RFC con formato no reconocido: sin tipo (default del alta) y sin régimen", () => {
    const prefill = clientPrefillFromInvoice(
      invoice({ receiverRfc: "ABC123" }),
    );
    expect(prefill?.client.type).toBeUndefined();
    expect(prefill?.client.taxRegime).toBe("");
    expect(prefill?.client.taxId).toBe("ABC123");
  });

  it.each(["XAXX010101000", "xexx010101000"])(
    "RFC genérico %s → sin precarga",
    (rfc) => {
      expect(clientPrefillFromInvoice(invoice({ receiverRfc: rfc }))).toBeNull();
    },
  );

  it("sin RFC → sin precarga", () => {
    expect(clientPrefillFromInvoice(invoice({ receiverRfc: "  " }))).toBeNull();
  });

  it("sin CP ni serie: dirección vacía y folio solo", () => {
    const prefill = clientPrefillFromInvoice(
      invoice({ receiverPostalCode: "", serie: "" }),
    );
    expect(prefill?.address).toEqual({});
    expect(prefill?.folioLabel).toBe("120");
  });
});

describe("parseFromInvoiceParam", () => {
  it("acepta solo UUID", () => {
    expect(
      parseFromInvoiceParam("0f8fad5b-d9cb-469f-a165-70867728950e"),
    ).toBe("0f8fad5b-d9cb-469f-a165-70867728950e");
    expect(parseFromInvoiceParam("L&O950913MSA")).toBeNull();
    expect(parseFromInvoiceParam("")).toBeNull();
    expect(parseFromInvoiceParam(null)).toBeNull();
  });
});
