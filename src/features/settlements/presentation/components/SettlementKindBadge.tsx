import { Badge } from "@shared/ui/badge";
import { cn } from "@shared/lib/utils/cn";
import type { DriverSettlement, SettlementKind } from "../../domain/entities";
import { outOfCycleCopy } from "../copy/outOfCycleCopy";
import { settlementsCopy } from "../copy/settlementsCopy";

const LABELS: Record<Exclude<SettlementKind, "regular">, string> = {
  reimbursement_only: settlementsCopy.reimbursements.kindLabel,
  ...outOfCycleCopy.kinds,
};

export interface SettlementKindBadgeProps {
  kind: SettlementKind | null | undefined;
  /** El finiquito ya lleva su propia insignia de motivo. */
  motive?: DriverSettlement["motive"];
  className?: string;
}

/** D12: el pago de un periodo es lo normal y no lleva insignia de tipo. */
export function SettlementKindBadge({ kind, motive, className }: SettlementKindBadgeProps) {
  if (!kind || kind === "regular") return null;
  if (kind === "complement" && motive === "finiquito") return null;
  return (
    <Badge
      variant="neutral"
      tone="soft"
      className={cn("whitespace-nowrap font-normal", className)}
      data-testid="settlement-kind-badge"
    >
      {LABELS[kind]}
    </Badge>
  );
}
