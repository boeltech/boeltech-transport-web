/**
 * Helpers puros de la hoja Registrar pago (pedido consola-hoy-y-cobranza F3 · RP1–RP3).
 * Fuera del componente para que el archivo de la hoja solo exporte componentes (fast refresh).
 */
import type { PlatformCollectionRow } from "../../domain/collections";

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

/** «Tlamx», «Tlamx y Producto B», «A, B y C». */
export function joinProductNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`;
}
