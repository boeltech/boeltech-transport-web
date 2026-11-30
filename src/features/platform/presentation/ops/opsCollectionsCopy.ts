/**
 * Copy de Cobranza (pedido 2026-11-25-consola-hoy-y-cobranza · F2, artboard `Cobranza.dc.html`).
 * C1 cierre en 3 pasos · C2 antigüedad · C3 vistas · C4 fila con «Cómo se cobra» · C5 una acción.
 * 1A (CEO 2026-11-30): sin acciones que manden correo al cliente («Pedir nueva tarjeta» y
 * «Reenviar enlace de pago» abren la ficha de la suscripción). 2A: sin reintentos automáticos.
 */
import type {
  PlatformAgingBucketId,
  PlatformArNextAction,
  PlatformArView,
  PlatformCollectionRow,
} from "../../domain/collections";
import { failureLabel, formatTodayTime } from "./opsTodayCopy";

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

/** «2026-10» → «octubre 2026» */
export function formatPeriodLong(periodKey: string): string {
  const [y, m] = periodKey.split("-").map(Number);
  if (!y || !m) return periodKey;
  return new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(y, m - 1, 15)))
    .replace(" de ", " ");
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

export type CollectionsTone = "muted" | "warn" | "danger" | "ok";

/** Columna «Cómo se cobra»: modo + nota (motivo del rechazo, confirmación, tarjeta). */
export function collectionCell(row: PlatformCollectionRow): { method: string; note: string; tone: CollectionsTone } {
  if (row.status === "paid") {
    const m = row.lastPayment?.method;
    return {
      method: m === "stripe" ? "Automático · Stripe" : `Manual${m ? ` · ${PAYMENT_METHOD_LABEL[m] ?? m}` : ""}`,
      note: row.paidAt ? `pagado el ${formatShortDay(row.paidAt)}` : "pagado",
      tone: "muted",
    };
  }
  if (row.status === "void") return { method: "—", note: "anulado", tone: "muted" };
  if (row.status === "draft") return { method: "—", note: "borrador, sin emitir", tone: "muted" };
  const c = row.collection;
  const a = c.lastAttempt;
  if (c.mode === "manual") {
    if (a?.outcome === "failed") {
      return { method: "Manual", note: `rechazado: ${failureLabel(a.failureCode)} · sin tarjeta guardada`, tone: "danger" };
    }
    return { method: "Manual", note: "sin tarjeta guardada", tone: "muted" };
  }
  switch (a?.outcome) {
    case "failed":
      return { method: "Automático · Stripe", note: `rechazado: ${failureLabel(a.failureCode)}`, tone: "danger" };
    case "requires_action":
      return { method: "Automático · Stripe", note: "requiere confirmación del cliente", tone: "warn" };
    case "processing":
      return { method: "Automático · Stripe", note: "cobro en proceso", tone: "muted" };
    default:
      return { method: "Automático · Stripe", note: "tarjeta guardada", tone: "muted" };
  }
}

/** Sub-línea de «Vence». */
export function dueNote(row: PlatformCollectionRow, now: Date): { text: string; tone: CollectionsTone } {
  if (row.status !== "open") return { text: "", tone: "muted" };
  if (row.daysOverdue > 0) {
    return { text: `vencido ${row.daysOverdue} ${plural(row.daysOverdue, "día", "días")}`, tone: "danger" };
  }
  const due = parse(row.dueDate);
  if (!due) return { text: "sin fecha", tone: "muted" };
  const days = Math.ceil((due.getTime() - now.getTime()) / 86_400_000);
  if (days <= 0) return { text: "vence hoy", tone: "warn" };
  return { text: `en ${days} ${plural(days, "día", "días")}`, tone: "muted" };
}

export const opsCollectionsCopy = {
  title: "Cobranza",
  subtitle: "Cobros mensuales de Boeltech a sus cuentas. No son CFDI de transporte.",
  readOnly: "Solo lectura: puedes ver los cobros; registrar, cobrar o anular lo hace un owner.",
  issueManual: "Emitir cobro manual",
  issueManualHint: "Filtra por una cuenta para emitir un cobro manual.",
  exportCsv: "Exportar CSV para CFDI",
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
    },
    issuance: {
      notRan: "El cierre automático aún no corre para este mes.",
      line: (issued: number, issuedAt: string | null, auto: boolean) =>
        issued === 0
          ? "No se emitió ningún cobro."
          : `${issued} ${plural(issued, "cobro emitido", "cobros emitidos")}${auto ? (issued === 1 ? " solo" : " solos") : ""}${
              issuedAt ? ` el ${formatShortDay(issuedAt)} a las ${formatTodayTime(issuedAt)}` : ""
            }.`,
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
      paid: "Pagados",
      all: "Todos",
    } satisfies Record<PlatformArView, string>,
    groupByAccount: "Agrupar por cuenta",
  },
  columns: {
    status: "Estado",
    account: "Cuenta y concepto",
    folio: "Folio",
    amount: "Monto",
    due: "Vence",
    how: "Cómo se cobra",
    action: "Acción",
  },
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
  /** 1A: según el caso, la ficha resuelve «Pedir nueva tarjeta» o «Reenviar enlace». */
  actionsOpenBilling: {
    requires_action: "Revisar confirmación",
    new_card: "Revisar tarjeta",
  },
  viewSubscription: "Ver ficha",
  more: {
    aria: (folio: string) => `Más acciones de ${folio}`,
    void: "Anular",
    subscription: "Ficha de la suscripción",
    account: "Ficha de la cuenta",
  },
  group: {
    summary: (n: number, cents: number) => `${n} ${plural(n, "cobro", "cobros")} · ${formatCollectionsCents(cents)}`,
  },
  footer: (n: number, view: PlatformArView, cents: number | null) => {
    const label = opsCollectionsCopyViewsLower[view];
    const money = cents != null ? ` · ${formatCollectionsCents(cents)} MXN` : "";
    return `${n} ${plural(n, "cobro", "cobros")} ${label}${money}. Anular y las fichas están en «···».`;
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
    paid: { title: "Sin pagados", description: "No hay cobros pagados con estos filtros." },
    all: { title: "Sin cobros", description: "No hay cobros con estos filtros." },
  } satisfies Record<PlatformArView, { title: string; description: string }>,
  error: {
    title: "No se pudieron cargar los cobros",
    description: "Revisa la conexión e intenta de nuevo.",
    retry: "Reintentar",
  },
  loading: "Cargando cobros…",
  pagination: (page: number, total: number) => `Página ${page} de ${total}`,
  prev: "Anterior",
  next: "Siguiente",
  filters: {
    tenant: "Cuenta filtrada",
    clearTenant: "Quitar filtro de cuenta",
    period: (periodKey: string) => `Mes: ${formatPeriodLong(periodKey)}`,
    clearPeriod: "Quitar mes",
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
    ],
    filename: (periodKey: string) => `cobros-saas-${periodKey}.csv`,
  },
};

const opsCollectionsCopyViewsLower: Record<PlatformArView, string> = {
  to_collect: "por cobrar",
  overdue: "vencidos",
  exceptions: "en excepción",
  paid: "pagados",
  all: "en total",
};
