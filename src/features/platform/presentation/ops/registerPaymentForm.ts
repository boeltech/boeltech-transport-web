/**
 * Helpers puros de la hoja Registrar pago (pedido consola-hoy-y-cobranza F3 · RP1–RP3).
 * Fuera del componente para que el archivo de la hoja solo exporte componentes (fast refresh).
 */
import type { AccountPaymentPreview, PlatformCollectionRow } from "../../domain/collections";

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
  if (!preview || preview.blocked || rows.length < 2) return null;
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

/** «Tlamx», «Tlamx y Producto B», «A, B y C». */
export function joinProductNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
}
