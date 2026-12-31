import { Button } from "@shared/ui/button";
import { billingCopy } from "../copy/billingCopy";
import { REPORT_TRANSFER_ID } from "../utils/transferNotice";

/** «Ya transferí»: abre la hoja para avisar. */
export function ReportTransfer({ onReport }: { onReport: () => void }) {
  const copy = billingCopy.transferNotice.report;
  return (
    <div className="space-y-2">
      <p className="text-[13px] leading-5 text-muted-foreground">
        {copy.prompt}
      </p>
      <Button
        type="button"
        id={REPORT_TRANSFER_ID}
        size="sm"
        variant="outline"
        className="min-h-11 w-full sm:min-h-8"
        onClick={onReport}
      >
        {copy.cta}
      </Button>
    </div>
  );
}
