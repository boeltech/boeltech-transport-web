import { Alert, AlertDescription } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Label } from "@shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { DriverSettlement } from "../../../domain/entities";
import { outOfCycleCopy } from "../../copy/outOfCycleCopy";
import { formatPeriodShort } from "../../utils/payRunFormat";

const copy = outOfCycleCopy.complement.corrects;

/** «Sí, elegir el pago»: los pagos ya registrados del operador. */
export function CorrectedPaymentSelect({
  employeeId,
  employeeName,
  payments,
  isLoading,
  isError,
  onRetry,
  value,
  onChange,
}: {
  employeeId: string;
  employeeName: string;
  payments: readonly DriverSettlement[];
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  value: string;
  onChange: (id: string) => void;
}) {
  if (!employeeId) return <p className="text-sm text-muted-foreground">{copy.needsEmployee}</p>;
  if (isLoading) return <p className="text-sm text-muted-foreground">{copy.loading}</p>;
  if (isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
          {copy.error}
          <Button type="button" size="sm" variant="outline" onClick={onRetry}>
            {copy.retry}
          </Button>
        </AlertDescription>
      </Alert>
    );
  }
  if (payments.length === 0) {
    return <p className="text-sm text-muted-foreground">{copy.empty(employeeName)}</p>;
  }
  return (
    <div className="space-y-1.5">
      <Label htmlFor="complement-corrected-payment">{copy.payment}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id="complement-corrected-payment" className="w-full">
          <SelectValue placeholder={copy.placeholder} />
        </SelectTrigger>
        <SelectContent>
          {payments.map((payment) => (
            <SelectItem key={payment.id} value={payment.id}>
              <span className="font-mono tabular-nums">{payment.settlementNumber}</span>
              {` · ${formatPeriodShort(payment.periodStart, payment.periodEnd)} · ${formatMxCurrency(payment.netAmount)}`}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
