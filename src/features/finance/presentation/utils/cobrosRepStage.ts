import type { FinanceRepWaitReason } from "@features/finance/domain";
import { financeCopy } from "../copy";

const waitCopy = financeCopy.cobros.todayTray.waitReasons;

export type CobrosRepStage =
  | "queued"
  | "stamping"
  | "ready"
  | "needs_action";

export function resolveCobrosRepStage(input: {
  readonly repStatus: string;
  readonly waitReason?: FinanceRepWaitReason | string | null;
}): CobrosRepStage {
  const { repStatus, waitReason } = input;
  if (repStatus === "stamped") return "ready";
  if (repStatus === "failed" || repStatus === "cancelled") return "needs_action";
  if (waitReason === "queued" || waitReason === "payment_time") return "queued";
  if (
    waitReason === "retry_scheduled" ||
    waitReason === "blocked_by_prior" ||
    waitReason === "pac_clock" ||
    waitReason === "quota"
  ) {
    return "stamping";
  }
  if (waitReason === "manual_review") return "needs_action";
  if (
    repStatus === "pending" ||
    repStatus === "restamp_pending" ||
    repStatus === "cancelling"
  ) {
    return waitReason == null ? "queued" : "stamping";
  }
  return "queued";
}

/** Motivo de espera que la etapa por sí sola no explica. */
export function repWaitReasonHint(
  waitReason: FinanceRepWaitReason | string | null | undefined,
  paymentTime?: string | null,
): string | null {
  switch (waitReason) {
    case "pac_clock":
    case "quota":
    case "blocked_by_prior":
    case "retry_scheduled":
      return waitCopy[waitReason];
    case "payment_time":
      return paymentTime ? waitCopy.payment_time(paymentTime.slice(0, 5)) : null;
    default:
      return null;
  }
}
