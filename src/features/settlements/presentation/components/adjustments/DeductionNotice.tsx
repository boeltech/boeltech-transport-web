import { AlertTriangle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import type { DeductionNoticeRef } from "../../../domain/settlementAdjustments";
import { adjustmentCopy } from "../../copy/adjustmentCopy";

const copy = adjustmentCopy.notice;

/**
 * Aviso legal del descuento por pago de más. HB-T6: siempre visible; nunca en tooltip,
 * colapsable ni detrás de un enlace.
 */
export function DeductionNotice({
  notice,
  operatorName,
}: {
  notice: DeductionNoticeRef;
  operatorName: string;
}) {
  return (
    <Alert
      variant="warning"
      role="note"
      className="text-left [&>svg]:mt-0.5 [&>svg]:self-start"
      data-testid="deduction-notice"
    >
      <AlertTriangle aria-hidden />
      {notice.code === "contractor" ? (
        <AlertDescription>{copy.contractor(operatorName)}</AlertDescription>
      ) : (
        <div className="space-y-1">
          <AlertTitle className="mb-0 font-semibold leading-snug">
            {copy.employeeLead(operatorName)}
          </AlertTitle>
          <AlertDescription>{copy.employeeBody}</AlertDescription>
        </div>
      )}
    </Alert>
  );
}
