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
  /**
   * P10 — factura de origen del alta precargada: primera factura del grupo o,
   * si solo hay REP, la factura ligada del primer REP. null → alta sin precarga.
   */
  readonly sourceInvoiceId: string | null;
};

/** P8 — pierna con receptor no genérico ≠ RFC de la pierna. */
export type DispatchSplitLegNotice = {
  /** Cliente de la pierna (destinatarios); null si el API no lo manda. */
  readonly legClientName: string | null;
};

/** Título del grupo: nombre y RFC del mismo dueño, o etiqueta genérica (P2/P7/P8). */
export type DispatchGroupHeading = {
  readonly name: string;
  /** RFC crudo; null cuando el nombre ya es el RFC (no repetirlo). */
  readonly rfc: string | null;
  /** P7 — «Público en general (XAXX010101000)»; null fuera de grupos genéricos. */
  readonly rfcLabel: string | null;
  readonly fallback: DispatchReceiverFallback | null;
  readonly splitLegNotice: DispatchSplitLegNotice | null;
};

type HeadingDoc = Pick<
  DispatchDocumentItem,
  "groupKey" | "receiverRfc" | "shippingClientSource"
>;

const groupHeadingCopy = dispatchRunsCopy.workbench.groupHeading;

export function isReceiverFallbackDocument(doc: HeadingDoc): boolean {
  const rfc = doc.receiverRfc?.trim() ?? "";
  return (
    doc.shippingClientSource === "trip_fallback" &&
    doc.groupKey.startsWith(FALLBACK_GROUP_KEY_PREFIX) &&
    rfc !== "" &&
    !isGenericRfc(rfc)
  );
}

/** P7 — documento de un grupo `fallback:` con RFC genérico (XAXX/XEXX). */
export function isGenericFallbackDocument(doc: HeadingDoc): boolean {
  return (
    doc.groupKey.startsWith(FALLBACK_GROUP_KEY_PREFIX) &&
    isGenericRfc(doc.receiverRfc)
  );
}

/** P8 — pierna (`split_leg`) emitida a otro RFC no genérico. */
export function isSplitLegReceiverDocument(doc: HeadingDoc): boolean {
  const rfc = doc.receiverRfc?.trim() ?? "";
  return (
    doc.shippingClientSource === "split_leg" &&
    doc.groupKey.startsWith(FALLBACK_GROUP_KEY_PREFIX) &&
    rfc !== "" &&
    !isGenericRfc(rfc)
  );
}

/** P10 — factura de origen del alta precargada. */
export function resolveSourceInvoiceId(
  docs: ReadonlyArray<
    Pick<DispatchDocumentItem, "documentKind" | "id" | "relatedInvoices">
  >,
): string | null {
  const invoice = docs.find((d) => d.documentKind === "invoice");
  if (invoice) return invoice.id;
  const rep = docs.find(
    (d) => d.documentKind === "rep" && d.relatedInvoices.length > 0,
  );
  return rep?.relatedInvoices[0]?.id ?? null;
}

/**
 * Nombre + RFC del grupo de Por enviar / Confirmar.
 * - Genérico en `fallback:` (P7): cliente de envío · «Público en general (XAXX…)»,
 *   sin aviso.
 * - Respaldo (`fallback:` + trip_fallback): razón social del receptor · RFC;
 *   nunca el nombre del cliente del viaje con el RFC del receptor (P2/P3).
 * - Pierna con otro RFC (P8): razón social del receptor · RFC + aviso de pierna.
 * - Respuesta previa (sin `shippingClientSource`): como hasta hoy.
 * - Resto: cliente de envío + RFC de un documento cuyo receptor es ese cliente.
 */
export function resolveDispatchGroupHeading(
  docs: ReadonlyArray<DispatchDocumentItem>,
): DispatchGroupHeading {
  const first = docs[0]!;

  const genericDoc = docs.find(isGenericFallbackDocument);
  if (genericDoc) {
    const rfc = genericDoc.receiverRfc.trim().toUpperCase();
    const label = groupHeadingCopy.genericRfcLabels[rfc];
    const rfcLabel = label ? groupHeadingCopy.genericRfc(label, rfc) : null;
    const clientName = first.clientName?.trim();
    return clientName
      ? {
          name: clientName,
          rfc,
          rfcLabel,
          fallback: null,
          splitLegNotice: null,
        }
      : {
          name: rfcLabel ?? rfc,
          rfc: null,
          rfcLabel: null,
          fallback: null,
          splitLegNotice: null,
        };
  }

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
      rfcLabel: null,
      fallback: {
        receiverRfc: rfc,
        receiverName,
        tripClientName,
        sourceInvoiceId: resolveSourceInvoiceId(docs),
      },
      splitLegNotice: null,
    };
  }

  const splitLegDoc = docs.find(isSplitLegReceiverDocument);
  if (splitLegDoc) {
    const rfc = splitLegDoc.receiverRfc.trim();
    const receiverName = splitLegDoc.receiverName?.trim() || null;
    return {
      name: receiverName ?? rfc,
      rfc: receiverName ? rfc : null,
      rfcLabel: null,
      fallback: null,
      splitLegNotice: {
        legClientName: splitLegDoc.clientName?.trim() || null,
      },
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
    rfcLabel: null,
    fallback: null,
    splitLegNotice: null,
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
  /** RFC crudo del título; en respaldo y pierna P8, el del receptor. */
  readonly receiverRfc: string;
  /** P7 — etiqueta genérica que se muestra en lugar del RFC crudo; null si no aplica. */
  readonly rfcLabel: string | null;
  /** Aviso R2 (ámbar) cuando el correo va a los contactos del cliente del viaje. */
  readonly fallback: DispatchReceiverFallback | null;
  /** P8 — aviso de pierna con otro RFC (sin «Agregar como cliente»). */
  readonly splitLegNotice: DispatchSplitLegNotice | null;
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
      rfcLabel: heading.rfcLabel,
      fallback: heading.fallback,
      splitLegNotice: heading.splitLegNotice,
      documents: bucket,
      sampleInvoiceId: invoices[0]?.id ?? null,
      samplePaymentId: reps[0]?.id ?? null,
    });
  }

  return groups;
}
