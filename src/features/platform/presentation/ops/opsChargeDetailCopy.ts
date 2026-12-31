/** Textos del detalle del cobro (láminas CobroDetalle y CobroPagado, F2 slice 4). */
import {
  formatSaasCfdiSeriesFolio,
  isSaasCfdiComplementReceiverDiffers,
  parseSaasCfdiDocumentKind,
  saasCfdiHoldText,
  saasCfdiReviewText,
  type SaasCfdiDocumentKind,
} from "@shared/saas-cfdi";
import type { PlatformSaasInvoiceEvent, PlatformSaasInvoiceItem } from "../../domain/entities";
import type { PlatformSaasCfdiDetail } from "../../domain/saasCfdi";
import type { ChargeActionBlock, ChargeActionId } from "./chargeActions";
import {
  formatCollectionsCents,
  formatCollectionsDate,
  formatPeriodLong,
  type CollectionsTone,
} from "./opsCollectionsCopy";
import { formatTodayTime, monthName } from "./opsTodayCopy";

/** «01 oct» */
export function formatChargeDay(iso: string | null | undefined): string {
  return formatCollectionsDate(iso).split(" ").slice(0, 2).join(" ");
}

/** «01 oct 06:00» */
export function formatChargeMoment(iso: string): string {
  return `${formatChargeDay(iso)} ${formatTodayTime(iso)}`;
}

/** Día suelto (`YYYY-MM-DD`): a mediodía no cambia de fecha al pasar a hora de México. */
export const formatDayKey = (value: unknown): string =>
  typeof value === "string" ? formatCollectionsDate(`${value.slice(0, 10)}T12:00:00Z`) : "—";
/** «05 dic» */
export const formatShortDayKey = (value: string): string =>
  formatDayKey(value).split(" ").slice(0, 2).join(" ");

const DOC_NAME: Record<SaasCfdiDocumentKind, string> = {
  I: "Factura",
  P: "Complemento de pago",
  E: "Nota de crédito",
};
export const chargeDocumentName = (kind: string) => DOC_NAME[parseSaasCfdiDocumentKind(kind)];

const METHOD_LABEL: Record<string, string> = {
  manual: "Transferencia",
  spei: "Transferencia",
  card_external: "Tarjeta",
  stripe: "Tarjeta",
  other: "Otro medio",
};
const METHOD_DETAIL: Record<string, string> = {
  spei: "SPEI",
  card_external: "fuera de Stripe",
  stripe: "Stripe",
};
export const chargeMethodLabel = (method: string) => METHOD_LABEL[method] ?? "Otro medio";
export const chargeMethodDetail = (method: string) => METHOD_DETAIL[method] ?? null;
/** «SPEI», «Tarjeta · Stripe», «Transferencia». */
export function chargeMethodLine(method: string): string {
  if (method === "spei") return "SPEI";
  return [chargeMethodLabel(method), chargeMethodDetail(method)].filter(Boolean).join(" · ");
}

const ITEM_KIND: Record<string, string> = {
  subscription: "plan",
  module: "addon",
  overage: "timbres excedentes",
  adjustment: "ajuste",
};

export function chargeItemMeta(item: PlatformSaasInvoiceItem, periodKey: string): string {
  const parts = [ITEM_KIND[item.kind], formatPeriodLong(periodKey)];
  if (item.quantity > 1) parts.push(`${formatCollectionsCents(item.unitPriceCents)} por unidad`);
  return parts.filter(Boolean).join(" · ");
}

/** «IVA 16 %»: la tasa sale de los montos del cobro. */
export function chargeTaxLabel(subtotalCents: number, taxCents: number): string {
  return subtotalCents > 0 && taxCents > 0
    ? `IVA ${Math.round((taxCents / subtotalCents) * 100)} %`
    : "IVA";
}

/** «3B8F21C4-…-9D02E7A1» */
export function shortUuid(uuid: string): string {
  return uuid.length > 20 ? `${uuid.slice(0, 8)}-…-${uuid.slice(-8)}` : uuid;
}

// ── Comprobantes ────────────────────────────────────────────────────────────

export type ChargeDocumentState = {
  label: string;
  tone: CollectionsTone;
  detail: string;
  /** Cuenta como «por atender» y sube al aviso de la página. */
  attention: boolean;
};

/** Por qué está retenido. No basta ver si está liberada hoy: pasada la medianoche puede seguir en cola. */
export function chargeHoldText(doc: PlatformSaasCfdiDetail): string | null {
  return saasCfdiHoldText(doc.holdReason, !doc.uuid && doc.original?.cancelled === true);
}

export function chargeDocumentState(doc: PlatformSaasCfdiDetail): ChargeDocumentState {
  const kind = parseSaasCfdiDocumentKind(doc.kind);
  const feminine = kind !== "P";
  const stampedLine = doc.uuid
    ? [
        `${feminine ? "Timbrada" : "Timbrado"} el ${formatChargeDay(doc.stampedAt)}`,
        `UUID ${shortUuid(doc.uuid)}`,
        doc.paymentFormSat
          ? `forma ${doc.paymentFormSat}${doc.paymentFormSat === "99" ? ", por definir" : ""}`
          : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  switch (doc.status) {
    case "stamped":
      return {
        label:
          kind !== "I"
            ? "Vigente"
            : doc.paymentMethodSat === "PPD"
              ? "Vigente, a crédito"
              : "Vigente, de contado",
        tone: "ok",
        detail: stampedLine,
        attention: false,
      };
    case "in_review":
      return {
        label: "En revisión",
        tone: "danger",
        detail: saasCfdiReviewText(kind, doc.lastError, doc.reviewKind),
        attention: true,
      };
    case "cancel_requested":
    case "cancel_pending":
      return { label: "Cancelando", tone: "warn", detail: stampedLine, attention: false };
    case "cancelled":
      return doc.uuid
        ? {
            label: feminine ? "Cancelada" : "Cancelado",
            tone: "muted",
            detail: stampedLine,
            attention: false,
          }
        : {
            label: feminine ? "Descartada" : "Descartado",
            tone: "muted",
            detail: "No llegó a timbrarse.",
            attention: false,
          };
    case "invoiced_externally":
      return {
        label: "Hecha por fuera",
        tone: "ok",
        detail: doc.externalInvoice ? `UUID ${shortUuid(doc.externalInvoice.uuid)}` : "",
        attention: false,
      };
    default: {
      const hold = chargeHoldText(doc);
      if (hold) return { label: "En espera", tone: "muted", detail: hold, attention: false };
      if (doc.status === "blocked_receiver") {
        return {
          label: "Esperando datos",
          tone: "warn",
          detail: "Faltan datos fiscales del cliente.",
          attention: true,
        };
      }
      return {
        label: "Por timbrarse",
        tone: "warn",
        detail:
          doc.status === "retry_wait"
            ? "El último intento falló. Se reintenta solo."
            : "En cola de timbrado.",
        attention: false,
      };
    }
  }
}

export function chargeReviewTitle(doc: PlatformSaasCfdiDetail): string {
  const kind = parseSaasCfdiDocumentKind(doc.kind);
  const the = { I: "La factura", P: "El complemento de pago", E: "La nota de crédito" }[kind];
  return doc.uuid
    ? `La cancelación ${{ I: "de la factura", P: "del complemento de pago", E: "de la nota de crédito" }[kind]} no se completó`
    : `${the} no se timbró`;
}

/** Explicación completa del aviso. Con fecha límite, el plazo lo dice `repReviewNote`. */
export function chargeReviewDetail(doc: PlatformSaasCfdiDetail): string {
  return saasCfdiReviewText(
    parseSaasCfdiDocumentKind(doc.kind),
    doc.lastError,
    doc.reviewKind,
    doc.repDeadline != null,
  );
}

/** El complemento no salió, pero el pago cuenta: lo dice con su plazo. `today` es un día de México. */
export function repReviewNote(doc: PlatformSaasCfdiDetail, today: string): string | null {
  if (parseSaasCfdiDocumentKind(doc.kind) !== "P" || doc.uuid) return null;
  const paid = "El pago sí está registrado.";
  if (!doc.repDeadline) return paid;
  const day = formatShortDayKey(doc.repDeadline);
  return doc.repDeadline < today
    ? `${paid} El plazo del complemento venció el ${day}.`
    : `${paid} El complemento debe salir a más tardar el ${day}.`;
}

// ── Acciones ────────────────────────────────────────────────────────────────

export interface ChargeActionContext {
  hasStampedInvoice: boolean;
  /** Factura a crédito vigente: al pagar sale el complemento. */
  onCredit: boolean;
  periodKey: string;
  replacementFolio: string | null;
  /** La factura del cobro está cancelada y no hay otra que la sustituya. */
  invoiceCancelled?: boolean;
}

export function chargeActionText(
  id: ChargeActionId,
  ctx: ChargeActionContext,
): { title: string; description: string; button: string } {
  const stamped = ctx.hasStampedInvoice;
  switch (id) {
    case "issue":
      return {
        title: "Ya se puede cobrar",
        description: "Lo pasa a Por cobrar y fija su vencimiento.",
        button: "Emitir",
      };
    case "register_payment":
      return {
        title: "Ya pagó",
        description: ctx.onCredit ? "Lo pasa a Pagado y emite el complemento." : "Lo pasa a Pagado.",
        button: "Registrar pago",
      };
    case "charge_card":
      return {
        title: "Tiene tarjeta guardada",
        description: "Cobra el total a su tarjeta predeterminada.",
        button: "Cobrar con tarjeta",
      };
    case "correct_amount":
      return {
        title: "El monto está mal",
        description: stamped
          ? "Emite un cobro corregido y sustituye la factura."
          : "Anula este cobro y emite uno corregido.",
        button: "Corregir monto",
      };
    case "change_due_date":
      return {
        title: "Pidió más tiempo",
        description: stamped ? "Cambia la fecha sin tocar la factura." : "Cambia la fecha de vencimiento.",
        button: "Cambiar vencimiento",
      };
    case "correct_data":
      return {
        title: "Los datos fiscales están mal",
        description: stamped
          ? "Sustituye la factura con los datos nuevos."
          : "Corrige la ficha fiscal; la factura sale con esos datos.",
        button: "Corregir datos",
      };
    case "void":
      return {
        title: "El servicio no se dio",
        description: stamped ? "Anula el cobro y cancela la factura." : "Anula el cobro. No hay factura que cancelar.",
        button: "Anular cobro…",
      };
    case "view_replacement":
      return {
        title: "Ya se corrigió",
        description: ctx.replacementFolio
          ? `Lo sustituye el cobro ${ctx.replacementFolio}.`
          : "Lo sustituye otro cobro.",
        button: "Ver el corregido",
      };
    case "reissue":
      return {
        title: "El mes quedó sin cobro",
        description: `Emite otro cobro de ${formatPeriodLong(ctx.periodKey)}.`,
        button: "Volver a emitir",
      };
  }
}

/** En las hojas, el título ya dice que no hay cuenta. */
export const NEEDS_ACCOUNT_TEXT = {
  register_payment: "Pide a soporte técnico que le asigne una para registrar el pago.",
  correct_data: "Pide a soporte técnico que le asigne una para corregir sus datos.",
} as const;

export const CHARGE_BLOCK_TEXT: Record<ChargeActionBlock, string> = {
  stamp_in_queue: "La factura se está timbrando. Espera a que termine.",
  stamp_in_review: "La factura está en revisión. Atiéndela primero en Comprobantes.",
  substitute_pending: "La factura que sustituye a la anterior todavía no se timbra.",
  original_not_cancelled: "La factura anterior sigue vigente ante el SAT. Espera a que se cancele.",
  cancel_unresolved: "Primero hay que resolver la cancelación de la factura. Revisa el aviso de arriba.",
  cancelling: "La factura se está cancelando ante el SAT. Espera la respuesta.",
  substitute_original_cancelled:
    "La factura de este cobro está detenida: la anterior ya está cancelada en el SAT. Atiéndela primero en Comprobantes.",
  external: "La factura se hizo por fuera de Boeltech Ops. Atiéndelo con tu contador.",
  card_confirming: "Hay un cobro con tarjeta en curso. Espera a que se confirme.",
  card_paused: "La tarjeta está en pausa para este cobro. Quita la pausa primero.",
  no_account: `Este cliente no tiene cuenta. ${NEEDS_ACCOUNT_TEXT.correct_data}`,
  account_unknown: "No se pudo consultar la cuenta de este cliente. Recarga la página.",
};

/** Mismo motivo del API, sin una sustituta detenida: no hay nada que atender en Comprobantes. */
const INVOICE_CANCELLED_TEXT =
  "No se puede corregir este cobro: su factura ya está cancelada en el SAT. Revisa en el Portal del SAT con qué motivo se canceló y si ya existe otra factura de este cobro. Consulta a tu contador antes de seguir.";

export function chargeBlockText(
  id: ChargeActionId,
  block: ChargeActionBlock,
  ctx?: Pick<ChargeActionContext, "invoiceCancelled">,
): string {
  if (block === "substitute_original_cancelled" && ctx?.invoiceCancelled) return INVOICE_CANCELLED_TEXT;
  return id === "register_payment" && block === "no_account"
    ? `Este cliente no tiene cuenta. ${NEEDS_ACCOUNT_TEXT.register_payment}`
    : CHARGE_BLOCK_TEXT[block];
}

/** En la tabla de Cobranza no hay aviso arriba: se manda al detalle. */
export function chargeRowBlockText(block: ChargeActionBlock): string {
  return block === "cancel_unresolved"
    ? "Primero hay que resolver la cancelación de la factura. Abre el cobro para ver qué hacer."
    : CHARGE_BLOCK_TEXT[block];
}

// ── Historia ────────────────────────────────────────────────────────────────

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const cents = (v: unknown): string | null => (typeof v === "number" ? formatCollectionsCents(v) : null);

const VOID_REASON: Record<string, string> = {
  amount_error: "error en el monto",
  data_error: "error en los datos",
  service_not_provided: "el servicio no se dio",
  duplicate: "duplicado",
};

const CFDI_ACTION: Record<string, string> = {
  retried: "Timbrado reintentado",
  requeued_after_ops: "Timbrado reencolado",
  cancel_retried: "Cancelación solicitada de nuevo",
  closed_externally: "Cerrada con una factura hecha por fuera",
  released: "Liberada para timbrar",
  resent: "Reenviado por correo",
};

const CFDI_ATTEMPT: Record<string, string> = {
  rejected: "rechazo del PAC",
  no_response: "el PAC no respondió",
  not_found: "el PAC confirmó que no se había timbrado",
};

function eventDocument(data: Record<string, unknown>): { name: string; feminine: boolean } {
  const kind = parseSaasCfdiDocumentKind(str(data.kind));
  const folio = formatSaasCfdiSeriesFolio(str(data.series), typeof data.folio === "number" ? data.folio : null);
  const base = kind === "P" ? "Complemento" : DOC_NAME[kind];
  return { name: folio ? `${base} ${folio}` : base, feminine: kind !== "P" };
}

/** En revisión, el aviso de la página ya dice el motivo: el renglón dice cuándo fue el último intento. */
export function chargeDocumentLine(doc: PlatformSaasCfdiDetail, state: ChargeDocumentState): string {
  if (doc.status === "in_review" && isSaasCfdiComplementReceiverDiffers(doc.lastError)) {
    return "Sus facturas tienen datos fiscales distintos y su RFC ya no es el de la cuenta.";
  }
  const last = doc.attempts.map((a) => a.attemptedAt).sort().at(-1);
  return doc.status === "in_review" && last
    ? `Último intento el ${formatChargeDay(last)}, ${formatTodayTime(last)}`
    : state.detail;
}

/** Un hecho en una línea. El correo destino no viene en la historia, así que no se dice. */
export function chargeEventText(event: PlatformSaasInvoiceEvent, periodKey: string): string {
  const d = event.data;
  const doc = eventDocument(d);
  const o = doc.feminine ? "a" : "o";
  switch (event.type) {
    case "invoice_issued":
      return d.origin === "auto_period_issue"
        ? `Emitido solo al cerrar ${monthName(periodKey)}`
        : "Emitido desde la consola";
    case "due_date_changed": {
      const reason = str(d.reason);
      return `Vencimiento: del ${formatDayKey(d.previous_due_date)} al ${formatDayKey(d.new_due_date)}${reason ? `. ${reason}` : ""}`;
    }
    case "charge_notice":
      return d.status === "failed" ? "No se pudo enviar el aviso de cobro" : "Aviso de cobro enviado";
    case "payment_recorded": {
      const amount = cents(d.amount_cents);
      const method = str(d.method);
      return `Pago registrado${amount ? `: ${amount}` : ""}${method ? ` · ${chargeMethodLine(method)}` : ""}`;
    }
    case "cfdi_stamped":
      if (d.payment_method_sat === "PPD") {
        return `${doc.name} timbrad${o} a crédito: sin pago a la hora de timbrar`;
      }
      return d.payment_method_sat === "PUE"
        ? `${doc.name} timbrad${o} de contado`
        : `${doc.name} timbrad${o}`;
    case "cfdi_emailed":
      return `${doc.name} enviad${o} por correo`;
    case "cfdi_discarded":
      return `${doc.name} descartad${o} sin timbrar`;
    case "cfdi_cancelled": {
      const reason = str(d.cancel_reason_sat);
      return `${doc.name} cancelad${o} ante el SAT${reason ? ` · motivo ${reason}` : ""}`;
    }
    case "cfdi_attempt": {
      const outcome = str(d.outcome) ?? "";
      if (outcome === "cancel_requested") return `Cancelación de ${doc.name} solicitada al SAT`;
      if (outcome === "cancel_rejected") return `Cancelación de ${doc.name} sin completar`;
      if (outcome === "cancelled") return `${doc.name} cancelad${o} ante el SAT`;
      const why = CFDI_ATTEMPT[outcome];
      return `${doc.name} sin timbrar${why ? `: ${why}` : ""}`;
    }
    case "cfdi_action":
      return `${doc.name}: ${(CFDI_ACTION[str(d.action) ?? ""] ?? "Atendido").toLowerCase()}`;
    case "reversal": {
      const amount = cents(d.amount_cents);
      const base = d.kind === "dispute" ? "Contracargo" : "Devolución";
      return amount ? `${base} de ${amount}` : base;
    }
    case "invoice_voided": {
      const next = cents(d.new_total_cents);
      const prev = cents(d.previous_total_cents);
      if (next) return `Corregido: de ${prev ?? "—"} a ${next}`;
      const reason = VOID_REASON[str(d.reason_code) ?? ""];
      return `Anulado${reason ? `: ${reason}` : ""}`;
    }
    case "external_complement_created":
      return "Complemento por hacer a mano";
    case "external_complement_folio_captured":
      return "Folio del complemento capturado";
    case "external_complement_folio_removed":
      return "Folio del complemento quitado";
    case "card_paused":
      return "Tarjeta en pausa: depósito rechazado";
    case "card_pause_released":
      return "Pausa de la tarjeta quitada";
    default:
      return "Movimiento registrado";
  }
}

export const opsChargeDetailCopy = {
  collections: "Cobranza",
  title: (folio: string | null | undefined, periodKey: string) =>
    folio ? `Cobro ${folio}` : `Cobro de ${formatPeriodLong(periodKey)}`,
  loading: "Cargando el cobro…",
  error: {
    title: "No se pudo cargar el cobro",
    description: "Revisa tu conexión y vuelve a intentarlo.",
    retry: "Reintentar",
  },
  notFound: {
    title: "No encontramos este cobro",
    description: "Puede que el enlace esté incompleto o que el cobro sea de otro cliente.",
    back: "Ir a Cobranza",
  },
  readOnly: "Solo lectura: registrar, corregir o anular lo hace un owner.",
  badge: {
    draft: "Borrador",
    open: "Por cobrar",
    overdue: (days: number) => `Vencido ${days} ${days === 1 ? "día" : "días"}`,
    paid: "Pagado",
    void: "Anulado",
  },
  /** Cancelación sin completar: el título ya dice qué pasó. */
  reviewSupport: "Pide a soporte técnico que lo revise.",
  replaces: "Sustituye al cobro",
  voided: {
    title: (iso: string | null) => (iso ? `Este cobro se anuló el ${formatCollectionsDate(iso)}` : "Este cobro está anulado"),
    replacedBy: "Lo sustituye el cobro",
    corrected: "corregido",
    noReplacement: "No tiene un cobro corregido.",
    otherActive: (periodKey: string) => {
      const month = monthName(periodKey);
      return `${month.charAt(0).toUpperCase()}${month.slice(1)} ya tiene otro cobro:`;
    },
    otherActiveNoFolio: "ver cobro",
    /** Mismo texto que el 409 `SAAS_REISSUE_PERIOD_WAS_INVOICED`. */
    wasInvoiced:
      "Este mes ya tuvo una factura timbrada, así que no se puede volver a emitir desde aquí: la nueva tendría que indicar a cuál sustituye. Consulta a tu contador.",
  },
  downloadAll: "Descargar comprobantes",
  composition: {
    title: "De qué se compone",
    meta: (periodKey: string) => `según el corte de ${monthName(periodKey)}`,
    concept: "Concepto",
    quantity: "Cantidad",
    amount: "Importe",
    subtotal: "Subtotal",
    total: "Total",
    empty: "Este cobro no guarda sus conceptos.",
  },
  payments: {
    title: "Pagos",
    meta: (paid: number, total: number) =>
      `${formatCollectionsCents(paid)} de ${formatCollectionsCents(total)}`,
    none: "Aún no hay pagos.",
    noneCredit: (email: string | null) =>
      `Aún no hay pagos. Al registrar uno, la consola emite sola el complemento de pago (REP)${email ? ` y lo envía a ${email}` : ""}.`,
    draft: "Un borrador no recibe pagos. Emítelo primero.",
    void: "Se anuló sin pagos.",
    recordedBy: (name: string | null | undefined, at: string) =>
      `${name ? `lo registró ${name}` : "se registró solo"} el ${formatChargeDay(at)}, ${formatTodayTime(at)}`,
  },
  documents: {
    title: "Comprobantes",
    /** «0 vigentes» solo si de verdad ya no hay ninguna viva ante el SAT. */
    meta: (n: { current: number; attention: number; cancelling: number }) =>
      [
        n.current > 0 || n.attention + n.cancelling === 0
          ? `${n.current} ${n.current === 1 ? "vigente" : "vigentes"}`
          : null,
        n.attention > 0 ? `${n.attention} por atender` : null,
        n.cancelling > 0 ? `${n.cancelling} cancelándose` : null,
      ]
        .filter(Boolean)
        .join(" · "),
    loading: "Cargando los comprobantes…",
    error: "No se pudieron cargar los comprobantes.",
    none: "Todavía no hay factura de este cobro.",
    noneVoid: "Este cobro se anuló sin factura.",
    view: "Ver",
    resend: "Reenviar",
    resent: "Correo reenviado",
    resendError: "No se pudo reenviar",
    retry: "Reintentar",
    retried: "Reintento en proceso",
    retryError: "No se pudo reintentar",
    repPending: "Todavía no toca",
    repPendingDetail: "Sale solo al registrar el pago. No hay que emitirlo aparte.",
  },
  actions: {
    title: "Qué puedes hacer",
    footer:
      "La factura no se cancela por separado: se cancela o se sustituye con una de estas acciones, para que cobro y factura no queden distintos.",
  },
  history: {
    title: "Historia del cobro",
    loading: "Cargando la historia…",
    error: "No se pudo cargar la historia.",
    empty: "Todavía no hay movimientos.",
  },
};
