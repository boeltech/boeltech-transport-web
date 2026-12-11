import { useEffect, useMemo, useState } from "react";
import { Banknote, Landmark } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { useToast } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import {
  getTodayString,
  localInputToUtcIso,
} from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { roundCents } from "../../domain/settlementTotals";
import type { DriverSettlement } from "../../domain/entities";
import { useBatchDisburseSettlements } from "../../application/hooks";
import { settlementsCopy } from "../copy/settlementsCopy";
import {
  partitionSettlementsByClabe,
  sumNetAmount,
} from "../utils/settlementBatchOmit";
import {
  groupSettlementsByOperator,
  type SettlementOperatorGroup,
} from "../utils/groupSettlementsByOperator";

const copy = settlementsCopy.workbench.batchRegister;

type MethodKey = "bank_transfer" | "cash";

interface BlockDraft {
  readonly reference: string;
  readonly paidOn: string;
}

/** Fecha calendario local → ISO con offset (hora local actual del día). */
function localDateToDisbursedAtIso(dateYmd: string): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return localInputToUtcIso(`${dateYmd}T${hh}:${mm}`);
}

function uniqueNames(
  settlements: readonly DriverSettlement[],
  pick: (s: DriverSettlement) => string | null | undefined,
): string {
  const names = new Set<string>();
  for (const s of settlements) {
    const name = pick(s)?.trim();
    if (name) names.add(name);
  }
  return [...names].join(", ");
}

function sessionParticipatedInActors(
  settlements: readonly DriverSettlement[],
  userId: string | null | undefined,
): boolean {
  if (!userId) return false;
  return settlements.some(
    (s) =>
      s.createdBy === userId ||
      s.submittedBy === userId ||
      s.approvedBy === userId,
  );
}

export type BatchRegisterActorAlertKind =
  | "separation_ok"
  | "sole_responsible"
  | "none";

export function resolveBatchRegisterActorAlertKind(input: {
  settlements: readonly DriverSettlement[];
  userId: string | null | undefined;
  armers: string;
  approvers: string;
}): BatchRegisterActorAlertKind {
  if (!input.armers || !input.approvers) return "none";
  if (sessionParticipatedInActors(input.settlements, input.userId)) {
    return "sole_responsible";
  }
  return "separation_ok";
}

interface MethodBlock {
  readonly method: MethodKey;
  readonly operators: readonly SettlementOperatorGroup[];
  readonly settlementIds: readonly string[];
  readonly total: number;
}

interface SettlementBatchRegisterSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  settlements: readonly DriverSettlement[];
  /** employeeId → hasClabe (HB-T5: solo boolean). */
  hasClabeByEmployeeId: ReadonlyMap<string, boolean>;
  /** Sesión actual para copy R5 (C23). */
  currentUserId?: string | null;
  onSuccess?: () => void;
}

/**
 * Operate-Pag-Registrar · dos bloques (Transferencia / Efectivo).
 * Un `batch/disburse` por método con `references` (TEC-B F4).
 */
export function SettlementBatchRegisterSheet({
  open,
  onOpenChange,
  settlements,
  hasClabeByEmployeeId,
  currentUserId = null,
  onSuccess,
}: SettlementBatchRegisterSheetProps) {
  const { toast } = useToast();
  const mutation = useBatchDisburseSettlements();
  const [apiError, setApiError] = useState<string | null>(null);
  const today = getTodayString();
  const [drafts, setDrafts] = useState<Record<MethodKey, BlockDraft>>(() => ({
    bank_transfer: { reference: "", paidOn: today },
    cash: { reference: "", paidOn: today },
  }));
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) return;
    setApiError(null);
    setTouched(false);
    setDrafts({
      bank_transfer: { reference: "", paidOn: getTodayString() },
      cash: { reference: "", paidOn: getTodayString() },
    });
  }, [open]);

  const { spei, cash } = useMemo(
    () => partitionSettlementsByClabe(settlements, hasClabeByEmployeeId),
    [settlements, hasClabeByEmployeeId],
  );

  const blocks = useMemo((): MethodBlock[] => {
    const result: MethodBlock[] = [];
    if (spei.length > 0) {
      const operators = groupSettlementsByOperator(spei);
      result.push({
        method: "bank_transfer",
        operators,
        settlementIds: spei.map((s) => s.id),
        total: roundCents(sumNetAmount(spei)),
      });
    }
    if (cash.length > 0) {
      const operators = groupSettlementsByOperator(cash);
      result.push({
        method: "cash",
        operators,
        settlementIds: cash.map((s) => s.id),
        total: roundCents(sumNetAmount(cash)),
      });
    }
    return result;
  }, [spei, cash]);

  const total = useMemo(
    () => roundCents(sumNetAmount(settlements)),
    [settlements],
  );

  const armers = useMemo(
    () =>
      uniqueNames(
        settlements,
        (s) => s.submittedByName ?? s.createdByName,
      ),
    [settlements],
  );
  const approvers = useMemo(
    () => uniqueNames(settlements, (s) => s.approvedByName),
    [settlements],
  );
  const actorAlertKind = useMemo(
    () =>
      resolveBatchRegisterActorAlertKind({
        settlements,
        userId: currentUserId,
        armers,
        approvers,
      }),
    [approvers, armers, currentUserId, settlements],
  );

  const isPending = mutation.isPending;
  const count = settlements.length;

  const errors = (method: MethodKey): { reference?: string; paidOn?: string } => {
    const draft = drafts[method];
    return {
      reference: draft.reference.trim() ? undefined : copy.referenceRequired,
      paidOn: !draft.paidOn
        ? copy.disbursedAtRequired
        : draft.paidOn > today
          ? copy.futureDate
          : undefined,
    };
  };

  const valid = blocks.every((block) => {
    const e = errors(block.method);
    return !e.reference && !e.paidOn;
  });

  const update = (method: MethodKey, patch: Partial<BlockDraft>) =>
    setDrafts((prev) => ({ ...prev, [method]: { ...prev[method], ...patch } }));

  const onSubmit = async () => {
    setTouched(true);
    setApiError(null);
    if (!valid || isPending || blocks.length === 0) return;

    for (const s of settlements) {
      if (!s.approvalRevision) {
        setApiError(copy.emptyEligible);
        return;
      }
    }

    try {
      let processed = 0;
      const omittedReasons: string[] = [];
      for (const block of blocks) {
        const expectedRevisions: Record<string, string> = {};
        for (const id of block.settlementIds) {
          const settlement = settlements.find((s) => s.id === id);
          if (!settlement?.approvalRevision) {
            setApiError(copy.emptyEligible);
            return;
          }
          expectedRevisions[id] = settlement.approvalRevision;
        }
        const result = await mutation.mutateAsync({
          settlementIds: [...block.settlementIds],
          references: {
            [block.method]: drafts[block.method].reference.trim(),
          },
          disbursedAt: localDateToDisbursedAtIso(drafts[block.method].paidOn),
          expectedRevisions,
        });
        processed += result.processed.length;
        for (const omit of result.omitted) {
          omittedReasons.push(omit.reason);
        }
      }

      const omitted = omittedReasons.length;
      toast({
        title:
          omitted > 0
            ? copy.successPartial(processed, omitted)
            : copy.successTitle(processed),
        description:
          omitted > 0 ? omittedReasons.slice(0, 3).join("; ") : undefined,
        variant: "success",
      });
      onOpenChange(false);
      onSuccess?.();
    } catch (error) {
      const message = getErrorMessage(error);
      setApiError(message);
      toast({
        title: copy.errorTitle,
        description: message,
        variant: "destructive",
      });
    }
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !isPending && onOpenChange(next)}
    >
      <SheetContent
        className="flex w-full flex-col overflow-y-auto sm:max-w-md"
        data-testid="settlement-batch-register-sheet"
        onFocusOutside={(e) => e.preventDefault()}
      >
        <SheetHeader className="space-y-1 text-left">
          <SheetTitle>{copy.title(count)}</SheetTitle>
          <SheetDescription>{copy.description}</SheetDescription>
        </SheetHeader>

        <div className="mt-6 flex-1 space-y-6">
          {blocks.map((block) => {
            const e = touched ? errors(block.method) : {};
            const Icon = block.method === "bank_transfer" ? Landmark : Banknote;
            const refId = `batch-register-ref-${block.method}`;
            const dateId = `batch-register-date-${block.method}`;
            const title =
              block.method === "bank_transfer" ? copy.transfer : copy.cash;
            return (
              <section
                key={block.method}
                className="space-y-4 rounded-lg border border-border p-4"
                aria-label={title}
                data-testid={
                  block.method === "bank_transfer"
                    ? "batch-register-spei"
                    : "batch-register-cash"
                }
              >
                <header className="flex items-baseline gap-2">
                  <Icon
                    aria-hidden
                    className="h-4 w-4 self-center text-muted-foreground"
                  />
                  <h3 className="text-sm font-semibold">{title}</h3>
                  <span className="text-xs text-muted-foreground">
                    {copy.operators(block.operators.length)}
                  </span>
                  <span className="ml-auto font-mono text-sm font-semibold tabular-nums">
                    {formatMxCurrency(block.total)}
                  </span>
                </header>
                <ul className="space-y-1 text-sm">
                  {block.operators.map((row) => (
                    <li key={row.employeeId} className="flex gap-2">
                      <span className="min-w-0 break-words">
                        {row.employeeFullName}
                      </span>
                      <span className="ml-auto font-mono tabular-nums text-muted-foreground">
                        {formatMxCurrency(row.total)}
                      </span>
                    </li>
                  ))}
                </ul>
                {block.operators.some((o) => o.settlementIds.length > 1) ? (
                  <p className="text-xs text-muted-foreground">
                    {copy.multiWeekHint}
                  </p>
                ) : null}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor={dateId}>{copy.disbursedAtLabel}</Label>
                    <Input
                      id={dateId}
                      type="date"
                      max={today}
                      value={drafts[block.method].paidOn}
                      onChange={(event) =>
                        update(block.method, { paidOn: event.target.value })
                      }
                      aria-invalid={e.paidOn ? true : undefined}
                    />
                    {e.paidOn ? (
                      <p className="text-xs text-destructive">{e.paidOn}</p>
                    ) : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor={refId}>
                      {block.method === "bank_transfer"
                        ? copy.transferReference
                        : copy.cashReference}
                    </Label>
                    <Input
                      id={refId}
                      value={drafts[block.method].reference}
                      onChange={(event) =>
                        update(block.method, {
                          reference: event.target.value,
                        })
                      }
                      aria-invalid={e.reference ? true : undefined}
                      autoComplete="off"
                    />
                    {e.reference ? (
                      <p className="text-xs text-destructive">{e.reference}</p>
                    ) : null}
                  </div>
                </div>
              </section>
            );
          })}

          {actorAlertKind === "separation_ok" ? (
            <Alert data-testid="batch-register-actor-alert">
              <AlertTitle>{copy.canRegisterAlertTitle}</AlertTitle>
              <AlertDescription>
                {copy.canRegisterAlertBody(armers, approvers)}
              </AlertDescription>
            </Alert>
          ) : null}
          {actorAlertKind === "sole_responsible" ? (
            <Alert data-testid="batch-register-actor-alert">
              <AlertTitle>{copy.soleResponsibleAlertTitle}</AlertTitle>
              <AlertDescription>{copy.soleResponsibleAlertBody}</AlertDescription>
            </Alert>
          ) : null}

          {apiError ? (
            <Alert variant="destructive">
              <AlertTitle>{copy.errorTitle}</AlertTitle>
              <AlertDescription>{apiError}</AlertDescription>
            </Alert>
          ) : null}
        </div>

        <SheetFooter className="mt-6 flex-row items-center gap-2 border-t border-border pt-4 sm:justify-between">
          <span className="text-sm">
            <span className="text-muted-foreground">{`${copy.totalLabel} `}</span>
            <span className="font-mono font-semibold tabular-nums">
              {formatMxCurrency(total)}
            </span>
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isPending}
            >
              {copy.cancel}
            </Button>
            <Button
              type="button"
              onClick={() => void onSubmit()}
              disabled={isPending || count === 0 || blocks.length === 0}
              data-testid="batch-register-submit"
            >
              {isPending ? copy.pending : copy.confirmTotal(formatMxCurrency(total))}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
