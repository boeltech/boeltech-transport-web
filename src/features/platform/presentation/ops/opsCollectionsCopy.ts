/**
 * Copy de Cobranza (pedido 2026-11-25-consola-hoy-y-cobranza · F2, artboard `Cobranza.dc.html`).
 * C1 cierre en 3 pasos · C2 antigüedad · C3 vistas · C4 fila con «Cómo se cobra» · C5 una acción.
 * 1A (CEO 2026-11-30): sin acciones que manden correo al cliente («Pedir nueva tarjeta» y
 * «Reenviar enlace de pago» abren la ficha de la suscripción). 2A: sin reintentos automáticos.
 */
import type {
  PlatformAccountPaymentMethod,
  PlatformAgingBucketId,
  PlatformArNextAction,
  PlatformArView,
  PlatformCollectionReversal,
  PlatformCollectionRow,
  SendSaasChargeNoticeResult,
} from "../../domain/collections";
import { toMexicoDayKey } from "@shared/utils/dateUtils";
import { failureReasonLabel, formatPeriodLong, formatTodayTime } from "./opsTodayCopy";

export { formatPeriodLong };

const TZ = "America/Mexico_City";
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** «$15,050.00» */
export function formatCollectionsCents(cents: number): string {
  return new Intl.NumberFormat("es-MX", { style: "currency", currency: "MXN" }).format(cents / 100);
}

/** Partes de fecha CDMX armadas a mano: el ICU de Node/navegador varía («01-nov», «1 nov.»). */
function dateParts(d: Date): { day: string; month: string; year: string } {
  const parts = new Intl.DateTimeFormat("es-MX", { day: "2-digit", month: "short", year: "numeric", timeZone: TZ }).formatToParts(d);
  const get = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? "";
  return { day: get("day"), month: get("month").replace(/\./g, "").toLowerCase(), year: get("year") };
}

/** «22 oct 2026» */
export function formatCollectionsDate(iso: string | null | undefined): string {
  const d = parse(iso);
  if (!d) return "—";
  const p = dateParts(d);
  return `${p.day} ${p.month} ${p.year}`;
}

/** «01 nov» */
function formatShortDay(iso: string | null | undefined): string {
  const d = parse(iso);
  if (!d) return "—";
  const p = dateParts(d);
  return `${p.day} ${p.month}`;
}

/** «4 dic» — día sin cero, como el copy de F8. */
export function formatCollectionsNoticeDay(iso: string | null | undefined): string {
  const d = parse(iso);
  if (!d) return "—";
  const p = dateParts(d);
  return `${Number(p.day)} ${p.month}`;
}

/** «5 ene 2027», de una fecha sin hora: «2027-01-05». */
export function formatDeadlineDay(day: string): string {
  return formatCollectionsDate(`${day}T18:00:00Z`).replace(/^0/, "");
}

/** «1 dic 10:42» */
export function formatCollectionsNoticeAt(iso: string | null | undefined): string {
  if (!iso) return "—";
  return `${formatCollectionsNoticeDay(iso)} ${formatTodayTime(iso)}`;
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function joinNames(names: string[], max = 2): string {
  if (names.length <= max) {
    return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
  }
  return `${names.slice(0, max).join(", ")} y ${names.length - max} más`;
}

/** Concepto de la fila: «Septiembre 2026 · FLOTA-S · 12 motrices + GPS». */
export function conceptLine(row: Pick<PlatformCollectionRow, "concept">): string {
  const c = row.concept;
  const parts = [capitalize(formatPeriodLong(c.periodKey))];
  if (c.planCode) parts.push(c.planCode);
  const extras: string[] = [];
  if (c.motrices != null) extras.push(`${c.motrices} ${plural(c.motrices, "motriz", "motrices")}`);
  const tail = [extras.join(""), ...c.addons].filter(Boolean).join(" + ");
  if (tail) parts.push(tail);
  return parts.join(" · ");
}

const PAYMENT_METHOD_LABEL: Record<string, string> = {
  manual: "transferencia",
  spei: "SPEI",
  card_external: "tarjeta (fuera de Stripe)",
  other: "otro medio",
  stripe: "Stripe",
};

/** F-13: método habitual en la columna «Cómo se cobra» («Manual · SPEI», «Manual · transferencia»). */
const MANUAL_METHOD_SHORT: Record<PlatformAccountPaymentMethod, string> = {
  spei: "SPEI",
  manual: "transferencia",
  card_external: "tarjeta fuera de Stripe",
  other: "otro medio",
};

export type CollectionsTone = "muted" | "warn" | "danger" | "ok";

/**
 * F-14 (F3): motivo de una excepción del cierre. `SUB_NOT_ELIGIBLE` dice el caso exacto con el estado de
 * la suscripción («la suscripción está en prueba»); los demás usan el texto del motivo.
 */
export function closeExceptionReason(
  e: { reason: string; subscriptionStatus?: string | null },
  reasons: Record<string, string>,
): string {
  if (e.reason === "SUB_NOT_ELIGIBLE" && e.subscriptionStatus) {
    const exact = SUB_NOT_ELIGIBLE_BY_STATUS[e.subscriptionStatus];
    if (exact) return exact;
  }
  return reasons[e.reason] ?? e.reason;
}

const SUB_NOT_ELIGIBLE_BY_STATUS: Record<string, string> = {
  trialing: "La suscripción está en prueba",
  paused: "La suscripción está pausada",
  canceled: "La suscripción está cancelada",
};

function latestReversal(reversals: PlatformCollectionReversal[] | undefined): PlatformCollectionReversal | null {
  if (!reversals?.length) return null;
  return [...reversals].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0] ?? null;
}

/** Nota de un reverso en «Pagados»: «devuelto $2,590.28 · 3 dic» o «contracargo abierto · 12 dic». */
export function reversalPaidNote(reversal: PlatformCollectionReversal): string {
  const day = formatCollectionsNoticeDay(reversal.at);
  if (reversal.kind === "refund") {
    const amount = formatCollectionsCents(reversal.amountCents);
    if (reversal.status === "open") {
      return `devolución en trámite ${amount} · ${day}`;
    }
    return `devuelto ${amount} · ${day}`;
  }
  const status =
    reversal.status === "open" ? "abierto" : reversal.status === "won" ? "ganado" : reversal.status === "lost" ? "perdido" : reversal.status;
  return `contracargo ${status} · ${day}`;
}

export function noticeWaitActive(nextAllowedAt: string | null | undefined, now: Date = new Date()): boolean {
  const d = parse(nextAllowedAt);
  return Boolean(d && d.getTime() > now.getTime());
}

function withNoticeNotes(note: string, row: PlatformCollectionRow): string {
  const parts = [note];
  if (row.collection.lastNoticeAt) {
    parts.push(`avisado ${formatCollectionsNoticeAt(row.collection.lastNoticeAt)}`);
  }
  return parts.join(" · ");
}

/** HS-38: modo manual con o sin tarjeta. Con tarjeta, falta habilitar el cobro automático de la cuenta. */
function manualCardNote(hasPaymentMethod: boolean): string {
  return hasPaymentMethod ? "tarjeta guardada, cobro automático apagado" : "sin tarjeta guardada";
}

function collectionReason(row: PlatformCollectionRow): string {
  return failureReasonLabel(row.collection.failureReasonKey, row.collection.lastAttempt?.failureCode);
}

/** Columna «Cómo se cobra»: modo + nota (motivo del rechazo, confirmación, tarjeta). */
export function collectionCell(
  row: PlatformCollectionRow,
  _now: Date = new Date(),
): { method: string; note: string; tone: CollectionsTone } {
  if (row.status === "paid") {
    const m = row.lastPayment?.method;
    const latest = latestReversal(row.reversals);
    const paid = row.paidAt ? `pagado el ${formatShortDay(row.paidAt)}` : "pagado";
    return {
      method: m === "stripe" ? "Tarjeta" : `Manual${m ? ` · ${PAYMENT_METHOD_LABEL[m] ?? m}` : ""}`,
      note: latest ? reversalPaidNote(latest) : paid,
      tone: latest ? "warn" : "muted",
    };
  }
  if (row.status === "void") return { method: "—", note: "anulado", tone: "muted" };
  if (row.status === "draft") return { method: "—", note: "borrador, sin emitir", tone: "muted" };
  const c = row.collection;
  const a = c.lastAttempt;
  if (c.state) {
    if (c.state === "confirming") {
      const note = c.delayed && c.waitingSince
        ? `sin respuesta desde el ${formatCollectionsNoticeDay(c.waitingSince)} · revisar`
        : "sin respuesta de Stripe · consultando";
      return { method: "Automático · Stripe", note, tone: c.delayed ? "warn" : "muted" };
    }
    if (c.cardRailEnabled === false || c.mode === "manual") {
      const method = c.manualMethod ? `Manual · ${MANUAL_METHOD_SHORT[c.manualMethod]}` : "Manual · transferencia";
      return { method, note: withNoticeNotes(manualCardNote(c.hasPaymentMethod), row), tone: "muted" };
    }
    switch (c.state) {
      case "retry": {
        const retry = c.attemptsExhausted
          ? "sin más intentos"
          : c.nextAttemptAt
            ? `se reintenta el ${formatCollectionsNoticeDay(c.nextAttemptAt)}`
            : null;
        const note = retry ? `rechazado: ${collectionReason(row)} · ${retry}` : `rechazado: ${collectionReason(row)}`;
        return { method: "Automático · Stripe", note: withNoticeNotes(note, row), tone: "danger" };
      }
      case "new_card":
        return {
          method: "Automático · Stripe",
          note: withNoticeNotes(`rechazado: ${collectionReason(row)}`, row),
          tone: "danger",
        };
      case "authentication":
        return {
          method: "Automático · Stripe",
          note: withNoticeNotes("requiere confirmación del cliente", row),
          tone: "warn",
        };
      default:
        break;
    }
  }
  if (c.mode === "manual") {
    // F-13 (F3): «Manual · SPEI» con el método del último pago manual de la suscripción.
    const method = c.manualMethod
      ? `Manual · ${MANUAL_METHOD_SHORT[c.manualMethod]}`
      : c.hasPaymentMethod
        ? "Manual · transferencia"
        : "Manual";
    const cardNote = manualCardNote(c.hasPaymentMethod);
    if (a?.outcome === "failed") {
      return { method, note: `rechazado: ${collectionReason(row)} · ${cardNote}`, tone: "danger" };
    }
    return { method, note: cardNote, tone: "muted" };
  }
  switch (a?.outcome) {
    case "failed":
      return { method: "Automático · Stripe", note: `rechazado: ${collectionReason(row)}`, tone: "danger" };
    case "requires_action":
      return { method: "Automático · Stripe", note: "requiere confirmación del cliente", tone: "warn" };
    case "processing":
      return { method: "Automático · Stripe", note: "cobro en proceso", tone: "muted" };
    default:
      return { method: "Automático · Stripe", note: "tarjeta guardada", tone: "muted" };
  }
}

export function chargeNoticeSentToast(result: SendSaasChargeNoticeResult): string {
  const admins =
    result.adminCount <= 0
      ? null
      : `${result.adminCount} ${result.adminCount === 1 ? "administrador" : "administradores"}`;
  if (result.billingEmail && admins) return `Aviso enviado a ${result.billingEmail} y ${admins}`;
  if (result.billingEmail) return `Aviso enviado a ${result.billingEmail}`;
  if (result.billingEmailPresent && admins) return `Aviso enviado al correo de cobranza y ${admins}`;
  if (result.billingEmailPresent) return "Aviso enviado al correo de cobranza";
  if (admins) return `Aviso enviado a ${admins}`;
  return "Aviso enviado";
}

/** Día de calendario en CDMX, como número consecutivo: el vencimiento puede venir a las 23:59:59. */
function mexicoDayNumber(date: Date): number {
  return Date.parse(`${toMexicoDayKey(date.toISOString())}T00:00:00Z`) / 86_400_000;
}

/** Días de calendario en CDMX que faltan para el vencimiento; negativo si ya pasó, `null` sin fecha. */
export function daysUntilDue(row: Pick<PlatformCollectionRow, "dueDate">, now: Date): number | null {
  const due = parse(row.dueDate);
  return due ? mexicoDayNumber(due) - mexicoDayNumber(now) : null;
}

/** Sub-línea de «Vence». */
export function dueNote(row: PlatformCollectionRow, now: Date): { text: string; tone: CollectionsTone } {
  if (row.status !== "open") return { text: "", tone: "muted" };
  const days = daysUntilDue(row, now);
  if (days === null) return { text: "sin fecha", tone: "muted" };
  if (days < 0) return { text: `vencido ${-days} ${plural(-days, "día", "días")}`, tone: "danger" };
  if (days === 0) return { text: "vence hoy", tone: "warn" };
  if (days === 1) return { text: "vence mañana", tone: "muted" };
  return { text: `en ${days} días`, tone: "muted" };
}

/** « el 01 dic 2026» o « entre el 01 nov 2026 y el 15 dic 2026» (días de CDMX); vacío si falta una fecha. */
function issuedRange(firstIssuedAt: string | null, lastIssuedAt: string | null): string {
  if (!parse(firstIssuedAt) || !parse(lastIssuedAt)) return "";
  const first = formatCollectionsDate(firstIssuedAt);
  const last = formatCollectionsDate(lastIssuedAt);
  return first === last ? ` el ${first}` : ` entre el ${first} y el ${last}`;
}

/** Plazo del complemento más próximo; vence al terminar ese día en México. */
function repDeadlineText(repPending: number, deadline: string | null): string {
  if (!deadline) return "";
  const dayKey = deadline.slice(0, 10);
  // Es un día, no un instante: a mediodía no cambia de fecha al pasar a hora de México.
  const day = formatCollectionsDate(`${dayKey}T12:00:00Z`).replace(/^0/, "");
  if (dayKey < (toMexicoDayKey(new Date().toISOString()) ?? "")) {
    return repPending === 1
      ? `; su plazo venció el ${day}`
      : `; el plazo del primero venció el ${day}`;
  }
  return repPending === 1
    ? `, a más tardar el ${day}`
    : `; el primero, a más tardar el ${day}`;
}

export const opsCollectionsCopy = {
  title: "Cobranza",
  subtitle: "Cobros mensuales de Boeltech a sus cuentas y la factura de cada cobro.",
  readOnly: "Solo lectura: puedes ver los cobros; registrar, cobrar o anular lo hace un owner.",
  issueManual: "Emitir cobro manual",
  emitterLink: "Emisor fiscal",
  exportCsv: "Exportar CSV",
  exportCsvBusy: "Exportando…",
  exportCsvDone: (n: number) => `CSV con ${n} ${plural(n, "cobro", "cobros")}`,
  exportCsvError: "No se pudo exportar el CSV",
  close: {
    title: (periodKey: string) => `Cierre de ${formatPeriodLong(periodKey)}`,
    monthLabel: "Mes:",
    monthAria: "Mes del cierre",
    loading: "Cargando el cierre…",
    error: "No se pudo cargar el cierre del mes.",
    steps: {
      issuance: "Emisión",
      autoCharge: "Cobro automático",
      manual: "Cobro manual",
      invoicing: "Facturación",
    },
    issuance: {
      notRan: "El cierre automático aún no corre para este mes.",
      line: (issued: number, firstIssuedAt: string | null, lastIssuedAt: string | null) =>
        issued === 0
          ? "No se emitió ningún cobro."
          : `${issued} ${plural(issued, "cobro emitido", "cobros emitidos")}${issuedRange(firstIssuedAt, lastIssuedAt)}.`,
      exceptionMeta: (name: string, reason: string, more: number) =>
        `${name} no se emitió: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}.${more > 0 ? ` Y ${more} más.` : ""}`,
      noExceptions: "Sin excepciones.",
      badgeExceptions: (n: number) => `${n} ${plural(n, "excepción", "excepciones")}`,
      badgeOk: "Completa",
      badgePending: "Pendiente",
      link: (n: number) => (n === 1 ? "Revisar excepción" : "Revisar excepciones"),
    },
    autoCharge: {
      line: (n: number, cents: number) =>
        n === 0 ? "Ningún cobro con tarjeta todavía." : `${n} ${plural(n, "cobrado", "cobrados")} con tarjeta · ${formatCollectionsCents(cents)}.`,
      meta: (failed: number, requiresAction: number, processing: number) => {
        const parts: string[] = [];
        if (failed) parts.push(`${failed} ${plural(failed, "rechazado", "rechazados")}`);
        if (requiresAction) parts.push(`${requiresAction} ${plural(requiresAction, "requiere", "requieren")} confirmación`);
        if (processing) parts.push(`${processing} en proceso`);
        return parts.length ? `${parts.join(" · ")}.` : "Sin rechazos.";
      },
      badgePending: (n: number) => `${n} sin cobrar`,
      badgePaused: (n: number) => `${n} en pausa`,
      metaPaused: (n: number) => `${n} sin cobrar: tarjeta en pausa.`,
      badgeOk: "Sin pendientes",
      link: (n: number) => (n === 1 ? "Ver el cobro" : `Ver los ${n}`),
    },
    manual: {
      line: (n: number, names: string[]) =>
        n === 0
          ? "Ningún cobro pendiente por transferencia."
          : `${n} ${plural(n, "cobro se paga", "cobros se pagan")} por transferencia: ${joinNames(names)}.`,
      carry: (invoices: number, accounts: number) =>
        invoices === 0
          ? "Sin vencidos de meses anteriores."
          : `Aparte ${plural(invoices, "sigue vencido", "siguen vencidos")} ${invoices} ${plural(invoices, "cobro", "cobros")} de meses anteriores (${accounts} ${plural(accounts, "cuenta", "cuentas")}).`,
      badgePending: (n: number) => `${n} ${plural(n, "pendiente", "pendientes")}`,
      badgeOk: "Sin pendientes",
      link: "Ver vencidos",
    },
    invoicing: {
      line: (cash: number, credit: number) =>
        cash + credit === 0
          ? "Ninguna factura timbrada todavía."
          : `${cash} ${plural(cash, "factura", "facturas")} de contado y ${credit} a crédito timbradas.`,
      meta: (attention: number, repPending: number, deadline: string | null) => {
        const parts: string[] = [];
        if (attention > 0) {
          parts.push(
            `${attention} ${plural(attention, "factura o nota espera", "facturas o notas esperan")} datos, revisión o reintento`,
          );
        }
        if (repPending > 0) {
          parts.push(
            `${repPending} ${plural(repPending, "complemento", "complementos")} de pago por timbrar${repDeadlineText(repPending, deadline)}`,
          );
        }
        return parts.length ? `${parts.join(" · ")}.` : "Sin facturas por atender.";
      },
      badgePending: (n: number) => `${n} por atender`,
      badgeByHand: (n: number) => `${n} ${plural(n, "pendiente", "pendientes")}`,
      byHandDue: (n: number, deadline: string, overdue: boolean) =>
        ` · ${n > 1 ? "el primero " : ""}${overdue ? "venció" : "vence"} el ${formatDeadlineDay(deadline)}${overdue ? " · hay que hacerlo hoy" : ""}`,
      badgeOk: "Al día",
      link: "Ver facturas por atender",
    },
  },
  aging: {
    title: "Antigüedad de saldos",
    total: (cents: number) => `Por cobrar ${formatCollectionsCents(cents)} MXN`,
    aria: "Antigüedad de saldos por tramo",
    buckets: {
      current: "Al corriente",
      d1_30: "1–30 días",
      d31_60: "31–60 días",
      d60_plus: "Más de 60 días",
    } satisfies Record<PlatformAgingBucketId, string>,
    count: (invoices: number, accounts: number, showAccounts: boolean) =>
      invoices === 0
        ? "ninguno"
        : `${invoices} ${plural(invoices, "cobro", "cobros")}${
            showAccounts ? ` · ${accounts} ${plural(accounts, "cuenta", "cuentas")}` : ""
          }`,
    toneLabel: "Vencido",
    error: "No se pudo cargar la antigüedad de saldos.",
  },
  views: {
    aria: "Vistas de cobros",
    labels: {
      to_collect: "Por cobrar",
      overdue: "Vencidos",
      exceptions: "Excepciones",
      cfdi_attention: "Facturas por atender",
      paid: "Pagados",
      all: "Todos",
    } satisfies Record<PlatformArView, string>,
    groupByAccount: "Agrupar por cuenta",
  },
  columns: {
    status: "Estado",
    account: "Cuenta y concepto",
    folio: "Folio de cobro",
    amount: "Monto",
    due: "Vence",
    how: "Cómo se cobra",
    invoice: "Factura",
    action: "Acción",
    more: "Más acciones",
  },
  openInvoice: "Ver factura",
  rowStatus: {
    danger: "Vencido",
    warn: "Por cobrar",
    ok: "Pagado",
    notice: "Sin emitir o anulado",
  },
  actions: {
    register_payment: "Registrar pago",
    open_subscription_billing: "Revisar cobro",
    charge_now: "Cobrar ahora",
    issue: "Emitir",
  } satisfies Record<PlatformArNextAction, string>,
  /** 1A legado: solo si la API todavía no envía `noticeAction`. */
  actionsOpenBilling: {
    requires_action: "Revisar confirmación",
    new_card: "Revisar tarjeta",
  },
  notice: {
    request_new_card: "Pedir nueva tarjeta",
    resend_payment_link: "Reenviar enlace de pago",
    notify: "Avisar al cliente",
    sending: "Enviando…",
    notNeeded: "Este cobro ya no necesita aviso.",
    noRecipients: "No hay a quién avisar. Agrega el correo de cobranza en la ficha de la cuenta.",
    failed: "No se pudo enviar el aviso. Intenta de nuevo.",
    wait: (iso: string) => `siguiente aviso: ${formatCollectionsNoticeAt(iso)}`,
    reservedCard: "Al cliente solo le pedimos otra tarjeta.",
    managedInStripe: "Se gestiona en Stripe.",
    confirmingRegister: {
      title: "Hay un cobro con tarjeta en curso",
      body: "Espera el resultado antes de registrar.",
    },
    requiresActionCharge: "El banco pide que el cliente confirme el pago. Reenvía el enlace de pago.",
    processingCharge: "sin respuesta de Stripe · consultando",
  },
  viewSubscription: "Ver ficha",
  viewCharge: "Ver cobro",
  more: {
    aria: (folio: string) => `Más acciones de ${folio}`,
    void: "Anular",
    subscription: "Ficha de la suscripción",
    account: "Ficha de la cuenta",
    notify: "Avisar al cliente",
  },
  group: {
    summary: (n: number, cents: number) => `${n} ${plural(n, "cobro", "cobros")} · ${formatCollectionsCents(cents)}`,
  },
  /** `withVoid`: «Anular» solo se menciona si el menú lo trae (owner y vista con cobros abiertos). */
  footer: (n: number, view: PlatformArView, cents: number | null, withVoid = true) => {
    const label = opsCollectionsCopyViewsLower[view];
    const money = cents != null ? ` · ${formatCollectionsCents(cents)} MXN` : "";
    const menu = withVoid ? "Anular y las fichas están en «···»." : "Las fichas están en «···».";
    return `${n} ${plural(n, "cobro", "cobros")} ${label}${money}. ${menu}`;
  },
  exceptions: {
    title: (periodKey: string) => `No emitidos en el cierre de ${formatPeriodLong(periodKey)}`,
    autoTitle: "Cobros con rechazo o por confirmar",
  },
  empty: {
    to_collect: { title: "Nada por cobrar", description: "No hay cobros abiertos con estos filtros." },
    overdue: { title: "Sin vencidos", description: "Ningún cobro abierto tiene días de atraso." },
    exceptions: {
      title: "Sin excepciones",
      description: "No hay cobros rechazados ni por confirmar, y el cierre emitió todo.",
    },
    cfdi_attention: {
      title: "Sin facturas por atender",
      description: "No hay facturas esperando datos ni en revisión.",
    },
    paid: { title: "Sin pagados", description: "No hay cobros pagados con estos filtros." },
    all: { title: "Sin cobros", description: "No hay cobros con estos filtros." },
  } satisfies Record<PlatformArView, { title: string; description: string }>,
  emptyFiltered: {
    title: "Nada con estos filtros",
    description: "Prueba otra cuenta, mes o folio de cobro, o limpia los filtros.",
    clear: "Limpiar filtros",
  },
  error: {
    title: "No se pudieron cargar los cobros",
    description: "Revisa la conexión e intenta de nuevo.",
    retry: "Reintentar",
  },
  loading: "Cargando cobros…",
  pagination: (page: number, total: number) => `Página ${page} de ${total}`,
  /** Rango estilo Cuentas: `from–to de total`. */
  paginationRange: (from: number, to: number, total: number) =>
    `${from}–${to} de ${total} ${plural(total, "cobro", "cobros")}`,
  prev: "Anterior",
  next: "Siguiente",
  filters: {
    toolbarAria: "Filtros de cobranza",
    account: "Cuenta",
    accountSearch: "Buscar cuenta",
    accountSearchPlaceholder: "Nombre o RFC",
    accountPlaceholder: "Todas las cuentas",
    accountLoading: "Buscando…",
    accountEmpty: "Sin cuentas con esa búsqueda",
    accountOption: (name: string, rfc: string | null) => (rfc ? `${name} · ${rfc}` : name),
    accountChip: (name: string) => `Cuenta: ${name}`,
    clearAccount: "Quitar filtro de cuenta",
    subscription: "Suscripción",
    subscriptionPlaceholder: "Todas las suscripciones",
    subscriptionOption: (product: string, subdomain: string) => `${product} · ${subdomain}`,
    subscriptionChip: (label: string) => `Suscripción: ${label}`,
    clearSubscription: "Quitar filtro de suscripción",
    /** Chip legacy cuando solo hay `tenant_id` sin cuenta (deep-link Hoy). */
    tenantLegacy: "Suscripción filtrada",
    clearTenant: "Quitar filtro de suscripción",
    period: "Mes de cobro",
    periodAll: "Todos los meses",
    periodChip: (periodKey: string) => `Mes: ${formatPeriodLong(periodKey)}`,
    clearPeriod: "Quitar mes",
    folio: "Buscar folio",
    folioPlaceholder: "TLXC-… o SAAS-…",
    folioChip: (q: string) => `Folio de cobro: ${q}`,
    clearFolio: "Quitar búsqueda de folio",
    clearAll: "Limpiar filtros",
    applyFolio: "Buscar",
  },
  csv: {
    headers: [
      "folio",
      "cuenta",
      "producto",
      "periodo",
      "plan",
      "subtotal",
      "iva",
      "total",
      "estado",
      "emitido",
      "vence",
      "pagado",
      "metodo_pago",
      "uuid",
      "factura_estado",
      "metodo_pago_sat",
      "forma_pago_sat",
    ],
    filename: (periodKey: string) => `cobros-saas-${periodKey}.csv`,
  },
};

/** D-10 (F3): la hoja «Emitir cobro manual» pide cuenta y suscripción cuando no viene filtrada. */
export const opsIssueTargetCopy = {
  search: "Buscar cuenta",
  searchPlaceholder: "Nombre o RFC",
  account: "Cuenta",
  accountPlaceholder: "Elige la cuenta",
  accountOption: (name: string, rfc: string | null) => (rfc ? `${name} · ${rfc}` : name),
  noAccounts: "Sin cuentas con esa búsqueda",
  loading: "Buscando cuentas…",
  subscription: "Suscripción",
  subscriptionPlaceholder: "Elige el producto a cobrar",
  subscriptionOption: (product: string, plan: string | null, subdomain: string) =>
    [product, plan, subdomain].filter(Boolean).join(" · "),
  /** Monto del mes sin cuenta ni suscripción elegidas (antes caía en «Sin datos de ese mes todavía»). */
  previewNeedsTarget: "Elige la cuenta y la suscripción para calcular el monto.",
};

/**
 * Registrar pago (F3 · artboard `RegistrarPago.dc.html`, RP1–RP3). Un pago recibido fuera de Stripe cubre
 * uno o varios cobros de la misma cuenta (puede incluir distintos productos).
 */
export const opsRegisterPaymentCopy = {
  title: "Registrar pago",
  subtitle: (account: string, rfc: string | null) =>
    [account, rfc, "pago recibido fuera de Stripe"].filter(Boolean).join(" · "),
  close: "Cerrar",
  cancel: "Cancelar",
  loading: "Cargando cobros de la cuenta…",
  error: "No se pudieron cargar los cobros de la cuenta.",
  retry: "Reintentar",
  empty: { title: "Sin cobros abiertos", description: "Esta cuenta no tiene cobros por cobrar." },
  noAccount: {
    title: "Esta suscripción no tiene cuenta",
    description: "Pide a soporte técnico que le asigne una para registrar el pago.",
  },
  invoicesLegend: "¿Qué cobros cubre este pago?",
  invoiceMeta: (periodLong: string, daysOverdue: number, dueDate: string | null) =>
    `${capitalize(periodLong)} · ${
      daysOverdue > 0
        ? `vencido ${daysOverdue} ${plural(daysOverdue, "día", "días")}`
        : dueDate
          ? `vence el ${formatCollectionsDate(dueDate)}`
          : "sin fecha de vencimiento"
    }`,
  selectedTotal: "Total seleccionado",
  selectedTotalValue: (cents: number) => `${formatCollectionsCents(cents)} MXN`,
  amount: "Monto recibido",
  amountMatches: "Coincide con el total seleccionado",
  amountMismatch: (cents: number) =>
    `Debe ser igual al total seleccionado (${formatCollectionsCents(cents)}). No se registran pagos parciales.`,
  amountInvalid: "Escribe un monto válido, por ejemplo 8,240.00",
  paidAt: "Fecha del pago",
  paidAtFuture: "La fecha del pago no puede ser futura",
  paidAtRequired: "Elige la fecha del pago",
  method: "Método",
  methods: {
    spei: "SPEI",
    manual: "Transferencia o depósito",
    card_external: "Tarjeta fuera de Stripe",
    other: "Otro",
  } satisfies Record<PlatformAccountPaymentMethod, string>,
  reference: {
    spei: {
      label: "Clave de rastreo SPEI",
      placeholder: "Ej. 2026112540014BMOV0000412345678",
      hint: "Aparece en el comprobante del banco. Sirve para conciliar.",
      invalid: "La clave de rastreo tiene de 18 a 30 letras o números.",
    },
    other: {
      label: "Referencia",
      placeholder: "Folio del depósito, autorización o nota del banco",
      hint: "Sirve para conciliar.",
    },
    optional: "opcional",
  },
  notes: "Nota interna",
  notesOptional: "opcional",
  /** Un cobro que el sistema no factura, en un depósito que también paga una factura a crédito. */
  externalCheck: {
    label: (folio: string | null) => `${folio ?? "Un cobro sin folio"} no tiene factura a crédito por fuera`,
    hint: "El sistema no factura este cobro. Si le hiciste una factura a crédito en otro lado, no marques esta casilla ni registres el pago.",
    /** Se facturó por fuera y el cierre no guardó si era de contado o a crédito. */
    closedHint:
      "Su factura se hizo por fuera y no guardamos si es de contado o a crédito. Si es a crédito, no marques esta casilla ni registres el pago.",
    error: (folio: string | null) => `Confirma que ${folio ?? "un cobro sin folio"} no tiene factura a crédito por fuera.`,
  },
  /** El depósito paga una factura a crédito hecha por fuera. */
  external: {
    title: "Falta un complemento hecho a mano",
    notSentBySystem: "El sistema no lo emite ni le avisa: envíale los datos.",
    notSentWithoutName: "El sistema no lo emite ni avisa a nadie: escribe quién lo hará y envíale los datos.",
    notSentWithoutNameOverdue: "El sistema no lo emite ni avisa a nadie: escribe quién lo hará y pídeselo hoy.",
    change: "Cambiar",
    showData: "Ver datos del complemento",
    responsible: {
      label: "Quién hará el complemento",
      hint: "Nombre de la persona.",
      error: "Escribe quién hará el complemento, de 3 a 120 caracteres.",
    },
    twoRfc: {
      title: "Revisa quién transfirió",
      body: "Si una sola empresa pagó las facturas de las dos, pídele que la próxima vez cada una haga su transferencia.",
    },
    consequence: {
      single:
        "El cobro pasa a Pagado. Su factura se hizo por fuera, así que su complemento de pago se hace a mano. Queda pendiente en Hoy hasta que captures su folio.",
      together: (charges: number, count: number) =>
        `Los ${charges} cobros pasan a Pagado. Como una factura se hizo por fuera, el sistema no emite complemento para ninguna de las ${count}: se hace uno solo a mano, con las ${count}. Queda pendiente en Hoy hasta que captures su folio.`,
      withCash: (d: {
        totalCents: number;
        complementCents: number;
        complementFolios: string;
        cashCents: number;
        cashFolio: string;
      }) =>
        ` El depósito de ${formatCollectionsCents(d.totalCents)} se reparte: complemento a mano por ${formatCollectionsCents(d.complementCents)} (${d.complementFolios}) y factura de contado por ${formatCollectionsCents(d.cashCents)} (${d.cashFolio}).`,
      perRfc: (d: {
        ownRfc: string;
        ownCents: number;
        externalRfc: string;
        externalCents: number;
        responsible: string;
      }) =>
        `Se hacen 2 complementos, uno por RFC: el sistema emite el de ${d.ownRfc} por ${formatCollectionsCents(d.ownCents)} y ${d.responsible} hace a mano el de ${d.externalRfc} por ${formatCollectionsCents(d.externalCents)}.`,
      cash: "El cobro pasa a Pagado. Su factura se hizo por fuera y es de contado: no lleva complemento.",
      /** Con una alerta que dice qué hacer con esa factura. */
      cashWithWarning: "El cobro pasa a Pagado.",
    },
    /** Factura de contado hecha por fuera que ya no corresponde al pago. Se registra igual. */
    cashWarning: {
      month: {
        title: "El pago llegó después del mes de la factura hecha por fuera",
        body: (deadline: string | null, overdue: boolean) => {
          const start = "Quien la hizo debe sustituirla por una a crédito y hacer su complemento";
          if (!deadline) return `${start}.`;
          const day = formatDeadlineDay(deadline);
          return overdue ? `${start} hoy: el plazo venció el ${day}.` : `${start} a más tardar el ${day}.`;
        },
      },
      form: {
        title: "El pago no tiene la misma forma que la factura hecha por fuera",
        body: "Quien la hizo debe sustituirla por otra de contado con la forma correcta.",
      },
    },
    joined: "Pago registrado y sumado al complemento pendiente.",
  },
  /** El depósito no se registró: arriba de la hoja, sin perder lo capturado. */
  rejection: {
    title: "No se registró el pago",
    /** El título ya lo dice. */
    body: (message: string) => message.replace(/^No se registró el pago\.\s*/, ""),
    held: (folio: string) =>
      `La factura de ${folio} está detenida. Resuélvela primero en el detalle del cobro y después registra este depósito completo.`,
    deadline: (day: string) =>
      `Si el depósito ya llegó, resuélvelo a más tardar el ${formatDeadlineDay(day)}: ese día vence el complemento.`,
    overdue:
      "Si el depósito ya llegó, resuélvelo hoy: el plazo del complemento ya venció. Al registrarlo, usa la fecha real del pago.",
    viewCharge: "Ver cobro",
    noFolio: "Un cobro sin folio",
    paused: {
      title: "La tarjeta quedó en pausa",
      body: (folios: string, n: number) =>
        `${folios} no se ${plural(n, "cobrará", "cobrarán")} a la tarjeta, para que el cliente no pague dos veces. ${plural(n, "Sigue", "Siguen")} por cobrar.`,
      /** Se rechazó solo porque la tarjeta estaba en curso. */
      waiting: (folios: string, n: number) =>
        `${folios} no se ${plural(n, "volverá", "volverán")} a cobrar a la tarjeta mientras tanto. ${plural(n, "Sigue", "Siguen")} por cobrar.`,
    },
    inFlight: {
      title: (folio: string) => `${folio} tiene un cobro con tarjeta en curso`,
      body: "Ese intento sigue, pero no habrá otro. Si pasa, queda registrado como pago con tarjeta y lo que se devuelve es el depósito.",
      paused: (folios: string, n: number) => ` ${folios} ${plural(n, "quedó", "quedaron")} en pausa.`,
    },
    failed: {
      title: (folio: string) => `No pudimos pausar ${folio}`,
      body: "La tarjeta podría cobrarlo. Intenta registrar otra vez; si vuelve a fallar, avisa hoy a soporte técnico.",
    },
  },
  /** La clave ya está en otro pago: ¿es el mismo depósito? */
  split: {
    question: "¿Es el mismo depósito?",
    questionError: "Elige si es el mismo depósito.",
    same: "Sí, agregar este cobro",
    other: "No, es otro depósito",
    otherCheck: "Es otro depósito",
    reason: {
      label: "¿Por qué es otro depósito?",
      hint: "Queda en Auditoría con tu nombre. El cliente no lo ve.",
      error: "Escribe por qué es otro depósito.",
    },
    join: (d: {
      folios: string;
      responsible: string | null;
      count: number;
      cents: number;
      deadline: string;
      overdue: boolean;
    }) => {
      const day = formatDeadlineDay(d.deadline);
      const total = `ahora son ${d.count} facturas por ${formatCollectionsCents(d.cents)}`;
      const ask = d.responsible ? "pídeselo hoy" : "hay que hacerlo hoy";
      const when = d.overdue ? `. El plazo venció el ${day}: ${ask}.` : `, a más tardar el ${day}.`;
      return d.responsible
        ? `${d.folios} se suma al complemento que hará ${d.responsible} a mano: ${total}${when}`
        : `${d.folios} se suma al complemento que se hace a mano: ${total}${when} Falta confirmar quién lo hace.`;
    },
    replaces: (folio: string) => ` El sistema ya no emitirá el de ${folio}.`,
  },
  consequence: {
    title: "Qué pasa al registrar",
    body: (n: number) =>
      `${n === 1 ? "El cobro pasa" : `Los ${n} cobros pasan`} a Pagado y queda en Auditoría con tu nombre.`,
    /** F12: aviso de complemento cuando hay facturas a crédito en la selección. */
    creditComplement: (n: number) =>
      n <= 0
        ? ""
        : n === 1
          ? " Su factura es a crédito: se emite un complemento de pago (forma 03 · transferencia) y se envía al correo de facturación."
          : ` Sus facturas son a crédito: se emite un complemento de pago por cada una (forma 03 · transferencia) y se envía al correo de facturación.`,
    /** Todas las facturas del depósito en un solo complemento. */
    singleComplement: (n: number) =>
      ` Sus facturas son a crédito: se emite un solo complemento de pago con las ${n} (forma 03 · transferencia) y se envía al correo de facturación.`,
    /** Una factura a crédito y un cobro que el sistema no factura. */
    splitWithoutInvoice: (d: {
      totalCents: number;
      complementCents: number;
      complementFolio: string;
      restCents: number;
      restFolio: string;
    }) =>
      ` El depósito de ${formatCollectionsCents(d.totalCents)} se reparte: complemento de pago por ${formatCollectionsCents(d.complementCents)} (${d.complementFolio}) y ${formatCollectionsCents(d.restCents)} para ${d.restFolio}, que queda pagado sin factura del sistema. Tu confirmación queda en Auditoría.`,
    stillSuspended: (products: string) => ` El acceso a ${products} sigue suspendido hasta que lo reactives.`,
    reactivates: (products: string) => ` El acceso a ${products} se reactiva al registrar.`,
    otherReason: (products: string) =>
      ` El acceso a ${products} sigue suspendido: se suspendió por otro motivo y se reactiva desde la ficha.`,
  },
  satPaymentForm: {
    label: "Forma de pago SAT",
    hint: "Va en la factura del cobro. Crédito 04 · Débito 28 · Efectivo 01 · otra del catálogo SAT. Obligatoria con esos dos métodos.",
    required: "Elige la forma de pago SAT.",
    onlyFor: "Solo aparece si eliges «Tarjeta fuera de Stripe» u «Otro»:",
  },
  errorsSatForm: {
    SAAS_PAYMENT_SAT_FORM_REQUIRED: "Falta la forma de pago SAT para este método.",
  } as Record<string, string>,
  reactivate: {
    label: (products: string) => `Reactivar el acceso a ${products} al registrar el pago`,
    users: (n: number | null) =>
      n == null
        ? "Los usuarios de la cuenta recuperan el acceso de inmediato."
        : n === 0
          ? "La suscripción no tiene usuarios activos."
          : `${n} ${plural(n, "usuario recupera", "usuarios recuperan")} el acceso de inmediato.`,
  },
  noneSelected: "Elige al menos un cobro.",
  submit: (cents: number) => `Registrar pago de ${formatCollectionsCents(cents)}`,
  submitting: "Registrando…",
  success: (n: number) => `Pago registrado: ${n} ${plural(n, "cobro pagado", "cobros pagados")}`,
  /** `products` = «Tlamx» / «Tlamx y [Producto B]»; null si la ficha no trae las suscripciones reactivadas. */
  successReactivated: (products: string | null) =>
    products ? `Se reactivó el acceso a ${products}.` : "Se reactivó el acceso.",
  errorTitle: "No se pudo registrar el pago",
  errors: {
    INVOICE_NOT_OPEN: "Uno o más cobros ya no están abiertos. Revisa la lista.",
    INVOICE_NOT_IN_ACCOUNT: "Uno o más cobros no son de esta cuenta.",
    AMOUNT_MISMATCH: "El monto no coincide con el total de los cobros seleccionados.",
    REFERENCE_REQUIRED: "Falta la clave de rastreo SPEI o no es válida.",
    PAYMENT_CONFLICT: "Otro movimiento cambió estos cobros mientras registrabas. Revisa la lista e intenta de nuevo.",
    /** D-3: la clave de esta apertura ya registró un pago con otra selección (p. ej. se perdió la respuesta). */
    IDEMPOTENCY_KEY_REUSED: "Este pago ya se registró con otros cobros. Vuelve a abrir Registrar pago.",
    PAID_AT_IN_FUTURE: "La fecha del pago no puede ser futura.",
  } as Record<string, string>,
};

/** Quitar la pausa de la tarjeta de un cobro. */
export const opsReleaseCardPauseCopy = {
  title: "Quitar la pausa de la tarjeta",
  consequence: {
    title: "Qué pasa al quitarla",
    body: "Este cobro se puede volver a cobrar a la tarjeta, también en automático. No cambian el monto ni el vencimiento.",
  },
  risk: {
    title: "Si el depósito llegó y no se devolvió, el cliente pagaría dos veces",
    body: "Revisa el banco antes de quitarla.",
  },
  reason: {
    label: "¿Por qué la quitas?",
    hint: "Queda en Auditoría con tu nombre. El cliente no lo ve.",
    error: "Escribe por qué la quitas.",
  },
  confirm: {
    label: "Revisé el banco: el depósito se devolvió o nunca llegó.",
    error: "Confirma que revisaste el banco.",
  },
  back: "Volver",
  submit: "Quitar la pausa",
  success: (folio: string) => ({
    title: "Pausa quitada",
    description: `La tarjeta ya puede cobrar ${folio}.`,
  }),
  stillPaused: "La tarjeta sigue en pausa por la transferencia que avisó el cliente.",
  networkError: "No se guardó. Intenta de nuevo.",
};

const opsCollectionsCopyViewsLower: Record<PlatformArView, string> = {
  to_collect: "por cobrar",
  overdue: "vencidos",
  exceptions: "en excepción",
  cfdi_attention: "con factura por atender",
  paid: "pagados",
  all: "en total",
};
