import type { PlatformSaasInvoice } from "../../domain/entities";
import { isPausedByRejection, type ExternalComplementStatus } from "../../domain/externalComplements";
import { opsExternalComplementCopy } from "./opsExternalComplementCopy";
import { OpsBadge, type OpsBadgeTone } from "./ui/OpsBadge";

/** Por vencer se dice en Hoy; en la lista sigue pendiente. */
const TONE: Record<ExternalComplementStatus, OpsBadgeTone> = {
  pending: "muted",
  due_soon: "muted",
  overdue: "danger",
  captured: "ok",
};

/** Lo que falta de un cobro fuera del sistema: su complemento a mano o su tarjeta en pausa. */
export function OpsChargeFlags({
  invoice,
}: {
  invoice: Pick<PlatformSaasInvoice, "externalComplement" | "cardPause">;
}) {
  const complement = invoice.externalComplement;
  const paused = isPausedByRejection(invoice.cardPause);
  if (!complement && !paused) return null;
  return (
    <span className="ops-charge-flags mt-1 flex flex-col items-start gap-1">
      {complement ? (
        <OpsBadge tone={TONE[complement.status]} status>
          {opsExternalComplementCopy.rowFlag(complement.status)}
        </OpsBadge>
      ) : null}
      {paused ? (
        <OpsBadge tone="muted" status>
          {opsExternalComplementCopy.cardPaused.badge}
        </OpsBadge>
      ) : null}
    </span>
  );
}
