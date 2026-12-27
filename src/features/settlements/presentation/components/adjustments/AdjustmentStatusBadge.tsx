import { Badge } from "@shared/ui/badge";
import type { SettlementStatus } from "../../../domain/enums";
import { SettlementStatusBadge } from "../SettlementStatusBadge";

/** Estado de un pago; `label` reemplaza «Autorizado» en un ajuste que espera un corte. */
export function AdjustmentStatusBadge({
  status,
  label,
  showIcon = false,
}: {
  status: SettlementStatus;
  label: string | null;
  showIcon?: boolean;
}) {
  return label ? (
    <Badge variant="info" tone="soft" className="whitespace-nowrap">
      {label}
    </Badge>
  ) : (
    <SettlementStatusBadge status={status} showIcon={showIcon} size="sm" />
  );
}
