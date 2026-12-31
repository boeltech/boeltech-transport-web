/**
 * Helpers puros de la hoja Registrar pago (pedido consola-hoy-y-cobranza F3 · RP1–RP3).
 * Fuera del componente para que el archivo de la hoja solo exporte componentes (fast refresh).
 */
import type { AccountPaymentPreview, PlatformCollectionRow } from "../../domain/collections";
import type { PaymentCardPause } from "../../domain/externalComplements";

const TZ = "America/Mexico_City";

/** «2026-11-25» en CDMX. */
export function todayMexicoCity(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** Mediodía CDMX (UTC−6, sin horario de verano desde 2022) del día elegido, en ISO. */
export function paidAtIsoFromDate(date: string): string {
  return new Date(`${date}T12:00:00-06:00`).toISOString();
}

/** «8,240.00» / «$8240» → 824000 centavos; null si no es un monto válido. */
export function parseAmountToCents(text: string): number | null {
  const clean = text.replace(/[\s$,]/g, "").replace(/MXN$/i, "");
  if (!/^\d+(\.\d{1,2})?$/.test(clean)) return null;
  return Math.round(Number(clean) * 100);
}

/** 824000 → «8,240.00» (sin símbolo: el campo es el monto recibido). */
export function formatAmountInput(cents: number): string {
  return new Intl.NumberFormat("es-MX", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents / 100);
}

/** Adeudo del cobro: `amount_due` (MVP = total), igual que la API. */
export function invoiceDueCents(row: Pick<PlatformCollectionRow, "amountDueCents" | "totalCents">): number {
  return row.amountDueCents > 0 ? row.amountDueCents : row.totalCents;
}

/**
 * Preselección al abrir: los cobros pedidos (Hoy / Cobranza); si no hay, los de la suscripción
 * (ficha de suscripción); si tampoco, todos los abiertos de la cuenta (ficha de cuenta).
 */
export function defaultPaymentSelection(
  rows: readonly Pick<PlatformCollectionRow, "id" | "tenantId">[],
  invoiceIds?: readonly string[] | null,
  tenantId?: string | null,
): Set<string> {
  const wanted = new Set(invoiceIds ?? []);
  let pick = rows.filter((r) => wanted.has(r.id));
  if (pick.length === 0 && tenantId) pick = rows.filter((r) => r.tenantId === tenantId);
  if (pick.length === 0) pick = [...rows];
  return new Set(pick.map((r) => r.id));
}

/** Factura a crédito ya timbrada, aunque su estado visible sea otro (nota de crédito, en cancelación). */
export function hasCreditInvoice(row: Pick<PlatformCollectionRow, "cfdi">): boolean {
  const cfdi = row.cfdi;
  if (!cfdi) return false;
  return (
    cfdi.statusView === "credit_open" ||
    cfdi.statusView === "invoiced_credit" ||
    (cfdi.uuid != null && cfdi.paymentMethodSat === "PPD")
  );
}

/** Su factura vigente se hizo fuera del sistema. */
export function isInvoicedExternally(row: Pick<PlatformCollectionRow, "cfdi">): boolean {
  return row.cfdi?.statusView === "invoiced_externally";
}

export type DepositOutcome =
  /** Todas las facturas en un solo complemento. */
  | { kind: "single" }
  /** Todas a crédito y un complemento por cada una. */
  | { kind: "each" }
  /** Una factura a crédito y un cobro que el sistema no factura. */
  | {
      kind: "split";
      complementCents: number;
      complementFolio: string;
      restCents: number;
      restFolio: string;
    };

/**
 * Qué comprobantes salen de un depósito de dos o más cobros. null = no hay un texto aprobado que lo
 * describa, o la respuesta no corresponde a lo elegido: la hoja no promete complementos.
 */
export function describeDeposit(
  rows: readonly Pick<PlatformCollectionRow, "id" | "folio" | "amountDueCents" | "totalCents">[],
  preview: AccountPaymentPreview | null | undefined,
): DepositOutcome | null {
  if (!preview || preview.blocked || rows.length < 2 || preview.externalComplements.length > 0) return null;
  const { complements, pue, needsExternalConfirmation: external } = preview;
  const covered = [
    ...complements.flatMap((c) => c.invoiceIds),
    ...pue.map((p) => p.invoiceId),
    ...external.map((c) => c.invoiceId),
  ];
  const parts = [...complements, ...pue, ...external];
  const matches =
    covered.length === rows.length &&
    rows.every((r) => covered.includes(r.id)) &&
    parts.reduce((sum, p) => sum + p.amountCents, 0) === rows.reduce((sum, r) => sum + invoiceDueCents(r), 0);
  if (!matches || pue.length > 0) return null;

  if (external.length === 0) {
    if (complements.length === 1) return { kind: "single" };
    return complements.length === rows.length ? { kind: "each" } : null;
  }
  if (external.length === 1 && complements.length === 1 && rows.length === 2) {
    const complementFolio = rows.find((r) => r.id === complements[0]!.invoiceIds[0])?.folio;
    const restFolio = external[0]!.folio;
    if (!complementFolio || !restFolio) return null;
    return {
      kind: "split",
      complementCents: complements[0]!.amountCents,
      complementFolio,
      restCents: external[0]!.amountCents,
      restFolio,
    };
  }
  return null;
}

export type ExternalDepositOutcome =
  /** Un solo cobro, hecho por fuera y a crédito. */
  | { kind: "single" }
  /** Una factura por fuera y las nuestras del mismo RFC, en un complemento a mano. */
  | { kind: "together"; count: number; cash: ExternalDepositCash | null }
  /** La de fuera es de otro RFC: el sistema emite uno y el otro se hace a mano. */
  | { kind: "perRfc"; ownRfc: string; ownCents: number; externalRfc: string; externalCents: number }
  /** Un solo cobro, hecho por fuera y de contado. Con `warned`, una alerta dice qué hacer con esa factura. */
  | { kind: "cash"; warned: boolean };

export const EXTERNAL_PUE_MONTH = "external_pue_month";
export const EXTERNAL_PUE_FORM = "external_pue_form";

export interface ExternalDepositCash {
  complementCents: number;
  complementFolios: string[];
  cashCents: number;
  cashFolio: string;
}

/**
 * Qué pasa con un depósito que incluye una factura hecha por fuera. null = no hay un texto aprobado
 * que lo describa: la hoja no promete comprobantes.
 */
export function describeExternalDeposit(
  rows: readonly Pick<PlatformCollectionRow, "id" | "folio" | "amountDueCents" | "totalCents" | "cfdi">[],
  preview: AccountPaymentPreview | null | undefined,
): ExternalDepositOutcome | null {
  if (!preview || preview.blocked || preview.needsExternalConfirmation.length > 0) return null;
  const { complements, externalComplements, pue } = preview;
  const parts = [
    ...complements,
    ...externalComplements,
    ...pue.map((p) => ({ invoiceIds: [p.invoiceId], amountCents: p.amountCents })),
  ];
  const covered = parts.flatMap((p) => p.invoiceIds);
  const matches =
    covered.length === rows.length &&
    rows.every((r) => covered.includes(r.id)) &&
    parts.reduce((sum, p) => sum + p.amountCents, 0) === rows.reduce((sum, r) => sum + invoiceDueCents(r), 0);
  if (!matches) return null;
  const outside = rows.filter(isInvoicedExternally);
  if (outside.length !== 1) return null;

  if (externalComplements.length === 0) {
    // Con una advertencia sin texto aprobado no se afirma que quede así.
    const known = preview.warnings.every((w) => w === EXTERNAL_PUE_MONTH || w === EXTERNAL_PUE_FORM);
    return rows.length === 1 && pue.length === 1 && known
      ? { kind: "cash", warned: preview.warnings.length > 0 }
      : null;
  }
  const external = externalComplements[0]!;
  if (externalComplements.length > 1 || !external.invoiceIds.includes(outside[0]!.id)) return null;
  const count = external.invoiceIds.length;

  if (complements.length === 1 && pue.length === 0 && count === 1 && rows.length === 2) {
    const own = complements[0]!;
    if (own.receiverRfc === external.receiverRfc) return null;
    return {
      kind: "perRfc",
      ownRfc: own.receiverRfc,
      ownCents: own.amountCents,
      externalRfc: external.receiverRfc,
      externalCents: external.amountCents,
    };
  }
  if (complements.length > 0) return null;
  if (rows.length === 1) return { kind: "single" };
  if (count < 2) return null;
  if (pue.length === 0) return { kind: "together", count, cash: null };
  if (pue.length > 1 || pue[0]!.alreadyStamped) return null;
  const complementFolios = rows.filter((r) => external.invoiceIds.includes(r.id)).map((r) => r.folio);
  const cashFolio = rows.find((r) => r.id === pue[0]!.invoiceId)?.folio;
  if (!cashFolio || complementFolios.some((folio) => !folio)) return null;
  return {
    kind: "together",
    count,
    cash: {
      complementCents: external.amountCents,
      complementFolios: complementFolios as string[],
      cashCents: pue[0]!.amountCents,
      cashFolio,
    },
  };
}

export type CardPauseNotice =
  | { kind: "paused"; ids: string[] }
  /** Un cobro con la tarjeta en curso, y los que quedaron en pausa. */
  | { kind: "inFlight"; id: string; pausedIds: string[] }
  | { kind: "failed"; id: string };

/**
 * Qué decir de la tarjeta después de un rechazo. Si un cobro no se pudo pausar, se nombra y no se
 * dice que la tarjeta quedó en pausa. `waiting` = se rechazó solo por la tarjeta en curso.
 */
export function describeCardPause(pause: PaymentCardPause | null, waiting: boolean): CardPauseNotice[] {
  if (!pause) return [];
  const failed = new Set(pause.failedIds);
  const pausedIds = [...new Set([...pause.pausedIds, ...pause.inFlightIds])].filter((id) => !failed.has(id));
  const inFlight = waiting ? [] : pause.inFlightIds.filter((id) => !failed.has(id));
  const notices: CardPauseNotice[] = [
    ...pause.failedIds.map((id) => ({ kind: "failed" as const, id })),
    ...inFlight.map((id) => ({ kind: "inFlight" as const, id, pausedIds })),
  ];
  return notices.length === 0 && pausedIds.length > 0 ? [{ kind: "paused", ids: pausedIds }] : notices;
}

/** «Tlamx», «Tlamx y Producto B», «A, B y C». */
export function joinProductNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
}
