import { Badge } from "@shared/ui/badge";
import { cn } from "@shared/lib/utils/cn";
import type { SettlementMotive } from "../../domain/entities";
import { settlementsCopy } from "../copy/settlementsCopy";

export interface SettlementMotiveBadgeProps {
  motive: SettlementMotive | null | undefined;
  className?: string;
}

/** TB4-P3-3: insignia de motivo fuera de ciclo (listado / detalle). */
export function SettlementMotiveBadge({
  motive,
  className,
}: SettlementMotiveBadgeProps) {
  if (!motive) return null;
  return (
    <Badge
      variant="neutral"
      tone="soft"
      className={cn("font-normal", className)}
      data-testid="settlement-motive-badge"
    >
      {settlementsCopy.detailPage.motive[motive]}
    </Badge>
  );
}
