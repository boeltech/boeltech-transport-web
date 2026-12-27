import { Badge } from "@shared/ui/badge";
import type { DriverAdvance } from "../../domain/entities";
import { adjustmentCopy } from "../copy/adjustmentCopy";
import { isOverpaymentBalance } from "../utils/adjustmentLabels";
import { AdvanceStatusBadge } from "./SettlementStatusBadge";

/** Un pago de más no se «entregó»: mientras no se descuente nada, está por descontar. */
export function AdvanceStatus({ advance }: { advance: DriverAdvance }) {
  if (isOverpaymentBalance(advance) && advance.status === "disbursed") {
    return (
      <Badge variant="warning" tone="soft">
        {adjustmentCopy.advance.status}
      </Badge>
    );
  }
  return <AdvanceStatusBadge status={advance.status} showIcon size="sm" />;
}
