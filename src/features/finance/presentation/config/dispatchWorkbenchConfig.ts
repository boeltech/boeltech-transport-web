/**
 * Configuración del workbench de Envíos.
 *
 * Buckets vía `?tab=`:
 *   pending  → cola de pendientes
 *   sent     → enviadas
 *   period   → Correo del periodo (A1-12 / A1-18)
 * Tipo vía `?document_kind=` (all | invoice | rep).
 */

import type { DispatchDocumentKindFilter } from "@features/invoicing";

export type DispatchWorkbenchTabId = "pending" | "sent" | "period";

export const DISPATCH_WORKBENCH_TABS: DispatchWorkbenchTabId[] = [
  "pending",
  "sent",
  "period",
];

export const DEFAULT_DISPATCH_TAB: DispatchWorkbenchTabId = "pending";

export const DISPATCH_TAB_PARAM = "tab";

/** Filtro Tipo del workbench tipado (paridad API document_kind). */
export const DISPATCH_DOCUMENT_KIND_PARAM = "document_kind";

/** A1-F4 — mes civil CDMX `YYYY-MM` del bucket Enviados. */
export const DISPATCH_SENT_MONTH_PARAM = "month";

export const DEFAULT_DISPATCH_DOCUMENT_KIND: DispatchDocumentKindFilter = "all";

export const DISPATCH_DOCUMENT_KIND_OPTIONS: DispatchDocumentKindFilter[] = [
  "all",
  "invoice",
  "rep",
];

/** Paginación de la cola Pendientes. */
export const DISPATCH_PENDING_PAGE_SIZE = 25;

/** Paginación de la cola Enviadas. */
export const DISPATCH_SENT_PAGE_SIZE = 25;

/**
 * Límite para contar `needs_action` en el meta del pipe (sin agregate API).
 * Si hay más corridas activas, el conteo puede quedar corto — anotar en BLD.
 */
export const DISPATCH_PERIOD_NEEDS_ACTION_SCAN_LIMIT = 100;

export function isDispatchWorkbenchTab(
  value: string | null | undefined,
): value is DispatchWorkbenchTabId {
  return value === "pending" || value === "sent" || value === "period";
}

export function parseDispatchWorkbenchTab(
  value: string | null | undefined,
): DispatchWorkbenchTabId {
  return isDispatchWorkbenchTab(value) ? value : DEFAULT_DISPATCH_TAB;
}

export function isDispatchDocumentKindFilter(
  value: string | null | undefined,
): value is DispatchDocumentKindFilter {
  return value === "all" || value === "invoice" || value === "rep";
}

export function parseDispatchDocumentKindFilter(
  value: string | null | undefined,
): DispatchDocumentKindFilter {
  return isDispatchDocumentKindFilter(value)
    ? value
    : DEFAULT_DISPATCH_DOCUMENT_KIND;
}

/** `YYYY-MM` o vacío (= todos). */
export function parseDispatchSentMonth(
  value: string | null | undefined,
): string {
  if (!value) return "";
  return /^\d{4}-\d{2}$/.test(value) ? value : "";
}
