/**
 * Lectura de lo que agrega S1b a las respuestas de la consola. Con la API anterior nada de esto
 * llega: las listas quedan vacías y lo demás en null, y la pantalla no lo muestra.
 */
import {
  PAYMENT_SPLIT_REASONS,
  type AccountCardPauses,
  type AccountExternalComplements,
  type ChargeCardPause,
  type ChargeExternalComplement,
  type CoexistingComplement,
  type ExternalComplementBasis,
  type ExternalComplementBrief,
  type ExternalComplementDetail,
  type ExternalComplementFolio,
  type ExternalComplementInvoice,
  type ExternalComplementParty,
  type ExternalComplementPreview,
  type ExternalComplementStatus,
  type PaymentRejection,
  type PaymentSplitComplement,
  type RegisteredExternalComplement,
} from "../domain/externalComplements";

type Raw = Record<string, unknown>;

const obj = (v: unknown): Raw | null =>
  typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Raw) : null;
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const ids = (v: unknown): string[] => list(v).filter((id): id is string => typeof id === "string");

const STATUSES: readonly string[] = ["pending", "due_soon", "overdue", "captured"] satisfies ExternalComplementStatus[];
export const mapExternalComplementStatus = (v: unknown): ExternalComplementStatus =>
  STATUSES.includes(v as string) ? (v as ExternalComplementStatus) : "pending";

function party(v: unknown): ExternalComplementParty | null {
  const raw = obj(v);
  if (!raw) return null;
  return {
    name: str(raw.name),
    rfc: str(raw.rfc),
    postalCode: str(raw.postal_code),
    taxRegime: str(raw.tax_regime),
    cfdiUse: str(raw.cfdi_use),
  };
}

function invoice(v: unknown): ExternalComplementInvoice | null {
  const raw = obj(v);
  const invoiceId = str(raw?.invoice_id);
  if (!raw || !invoiceId) return null;
  const tax = obj(raw.tax);
  const baseCents = num(tax?.base_cents);
  const rate = num(tax?.rate);
  const amountCents = num(tax?.amount_cents);
  return {
    invoiceId,
    folio: str(raw.folio),
    madeOutside: raw.source === "external",
    uuid: str(raw.uuid),
    partiality: num(raw.partiality),
    previousCents: num(raw.previous_balance_cents),
    paidCents: num(raw.paid_cents),
    remainingCents: num(raw.remaining_balance_cents),
    tax: baseCents != null && rate != null && amountCents != null ? { baseCents, rate, amountCents } : null,
  };
}

const basis = (raw: Raw): ExternalComplementBasis => ({
  receiverRfc: str(raw.receiver_rfc) ?? "",
  amountCents: num(raw.amount_cents) ?? 0,
  issuer: party(raw.issuer),
  receiver: party(raw.receiver),
  invoices: list(raw.invoices).flatMap((i) => invoice(i) ?? []),
});

const brief = (raw: Raw): ExternalComplementBrief => ({
  id: str(raw.id) ?? "",
  status: mapExternalComplementStatus(raw.status),
  invoiceCount: num(raw.invoice_count) ?? 0,
  responsibleName: str(raw.responsible_name),
  responsibleAssumed: raw.responsible_assumed === true,
  deadline: str(raw.deadline),
  daysLeft: num(raw.days_left),
});

export function mapExternalComplementPreviews(raw: unknown): ExternalComplementPreview[] {
  return list(raw).flatMap((entry) => {
    const c = obj(entry);
    if (!c || !str(c.receiver_rfc)) return [];
    return [
      {
        ...basis(c),
        invoiceIds: ids(c.invoice_ids),
        responsibleName: str(c.responsible_name),
        deadline: str(c.deadline),
        daysLeft: num(c.days_left),
      },
    ];
  });
}

export function mapRegisteredExternalComplements(raw: unknown): RegisteredExternalComplement[] {
  return list(raw).flatMap((entry) => {
    const c = obj(entry);
    return c && str(c.id) ? [{ ...brief(c), joined: c.joined === true }] : [];
  });
}

function coexisting(v: unknown): CoexistingComplement | null {
  const raw = obj(v);
  const uuid = str(raw?.uuid);
  if (!raw || !uuid) return null;
  return {
    uuid,
    status: str(raw.status) ?? "",
    amountCents: num(raw.amount_cents) ?? 0,
    coveredFolios: ids(raw.covered_folios),
    coveredInvoices: list(raw.covered_invoices).flatMap((entry) => {
      const i = obj(entry);
      return i ? [{ chargeFolio: str(i.charge_folio), uuid: str(i.uuid), paidCents: num(i.paid_cents) }] : [];
    }),
    creditPaidCents: num(raw.credit_paid_cents) ?? 0,
  };
}

export function mapChargeExternalComplement(raw: unknown): ChargeExternalComplement | null {
  const c = obj(raw);
  if (!c || !str(c.id)) return null;
  const folio = obj(c.current_folio);
  const uuid = str(folio?.uuid);
  return {
    ...brief(c),
    currentFolio: uuid ? { uuid, issuedOn: str(folio?.issued_on) } : null,
    coexistsWith: coexisting(c.coexists_with),
  };
}

export function mapChargeCardPause(raw: unknown): ChargeCardPause | null {
  const p = obj(raw);
  if (p?.origin !== "rejected_deposit" && p?.origin !== "transfer_notice") return null;
  return { origin: p.origin, pausedOn: str(p.paused_on) };
}

export function mapExternalCreditInvoice(raw: unknown): { responsibleName: string | null } | null {
  const c = obj(raw);
  return c ? { responsibleName: str(c.responsible_name) } : null;
}

export function mapAccountExternalComplements(raw: unknown): AccountExternalComplements {
  const c = obj(raw);
  return {
    open: num(c?.open) ?? 0,
    overdue: num(c?.overdue) ?? 0,
    items: list(c?.items).flatMap((entry) => {
      const item = obj(entry);
      const id = str(item?.id);
      return id ? [{ id, status: mapExternalComplementStatus(item?.status) }] : [];
    }),
  };
}

export function mapAccountCardPauses(raw: unknown): AccountCardPauses {
  const c = obj(raw);
  return { count: num(c?.count) ?? 0, lastRejectedOn: str(c?.last_rejected_on) };
}

function folio(v: unknown): ExternalComplementFolio | null {
  const raw = obj(v);
  const id = str(raw?.id);
  const uuid = str(raw?.uuid);
  if (!raw || !id || !uuid) return null;
  return {
    id,
    uuid,
    issuedOn: str(raw.issued_on),
    issuedByName: str(raw.issued_by_name),
    filesLocation: str(raw.files_location),
    capturedByName: str(raw.captured_by_name),
    capturedAt: str(raw.captured_at),
  };
}

/** La API manda el historial del más reciente al más antiguo. */
function removedFolio(v: unknown): ExternalComplementDetail["removedFolio"] {
  const last = list(v).map(obj).find((f) => obj(f?.voided));
  const uuid = str(last?.uuid);
  const cause = obj(last?.voided)?.cause;
  return uuid && (cause === "capture_error" || cause === "complement_invalid") ? { uuid, cause } : null;
}

export function mapExternalComplementDetail(data: unknown): ExternalComplementDetail {
  const raw = obj(data) ?? {};
  const payment = obj(raw.payment);
  const amountCents = num(raw.amount_cents) ?? 0;
  return {
    ...brief(raw),
    ...basis(raw),
    version: num(raw.version) ?? 0,
    accountName: str(obj(raw.account)?.name),
    depositCents: num(raw.deposit_cents) ?? amountCents,
    productCodes: ids(raw.product_codes),
    payment: {
      paidAt: str(payment?.paid_at),
      hasTime: payment?.has_time === true,
      satPaymentForm: str(payment?.sat_payment_form),
      currency: str(payment?.currency) ?? "MXN",
      reference: str(payment?.reference),
    },
    currentFolio: folio(raw.current_folio),
    coexistsWith: coexisting(raw.coexists_with),
    removedFolio: removedFolio(raw.folios),
    cancelledComplementUuids: list(raw.cancelled_complements).flatMap((c) => str(obj(c)?.uuid) ?? []),
    replacesUuid: str(raw.replaces_uuid),
    issuedOnMin: str(raw.issued_on_min),
  };
}

function splitComplement(v: unknown): PaymentSplitComplement | null {
  const raw = obj(v);
  if (!raw) return null;
  return {
    id: str(raw.id),
    expectedVersion: num(raw.version),
    responsibleName: str(raw.responsible_name),
    responsibleAssumed: raw.responsible_assumed === true,
    invoiceCount: num(raw.invoice_count),
    amountCents: num(raw.amount_cents),
    deadline: str(raw.deadline),
    replacedFolio: str(raw.replaced_folio),
  };
}

export function mapPaymentRejection(error: {
  code: string;
  message: string;
  details?: unknown;
}): PaymentRejection {
  const details = obj(error.details);
  const pause = obj(details?.pause);
  const reason = PAYMENT_SPLIT_REASONS.find((r) => r === details?.reason);
  return {
    code: error.code,
    message: error.message,
    invoiceIds: ids(details?.invoice_ids),
    pause: pause
      ? {
          pausedIds: ids(pause.paused_invoice_ids),
          inFlightIds: ids(pause.in_flight_invoice_ids),
          failedIds: ids(pause.failed_invoice_ids),
        }
      : null,
    deadline: str(details?.deadline),
    daysLeft: num(details?.days_left),
    split:
      error.code === "SAAS_PAYMENT_EXTERNAL_CREDIT_SPLIT" && reason
        ? { reason, complement: splitComplement(details?.external_complement) }
        : null,
  };
}
