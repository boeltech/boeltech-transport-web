/**
 * Copy llano FS8 para status_view (consola + «Tu plan»).
 * Pedido 2026-12-01-saas-cfdi-cobros · F4 · SDD §6.1.
 */
import type {
  SaasCfdiArAddon,
  SaasCfdiHoldReason,
  SaasCfdiStatusView,
  SaasCfdiTenantAddon,
} from "./types";

const TZ = "America/Mexico_City";

const LABEL: Record<SaasCfdiStatusView, string> = {
  waiting_receiver: "Esperando datos",
  emitting: "Emitiendo",
  invoiced_cash: "Facturado · contado",
  credit_open: "Factura a crédito",
  invoiced_credit: "Facturado · a crédito",
  in_review: "En revisión",
  with_credit_note: "Con nota de crédito",
  cancelled: "Factura cancelada",
  cancelling: "Cancelando",
  invoiced_externally: "Facturado por fuera",
  no_invoice: "Sin factura",
};

/**
 * Tenant «Tu plan» FS8 / P1.3: badge corto; modalidad en hint (segunda línea).
 * Consola mantiene LABEL compuesto donde aplica.
 */
const TENANT_LABEL: Record<SaasCfdiStatusView, string> = {
  ...LABEL,
  invoiced_cash: "Facturado",
  invoiced_credit: "Facturado",
  invoiced_externally: "Facturado",
};

export type SaasCfdiCopyAudience = "console" | "tenant";

export function saasCfdiStatusLabel(
  statusView: SaasCfdiStatusView,
  audience: SaasCfdiCopyAudience = "console",
): string {
  return audience === "tenant" ? TENANT_LABEL[statusView] : LABEL[statusView];
}

/** Tono visual de la columna / badge. */
export function saasCfdiStatusTone(
  statusView: SaasCfdiStatusView,
): "muted" | "warn" | "danger" | "ok" {
  switch (statusView) {
    case "waiting_receiver":
    case "emitting":
    case "cancelling":
      return "warn";
    case "in_review":
      return "danger";
    case "cancelled":
      return "danger";
    case "invoiced_cash":
    case "invoiced_credit":
    case "with_credit_note":
    case "invoiced_externally":
      return "ok";
    case "credit_open":
    case "no_invoice":
    default:
      return "muted";
  }
}

function formatShortDay(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("es-MX", {
    day: "2-digit",
    month: "short",
    timeZone: TZ,
  }).formatToParts(d);
  const day = parts.find((p) => p.type === "day")?.value ?? "";
  const month = (parts.find((p) => p.type === "month")?.value ?? "").replace(/\./g, "").toLowerCase();
  return `${day} ${month}`.trim();
}

/** «TLX 987» desde series + folio. */
export function formatSaasCfdiSeriesFolio(
  series: string | null | undefined,
  folio: number | null | undefined,
): string | null {
  if (!series || folio == null) return null;
  return `${series} ${folio}`;
}

/**
 * Familia timbrada (Q1=A / PRD D.1): Serie·Folio visible al tenant solo aquí.
 * Defensa UI aunque el API ya filtre pre-timbre.
 */
export function isSaasCfdiStampedStatusView(
  statusView: SaasCfdiStatusView,
): boolean {
  switch (statusView) {
    case "invoiced_cash":
    case "credit_open":
    case "invoiced_credit":
    case "with_credit_note":
    case "cancelled":
    case "cancelling":
      return true;
    default:
      return false;
  }
}

/** Etiqueta informativa de la consola: sin acción ni aviso «por atender». */
export const SAAS_CFDI_PAID_BEFORE_INVOICE_LABEL = "Pagada antes de facturar";

const NOTE_MISSING: Record<string, string> = {
  missing_fiscal_receiver: "faltan datos fiscales",
  legal_name: "falta razón social",
  rfc: "falta RFC",
  postal_code: "falta código postal",
  tax_regime: "falta régimen fiscal",
  billing_email: "falta correo de facturación",
  cfdi_use: "falta uso CFDI",
};

function noteMissingLabel(code: string): string {
  if (NOTE_MISSING[code]) return NOTE_MISSING[code];
  if (code.startsWith("missing_")) {
    const field = code.replace(/^missing_/, "");
    return NOTE_MISSING[field] ?? `falta ${field.replace(/_/g, " ")}`;
  }
  return code.replace(/_/g, " ");
}

/** Sublínea de un comprobante retenido (solo consola). */
const HOLD_NOTE: Record<SaasCfdiHoldReason, string> = {
  account_not_enabled: "en espera: facturación sin activar para esta cuenta",
  before_account_start:
    "en espera: el cobro es anterior al inicio de facturación de la cuenta",
};

/** Códigos de «En revisión» con texto propio en Cobranza. */
const IN_REVIEW_NOTE: Record<string, string> = {
  CHARGE_RESULT_UNKNOWN: "Stripe no confirmó el cobro",
  ORIGINAL_CANCELLED_UNCONFIRMED: "la anterior ya está cancelada en el SAT",
};

function capitalizeNote(text: string): string {
  if (!text) return text;
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/**
 * Sublínea de la columna Factura (consola) o de «Cargos y facturas» (tenant).
 * Consola: puede mencionar folio / PAC / desde cuándo. Tenant: sin códigos SAT ni UUID.
 */
export function saasCfdiStatusNote(
  addon:
    | Pick<
        SaasCfdiArAddon,
        | "statusView"
        | "series"
        | "folio"
        | "note"
        | "noInvoiceReason"
        | "holdReason"
        | "externalUuid"
      >
    | SaasCfdiTenantAddon,
  audience: SaasCfdiCopyAudience = "console",
): string {
  const seriesFolio = formatSaasCfdiSeriesFolio(addon.series, addon.folio);
  const note = "note" in addon ? addon.note : null;
  const since = note?.since ? formatShortDay(note.since) : "";
  const hold = audience === "console" && "holdReason" in addon ? addon.holdReason : null;

  if (audience === "tenant" && "complementOnRequest" in addon && addon.complementOnRequest) {
    return "Si necesitas el complemento de pago, escríbenos.";
  }

  switch (addon.statusView) {
    case "waiting_receiver": {
      if (hold) return HOLD_NOTE[hold];
      const what = note?.code ? noteMissingLabel(note.code) : "faltan datos fiscales";
      const tenantWhat = audience === "tenant" ? capitalizeNote(what) : what;
      return since ? `${tenantWhat} · desde ${since}` : tenantWhat;
    }
    case "in_review": {
      if (audience === "tenant") {
        return "Aún no se emite; la revisamos";
      }
      const code = note?.code
        ? (IN_REVIEW_NOTE[note.code] ?? note.code.replace(/_/g, " "))
        : "respuesta del PAC";
      return since ? `${code} · desde ${since}` : code;
    }
    case "emitting":
      if (audience === "tenant") return "En proceso";
      if (hold) return HOLD_NOTE[hold];
      return note?.code === "CHARGE_RESULT_PENDING"
        ? "espera a que termine un cobro con tarjeta"
        : "en cola de timbrado";
    case "invoiced_cash":
      if (audience === "tenant") {
        return "De contado";
      }
      if (seriesFolio && since) return `${seriesFolio} · emitida ${since}`;
      if (seriesFolio) return seriesFolio;
      return since ? `emitida ${since}` : "";
    case "invoiced_credit":
      if (audience === "tenant") {
        return "A crédito";
      }
      if (seriesFolio && since) return `${seriesFolio} · emitida ${since}`;
      if (seriesFolio) return seriesFolio;
      return since ? `emitida ${since}` : "";
    case "credit_open":
      // PRD D5 / D3: tenant note ≠ eco Serie·Folio; cargo cobrado ≠ REP.
      if (audience === "tenant") {
        return "Falta complemento de pago";
      }
      if (seriesFolio && since) return `${seriesFolio} · emitida ${since}`;
      if (seriesFolio) return seriesFolio;
      return since ? `emitida ${since}` : "";
    case "with_credit_note":
      // PRD D3: tenant sin eco de Serie·Folio.
      if (audience === "tenant") {
        const amountCents =
          "creditNoteAmountCents" in addon
            ? addon.creditNoteAmountCents
            : undefined;
        const stampedAt =
          "creditNoteStampedAt" in addon ? addon.creditNoteStampedAt : undefined;
        if (amountCents != null && stampedAt) {
          const amount = new Intl.NumberFormat("es-MX", {
            style: "currency",
            currency: "MXN",
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }).format(amountCents / 100);
          return `Devolución de ${amount} · ${formatShortDay(stampedAt)}`;
        }
        return since ? `emitida ${since}` : "";
      }
      if (seriesFolio && since) return `${seriesFolio} · emitida ${since}`;
      if (seriesFolio) return seriesFolio;
      return since ? `emitida ${since}` : "";
    case "cancelled":
    case "cancelling":
      if (audience === "tenant") return "";
      return seriesFolio ?? "";
    case "invoiced_externally":
      if (audience === "tenant") return "Tu factura se emitió por separado";
      return ("externalUuid" in addon && addon.externalUuid) || "";
    case "no_invoice": {
      // Motivo interno: el cliente nunca lo ve, aunque llegara en su respuesta.
      if (addon.noInvoiceReason === "account_not_enabled") {
        return audience === "tenant" ? "" : "facturación sin activar para esta cuenta";
      }
      // Corte válido y cobro anterior: lo dice el API en `no_invoice_reason`.
      // Sin corte, flag off o campo ausente: sublínea vacía.
      if (addon.noInvoiceReason !== "before_start_at") return "";
      return audience === "tenant"
        ? "Antes de facturar desde tlamx"
        : "antes del corte de facturación";
    }
    default:
      return "";
  }
}

export function saasCfdiColumnCell(
  addon: SaasCfdiArAddon | SaasCfdiTenantAddon | null | undefined,
  audience: SaasCfdiCopyAudience = "console",
): { label: string; note: string; tone: ReturnType<typeof saasCfdiStatusTone> } {
  if (!addon) {
    return { label: LABEL.no_invoice, note: "", tone: "muted" };
  }
  return {
    label: saasCfdiStatusLabel(addon.statusView, audience),
    note: saasCfdiStatusNote(addon, audience),
    tone: saasCfdiStatusTone(addon.statusView),
  };
}
