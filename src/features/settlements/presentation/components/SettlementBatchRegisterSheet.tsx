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
import { settlementsApi } from "../../infrastructure/settlementsApi";
import type { PayRunPeriod } from "../../domain/payRun";
import { settlementsCopy } from "../copy/settlementsCopy";
import {
  partitionSettlementsByClabe,
  sumNetAmount,
} from "../utils/settlementBatchOmit";
import {
  groupSettlementsByOperator,
  type SettlementOperatorGroup,
} from "../utils/groupSettlementsByOperator";
import { formatOperatorSettlementMeta } from "../utils/formatSettlementFolioRange";
import {
  daysBetweenYmd,
  describeOperatorPayments,
  describeSelectionPeriod,
} from "../utils/settlementPeriodText";

const copy = settlementsCopy.workbench.batchRegister;

type MethodKey = "bank_transfer" | "cash";

/** Operadores a la vista por bloque; el resto se abre con «Ver los N». */
const VISIBLE_OPERATORS = 3;

const ALL_COLLAPSED: Record<MethodKey, boolean> = { bank_transfer: false, cash: false };

const referenceFieldId = (method: MethodKey) => `batch-register-ref-${method}`;
const dateFieldId = (method: MethodKey) => `batch-register-date-${method}`;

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
  /**
   * Últimos 4 de CLABE si el caller los tiene (p. ej. Empleados).
   * Settlements API no los expone (HB-T5); sin mapa se muestra «SPEI».
   */
  clabeLastFourByEmployeeId?: ReadonlyMap<string, string>;
  /** Día de pago del corte (YYYY-MM-DD) para el pie «N días después…». */
  payDate?: string | null;
  /** Para «Descargar recibos» vía C8 cuando hay contexto de corrida. */
  salaryPeriod?: PayRunPeriod | null;
  /** Sesión actual para copy R5 (C23). */
  currentUserId?: string | null;
  onSuccess?: () => void;
}

/**
 * Operate-Pag-Registrar · dos bloques (Transferencia / Efectivo).
 * Un `batch/disburse` por método con `references` (TEC-B F4 / TB4-P2-1).
 */
export function SettlementBatchRegisterSheet({
  open,
  onOpenChange,
  settlements,
  hasClabeByEmployeeId,
  clabeLastFourByEmployeeId,
  payDate = null,
  salaryPeriod = null,
  currentUserId = null,
  onSuccess,
}: SettlementBatchRegisterSheetProps) {
  const { toast } = useToast();
  const mutation = useBatchDisburseSettlements();
  const [apiError, setApiError] = useState<string | null>(null);
  const [receiptsBusy, setReceiptsBusy] = useState(false);
  const today = getTodayString();
  const [drafts, setDrafts] = useState<Record<MethodKey, BlockDraft>>(() => ({
    bank_transfer: { reference: "", paidOn: today },
    cash: { reference: "", paidOn: today },
  }));
  const [touched, setTouched] = useState(false);
  const [expanded, setExpanded] = useState(ALL_COLLAPSED);

  useEffect(() => {
    if (!open) return;
    setApiError(null);
    setTouched(false);
    setExpanded(ALL_COLLAPSED);
    setReceiptsBusy(false);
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

  const operatorCount = useMemo(() => {
    const ids = new Set(settlements.map((s) => s.employeeId));
    return ids.size;
  }, [settlements]);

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
  const paymentCount = settlements.length;

  const payDayFootnote = useMemo(() => {
    if (!payDate) return null;
    const paidDates = blocks
      .map((b) => drafts[b.method].paidOn)
      .filter(Boolean);
    const referencePaidOn =
      paidDates.sort().at(-1) ?? getTodayString();
    const delta = daysBetweenYmd(payDate, referencePaidOn);
    if (delta >= 0) return copy.daysAfterPayDay(delta);
    return copy.daysBeforePayDay(Math.abs(delta));
  }, [blocks, drafts, payDate]);

  const errors = (method: MethodKey): { reference?: string; paidOn?: string } => {
    const draft = drafts[method];
    return {
      reference: draft.reference.trim()
        ? undefined
        : method === "cash"
          ? copy.cashReferenceRequired
          : copy.referenceRequired,
      paidOn: !draft.paidOn
        ? copy.disbursedAtRequired
        : draft.paidOn > today
          ? copy.futureDate
          : undefined,
    };
  };

  /** En el orden en que se ven: fecha y referencia de cada bloque. */
  const firstInvalidFieldId = blocks
    .flatMap(({ method }) => {
      const e = errors(method);
      return [e.paidOn && dateFieldId(method), e.reference && referenceFieldId(method)];
    })
    .find(Boolean);

  const update = (method: MethodKey, patch: Partial<BlockDraft>) =>
    setDrafts((prev) => ({ ...prev, [method]: { ...prev[method], ...patch } }));

  const downloadCashReceipts = async () => {
    if (!salaryPeriod || !payDate) {
      toast({
        title: copy.downloadCashReceipts,
        description: copy.downloadCashReceiptsUnavailable,
        variant: "warning",
      });
      return;
    }
    if (receiptsBusy) return;
    setReceiptsBusy(true);
    try {
      await settlementsApi.exportPayRunReceipts(salaryPeriod, payDate);
    } catch (error) {
      toast({
        title: copy.errorTitle,
        description: getErrorMessage(error),
        variant: "destructive",
      });
    } finally {
      setReceiptsBusy(false);
    }
  };

  const onSubmit = async () => {
    setTouched(true);
    setApiError(null);
    if (isPending || blocks.length === 0) return;
    if (firstInvalidFieldId) {
      document.getElementById(firstInvalidFieldId)?.focus();
      return;
    }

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

  const rowMeta = (
    row: SettlementOperatorGroup,
    method: MethodKey,
  ): { detail: string; account: string | null } => {
    const numbers = row.settlements.map((s) => s.settlementNumber);
    const detail = formatOperatorSettlementMeta({
      weekCount: row.settlements.length,
      settlementNumbers: numbers,
      weeksLabel: () => describeOperatorPayments(row.settlements),
    });
    if (method === "cash") {
      return {
        detail: detail ? `${detail} · ${copy.noClabe}` : copy.noClabe,
        account: null,
      };
    }
    const lastFour = clabeLastFourByEmployeeId?.get(row.employeeId)?.trim();
    return {
      detail,
      account: lastFour ? copy.speiMask(lastFour) : copy.speiPlain,
    };
  };

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => !isPending && onOpenChange(next)}
    >
      <SheetContent
        className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-lg"
        data-testid="settlement-batch-register-sheet"
        onFocusOutside={(e) => e.preventDefault()}
      >
        <SheetHeader className="space-y-1 border-b border-border py-5 pl-6 pr-12 text-left">
          <SheetTitle>{copy.title(operatorCount)}</SheetTitle>
          <SheetDescription>
            <span className="block">
              {copy.description(
                describeSelectionPeriod(settlements),
                paymentCount,
                formatMxCurrency(total),
              )}
            </span>
            <span className="mt-1 block text-muted-foreground">
              {copy.descriptionHint}
            </span>
          </SheetDescription>
        </SheetHeader>

        <div
          className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5"
          data-testid="batch-register-body"
        >
          {blocks.map((block) => {
            const e = touched ? errors(block.method) : {};
            const Icon = block.method === "bank_transfer" ? Landmark : Banknote;
            const refId = referenceFieldId(block.method);
            const dateId = dateFieldId(block.method);
            const listId = `batch-register-list-${block.method}`;
            const hintId = `${refId}-hint`;
            const title =
              block.method === "bank_transfer" ? copy.transfer : copy.cash;
            const collapsible = block.operators.length > VISIBLE_OPERATORS;
            const isExpanded = expanded[block.method];
            const visibleOperators =
              collapsible && !isExpanded
                ? block.operators.slice(0, VISIBLE_OPERATORS)
                : block.operators;
            const toggle = collapsible ? (
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0 text-xs"
                aria-expanded={isExpanded}
                aria-controls={listId}
                aria-label={
                  isExpanded
                    ? copy.showFewerLabel(title)
                    : copy.showAllLabel(block.operators.length, title)
                }
                onClick={() =>
                  setExpanded((prev) => ({ ...prev, [block.method]: !isExpanded }))
                }
              >
                {isExpanded ? copy.showFewer : copy.showAll(block.operators.length)}
              </Button>
            ) : null;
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
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor={dateId} className="block">{copy.disbursedAtLabel}</Label>
                    <Input
                      id={dateId}
                      type="date"
                      max={today}
                      value={drafts[block.method].paidOn}
                      onChange={(event) =>
                        update(block.method, { paidOn: event.target.value })
                      }
                      aria-invalid={e.paidOn ? true : undefined}
                      aria-describedby={e.paidOn ? `${dateId}-error` : undefined}
                    />
                    {e.paidOn ? (
                      <p id={`${dateId}-error`} className="text-xs text-destructive">
                        {e.paidOn}
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor={refId} className="block">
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
                      aria-describedby={
                        [
                          e.reference && `${refId}-error`,
                          block.method === "cash" && hintId,
                        ]
                          .filter(Boolean)
                          .join(" ") || undefined
                      }
                    />
                    {e.reference ? (
                      <p id={`${refId}-error`} className="text-xs text-destructive">
                        {e.reference}
                      </p>
                    ) : null}
                    {block.method === "cash" ? (
                      <p id={hintId} className="text-xs text-muted-foreground">
                        {copy.cashReferenceHint}
                      </p>
                    ) : null}
                  </div>
                </div>
                <ul id={listId} className="space-y-2 text-sm">
                  {visibleOperators.map((row) => {
                    const meta = rowMeta(row, block.method);
                    return (
                      <li
                        key={row.employeeId}
                        className="flex flex-col gap-0.5"
                        data-testid={`batch-register-row-${row.employeeId}`}
                      >
                        <div className="flex gap-2">
                          <span className="min-w-0 break-words font-medium">
                            {row.employeeFullName}
                            {meta.detail ? (
                              <span className="font-normal text-muted-foreground">
                                {` · ${meta.detail}`}
                              </span>
                            ) : null}
                          </span>
                          <span className="ml-auto shrink-0 font-mono tabular-nums text-muted-foreground">
                            {formatMxCurrency(row.total)}
                          </span>
                        </div>
                        {meta.account ? (
                          <span className="text-xs text-muted-foreground">
                            {meta.account}
                          </span>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                {block.method === "bank_transfer" ? (
                  <div className="space-y-1 empty:hidden">
                    {block.operators.some((o) => o.settlementIds.length > 1) ? (
                      <p className="text-xs text-muted-foreground">
                        {copy.multiWeekHint}
                      </p>
                    ) : null}
                    {toggle}
                  </div>
                ) : null}
                {block.method === "cash" ? (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
                    {toggle}
                    {toggle ? (
                      <span aria-hidden className="text-muted-foreground">
                        ·
                      </span>
                    ) : null}
                    <Button
                      type="button"
                      variant="link"
                      size="sm"
                      className="h-auto p-0 text-xs"
                      disabled={receiptsBusy}
                      onClick={() => void downloadCashReceipts()}
                      data-testid="batch-register-download-receipts"
                    >
                      {copy.downloadCashReceipts}
                    </Button>
                  </div>
                ) : null}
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

        <SheetFooter className="flex flex-col gap-3 border-t border-border bg-background px-6 py-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
          <span
            className="min-w-0 flex-1 text-xs text-muted-foreground"
            data-testid="batch-register-payday-footnote"
          >
            {payDayFootnote ?? (
              <>
                <span className="text-muted-foreground">{`${copy.totalLabel} `}</span>
                <span className="font-mono text-sm font-semibold tabular-nums text-foreground">
                  {formatMxCurrency(total)}
                </span>
              </>
            )}
          </span>
          <div className="flex shrink-0 flex-wrap justify-end gap-2">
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
              className="max-w-full whitespace-normal text-left sm:whitespace-nowrap"
              onClick={() => void onSubmit()}
              disabled={isPending || operatorCount === 0 || blocks.length === 0}
              data-testid="batch-register-submit"
            >
              {isPending ? copy.pending : copy.confirm(operatorCount)}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
