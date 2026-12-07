/**
 * P9 — aviso por fila (documento) del detalle de corrida (TEC C.1, regla web).
 *
 * El ítem congela al cliente de envío (pierna → padrón → viaje). Si el CFDI se
 * emitió a un RFC no genérico ≠ al RFC de la ficha del cliente del ítem, el
 * receptor no estaba en el padrón (respaldo) o es una pierna con otro RFC.
 */

import { isGenericRfc, normalizeMexRfc } from "@boeltech/cfdi-domain";
import type { BillingDispatchRunItem } from "../../domain/billingDispatchRun.types";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import { shortId } from "./dispatchRunPreviewBuckets";

const copy = dispatchRunsCopy.detail.receiverNotice;
const bucketsCopy = dispatchRunsCopy.detail.buckets;

export type DispatchRunItemReceiverNotice = {
  readonly variant: "fallback" | "split";
  readonly tense: "pending" | "sent";
  readonly text: string;
};

export function dispatchRunItemReceiverNotice(
  item: Pick<
    BillingDispatchRunItem,
    | "itemKind"
    | "billingScope"
    | "status"
    | "clientId"
    | "clientName"
    | "clientRfc"
    | "receiverRfc"
    | "receiverName"
  >,
): DispatchRunItemReceiverNotice | null {
  if (item.itemKind === "pending_stamp") return null;

  const receiverRfc = normalizeMexRfc(item.receiverRfc);
  const clientRfc = normalizeMexRfc(item.clientRfc);
  if (!receiverRfc || !clientRfc) return null;
  if (isGenericRfc(receiverRfc)) return null;
  if (receiverRfc === clientRfc) return null;

  const variant = item.billingScope === "split_share" ? "split" : "fallback";
  const tense = item.status === "sent" ? "sent" : "pending";

  const receiverName = item.receiverName?.trim();
  const receiver = receiverName
    ? copy.receiver(receiverName, receiverRfc)
    : receiverRfc;
  const client =
    item.clientName?.trim() ||
    item.clientRfc?.trim() ||
    bucketsCopy.clientFallback(shortId(item.clientId) || "—");

  const text =
    variant === "split"
      ? tense === "sent"
        ? copy.splitSent(receiver, client)
        : copy.splitPending(receiver, client)
      : tense === "sent"
        ? copy.fallbackSent(receiver, client)
        : copy.fallbackPending(receiver, client);

  return { variant, tense, text };
}
