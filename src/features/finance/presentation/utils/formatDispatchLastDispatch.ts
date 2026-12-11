/**
 * A1-F4 — copy de «A quién», «Cómo salió» y «Resultado» desde lastDispatch.
 */

import type { DispatchLastDispatch } from "@features/invoicing";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";

const copy = dispatchRunsCopy.workbench.sent;

export function formatDispatchRecipientsLabel(
  lastDispatch: DispatchLastDispatch | null | undefined,
): string {
  const recipients = lastDispatch?.recipients ?? [];
  if (recipients.length === 0) return copy.recipientsEmpty;
  const first = recipients[0]!;
  if (recipients.length === 1) return first;
  return copy.recipientsMore(first, recipients.length - 1);
}

export function formatDispatchHowItLeft(
  lastDispatch: DispatchLastDispatch | null | undefined,
): string {
  if (!lastDispatch) return copy.howUnknown;
  const actor = lastDispatch.actorName?.trim();
  switch (lastDispatch.origin) {
    case "period_run":
      return actor ? copy.howPeriodConfirm : copy.howPeriodAuto;
    case "invoice":
      return actor ? copy.howFromInvoice(actor) : copy.howFromInvoiceNoActor;
    case "pending_tab":
      return actor ? copy.howFromPending(actor) : copy.howFromPendingNoActor;
    default:
      return copy.howManual;
  }
}

export function formatDispatchSendResult(
  lastDispatch: DispatchLastDispatch | null | undefined,
): string {
  if (!lastDispatch) return copy.resultUnknown;
  if (lastDispatch.result === "sent") return copy.resultSent;
  if (lastDispatch.result === "partial") {
    const bounced = lastDispatch.failedRecipients[0];
    return bounced
      ? copy.resultPartial(bounced)
      : copy.resultPartialFallback;
  }
  return copy.resultFailed;
}

export function dispatchSendResultTone(
  lastDispatch: DispatchLastDispatch | null | undefined,
): "success" | "warning" | "destructive" | "neutral" {
  if (!lastDispatch) return "neutral";
  if (lastDispatch.result === "sent") return "success";
  if (lastDispatch.result === "partial") return "warning";
  return "destructive";
}
