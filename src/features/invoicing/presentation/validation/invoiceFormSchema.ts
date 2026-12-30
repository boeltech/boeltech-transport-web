import { createInvoiceSchema, invoiceConceptSchema } from "@boeltech/cfdi-domain/validadores/invoice";
import {
  classifyGenericRfc,
  computeInvoiceTaxBreakdown,
  GENERIC_RFC_CFDI_USAGE_INVALID_CODE,
  GENERIC_RFC_TAX_REGIME_INVALID_CODE,
  getFleteGravadaLines,
  PERSONA_MORAL_RETAINED_IVA_RATE,
  roundInvoiceMoney,
  validateGenericReceiverFiscal,
  validateInvoicePaymentTerms,
} from "@boeltech/cfdi-domain";
import type { InvoiceBillingScope, InvoiceConcept } from "@features/invoicing/domain";
import { toStoredPaymentForm } from "@shared/cfdi/paymentTerms";
import { invoicingCopy } from "../copy/invoicingCopy";
import { z } from "zod";

const conceptLineValidation =
  invoicingCopy.concepts.sheet.validation;
const genericReceiverCopy = invoicingCopy.genericReceiver;

/** Campo UX-only: deriva `retained_tax` en el payload API. */
const retainedTaxUx = z.object({
  apply_retained_tax: z.boolean(),
  /** Persona moral: retención 4% obligatoria sobre el flete (OP-L0.3). */
  retention_required: z.boolean().optional().default(false),
});

export const RETAINED_TAX_RATE = PERSONA_MORAL_RETAINED_IVA_RATE;

/** Cotas lockstep con `invoiceConceptSchema` del paquete; copy UX en español. */
const pkgConcept = invoiceConceptSchema.shape;

export const invoiceConceptFormSchema = z.object({
  concept_type: pkgConcept.concept_type,
  service_concept_id: pkgConcept.service_concept_id,
  clave_prod_serv: z
    .string()
    .min(1, conceptLineValidation.claveProdServRequired)
    .min(5, conceptLineValidation.claveProdServMin)
    .max(20),
  clave_unidad: z
    .string()
    .min(1, conceptLineValidation.claveUnidadRequired)
    .max(10),
  unidad: z
    .string()
    .min(1, conceptLineValidation.unidadRequired)
    .max(40),
  description: z
    .string()
    .min(1, conceptLineValidation.descriptionRequired)
    .max(1000)
    .regex(/^[^|]*$/, conceptLineValidation.descriptionPipe),
  quantity: z.number().positive(conceptLineValidation.quantityPositive),
  unit_price: z.number().min(0, conceptLineValidation.unitPriceMin),
  amount: z.number().min(0),
  object_imp: z.enum(["01", "02", "03", "04"]),
  iva_rate: pkgConcept.iva_rate,
  retained_iva_rate: pkgConcept.retained_iva_rate,
  /** Llega de la API y se devuelve igual; la pantalla no lo edita. */
  iva_factor: pkgConcept.iva_factor,
});

/** Validación al aplicar partida en sheet (precio unitario > 0; retención flete opcional). */
export function createInvoiceConceptSheetSchema(options?: {
  retentionRequired?: boolean;
}) {
  return invoiceConceptFormSchema.superRefine((line, ctx) => {
    if (line.unit_price <= 0) {
      ctx.addIssue({
        code: "custom",
        message: conceptLineValidation.unitPriceRequired,
        path: ["unit_price"],
      });
    }

    if (
      options?.retentionRequired &&
      line.concept_type === "flete" &&
      line.object_imp === "02" &&
      line.iva_factor !== "Exento" &&
      line.amount > 0 &&
      (line.retained_iva_rate ?? 0) !== PERSONA_MORAL_RETAINED_IVA_RATE
    ) {
      ctx.addIssue({
        code: "custom",
        message: conceptLineValidation.fleteRetentionRequired,
        path: ["retained_iva_rate"],
      });
    }
  });
}

/** Schema sheet sin retención forzada (servicios / flete sin PM). */
export const invoiceConceptSheetSchema = createInvoiceConceptSheetSchema();

export type InvoiceConceptFormLine = z.infer<typeof invoiceConceptFormSchema>;

export function refinePersonaMoralRetention(
  values: {
    retention_required?: boolean;
    concepts: InvoiceConceptFormLine[];
    discount?: number;
    retained_tax: number;
  },
  ctx: {
    addIssue: (issue: {
      code: "custom";
      message: string;
      path: (string | number)[];
    }) => void;
  },
): void {
  if (!values.retention_required) {
    return;
  }

  const fleteGravadaLines = getFleteGravadaLines(values.concepts);

  if (fleteGravadaLines.length === 0) {
    return;
  }

  // HS-58: el 4 % va sobre el flete ya con su parte del descuento.
  const breakdown = computeInvoiceTaxBreakdown(
    values.concepts,
    values.discount,
    { tasaIva: 0, retainedTaxRate: 0 },
  );
  if (!breakdown.ok) {
    ctx.addIssue({
      code: "custom",
      message: breakdown.error.message,
      path: ["discount"],
    });
    return;
  }
  const { lines } = breakdown.value;
  const minFleteRetention = roundInvoiceMoney(
    values.concepts.reduce(
      (sum, line, index) =>
        fleteGravadaLines.includes(line)
          ? sum + lines[index]!.base * PERSONA_MORAL_RETAINED_IVA_RATE
          : sum,
      0,
    ),
  );

  if ((values.retained_tax ?? 0) + 0.01 < minFleteRetention) {
    ctx.addIssue({
      code: "custom",
      message:
        "La retención IVA del 4% es obligatoria sobre el flete para receptores persona moral",
      path: ["retained_tax"],
    });
  }

  values.concepts.forEach((line, index) => {
    if (!fleteGravadaLines.includes(line)) return;
    const rate = line.retained_iva_rate ?? 0;
    if (rate !== PERSONA_MORAL_RETAINED_IVA_RATE) {
      ctx.addIssue({
        code: "custom",
        message: "El flete gravado debe incluir retención IVA del 4%",
        path: ["concepts", index, "retained_iva_rate"],
      });
    }
  });
}

/**
 * Receptor con RFC genérico: régimen 616 y uso S01 (regla del paquete,
 * `validateGenericReceiverFiscal`); aquí solo se traduce a issues RHF.
 */
export function refineGenericReceiverFiscal(
  values: {
    receiver_rfc?: string | null;
    receiver_tax_regime?: string | null;
    cfdi_usage?: string | null;
  },
  ctx: {
    addIssue: (issue: {
      code: "custom";
      message: string;
      path: (string | number)[];
    }) => void;
  },
): void {
  const kind = classifyGenericRfc(values.receiver_rfc);
  if (!kind) return;
  const result = validateGenericReceiverFiscal({
    receiverRfc: values.receiver_rfc,
    receiverTaxRegime: values.receiver_tax_regime,
    cfdiUsage: values.cfdi_usage,
  });
  if (result.ok) return;
  for (const issue of result.error) {
    if (issue.code === GENERIC_RFC_TAX_REGIME_INVALID_CODE) {
      ctx.addIssue({
        code: "custom",
        message: genericReceiverCopy.taxRegimeInvalid(kind),
        path: ["receiver_tax_regime"],
      });
    } else if (issue.code === GENERIC_RFC_CFDI_USAGE_INVALID_CODE) {
      ctx.addIssue({
        code: "custom",
        message: genericReceiverCopy.cfdiUsageInvalid(kind),
        path: ["cfdi_usage"],
      });
    }
  }
}

/** Vacía con PUE: un borrador se guarda así; al timbrar la exige `findInvoiceStampIssue`. */
const paymentFormField = z.string().max(5);

const invoiceFormBase = createInvoiceSchema
  .omit({ trip_ids: true, concepts: true })
  .extend(retainedTaxUx.shape)
  .extend({
    payment_form: paymentFormField,
    trip_ids: z.array(z.string().uuid()).optional(),
    concepts: z.array(invoiceConceptFormSchema).min(1),
  });

/** Schema compartido create/edit en RHF (`trip_ids` opcional; obligatorio al crear vía URL). */
export const invoiceFormSchema = invoiceFormBase.superRefine((values, ctx) => {
  refinePersonaMoralRetention(values, ctx);
  refineGenericReceiverFiscal(values, ctx);
});

const receiverSheetValidation = invoicingCopy.comprobante.sheet.validation;

/**
 * Campos que se editan en el sheet «Corregir datos fiscales».
 * Cotas lockstep con `createInvoiceSchema` del paquete; mensajes UX en español
 * donde el paquete deja defaults Zod en inglés (catálogos / enum).
 */
export const invoiceReceiverFormSchema = z.object({
  receiver_rfc: invoiceFormBase.shape.receiver_rfc,
  receiver_name: invoiceFormBase.shape.receiver_name,
  receiver_postal_code: invoiceFormBase.shape.receiver_postal_code,
  receiver_tax_regime: z
    .string()
    .min(1, receiverSheetValidation.taxRegimeRequired)
    .max(10),
  cfdi_usage: z
    .string()
    .min(1, receiverSheetValidation.cfdiUsageRequired)
    .max(10),
  payment_form: paymentFormField,
  payment_method: z.enum(["PUE", "PPD"], {
    message: receiverSheetValidation.paymentMethodRequired,
  }),
}).superRefine((values, ctx) => {
  refineGenericReceiverFiscal(values, ctx);
  if (!values.payment_form && values.payment_method !== "PUE") {
    ctx.addIssue({
      code: "custom",
      message: receiverSheetValidation.paymentFormRequired,
      path: ["payment_form"],
    });
  }
});

export type InvoiceReceiverFormValues = z.infer<typeof invoiceReceiverFormSchema>;

/** Orden de lectura del sheet fiscal; se usa para decidir si un error vive ahí. */
export const INVOICE_RECEIVER_FIELD_NAMES = [
  "receiver_name",
  "receiver_rfc",
  "receiver_tax_regime",
  "receiver_postal_code",
  "cfdi_usage",
  "payment_form",
  "payment_method",
] as const satisfies ReadonlyArray<keyof InvoiceReceiverFormValues>;

/** Alta — validación estricta con viaje (tests y parse de envío). */
export const invoiceCreateFormSchema = createInvoiceSchema
  .omit({ concepts: true })
  .extend(retainedTaxUx.shape)
  .extend({
    payment_form: paymentFormField,
    concepts: z.array(invoiceConceptFormSchema).min(1),
  })
  .superRefine((values, ctx) => {
    refinePersonaMoralRetention(values, ctx);
    refineGenericReceiverFiscal(values, ctx);
  });

/** Edición de borrador (sin `trip_ids`). */
export const invoiceDraftFormSchema = createInvoiceSchema
  .omit({ trip_ids: true, concepts: true })
  .extend(retainedTaxUx.shape)
  .extend({
    payment_form: paymentFormField,
    concepts: z.array(invoiceConceptFormSchema).min(1),
  })
  .superRefine((values, ctx) => {
    refinePersonaMoralRetention(values, ctx);
    refineGenericReceiverFiscal(values, ctx);
  });

/** Lo que el borrador admite pero el timbrado no; las reglas y los textos son del paquete. */
export function findInvoiceStampIssue(
  values: Pick<
    InvoiceFormValues,
    "payment_method" | "payment_form" | "concepts" | "discount"
  >,
): { path: "payment_form" | "discount"; message: string } | null {
  const terms = validateInvoicePaymentTerms(
    values.payment_method,
    values.payment_form,
  );
  if (!terms.ok) return { path: "payment_form", message: terms.error.message };

  const amounts = computeInvoiceTaxBreakdown(values.concepts, values.discount, {
    tasaIva: 0,
    retainedTaxRate: 0,
  });
  return amounts.ok ? null : { path: "discount", message: amounts.error.message };
}

export type InvoiceFormValues = z.infer<typeof invoiceFormSchema>;
export type InvoiceCreateFormValues = z.infer<typeof invoiceCreateFormSchema>;
export type InvoiceDraftFormValues = z.infer<typeof invoiceDraftFormSchema>;

export function inferRetentionRequired(options: {
  clientType?: string | null;
  retainedTax?: number;
  receiverRfc?: string;
  concepts?: Array<{ retained_iva_rate?: number; retainedIvaRate?: number }>;
}): boolean {
  if (options.clientType === "company") {
    return true;
  }

  const hasRetainedOnInvoice =
    (options.retainedTax ?? 0) > 0 ||
    options.concepts?.some(
      (line) => (line.retained_iva_rate ?? line.retainedIvaRate ?? 0) > 0,
    ) === true;

  if (options.clientType === "individual") {
    return hasRetainedOnInvoice;
  }

  if (hasRetainedOnInvoice) {
    return true;
  }

  // Sin tipo de cliente (factura manual): heurística RFC 12 = persona moral.
  if (options.receiverRfc?.trim().length === 12) {
    return true;
  }
  return false;
}

export function applyConceptTaxFlags(
  ivaAplica: boolean,
  retencionAplica: boolean,
  taxRate: number,
): Pick<InvoiceConceptFormLine, "iva_rate" | "retained_iva_rate" | "object_imp"> {
  return {
    object_imp: "02",
    iva_rate: ivaAplica ? taxRate : 0,
    retained_iva_rate: retencionAplica ? RETAINED_TAX_RATE : 0,
  };
}

/**
 * Cuando retención PM es obligatoria, fuerza IVA + 4% en flete gravado.
 * No altera servicios (retención opcional). Devuelve `changed` para evitar loops RHF.
 */
export function syncFleteRetentionForPersonaMoral(
  concepts: InvoiceConceptFormLine[],
  retentionRequired: boolean,
  taxRate: number,
): { concepts: InvoiceConceptFormLine[]; changed: boolean } {
  if (!retentionRequired) {
    return { concepts, changed: false };
  }

  let changed = false;
  const next = concepts.map((line) => {
    if (
      line.concept_type !== "flete" ||
      line.object_imp !== "02" ||
      line.iva_factor === "Exento" ||
      (line.amount ?? 0) <= 0
    ) {
      return line;
    }
    const flags = applyConceptTaxFlags(true, true, taxRate);
    if (
      (line.iva_rate ?? 0) === flags.iva_rate &&
      (line.retained_iva_rate ?? 0) === flags.retained_iva_rate &&
      line.object_imp === flags.object_imp
    ) {
      return line;
    }
    changed = true;
    return { ...line, ...flags };
  });

  return { concepts: changed ? next : concepts, changed };
}

export function readConceptTaxFlags(line: {
  iva_rate?: number;
  retained_iva_rate?: number;
}): { ivaAplica: boolean; retencionAplica: boolean } {
  return {
    ivaAplica: (line.iva_rate ?? 0) > 0,
    retencionAplica: (line.retained_iva_rate ?? 0) > 0,
  };
}

export function defaultFleteConceptFormLine(
  subtotal = 0,
  options?: {
    taxRate?: number;
    ivaAplica?: boolean;
    retencionAplica?: boolean;
  },
): InvoiceConceptFormLine {
  const taxRate = options?.taxRate ?? 0.16;
  return {
    concept_type: "flete",
    clave_prod_serv: "78101800",
    clave_unidad: "E48",
    unidad: "Servicio",
    description: "Servicio de transporte de carga",
    quantity: 1,
    unit_price: subtotal,
    amount: subtotal,
    ...applyConceptTaxFlags(
      options?.ivaAplica ?? true,
      options?.retencionAplica ?? false,
      taxRate,
    ),
  };
}

export function defaultInvoiceFormValues(): InvoiceFormValues {
  return {
    receiver_rfc: "",
    receiver_name: "",
    cfdi_usage: "S01",
    receiver_tax_regime: "",
    receiver_postal_code: "",
    payment_form: "",
    payment_method: "PUE",
    currency: "MXN",
    subtotal: 0,
    discount: 0,
    total_tax: 0,
    retained_tax: 0,
    total: 0,
    notes: "",
    customer_notes: "",
    apply_retained_tax: false,
    retention_required: false,
    billing_scope: "primary_transport",
    trip_ids: [],
    /** Pin ≥0.59.0 / F0 D.10 — F2 usará stamp:true en Timbrar; default = borrador. */
    stamp: false,
    /** F0 D.6 / X18 — F2 cablea el checkbox en alta. */
    propagate_receiver_to_client: false,
    concepts: [defaultFleteConceptFormLine(0)],
  };
}

export function mapInvoiceConceptToFormInput(
  concept: InvoiceConcept,
): InvoiceConceptFormLine {
  return {
    concept_type: concept.conceptType,
    service_concept_id: concept.serviceConceptId,
    clave_prod_serv: concept.claveProdServ,
    clave_unidad: concept.claveUnidad,
    unidad: concept.unidad,
    description: concept.description,
    quantity: concept.quantity,
    unit_price: concept.unitPrice,
    amount: concept.amount,
    object_imp: concept.objectImp,
    iva_rate: concept.ivaRate,
    retained_iva_rate: concept.retainedIvaRate,
    ...(concept.ivaFactor ? { iva_factor: concept.ivaFactor } : {}),
  };
}

export function mapFormConceptToPayload(
  concept: InvoiceConceptFormLine,
): InvoiceConcept {
  return {
    conceptType: concept.concept_type,
    serviceConceptId: concept.service_concept_id,
    claveProdServ: concept.clave_prod_serv,
    claveUnidad: concept.clave_unidad,
    unidad: concept.unidad,
    description: concept.description,
    quantity: concept.quantity,
    unitPrice: concept.unit_price,
    amount: concept.amount,
    objectImp: concept.object_imp,
    ivaRate: concept.iva_rate,
    retainedIvaRate: concept.retained_iva_rate,
    ...(concept.iva_factor ? { ivaFactor: concept.iva_factor } : {}),
  };
}

export function parseCreateInvoicePayload(
  values: InvoiceFormValues,
  tripId: string,
  billingScope: InvoiceBillingScope = "primary_transport",
  options?: { splitLegId?: string | null; attachCartaPorte?: boolean },
) {
  const parsed = safeParseCreateInvoicePayload(
    values,
    tripId,
    billingScope,
    options,
  );
  if (!parsed.success) {
    throw parsed.error;
  }
  return parsed.data;
}

export function safeParseCreateInvoicePayload(
  values: InvoiceFormValues,
  tripId: string,
  billingScope: InvoiceBillingScope = "primary_transport",
  options?: { splitLegId?: string | null; attachCartaPorte?: boolean },
) {
  const { apply_retained_tax: _apply, retention_required: _retention, ...rest } =
    values;
  void _apply;
  void _retention;
  return createInvoiceSchema.safeParse({
    ...rest,
    payment_form: toStoredPaymentForm(values.payment_form),
    trip_ids: tripId ? [tripId] : values.trip_ids ?? [],
    billing_scope: billingScope,
    ...(options?.splitLegId
      ? { split_leg_id: options.splitLegId }
      : {}),
    ...(typeof options?.attachCartaPorte === "boolean"
      ? { attach_carta_porte: options.attachCartaPorte }
      : {}),
  });
}

export function parseDraftInvoicePayload(values: InvoiceFormValues) {
  const parsed = invoiceDraftFormSchema.parse(values);
  const { apply_retained_tax: _apply, retention_required: _retention, ...rest } = parsed;
  void _apply;
  void _retention;
  return { ...rest, payment_form: toStoredPaymentForm(rest.payment_form) };
}
