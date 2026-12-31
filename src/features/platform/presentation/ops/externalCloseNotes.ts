/** Textos de una factura cerrada sin timbrar que dependen de sus datos. */
import { isOverdue } from "../../domain/externalClose";
import type { ChargeExternalComplement, ExternalComplementBrief } from "../../domain/externalComplements";
import type { PlatformSaasCfdiDetail } from "../../domain/saasCfdi";
import { closeExternalCopy as copy, type ComplementTerm } from "../copy/closeExternalCopy";
import { formatDeadlineDay } from "./opsCollectionsCopy";
import { hasResponsible } from "./opsExternalComplementCopy";

export const complementTerm = (deadline: string | null, daysLeft: number | null): ComplementTerm => ({
  deadline: formatDeadlineDay(deadline ?? ""),
  overdue: isOverdue(daysLeft),
});

/** `null` si falta confirmar quién lo hace. */
export const confirmedResponsible = (
  complement: Pick<ExternalComplementBrief, "responsibleName" | "responsibleAssumed">,
): string | null => (hasResponsible(complement) ? complement.responsibleName : null);

type ClosedCfdi = Pick<PlatformSaasCfdiDetail, "externalInvoice" | "externalComplement" | "charge">;

/** Complemento a mano que ya se debe: quién lo hace o, si el de la consola sigue vigente, solo su folio. */
export function pendingComplementNote(
  { deadline, daysLeft, coexistsWith: ours, ...complement }: ChargeExternalComplement,
  closedByName: string | null,
  owner: boolean,
): string {
  const term = complementTerm(deadline, daysLeft);
  return ours && ours.status !== "cancelled"
    ? copy.folioMissing(ours.uuid, term, owner)
    : copy.pendingComplement(confirmedResponsible(complement), term, closedByName);
}

/** Con folio: el que emitió la consola para ese mismo pago. */
export function coexistingNote({ currentFolio, coexistsWith: ours }: ChargeExternalComplement): string | null {
  return currentFolio && ours ? copy.coexisting(ours.uuid, ours.status === "cancelled") : null;
}

/** Complemento de una factura cerrada a crédito: su folio, o quién lo hace. */
export function externalComplementNote(doc: ClosedCfdi, owner: boolean): string | null {
  const { externalInvoice: invoice, externalComplement: complement } = doc;
  if (invoice?.paymentMethod !== "PPD") return null;
  if (!complement) {
    return doc.charge?.status === "open"
      ? copy.futureComplement(invoice.responsibleName, invoice.closedByName)
      : null;
  }
  return complement.currentFolio
    ? copy.complementCaptured(complement.currentFolio.uuid)
    : pendingComplementNote(complement, invoice.closedByName, owner);
}

/** Lo que va debajo de «Esta factura se cerró sin timbrar…». */
export function closedCfdiNotes(
  doc: ClosedCfdi & Pick<PlatformSaasCfdiDetail, "cancelledComplementUuids">,
  owner: boolean,
): string[] {
  const replaced = doc.externalInvoice?.replacedPueUuid;
  const complementNote = externalComplementNote(doc, owner);
  const complement = doc.externalComplement;
  const ours = complement?.coexistsWith;
  const coexisting = complement ? coexistingNote(complement) : null;
  return [
    ...(replaced ? [copy.replacedPue(replaced)] : []),
    ...(complementNote ? [complementNote] : []),
    ...(coexisting ? [coexisting] : []),
    // Hasta que se capture el folio del nuevo, y solo si no queda otro vigente.
    ...(complement && !complement.currentFolio && (!ours || ours.status === "cancelled")
      ? doc.cancelledComplementUuids.map((uuid) => copy.complementCancelled(uuid))
      : []),
  ];
}
