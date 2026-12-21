/**
 * Etiquetas y orden de `documents[]` (I / P / E) para descargas SaaS.
 * Pedido 2026-12-21-facturas-saas-boeltech · F4 · PRD D12.
 */
import type { SaasCfdiDocument, SaasCfdiDocumentKind, SaasCfdiTenantAddon } from "./types";

const KIND_ORDER: Record<SaasCfdiDocumentKind, number> = {
  I: 0,
  P: 1,
  E: 2,
};

const KIND_LABEL: Record<SaasCfdiDocumentKind, string> = {
  I: "Ingreso",
  P: "Complemento de pago",
  E: "Nota de crédito",
};

export function saasCfdiDocumentLabel(kind: SaasCfdiDocumentKind): string {
  return KIND_LABEL[kind];
}

/** Orden canónico: I, luego P por stampedAt, luego E. */
export function orderSaasCfdiDocuments(
  documents: readonly SaasCfdiDocument[],
): SaasCfdiDocument[] {
  return [...documents].sort((a, b) => {
    const kindDiff = KIND_ORDER[a.kind] - KIND_ORDER[b.kind];
    if (kindDiff !== 0) return kindDiff;
    const aAt = a.stampedAt ?? "";
    const bAt = b.stampedAt ?? "";
    if (aAt !== bAt) return aAt < bAt ? -1 : 1;
    return a.id.localeCompare(b.id);
  });
}

/**
 * Lista lista para CTAs: `documents[]` del aditivo, o fallback al ingreso
 * primario del wire viejo (id + hasPdf/hasXml) si aún no hay documents.
 */
export function resolveTenantSaasCfdiDocuments(
  addon: SaasCfdiTenantAddon | null | undefined,
): SaasCfdiDocument[] {
  if (!addon) return [];
  const docs = addon.documents ?? [];
  if (docs.length > 0) return orderSaasCfdiDocuments(docs);

  const id = addon.id?.trim() || null;
  if (!id || (!addon.hasPdf && !addon.hasXml)) return [];
  return [
    {
      id,
      kind: "I",
      series: addon.series,
      folio: addon.folio,
      uuid: addon.uuid ?? null,
      stampedAt: null,
      hasPdf: addon.hasPdf,
      hasXml: addon.hasXml,
    },
  ];
}
