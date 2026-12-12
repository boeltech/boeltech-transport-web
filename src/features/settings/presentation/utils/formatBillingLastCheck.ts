/**
 * A1-F5 — «hoy HH:mm · correcta» o «{día mes año} HH:mm · correcta» (CDMX).
 * Reutiliza el mismo criterio de «hoy» que el borrador (formatInvoiceDraftSavedAt).
 */

import { formatInvoiceDraftSavedWhen } from "@features/invoicing/presentation/utils/formatInvoiceDraftSavedAt";
import { FinkokEmitterStatuses, type FinkokEmitterStatus } from "../../domain";
import { billingSettingsCopy } from "../copy/billingSettingsCopy";

const copy = billingSettingsCopy.stamping;

export function resolveLastCheckOutcome(
  status: FinkokEmitterStatus | null | undefined,
  connectionReady?: boolean,
): "ok" | "fail" | "unknown" {
  if (status === FinkokEmitterStatuses.READY || connectionReady === true) {
    return "ok";
  }
  if (
    status === FinkokEmitterStatuses.ERROR ||
    status === FinkokEmitterStatuses.SUSPENDED ||
    connectionReady === false
  ) {
    return "fail";
  }
  return "unknown";
}

export function formatBillingLastCheck(opts: {
  checkedAt: string | null | undefined;
  status?: FinkokEmitterStatus | null;
  /** Resultado de una prueba PAC en sesión (override). */
  sessionSuccess?: boolean | null;
  now?: Date;
}): string {
  const when = formatInvoiceDraftSavedWhen(opts.checkedAt, opts.now);
  if (!when) return copy.lastCheckUnknown;

  const outcome =
    opts.sessionSuccess === true
      ? "ok"
      : opts.sessionSuccess === false
        ? "fail"
        : resolveLastCheckOutcome(opts.status);

  if (outcome === "unknown") {
    return when;
  }
  return copy.lastCheckValue(
    when,
    outcome === "ok" ? copy.lastCheckOk : copy.lastCheckFail,
  );
}
