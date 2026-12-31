/**
 * Copy de Hoy (pedido 2026-11-25-consola-hoy-y-cobranza · F1, artboard `Hoy.dc.html`).
 * H4: cada pendiente en una frase con producto y monto, sin códigos.
 * 1A (CEO 2026-11-30): sin acciones que manden correo al cliente.
 */
import { saasCfdiAttentionText } from "@shared/saas-cfdi";
import type {
  PlatformTodayAction,
  PlatformTodayItem,
  PlatformTodayQueueId,
  PlatformTodayUpcoming,
} from "../../domain/today";

const TZ = "America/Mexico_City";

function parse(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** «22 nov» */
export function formatTodayShortDate(iso: string | null | undefined): string {
  const d = parse(iso);
  if (!d) return "—";
  return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: TZ })
    .format(d)
    .replace(".", "");
}

/** «01 dic» — columna de fecha de Próximos 7 días (día a 2 dígitos para alinear en mono). */
export function formatTodayDayColumn(iso: string | null | undefined): string {
  const short = formatTodayShortDate(iso);
  return /^\d\s/.test(short) ? `0${short}` : short;
}

/** «miércoles 25 de noviembre» (sin la coma que Intl pone tras el día de la semana) */
export function formatTodayLongDate(d: Date): string {
  return new Intl.DateTimeFormat("es-MX", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: TZ,
  })
    .format(d)
    .replace(",", "");
}

/** «19:42» */
export function formatTodayTime(iso: string): string {
  const d = parse(iso);
  if (!d) return iso;
  return new Intl.DateTimeFormat("es-MX", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: TZ,
  }).format(d);
}

const DAY_KEY = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** Mismo día natural en Ciudad de México. */
function isSameMexicoCityDay(a: Date, b: Date): boolean {
  return DAY_KEY.format(a) === DAY_KEY.format(b);
}

/** F4 (V4 F-7): «hoy 10:42» si fue hoy (CDMX); si no, «el 24 nov». */
export function formatTodaySentAt(iso: string | null | undefined, now: Date = new Date()): string | null {
  const d = parse(iso);
  if (!d) return null;
  return isSameMexicoCityDay(d, now) ? `hoy ${formatTodayTime(iso!)}` : `el ${formatTodayShortDate(iso)}`;
}

/** «2026-09» → «septiembre» */
export function monthName(periodKey: string): string {
  const [y, m] = periodKey.split("-").map(Number);
  if (!y || !m) return periodKey;
  return new Intl.DateTimeFormat("es-MX", { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(y, m - 1, 15)),
  );
}

/** «2026-10» → «octubre 2026» */
export function formatPeriodLong(periodKey: string): string {
  const [y, m] = periodKey.split("-").map(Number);
  if (!y || !m) return periodKey;
  return new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(y, m - 1, 15)))
    .replace(" de ", " ");
}

/** Compacto para KPI ($36.6k); las filas usan OpsMoneyAmount. */
export function formatCompactCents(cents: number): string {
  const pesos = cents / 100;
  if (Math.abs(pesos) >= 1000) {
    const k = pesos / 1000;
    const rounded = Math.abs(k) >= 100 ? Math.round(k) : Math.round(k * 10) / 10;
    return `$${rounded}k`;
  }
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(pesos);
}

/** Monto exacto sin centavos (Saldo vencido, «Vence cobro · $3,480»). */
export function formatWholeCents(cents: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    minimumFractionDigits: 0,
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(cents / 100);
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

function joinList(parts: string[]): string {
  if (parts.length <= 1) return parts.join("");
  return `${parts.slice(0, -1).join(", ")} y ${parts[parts.length - 1]}`;
}

/** Motivo de rechazo de Stripe (`last_payment_error.code`) en lenguaje llano. */
const FAILURE_LABEL: Record<string, string> = {
  expired_card: "tarjeta vencida",
  card_declined: "el banco rechazó la tarjeta",
  insufficient_funds: "fondos insuficientes",
  incorrect_cvc: "CVC incorrecto",
  incorrect_number: "número de tarjeta incorrecto",
  processing_error: "error al procesar el cobro",
  authentication_required: "el banco pide autenticación",
  card_velocity_exceeded: "la tarjeta superó su límite de cobros",
  lost_card: "tarjeta reportada como perdida",
  stolen_card: "tarjeta reportada como robada",
};

export function failureLabel(code: string | null | undefined): string {
  if (!code) return "sin motivo informado";
  return FAILURE_LABEL[code] ?? `motivo de Stripe: ${code}`;
}

/** F8: motivos de consola por `failure_reason_key`. Nunca muestra el código si hay clave. */
const FAILURE_REASON_LABEL: Record<string, string> = {
  insufficient_funds: "fondos insuficientes",
  expired_card: "tarjeta vencida",
  incorrect_number: "número incorrecto",
  lost_card: "reportada como perdida",
  stolen_card: "reportada como robada",
  fraudulent: "posible fraude",
  card_not_supported: "tarjeta no admitida",
  authorization_revoked: "autorización revocada",
  processing_error: "error del banco",
  no_reason: "el banco no dio motivo",
  not_received: "Stripe no recibió el cobro",
};

export function failureReasonLabel(
  key: string | null | undefined,
  code?: string | null,
): string {
  if (key && FAILURE_REASON_LABEL[key]) return FAILURE_REASON_LABEL[key];
  return failureLabel(code);
}

export function isReservedCardFailure(key: string | null | undefined): boolean {
  return key === "lost_card" || key === "stolen_card" || key === "fraudulent";
}

function hoursUntil(iso: string | null | undefined, now: Date): number | null {
  const d = parse(iso);
  if (!d) return null;
  return Math.max(0, Math.round((d.getTime() - now.getTime()) / 3_600_000));
}

export const opsTodayCopy = {
  title: "Hoy",
  subtitle: (date: Date, pending: number, accounts: number) => {
    const day = formatTodayLongDate(date);
    const cap = day.charAt(0).toUpperCase() + day.slice(1);
    if (pending === 0) return `${cap} · sin pendientes`;
    return `${cap} · ${pending} ${plural(pending, "pendiente", "pendientes")} en ${accounts} ${plural(accounts, "cuenta", "cuentas")}`;
  },
  updatedAt: (iso: string) => `Actualizado ${formatTodayTime(iso)}`,
  reload: "Recargar",
  kpiAria: "Indicadores del negocio",
  kpi: {
    mrr: {
      label: "Ingreso recurrente mensual",
      caption: (prev: { periodKey: string; billedCents: number } | null) =>
        prev
          ? `Facturado en ${monthName(prev.periodKey)}: ${formatCompactCents(prev.billedCents)}`
          : "Suscripciones activas",
    },
    accounts: {
      label: "Cuentas",
      caption: (active: number, trialing: number, suspended: number) =>
        `${active} ${plural(active, "activa", "activas")} · ${trialing} en prueba · ${suspended} ${plural(suspended, "suspendida", "suspendidas")}`,
    },
    overdue: {
      label: "Saldo vencido",
      caption: (accounts: number, oldestDays: number) =>
        accounts === 0
          ? "Sin cobros vencidos"
          : `${accounts} ${plural(accounts, "cuenta", "cuentas")} · el más antiguo, ${oldestDays} ${plural(oldestDays, "día", "días")}`,
      toneLabel: "Vencido",
    },
    collected: {
      label: (periodKey: string) => `Cobrado en ${monthName(periodKey)}`,
      caption: (expectedCents: number, cents: number) =>
        expectedCents > 0
          ? `de ${formatCompactCents(expectedCents)} esperado · ${Math.round((cents / expectedCents) * 100)} %`
          : "Sin cobros emitidos este mes",
    },
  },
  glossary: {
    cuentas:
      "Clientes con al menos una suscripción viva. Una cuenta con dos productos cuenta una vez en el total y una vez en cada producto.",
    cobrado:
      "Pagos registrados este mes (Stripe o manuales) contra lo emitido en el mes. Factura SaaS · no es CFDI de transporte.",
  },
  requiresAction: "Requiere acción",
  byUrgency: "ordenado por urgencia",
  emptyQueues: (titles: string[]) => `Sin pendientes en: ${titles.join(" · ")}`,
  allClear: "Nada requiere acción ahora.",
  queues: {
    overdue: "Cobro vencido",
    auto_charge_failed: "Cobro automático rechazado",
    external_complement: "Complementos por hacer a mano",
    suspended: "Suspendidas",
    health_low: "Salud baja",
    due_soon: "Por vencer en 7 días",
    activation: "Activación pendiente",
    trial_ending: "Pruebas por terminar",
    usage_near_limit: "Uso cerca del límite",
    to_issue: "Cobros por emitir",
    no_plan: "Cuentas sin plan",
    cfdi_attention: "Facturas por atender",
  } satisfies Record<PlatformTodayQueueId, string>,
  actions: {
    register_payment: "Registrar pago",
    open_subscription_billing: "Revisar cobro",
    resend_invitation: "Reenviar invitación",
    open_account: "Ver ficha",
    open_subscription: "Ver ficha",
    open_usage: "Ver uso",
    open_collections: "Ver en Cobranza",
    capture_external_folio: "Capturar folio",
  } satisfies Record<PlatformTodayAction, string>,
  /** Soporte ve los datos del complemento; no captura. */
  viewExternalComplement: "Ver datos",
  /** F16: CTA de la cola facturas por atender. */
  cfdiAttentionAction: (reason: string | undefined) =>
    reason === "waiting_receiver" ? "Completar datos" : "Ver en Cobranza",
  upcomingTitle: "Próximos 7 días",
  upcomingEmpty: "Nada programado en los próximos 7 días.",
  upcoming: {
    invitation_expires: () => "Expira invitación",
    trial_ends: () => "Termina prueba",
    external_complement_due: () => "Vence un complemento a mano",
    /** F4 (V4 F-6): «Vence SAAS-2610-0042 · $3,480». */
    invoice_due: (amount: string | null, folio?: string | null) => {
      const head = folio ? `Vence ${folio}` : "Vence cobro";
      return amount ? `${head} · ${amount}` : head;
    },
    renewals: (n: number) => `${plural(n, "Renueva", "Renuevan")} ${n} ${plural(n, "suscripción", "suscripciones")}`,
  },
  renewalsWho: "Fin de periodo",
  /** F4 (V4 F-9): «Cobro automático · $27.9k»; mixto: «20 de 28 con cobro automático · $27.9k». */
  renewalsHow: (u: Pick<PlatformTodayUpcoming, "count" | "amountCents" | "collectionMode" | "autoChargeCount">) => {
    if (u.amountCents == null || !u.collectionMode) return "Fin de periodo";
    const amount = formatCompactCents(u.amountCents);
    if (u.collectionMode === "auto_stripe") return `Cobro automático · ${amount}`;
    if (u.collectionMode === "manual") return `Cobro manual · ${amount}`;
    return `${u.autoChargeCount ?? 0} de ${u.count} con cobro automático · ${amount}`;
  },
  byProductTitle: "Por producto",
  byProductColumns: { product: "Producto", accounts: "Cuentas", mrr: "Ingreso", atRisk: "En riesgo" },
  byProductNote: "Una cuenta con dos productos cuenta en ambos renglones.",
  error: {
    title: "No se pudo cargar Hoy",
    description: "No pudimos cargar Hoy. Intenta de nuevo.",
    retry: "Reintentar",
  },
  loading: "Cargando Hoy…",
};

/** Frase del pendiente (H4). `productName` resuelve código → nombre del manifiesto. */
export function todayItemReason(
  queue: PlatformTodayQueueId,
  item: PlatformTodayItem,
  productName: (code: string) => string,
  now: Date = new Date(),
): string {
  const f = item.facts;
  switch (queue) {
    case "overdue": {
      const n = f.invoiceCount ?? 0;
      if (n === 0) return "Suscripción con cobro pendiente";
      const months = joinList((f.periodKeys ?? []).map(formatPeriodLong));
      const days = f.daysOverdue ?? 0;
      const head =
        n === 1
          ? `Cobro de ${months} vencido hace ${days} ${plural(days, "día", "días")}`
          : `${n} cobros de ${months} vencidos hace ${days} ${plural(days, "día", "días")}`;
      const products =
        item.productCodes.length > 1 ? ` (${joinList(item.productCodes.map(productName))})` : "";
      const cut = f.accessSuspendedAt
        ? ` · acceso a ${productName(item.productCode)} suspendido el ${formatTodayShortDate(f.accessSuspendedAt)}`
        : "";
      return `${head}${products}${cut}`;
    }
    case "auto_charge_failed": {
      // F4 (V4 F-6): «· SAAS-2610-0027 vence el 30 nov».
      const folio = f.invoiceFolios?.[0];
      const due = f.dueDate
        ? ` · ${folio ? `${folio} vence` : "vence"} el ${formatTodayShortDate(f.dueDate)}`
        : "";
      if (f.autoChargeOutcome === "requires_action") {
        return `El cobro con tarjeta espera confirmación del cliente${due}`;
      }
      return `Stripe rechazó el cobro (${failureReasonLabel(f.failureReasonKey, f.failureCode)})${due}`;
    }
    case "due_soon": {
      const mode = f.collectionMode === "auto_stripe" ? "cobro automático con Stripe" : "cobro manual";
      // F4 (V4 F-6): «SAAS-2610-0042 vence el 30 nov · cobro manual».
      const folio = f.invoiceFolios?.[0];
      return folio
        ? `${folio} vence el ${formatTodayShortDate(f.dueDate)} · ${mode}`
        : `Vence el ${formatTodayShortDate(f.dueDate)} · ${mode}`;
    }
    case "suspended":
      return f.accessSuspendedAt
        ? `Acceso suspendido el ${formatTodayShortDate(f.accessSuspendedAt)}`
        : "Acceso suspendido";
    case "health_low":
      return `Salud ${f.healthScore ?? "—"} de 100 · menos de 40 se considera en riesgo`;
    case "activation": {
      if (f.invitationStatus === "email_failed") return "No se pudo enviar la invitación al admin";
      if (f.invitationStatus === "expired") return "La invitación al admin expiró";
      const h = hoursUntil(f.invitationExpiresAt, now);
      if (h == null) return "El admin no ha activado su acceso";
      // F4 (V4 F-7): «Invitación reenviada hoy 10:42 · expira en 41 h».
      const sent = f.invitationResent ? formatTodaySentAt(f.invitationLastSentAt, now) : null;
      if (sent) {
        const left = h <= 48 ? `expira en ${h} h` : `expira el ${formatTodayShortDate(f.invitationExpiresAt)}`;
        return `Invitación reenviada ${sent} · ${left}`;
      }
      return h <= 48
        ? `El admin no ha abierto la invitación · expira en ${h} h`
        : `El admin no ha abierto la invitación · expira el ${formatTodayShortDate(f.invitationExpiresAt)}`;
    }
    case "trial_ending": {
      const trips = f.tripCount ?? 0;
      const tripsText = `${trips} ${plural(trips, "viaje", "viajes")}`;
      // F4 (V4 F-8): «9 viajes y 14 facturas en la prueba».
      const invoices = f.trialInvoiceCount;
      const activity =
        invoices != null ? `${tripsText} y ${invoices} ${plural(invoices, "factura", "facturas")}` : tripsText;
      return `Termina el ${formatTodayShortDate(f.trialEndsAt)} · ${activity} en la prueba`;
    }
    case "usage_near_limit":
      return `Timbres CFDI al ${f.quotaPct ?? 0} %`;
    case "to_issue": {
      const months = joinList((f.periodKeys ?? []).map(formatPeriodLong));
      return months ? `Cobro de ${months} en borrador` : "Cobro en borrador";
    }
    case "no_plan":
      return "Sin plan asignado";
    case "cfdi_attention": {
      if (f.reason === "csd_expiring" || f.reason === "csd_expired") {
        return "El CSD del emisor vence pronto o ya venció";
      }
      const waiting = f.reason === "waiting_receiver" || f.cfdiStatus === "blocked_receiver";
      const inReview = f.reason === "in_review" || f.cfdiStatus === "in_review";
      const cancelWaiting = f.reason === "cancel_waiting" || f.cfdiStatus === "cancel_pending";
      const text = saasCfdiAttentionText({
        // `rep_pending` sin tipo viene de un API que solo mandaba complementos.
        documentKind: f.cfdiKind ?? (f.reason === "rep_pending" ? "P" : null),
        chargeFolio: f.invoiceFolios?.[0],
        reason: waiting
          ? "waiting_receiver"
          : inReview
            ? "in_review"
            : cancelWaiting
              ? "cancel_waiting"
              : f.reason === "credit_note_retry"
                ? "retrying"
                : f.reason === "charge_pending" || f.reason === "original_check"
                  ? f.reason
                  : "pending",
        holdReason: f.holdReason,
        error: { kind: f.lastErrorKind, code: f.lastErrorCode },
      });
      return text;
    }
    default:
      return "";
  }
}
