/** HS-52 y HS-58: el borrador admite una PUE sin forma; el 4 % y el IVA van con descuento. */
import { describe, expect, it } from "vitest";
import { recomputeInvoiceAmountsFromConcepts } from "@boeltech/cfdi-domain";
import type { Invoice, InvoiceConcept } from "@features/invoicing/domain";
import {
  defaultInvoiceFormValues,
  findInvoiceStampIssue,
  invoiceFormSchema,
  mapFormConceptToPayload,
  mapInvoiceConceptToFormInput,
  parseDraftInvoicePayload,
  safeParseCreateInvoicePayload,
  syncFleteRetentionForPersonaMoral,
  type InvoiceConceptFormLine,
  type InvoiceFormValues,
} from "./invoiceFormSchema";
import {
  buildSubstitutionConceptsDiff,
  defaultSubstituteInvoiceSheetValues,
} from "./substitutionCorrectionsSchema";

type Tax = Partial<InvoiceConceptFormLine>;
const flete = (amount: number, tax: Tax = {}): InvoiceConceptFormLine => ({
  concept_type: "flete",
  clave_prod_serv: "78101800",
  clave_unidad: "E48",
  unidad: "Servicio",
  description: "Flete",
  quantity: 1,
  unit_price: amount,
  amount,
  object_imp: "02",
  iva_rate: 0.16,
  retained_iva_rate: 0.04,
  ...tax,
});
const service = (amount: number, tax: Tax = {}) =>
  flete(amount, {
    concept_type: "service",
    description: "Maniobras",
    retained_iva_rate: 0,
    ...tax,
  });

function values(
  concepts: InvoiceConceptFormLine[],
  discount = 0,
  extra: Partial<InvoiceFormValues> = {},
): InvoiceFormValues {
  const amounts = recomputeInvoiceAmountsFromConcepts(concepts, discount, {
    tasaIva: 0,
    retainedTaxRate: 0,
  });
  return {
    ...defaultInvoiceFormValues(),
    receiver_rfc: "CSA010101AB1",
    receiver_name: "Cliente SA de CV",
    receiver_tax_regime: "601",
    receiver_postal_code: "64000",
    concepts,
    discount,
    subtotal: amounts.subtotal,
    total_tax: amounts.total_tax,
    retained_tax: amounts.retained_tax ?? 0,
    total: amounts.total,
    retention_required: true,
    apply_retained_tax: true,
    ...extra,
  };
}

const TRIP = "b2c3d4e5-f6a7-4901-8cde-f12345678901";

describe("HS-52 · borrador de contado sin forma de pago", () => {
  it("empieza vacía, se guarda como 99 y no se puede timbrar", () => {
    const draft = values([flete(1000)]);
    expect(draft.payment_form).toBe("");
    expect(invoiceFormSchema.safeParse(draft).success).toBe(true);
    expect(parseDraftInvoicePayload(draft).payment_form).toBe("99");
    const created = safeParseCreateInvoicePayload(draft, TRIP);
    expect(created.success && created.data.payment_form).toBe("99");
    expect(findInvoiceStampIssue(draft)).toEqual({
      path: "payment_form",
      message:
        "Elige con qué forma se paga la factura. «99 · Por definir» solo se usa a crédito (PPD).",
    });
  });

  it("a crédito solo se timbra con 99", () => {
    const ppd = { payment_method: "PPD" as const };
    expect(
      findInvoiceStampIssue(values([flete(1000)], 0, { ...ppd, payment_form: "99" })),
    ).toBeNull();
    expect(
      findInvoiceStampIssue(values([flete(1000)], 0, { ...ppd, payment_form: "03" }))
        ?.message,
    ).toBe(
      "Una factura a crédito (PPD) lleva la forma de pago «99 · Por definir».",
    );
  });
});

describe("HS-58 · descuento", () => {
  it.each([
    ["D1", [flete(12000)], 1000, 1760, 440, 12320],
    ["D2", [flete(10000.01), service(333.33), service(1234.56)], 100, 1834.86, 396.54, 12906.22],
    ["MD", [flete(10000), service(1500, { iva_rate: 0 })], 500, 1530.44, 382.61, 12147.83],
  ] as const)("%s pasa la retención obligatoria y se timbra", (_id, lines, discount, iva, ret, total) => {
    const form = values([...lines], discount, { payment_form: "03" });
    expect([form.total_tax, form.retained_tax, form.total]).toEqual([iva, ret, total]);
    expect(invoiceFormSchema.safeParse(form).success).toBe(true);
    expect(findInvoiceStampIssue(form)).toBeNull();
  });

  it("DX: no se timbra si el descuento cubre una partida con impuesto", () => {
    expect(
      findInvoiceStampIssue(values([flete(1000)], 1000, { payment_form: "03" })),
    ).toEqual({
      path: "discount",
      message: expect.stringContaining("no puede cubrir todo el importe de la partida 1"),
    });
  });

  it("la sustituta abre con el total que calculará la API", () => {
    const invoice = {
      paymentMethod: "PUE",
      paymentForm: "03",
      receiverRfc: "CSA010101AB1",
      subtotal: 12000,
      discount: 1000,
      totalTax: 1920,
      retainedTax: 480,
      total: 12440,
      concepts: [mapFormConceptToPayload(flete(12000))],
    } as unknown as Invoice;
    const sheet = defaultSubstituteInvoiceSheetValues(invoice);
    expect([sheet.total_tax, sheet.retained_tax, sheet.total]).toEqual([
      1760, 440, 12320,
    ]);
  });
});

describe("HS-56 · partida exenta", () => {
  const exempt = mapFormConceptToPayload(
    flete(1500, { iva_rate: 0, retained_iva_rate: 0, iva_factor: "Exento" }),
  );

  it("conserva el factor y no se le exige el 4 %", () => {
    const line = mapInvoiceConceptToFormInput(exempt);
    expect(mapFormConceptToPayload(line).ivaFactor).toBe("Exento");
    expect(syncFleteRetentionForPersonaMoral([line], true, 0.16).changed).toBe(false);
    expect(invoiceFormSchema.safeParse(values([line])).success).toBe(true);
  });

  it("sin factor, como en la API anterior, no lo manda", () => {
    expect(mapFormConceptToPayload(flete(1000))).not.toHaveProperty("ivaFactor");
  });
});

it("quitar el IVA de una partida viaja como corrección de la sustituta", () => {
  const original: InvoiceConcept = mapFormConceptToPayload(service(1000));
  const invoice = { concepts: [original] } as unknown as Invoice;
  expect(buildSubstitutionConceptsDiff(invoice, [service(1000)])).toBeUndefined();
  expect(
    buildSubstitutionConceptsDiff(invoice, [service(1000, { iva_rate: 0 })]),
  ).toMatchObject([{ ivaRate: 0 }]);
});
