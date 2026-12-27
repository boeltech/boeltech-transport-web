import { AlertCircle } from "lucide-react";
import { Alert, AlertDescription } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Skeleton } from "@shared/ui/skeleton/skeleton";
import type { AdjustmentApproval } from "../../../application/hooks/useAdjustments";
import { adjustmentCopy } from "../../copy/adjustmentCopy";
import { AdjustmentFacts } from "./AdjustmentFacts";
import { DeductionNotice } from "./DeductionNotice";
import { SignedMoney } from "./SignedMoney";

const copy = adjustmentCopy;

/** Lo que se autoriza en un ajuste. En un descuento lleva el aviso legal, siempre a la vista. */
export function AdjustmentApprovalDetails({ approval }: { approval: AdjustmentApproval }) {
  const { status, adjustment, notice } = approval;
  if (status === "idle") return null;
  if (status === "error") {
    return (
      <Alert variant="destructive" className="text-left">
        <AlertCircle aria-hidden />
        <div className="space-y-2">
          <AlertDescription>{copy.approve.error}</AlertDescription>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="text-foreground"
            onClick={approval.refetch}
          >
            {copy.retry}
          </Button>
        </div>
      </Alert>
    );
  }
  if (status === "loading" || !adjustment) {
    return (
      <div role="status" aria-label={copy.approve.loading} className="space-y-2">
        <Skeleton className="h-16 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }
  const delta = adjustment.adjustment?.delta ?? 0;
  return (
    <div className="space-y-3 text-left text-sm" data-testid="adjustment-approval-details">
      <div className="space-y-2 rounded-lg border border-border px-4 py-3">
        <div className="flex items-baseline justify-between gap-3">
          <span className="font-semibold">
            {delta > 0 ? copy.detail.owed : copy.detail.overpaid}
          </span>
          <SignedMoney value={delta} className="text-base font-bold" />
        </div>
        <AdjustmentFacts adjustment={adjustment} />
      </div>
      {notice ? (
        <DeductionNotice notice={notice} operatorName={adjustment.employeeFullName} />
      ) : null}
    </div>
  );
}
