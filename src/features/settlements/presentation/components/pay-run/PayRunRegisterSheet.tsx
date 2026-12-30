import { useMemo, useState } from "react";
import { Banknote, Landmark } from "lucide-react";
import { Alert, AlertDescription } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { useToast } from "@shared/hooks";
import { describeSendOnceError } from "@shared/api/sendOnce";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { getTodayString } from "@shared/utils/dateUtils";
import {
  PayRunRevisionMissingError,
  usePayRunRegister,
  type PayRunRegisterBlock,
} from "../../../application/hooks/usePayRunRegister";
import type { PayRunPaymentMethod } from "../../../domain/payRun";
import type { PayRunRegisterOperator } from "../../../domain/payRunGroups";
import { disbursementCopy } from "../../copy/disbursementCopy";
import { payRunCopy } from "../../copy/payRunCopy";
import { disbursedAtFor } from "../../utils/payRunSheetRules";

const copy = payRunCopy.register;

const METHODS: readonly PayRunPaymentMethod[] = ["bank_transfer", "cash"];

interface BlockDraft {
  readonly reference: string;
  readonly paidOn: string;
}

/**
 * «Registrar pago» desde la corrida (addendum ADR-0085 F7, D6): un bloque por forma de
 * pago, cada uno con su referencia y fecha real. Un operador con varias semanas se
 * registra una vez (todas sus semanas autorizadas van en el mismo bloque).
 */
export function PayRunRegisterSheet({
  open,
  onOpenChange,
  payDate,
  operators,
  selfRegisteredCount = 0,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  payDate: string;
  operators: readonly PayRunRegisterOperator[];
  /** Pagos del corte que quedarían «Autorregistrado»; lo cuenta el API. */
  selfRegisteredCount?: number;
}) {
  const { toast } = useToast();
  const register = usePayRunRegister();
  const today = getTodayString();
  const [drafts, setDrafts] = useState<Record<PayRunPaymentMethod, BlockDraft>>(() => ({
    bank_transfer: { reference: "", paidOn: today },
    cash: { reference: "", paidOn: today },
  }));
  const [touched, setTouched] = useState(false);

  const blocks = useMemo(
    () =>
      METHODS.map((method) => {
        const rows = operators.filter((operator) => operator.paymentMethod === method);
        const total = Math.round(rows.reduce((sum, row) => sum + row.total, 0) * 100) / 100;
        return { method, rows, total };
      }).filter((block) => block.rows.length > 0),
    [operators],
  );
  const grandTotal = Math.round(blocks.reduce((sum, block) => sum + block.total, 0) * 100) / 100;

  const errors = (method: PayRunPaymentMethod): { reference?: string; paidOn?: string } => {
    const draft = drafts[method];
    return {
      reference: draft.reference.trim()
        ? undefined
        : method === "cash"
          ? copy.cashReferenceRequired
          : copy.referenceRequired,
      paidOn: !draft.paidOn || draft.paidOn > today ? copy.futureDate : undefined,
    };
  };
  const valid = blocks.every((block) => {
    const e = errors(block.method);
    return !e.reference && !e.paidOn;
  });

  const update = (method: PayRunPaymentMethod, patch: Partial<BlockDraft>) =>
    setDrafts((prev) => ({ ...prev, [method]: { ...prev[method], ...patch } }));

  const submit = async () => {
    setTouched(true);
    if (!valid || register.isPending) return;
    const payload: PayRunRegisterBlock[] = blocks.map((block) => ({
      method: block.method,
      settlementIds: block.rows.flatMap((row) => row.settlementIds),
      reference: drafts[block.method].reference,
      disbursedAt: disbursedAtFor(drafts[block.method].paidOn, today),
    }));
    try {
      const results = await register.mutateAsync({
        payDate,
        payRunDates: operators.flatMap((operator) => operator.payRunDates),
        blocks: payload,
      });
      const processed = results.reduce((sum, r) => sum + r.result.processed.length, 0);
      const omitted = results.flatMap((r) => r.result.omitted);
      toast({
        title: copy.done(processed),
        description:
          omitted.length > 0 ? `${copy.omitted(omitted.length)}: ${omitted[0]!.reason}` : undefined,
        variant: omitted.length > 0 ? "warning" : "success",
      });
      setTouched(false);
      onOpenChange(false);
    } catch (error) {
      toast({
        ...(error instanceof PayRunRevisionMissingError
          ? { title: copy.failed, description: copy.missingRevision }
          : describeSendOnceError(error, copy.failed)),
        variant: "destructive",
      });
    }
  };

  return (
    <Sheet open={open} onOpenChange={(next) => !register.isPending && onOpenChange(next)}>
      <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-md" data-testid="pay-run-register-sheet">
        <SheetHeader className="space-y-1 text-left">
          <SheetTitle>{copy.title}</SheetTitle>
          <SheetDescription>{copy.description}</SheetDescription>
        </SheetHeader>

        <div className="mt-6 flex-1 space-y-6">
          {blocks.map((block) => {
            const e = touched ? errors(block.method) : {};
            const Icon = block.method === "bank_transfer" ? Landmark : Banknote;
            const refId = `pay-run-register-ref-${block.method}`;
            const dateId = `pay-run-register-date-${block.method}`;
            return (
              <section
                key={block.method}
                className="space-y-4 rounded-lg border border-border p-4"
                aria-label={block.method === "bank_transfer" ? copy.transfer : copy.cash}
                data-testid={`pay-run-register-block-${block.method}`}
              >
                <header className="flex items-baseline gap-2">
                  <Icon aria-hidden className="h-4 w-4 self-center text-muted-foreground" />
                  <h3 className="text-sm font-semibold">
                    {block.method === "bank_transfer" ? copy.transfer : copy.cash}
                  </h3>
                  <span className="text-xs text-muted-foreground">{copy.operators(block.rows.length)}</span>
                  <span className="ml-auto font-mono text-sm font-semibold tabular-nums">
                    {formatMxCurrency(block.total)}
                  </span>
                </header>
                <ul className="space-y-1 text-sm">
                  {block.rows.map((row) => (
                    <li key={row.employeeId} className="flex gap-2">
                      <span className="min-w-0 break-words">{row.employeeFullName}</span>
                      <span className="ml-auto font-mono tabular-nums text-muted-foreground">
                        {formatMxCurrency(row.total)}
                      </span>
                    </li>
                  ))}
                </ul>
                <div className="space-y-1.5">
                  <Label htmlFor={refId}>
                    {block.method === "bank_transfer" ? copy.transferReference : copy.cashReference}
                  </Label>
                  <Input
                    id={refId}
                    value={drafts[block.method].reference}
                    onChange={(event) => update(block.method, { reference: event.target.value })}
                    aria-invalid={e.reference ? true : undefined}
                    autoComplete="off"
                  />
                  {e.reference ? <p className="text-xs text-destructive">{e.reference}</p> : null}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={dateId}>{copy.paidOn}</Label>
                  <Input
                    id={dateId}
                    type="date"
                    max={today}
                    value={drafts[block.method].paidOn}
                    onChange={(event) => update(block.method, { paidOn: event.target.value })}
                    aria-invalid={e.paidOn ? true : undefined}
                  />
                  {e.paidOn ? <p className="text-xs text-destructive">{e.paidOn}</p> : null}
                </div>
              </section>
            );
          })}
          {selfRegisteredCount > 0 ? (
            <Alert data-testid="pay-run-register-self-notice">
              <AlertDescription>{disbursementCopy.batchNotice(selfRegisteredCount)}</AlertDescription>
            </Alert>
          ) : null}
        </div>

        <SheetFooter className="mt-6 flex-row items-center gap-2 border-t border-border pt-4 sm:justify-between">
          <span className="text-sm">
            <span className="text-muted-foreground">{`${copy.total} `}</span>
            <span className="font-mono font-semibold tabular-nums">{formatMxCurrency(grandTotal)}</span>
          </span>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={register.isPending}>
              {copy.cancel}
            </Button>
            <Button onClick={() => void submit()} disabled={register.isPending || blocks.length === 0}>
              {register.isPending ? copy.working : copy.confirm(formatMxCurrency(grandTotal))}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
