import type { ExternalComplementStatus } from "../../domain/externalComplements";
import { opsExternalComplementCopy } from "./opsExternalComplementCopy";
import { OpsBadge, type OpsBadgeTone } from "./ui/OpsBadge";

const TONE: Record<ExternalComplementStatus, OpsBadgeTone> = {
  pending: "muted",
  due_soon: "warn",
  overdue: "danger",
  captured: "ok",
};

export function OpsExternalComplementStatus({ status }: { status: ExternalComplementStatus }) {
  return (
    <OpsBadge tone={TONE[status]} status>
      {opsExternalComplementCopy.status[status]}
    </OpsBadge>
  );
}
