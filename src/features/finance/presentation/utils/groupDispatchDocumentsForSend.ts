import { isGenericRfc } from "@boeltech/cfdi-domain";
import type {
  DispatchDocumentItem,
  DispatchRelatedInvoice,
} from "@features/invoicing";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";

const labels = dispatchRunsCopy.workbench.documentLabels;

/** Cap de folios de ingreso visibles en Documento REP (TEC-5 / CA #10). */
export const RELATED_INVOICES_UI_CAP = 2;

/** Prefijo de `group_key` del respaldo con receptor fuera del padrón (R2). */
const FALLBACK_GROUP_KEY_PREFIX = "fallback:";

/**
 * Respaldo R2: el receptor no está en el padrón y el correo va a los contactos
 * del cliente del viaje. Solo cuando el RFC no es genérico (P4).
 */
export type DispatchReceiverFallback = {
  readonly receiverRfc: string;
  readonly receiverName: string | null;
  /** Cliente del viaje (destinatarios); null si el API no lo manda. */
  readonly tripClientName: string | null;
};

/** Título del grupo: nombre del cliente de envío + SU RFC (P2). */
export type DispatchGroupHeading = {
  readonly name: string;
  /** null cuando el nombre ya es el RFC (no repetirlo). */
  readonly rfc: string | null;
  readonly fallback: DispatchReceiverFallback | null;
};

export function isReceiverFallbackDocument(
  doc: Pick<
    DispatchDocumentItem,
    "groupKey" | "receiverRfc" | "shippingClientSource"
  >,
): boolean {
  const rfc = doc.receiverRfc?.trim() ?? "";
  return (
    doc.shippingClientSource === "trip_fallback" &&
    doc.groupKey.startsWith(FALLBACK_GROUP_KEY_PREFIX) &&
    rfc !== "" &&
    !isGenericRfc(rfc)
  );
}

/**
 * Nombre + RFC del grupo de Por enviar / Confirmar.
 * - Respaldo (`fallback:`): razón social del receptor · RFC; nunca el nombre del
 *   cliente del viaje con el RFC del receptor (P2/P3).
 * - Respuesta previa (sin `shippingClientSource`): como hasta hoy.
 * - Resto: cliente de envío + RFC de un documento cuyo receptor es ese cliente
 *   (pierna o padrón); RFC genérico en respaldo no cuenta como RFC del cliente.
 */
export function resolveDispatchGroupHeading(
  docs: ReadonlyArray<DispatchDocumentItem>,
): DispatchGroupHeading {
  const first = docs[0]!;
  const fallbackDoc = docs.find(isReceiverFallbackDocument);
  if (fallbackDoc) {
    const rfc = fallbackDoc.receiverRfc.trim();
    const receiverName = fallbackDoc.receiverName?.trim() || null;
    const tripClientName =
      fallbackDoc.tripClientName?.trim() ||
      fallbackDoc.clientName?.trim() ||
      null;
    return {
      name: receiverName ?? rfc,
      rfc: receiverName ? rfc : null,
      fallback: { receiverRfc: rfc, receiverName, tripClientName },
    };
  }

  const hasSource = docs.some((d) => d.shippingClientSource != null);
  const ownRfcDoc = hasSource
    ? (docs.find(
        (d) =>
          d.shippingClientSource != null &&
          d.shippingClientSource !== "trip_fallback",
      ) ?? first)
    : first;
  const clientName = first.clientName?.trim();
  return {
    name: clientName || ownRfcDoc.receiverRfc,
    rfc: clientName ? ownRfcDoc.receiverRfc : null,
    fallback: null,
  };
}

/**
 * Agrupa documentos tipados del workbench por `groupKey` del API (paridad send-batch).
 */
export type DispatchDocumentGroup = {
  readonly groupKey: string;
  readonly clientId: string | null;
  /** Título del grupo (cliente de envío o, en respaldo, razón social del receptor). */
  readonly clientName: string;
  /** RFC del título; en respaldo, el del receptor. */
  readonly receiverRfc: string;
  /** Aviso R2 (ámbar) cuando el correo va a los contactos del cliente del viaje. */
  readonly fallback: DispatchReceiverFallback | null;
  readonly documents: DispatchDocumentItem[];
  /** Primera factura del grupo — GET /invoices/:id/send-recipients. */
  readonly sampleInvoiceId: string | null;
  /** Primer REP del grupo — GET /payments/:id/send-recipients si no hay factura. */
  readonly samplePaymentId: string | null;
};

export function dispatchDocumentSelectionKey(
  doc: Pick<DispatchDocumentItem, "documentKind" | "id">,
): string {
  return `${doc.documentKind}:${doc.id}`;
}

/**
 * Trunca related para UI: hasta `cap` ítems + conteo `+N` del resto.
 * No inventa filas — array vacío → visible vacío.
 */
export function sliceRelatedInvoicesForDisplay(
  related: ReadonlyArray<DispatchRelatedInvoice>,
  cap: number = RELATED_INVOICES_UI_CAP,
): {
  readonly visible: ReadonlyArray<DispatchRelatedInvoice>;
  readonly extraCount: number;
} {
  if (related.length === 0) {
    return { visible: [], extraCount: 0 };
  }
  return {
    visible: related.slice(0, cap),
    extraCount: Math.max(0, related.length - cap),
  };
}

/** Sufijo plano `{f1}, {f2} +N` o `null` si no hay related. */
export function formatRelatedInvoicesPlain(
  related: ReadonlyArray<Pick<DispatchRelatedInvoice, "folioLabel">>,
  cap: number = RELATED_INVOICES_UI_CAP,
): string | null {
  if (related.length === 0) return null;
  const labelsPart = related
    .slice(0, cap)
    .map((item) => item.folioLabel.trim())
    .filter(Boolean);
  if (labelsPart.length === 0) return null;
  const extra = Math.max(0, related.length - cap);
  const joined = labelsPart.join(", ");
  return extra > 0 ? `${joined} +${extra}` : joined;
}

export function formatDispatchDocumentLabel(
  doc: Pick<DispatchDocumentItem, "documentKind" | "folioLabel"> & {
    repSerieFolio?: string | null;
    relatedInvoices?: ReadonlyArray<Pick<DispatchRelatedInvoice, "folioLabel">>;
  },
): string {
  if (doc.documentKind === "rep") {
    const serieFolio = doc.repSerieFolio?.trim();
    const folio = doc.folioLabel.trim();
    const base = serieFolio
      ? labels.repWithSerieFolio(serieFolio)
      : folio
        ? labels.rep(folio)
        : labels.repFallback;
    const relatedPart = formatRelatedInvoicesPlain(doc.relatedInvoices ?? []);
    return relatedPart ? `${base} · ${relatedPart}` : base;
  }
  const folio = doc.folioLabel.trim();
  return folio ? labels.invoice(folio) : labels.invoiceFallback;
}

export function groupDispatchDocumentsForSend(
  documents: DispatchDocumentItem[],
): DispatchDocumentGroup[] {
  const byKey = new Map<string, DispatchDocumentItem[]>();

  for (const doc of documents) {
    const bucket = byKey.get(doc.groupKey);
    if (bucket) {
      bucket.push(doc);
    } else {
      byKey.set(doc.groupKey, [doc]);
    }
  }

  const groups: DispatchDocumentGroup[] = [];

  for (const [groupKey, bucket] of byKey.entries()) {
    const first = bucket[0]!;
    const invoices = bucket.filter((d) => d.documentKind === "invoice");
    const reps = bucket.filter((d) => d.documentKind === "rep");
    const heading = resolveDispatchGroupHeading(bucket);

    groups.push({
      groupKey,
      clientId: first.clientId,
      clientName: heading.name,
      receiverRfc: heading.rfc ?? heading.name,
      fallback: heading.fallback,
      documents: bucket,
      sampleInvoiceId: invoices[0]?.id ?? null,
      samplePaymentId: reps[0]?.id ?? null,
    });
  }

  return groups;
}
