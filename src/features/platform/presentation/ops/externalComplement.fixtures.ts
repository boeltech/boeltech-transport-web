/**
 * Respuestas simuladas del complemento hecho por fuera, según «Contrato» de `handoff-be-s1b.md`. Único
 * archivo de ejemplos: se compara con las respuestas reales de la API.
 */
export const CENTS = 259028;
export const RFC_A = "TBA0903128K1";
export const RFC_B = "TBN1106154H2";
export const SPEI_KEY = "2026120940014BMOV000041234567";

type Cfdi = "outside" | "credit" | "cash" | "none";
export const row = (id: string, folio: string, cfdi: Cfdi, periodKey = "2026-10") => ({
  id,
  tenant_id: "t-1",
  period_key: periodKey,
  status: "open",
  total_cents: CENTS,
  amount_due_cents: CENTS,
  due_date: "2026-12-15T18:00:00.000Z",
  days_overdue: 0,
  folio,
  account: { id: "acc-1", name: "Transportes del Bajío" },
  product_code: "tlamx",
  cfdi: {
    status_view: { outside: "invoiced_externally", credit: "credit_open", cash: "invoiced_cash", none: "no_invoice" }[cfdi],
    uuid: { outside: null, credit: "B27E90C4-15AF-4D63-8E7B-60F9A3D1C852", cash: "uuid-cash", none: null }[cfdi],
    external_uuid: cfdi === "outside" ? "8F3A61D2-4B7C-4E19-9A05-C21D7E6B9F40" : null,
    payment_method_sat: { outside: null, credit: "PPD", cash: "PUE", none: null }[cfdi],
  },
});
export const OUTSIDE = row("a", "TLXC-2610-0011", "outside");
export const OURS = row("b", "TLXC-2611-0012", "credit", "2026-11");
export const NOT_STAMPED = row("c", "TLXC-2612-0004", "none", "2026-12");

const invoice = (id: string) => ({
  invoice_id: id,
  tenant_id: "t-1",
  folio: id === "a" ? "TLXC-2610-0011" : "TLXC-2611-0012",
  source: id === "a" ? "external" : "system",
  uuid: id === "a" ? "8F3A61D2-4B7C-4E19-9A05-C21D7E6B9F40" : "B27E90C4-15AF-4D63-8E7B-60F9A3D1C852",
  partiality: 1,
  previous_balance_cents: CENTS,
  paid_cents: CENTS,
  remaining_balance_cents: 0,
  tax: id === "a" ? null : { base_cents: 223300, rate: 0.16, amount_cents: 35728 },
});

export const byHand = (ids: string[], over: Record<string, unknown> = {}) => ({
  receiver_rfc: RFC_A,
  invoice_ids: ids,
  amount_cents: CENTS * ids.length,
  deposit_cents: CENTS * ids.length,
  responsible_name: "Laura Ortiz",
  deadline: "2027-01-05",
  status: "pending",
  days_left: 27,
  issuer: { name: "SERVICIOS EJEMPLO DEL CENTRO", rfc: "SEC180423PQ7" },
  receiver: {
    name: "TRANSPORTES DEL BAJIO",
    rfc: RFC_A,
    postal_code: "37545",
    tax_regime: "601",
    cfdi_use: "CP01",
  },
  payment: {
    paid_at: "2026-12-09T18:00:00.000Z",
    has_time: false,
    sat_payment_form: "03",
    currency: "MXN",
    reference: null,
  },
  invoices: ids.map(invoice),
  ...over,
});
export const LATE = { status: "overdue", days_left: -2 };

export const FOLIO_UUID = "5D0C8E17-A3F6-42B9-B814-7E2F9061D3AC";
export const FOLIO = {
  id: "f-1",
  uuid: FOLIO_UUID,
  issued_on: "2026-12-14",
  issued_by_name: "Laura Ortiz",
  files_location: "Complementos 2026 / Diciembre / Bajío",
  captured_by_name: "Daniel Vega",
  captured_at: "2026-12-14T23:05:00.000Z",
  voided: null,
};

export const voidedFolio = (id: string, uuid: string, cause: string, voided_at = "2026-12-14T23:40:00.000Z") => ({
  ...FOLIO,
  id,
  uuid,
  voided: { cause, reason: "x", voided_by_name: "Daniel Vega", voided_at },
});

/** GET /platform/external-complements/:id */
export const complementOf = (over: Record<string, unknown> = {}, ids = ["a", "b"]) => ({
  data: {
    ...byHand(ids),
    id: "ec-1",
    version: 1,
    account: { id: "acc-1", name: "Transportes del Bajío" },
    invoice_count: ids.length,
    responsible_assumed: false,
    product_codes: ["tlamx"],
    created_at: "2026-12-09T23:12:00.000Z",
    payment: {
      paid_at: "2026-12-09T22:20:00.000Z",
      has_time: true,
      sat_payment_form: "03",
      currency: "MXN",
      reference: SPEI_KEY,
    },
    current_folio: null,
    replaces_uuid: null,
    issued_on_min: "2026-12-09",
    folios: [],
    ...over,
  },
});
export const CAPTURED = {
  version: 2,
  status: "captured",
  days_left: null,
  current_folio: FOLIO,
  folios: [FOLIO],
};

/** El del sistema para ese pago, que se conserva junto con el hecho a mano. */
export const COEXISTS = {
  cfdi_id: "k-1",
  uuid: "E5E5E5E5-5555-4555-8555-000000000005",
  status: "stamped",
  amount_cents: CENTS,
  covered_folios: ["TLXC-2611-0012"],
  covered_invoices: [
    { charge_folio: "TLXC-2611-0012", uuid: "B27E90C4-15AF-4D63-8E7B-60F9A3D1C852", paid_cents: CENTS },
  ],
  credit_paid_cents: CENTS * 2,
};
/** Solo con la factura hecha por fuera. */
export const coexistingOf = (over: Record<string, unknown> = {}, ours: Record<string, unknown> = {}) =>
  complementOf({ coexists_with: { ...COEXISTS, ...ours }, ...over }, ["a"]);

/** POST /platform/external-complements/:id/check-sat */
export const checkedOf = (result: string, over: Record<string, unknown> = {}) => ({
  data: {
    ...coexistingOf(over, result === "cancelled" ? { status: "cancelled" } : {}).data,
    sat_check: { result, cfdi_id: COEXISTS.cfdi_id, uuid: COEXISTS.uuid },
  },
});
/** El guardado ya no está timbrado: no se le pregunta al SAT. */
export const notCheckedOf = (status: string) => ({
  data: {
    ...coexistingOf({}, { status }).data,
    sat_check: { result: "not_needed", cfdi_id: null, uuid: null },
  },
});

export const previewOf = (over: Record<string, unknown> = {}) => ({
  data: {
    complements: [],
    external_complements: [],
    pue: [],
    needs_external_confirmation: [],
    warnings: [],
    blocked: null,
    ...over,
  },
  message: "Revisión del pago",
});

export const registeredOf = (ids: string[], complements: unknown[] = []) => ({
  data: {
    payment_group_id: "g",
    invoices: ids.map((id) => ({ id })),
    reactivated_tenant_ids: [],
    replayed: false,
    external_complements: complements,
  },
  message: "Pago registrado",
});
/** El que quedó por hacer a mano al registrar. */
export const leftByHand = (over: Record<string, unknown> = {}) => ({
  id: "ec-1",
  version: 1,
  status: "pending",
  receiver_rfc: RFC_A,
  invoice_ids: ["a", "b"],
  invoice_count: 2,
  amount_cents: CENTS * 2,
  responsible_name: "Laura Ortiz",
  responsible_assumed: false,
  deadline: "2027-01-05",
  days_left: 27,
  joined: false,
  ...over,
});

export const pauseOf = (paused: string[], inFlight: string[] = [], failed: string[] = []) => ({
  paused_invoice_ids: paused,
  in_flight_invoice_ids: inFlight,
  failed_invoice_ids: failed,
});

export const SPLIT_CODE = "SAAS_PAYMENT_EXTERNAL_CREDIT_SPLIT";
const SPLIT_START =
  "No se registró el pago. Esta clave ya está en el pago de TLXC-2610-0011, registrado el 9 dic 2026.";
export const SPLIT_MESSAGE = {
  can_join: SPLIT_START,
  folio_captured: `${SPLIT_START} Su complemento ya tiene folio y no incluye este cobro. Si es el mismo depósito, quita ese folio con la opción «El complemento se canceló o está mal» y vuelve a registrar.`,
  data_differs: `${SPLIT_START} La fecha, la forma de pago o quien emite no coinciden con ese pago. Revisa lo que capturaste.`,
  own_complement_exists: `${SPLIT_START} El sistema ya emitió o envió su complemento y no incluye este cobro. Si es el mismo depósito, no lo registres: avisa hoy a soporte técnico para cambiar ese complemento.`,
} as const;

export const joinOf = (over: Record<string, unknown> = {}) => ({
  id: "ec-1",
  version: 3,
  responsible_name: "Laura Ortiz",
  responsible_assumed: false,
  invoice_count: 2,
  amount_cents: CENTS * 2,
  deadline: "2027-01-05",
  replaced_folio: null,
  ...over,
});
