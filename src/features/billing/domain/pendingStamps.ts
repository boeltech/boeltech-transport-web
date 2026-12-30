/**
 * Facturas ya enviadas a timbrar que una empresa sin plan consulta en Tu plan (HS-47).
 */

export interface PendingStampOriginalInvoice {
  readonly serie: string;
  readonly folio: number;
}

/** GET /invoices/pending-stamps. */
export interface PendingStamp {
  readonly id: string;
  readonly serie: string;
  readonly folio: number;
  readonly receiverName: string;
  readonly sentAt: string | null;
  readonly state: "unconfirmed" | "stamped";
  readonly lastCheckedAt: string | null;
  readonly retryAfterSeconds: number | null;
  /** Solo si la sustituta ya se timbró y falta cancelar la original. */
  readonly originalInvoice: PendingStampOriginalInvoice | null;
}

/** POST /invoices/:id/consult-pac, solo con lo que usa Tu plan. */
export interface PendingStampConsultResult {
  readonly outcome: "stamped" | "released_to_draft" | "unresponsive";
  readonly retryAfterSeconds: number | null;
  readonly originalInvoice: PendingStampOriginalInvoice | null;
}

export interface PendingStampRow {
  readonly id: string;
  readonly serie: string;
  readonly folio: number;
  readonly receiverName: string;
  readonly sentAt: string | null;
  readonly state: "unconfirmed" | "stamped" | "draft";
  readonly checked: boolean;
  /** Hora local (ms) desde la que se puede volver a consultar. */
  readonly retryAt: number | null;
  readonly originalInvoice: PendingStampOriginalInvoice | null;
  readonly consulting: boolean;
  readonly consultFailed: boolean;
}

export interface PendingStampBoard {
  readonly rows: readonly PendingStampRow[];
  /** La relectura tras una consulta con error también falló: no se puede afirmar nada. */
  readonly listFailed: boolean;
}

export type PendingStampView =
  | { readonly kind: "pending" }
  | { readonly kind: "consulting" }
  | { readonly kind: "waiting"; readonly minutes: number }
  | { readonly kind: "unanswered" }
  | { readonly kind: "consult_failed" }
  | { readonly kind: "stamped" }
  | {
      readonly kind: "original_open";
      readonly original: PendingStampOriginalInvoice;
    }
  | { readonly kind: "draft" };

function toRetryAt(seconds: number | null, now: number): number | null {
  return seconds != null && seconds > 0 ? now + seconds * 1000 : null;
}

function toRow(item: PendingStamp, now: number): PendingStampRow {
  return {
    id: item.id,
    serie: item.serie,
    folio: item.folio,
    receiverName: item.receiverName,
    sentAt: item.sentAt,
    state: item.state,
    checked: item.lastCheckedAt != null,
    retryAt: toRetryAt(item.retryAfterSeconds, now),
    originalInvoice: item.originalInvoice,
    consulting: false,
    consultFailed: false,
  };
}

/** Una lista pedida antes de que terminara otra consulta no pisa su resultado. */
function reconcileRow(
  previous: PendingStampRow,
  fresh: PendingStampRow,
): PendingStampRow {
  const settled =
    previous.state === "stamped" &&
    (fresh.state !== "stamped" || previous.originalInvoice === null);
  if (settled || (previous.checked && !fresh.checked)) return previous;
  return { ...fresh, consulting: previous.consulting };
}

/**
 * Los renglones no cambian de lugar. El que volvió a borrador ya no viene en la lista y
 * se queda hasta salir de la página, para que la persona alcance a leer el resultado.
 */
export function mergePendingStamps(
  previous: readonly PendingStampRow[],
  list: readonly PendingStamp[],
  now: number,
): PendingStampRow[] {
  const fresh = new Map(list.map((item) => [item.id, toRow(item, now)]));
  const kept = previous.flatMap((row) => {
    if (row.state === "draft") return [row];
    const next = fresh.get(row.id);
    if (next) return [reconcileRow(row, next)];
    return row.consulting ? [row] : [];
  });
  const known = new Set(previous.map((row) => row.id));
  return [...kept, ...[...fresh.values()].filter((row) => !known.has(row.id))];
}

export function applyConsultResult(
  row: PendingStampRow,
  result: PendingStampConsultResult,
  now: number,
): PendingStampRow {
  const base = {
    ...row,
    checked: true,
    consulting: false,
    consultFailed: false,
    retryAt: null,
  };
  switch (result.outcome) {
    case "stamped":
      return {
        ...base,
        state: "stamped",
        originalInvoice: result.originalInvoice,
      };
    case "released_to_draft":
      return { ...base, state: "draft", originalInvoice: null };
    default:
      return { ...base, retryAt: toRetryAt(result.retryAfterSeconds, now) };
  }
}

export function resolvePendingStampView(
  row: PendingStampRow,
  now: number,
): PendingStampView {
  if (row.consulting) return { kind: "consulting" };
  if (row.state === "draft") return { kind: "draft" };
  if (row.state === "stamped") {
    return row.originalInvoice
      ? { kind: "original_open", original: row.originalInvoice }
      : { kind: "stamped" };
  }
  if (row.consultFailed) return { kind: "consult_failed" };
  if (row.retryAt != null && row.retryAt > now) {
    return {
      kind: "waiting",
      minutes: Math.ceil((row.retryAt - now) / 60_000),
    };
  }
  return { kind: row.checked ? "unanswered" : "pending" };
}
