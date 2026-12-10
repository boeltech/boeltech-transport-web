import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQueries } from "@tanstack/react-query";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { Skeleton } from "@shared/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { Textarea } from "@shared/ui/text-area/textarea";
import { cn } from "@shared/lib/utils/cn";
import { useToast } from "@shared/hooks";
import { getErrorMessage, isApiError } from "@shared/api/interceptors/error-handler";
import { getTodayString } from "@shared/utils/dateUtils";
import {
  useBatchAssignmentPreview,
  useBatchCreateTemplateAssignments,
  useCancelScheduledAssignment,
  useCompensationTemplates,
} from "../../../application/hooks";
import { COMPENSATION_TEMPLATES_PATH } from "../../../application/compensationRoutes";
import { compensationApi } from "../../../infrastructure/compensationApi";
import { compensationQueryKeys, COMPENSATION_ERROR_CODES } from "../../../domain";
import type {
  BatchAssignmentConflict,
  BatchAssignmentPreviewEmployee,
  CompensationTemplate,
} from "../../../domain/entities";
import { tariffCopy } from "../../copy/tariffCopy";
import { formatTariffDay, shiftTariffDay } from "../../utils/tariffDates";
import {
  isMidPeriod,
  overrideTooEarly,
  planTariffChange,
  resolveChosenEffectiveFrom,
  type MidPeriodChoice,
  type TariffFromChoice,
} from "../../utils/tariffChangePlan";
import { TariffTimelineBar } from "./TariffTimelineBar";

const copy = tariffCopy.change;

export interface ChangeTariffOperator {
  readonly employeeId: string;
  readonly fullName: string | null;
}

export type ChangeTariffMode = "change" | "assign";

function conflictBlocksConfirm(conflict: BatchAssignmentConflict | undefined): boolean {
  if (!conflict) return false;
  return (
    conflict.reason === "period_mismatch" ||
    conflict.code === COMPENSATION_ERROR_CODES.COMPENSATION_PERIOD_MISMATCH ||
    conflict.code === COMPENSATION_ERROR_CODES.TEMPLATE_NOT_PAYABLE ||
    conflict.reason === "period_settled"
  );
}

function conflictMessage(conflict: BatchAssignmentConflict): string {
  if (
    conflict.reason === "period_mismatch" ||
    conflict.code === COMPENSATION_ERROR_CODES.COMPENSATION_PERIOD_MISMATCH
  ) {
    const rhythm = conflict.employeeSalaryType;
    return rhythm ? copy.periodMismatch(rhythm) : copy.periodMismatchGeneric;
  }
  if (conflict.code === COMPENSATION_ERROR_CODES.TEMPLATE_NOT_PAYABLE) {
    return copy.notPayable;
  }
  return conflict.message ?? copy.skipped;
}

function isScheduledConflict(conflict: BatchAssignmentConflict | undefined): boolean {
  return conflict?.reason === "previous_starts_on_or_after";
}

function inactiveReasonLabel(template: CompensationTemplate): string {
  if (template.inactiveReason === "superseded") return copy.supersededTariff;
  return copy.inactiveTariff;
}

function SegButton({
  active,
  onClick,
  children,
  testId,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      data-testid={testId}
      className={cn(
        "rounded-md border px-2.5 py-1.5 text-left text-xs font-medium transition-colors",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-background text-foreground hover:bg-muted/60",
      )}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/**
 * Mutación UI única de asignación (TEC-A F2 · D4/D5 · D19).
 * `variant="panel"` embebe el mismo formulario sin Sheet (corrida).
 */
export function ChangeTariffSheet({
  open,
  onOpenChange,
  operators,
  excludeTemplateId,
  initialTemplateId,
  mode = "change",
  variant = "sheet",
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  operators: readonly ChangeTariffOperator[];
  /** Tarifa que se está dejando (p. ej. la que se va a desactivar). */
  excludeTemplateId?: string;
  /** Prefill del selector (p. ej. CTA desde ficha de tarifa). */
  initialTemplateId?: string;
  mode?: ChangeTariffMode;
  variant?: "sheet" | "panel";
  onDone?: () => void;
}) {
  const { toast } = useToast();
  const today = getTodayString();
  const isAssign = mode === "assign";
  const isMass = operators.length > 1;
  const employeeIds = useMemo(() => operators.map((o) => o.employeeId), [operators]);

  const templatesQuery = useCompensationTemplates(
    { groupBy: "family", scope: "current", page: 1, pageSize: 50 },
    { enabled: open },
  );
  const inactiveQuery = useCompensationTemplates(
    { groupBy: "family", status: "inactive", page: 1, pageSize: 20 },
    { enabled: open },
  );

  const selectableTemplates = useMemo(
    () =>
      (templatesQuery.data?.data ?? []).filter(
        (tpl) => tpl.status === "active" && tpl.id !== excludeTemplateId,
      ),
    [excludeTemplateId, templatesQuery.data?.data],
  );
  const ineligibleTemplates = useMemo(() => {
    const activeIds = new Set(selectableTemplates.map((t) => t.id));
    return (inactiveQuery.data?.data ?? []).filter(
      (tpl) => tpl.id !== excludeTemplateId && !activeIds.has(tpl.id),
    );
  }, [excludeTemplateId, inactiveQuery.data?.data, selectableTemplates]);

  const [templateId, setTemplateId] = useState("");
  const [fromChoice, setFromChoice] = useState<TariffFromChoice>("suggested");
  const [otherDate, setOtherDate] = useState<string | null>(null);
  const [midPeriodChoice, setMidPeriodChoice] = useState<MidPeriodChoice | null>("next");
  const [reason, setReason] = useState("");
  const [replaceIds, setReplaceIds] = useState<Set<string>>(() => new Set());
  const [concurrentNames, setConcurrentNames] = useState<string[]>([]);

  useEffect(() => {
    if (!open) {
      setTemplateId("");
      setFromChoice("suggested");
      setOtherDate(null);
      setMidPeriodChoice("next");
      setReason("");
      setReplaceIds(new Set());
      setConcurrentNames([]);
      return;
    }
    if (
      initialTemplateId &&
      selectableTemplates.some((tpl) => tpl.id === initialTemplateId) &&
      !templateId
    ) {
      setTemplateId(initialTemplateId);
    }
  }, [open, initialTemplateId, selectableTemplates, templateId]);

  const probe = useBatchAssignmentPreview(
    templateId
      ? { templateId, employeeIds, effectiveFrom: today, closePreviousAssignment: true }
      : null,
    { enabled: open },
  );

  const probeByEmployee = useMemo(() => {
    const map = new Map<string, BatchAssignmentPreviewEmployee>();
    for (const employee of probe.data?.employees ?? []) {
      map.set(employee.employeeId, employee);
    }
    return map;
  }, [probe.data]);

  const primary = useMemo(() => {
    for (const id of employeeIds) {
      const row = probeByEmployee.get(id);
      if (row) return row;
    }
    return null;
  }, [employeeIds, probeByEmployee]);

  const suggested = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const employee of probe.data?.employees ?? []) {
      map.set(employee.employeeId, employee.suggestedEffectiveFrom);
    }
    return map;
  }, [probe.data]);

  const minEffective = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const employee of probe.data?.employees ?? []) {
      map.set(
        employee.employeeId,
        employee.minEffectiveFrom ?? employee.suggestedEffectiveFrom,
      );
    }
    return map;
  }, [probe.data]);

  const isFirstTariff =
    isAssign ||
    Boolean(
      primary?.firstUnpaidTripDay &&
        !(primary.timeline ?? []).some((s) => s.change === "closed" || s.change === "unchanged"),
    );

  const override = useMemo(
    () =>
      resolveChosenEffectiveFrom({
        choice: fromChoice,
        otherDate,
        midPeriodChoice,
        nextPeriodStart: primary?.nextPeriodStart ?? null,
        currentPeriod: primary?.currentPeriod ?? null,
      }),
    [fromChoice, midPeriodChoice, otherDate, primary?.currentPeriod, primary?.nextPeriodStart],
  );

  const tooEarly = overrideTooEarly(override, minEffective);
  const midPeriod =
    fromChoice === "other" && otherDate ? isMidPeriod(otherDate, primary?.currentPeriod) : false;

  const groups = useMemo(
    () => (templateId && probe.data ? planTariffChange(employeeIds, suggested, override, today) : []),
    [employeeIds, override, probe.data, suggested, templateId, today],
  );

  const groupPreviews = useQueries({
    queries: groups.map((group) => {
      const params = {
        templateId,
        employeeIds: [...group.employeeIds],
        effectiveFrom: group.effectiveFrom,
        effectiveTo: null,
        closePreviousAssignment: true,
      };
      return {
        queryKey: compensationQueryKeys.assignmentBatchPreview(params),
        queryFn: () => compensationApi.previewBatchAssignments(params),
        enabled: open && !tooEarly,
        retry: false,
      };
    }),
  });

  const previewConflictIds = useMemo(() => {
    const ids = new Set<string>();
    for (const q of groupPreviews) {
      for (const c of q.data?.conflicts ?? []) ids.add(c.employeeId);
    }
    return ids;
  }, [groupPreviews]);

  const rows = useMemo(() => {
    const byEmployee = new Map<
      string,
      { from: string; employee?: BatchAssignmentPreviewEmployee; conflict?: BatchAssignmentConflict }
    >();
    groups.forEach((group, index) => {
      const data = groupPreviews[index]?.data;
      for (const id of group.employeeIds) {
        byEmployee.set(id, {
          from: group.effectiveFrom,
          employee: data?.employees.find((e) => e.employeeId === id),
          conflict: data?.conflicts.find((c) => c.employeeId === id),
        });
      }
    });
    return operators.map((operator) => ({ operator, ...byEmployee.get(operator.employeeId) }));
  }, [groupPreviews, groups, operators]);

  const sharedRange = useMemo(() => {
    const froms = rows.map((row) => row.from).filter((from): from is string => Boolean(from)).sort();
    if (froms.length === 0) return null;
    return { start: shiftTariffDay(froms[0]!, -28), end: shiftTariffDay(froms[froms.length - 1]!, 27) };
  }, [rows]);

  const willChange = rows.filter((row) => {
    if (row.employee?.outcome !== "create") return false;
    if (!isScheduledConflict(row.conflict)) return true;
    const scheduledId =
      row.employee.scheduled?.assignmentId ?? row.conflict?.existingAssignmentId ?? null;
    return scheduledId != null && replaceIds.has(scheduledId);
  }).length;

  const hasBlockingConflict = rows.some((row) => {
    if (isScheduledConflict(row.conflict)) return false;
    return conflictBlocksConfirm(row.conflict);
  });

  const previewsLoading = probe.isFetching || groupPreviews.some((q) => q.isFetching);
  const create = useBatchCreateTemplateAssignments();
  const cancelScheduled = useCancelScheduledAssignment();
  const emptyTariffsCopy = isAssign ? copy.noTariffsAssign : copy.noTariffs;
  const selectedTemplate = selectableTemplates.find((t) => t.id === templateId);
  const pending = create.isPending || cancelScheduled.isPending;

  const minHintDate = useMemo(() => {
    let min: string | null = null;
    for (const date of minEffective.values()) {
      if (date && (min === null || date < min)) min = date;
    }
    return min;
  }, [minEffective]);

  const save = async () => {
    if (!templateId || tooEarly || groups.length === 0) return;
    if (midPeriod && !midPeriodChoice) return;
    if (hasBlockingConflict) return;
    setConcurrentNames([]);

    const note = reason.trim() ? reason.trim() : null;
    let created = 0;
    const skipped: BatchAssignmentConflict[] = [];
    const unexpected: string[] = [];

    try {
      for (const id of replaceIds) {
        await cancelScheduled.mutateAsync({ id, reason: note });
      }

      for (const group of groups) {
        const result = await create.mutateAsync({
          templateId,
          employeeIds: [...group.employeeIds],
          effectiveFrom: group.effectiveFrom,
          closePreviousAssignment: true,
          reason: note,
        });
        created += result.createdCount;
        skipped.push(...result.conflicts);
        for (const conflict of result.conflicts) {
          if (!previewConflictIds.has(conflict.employeeId)) {
            unexpected.push(
              conflict.employeeFullName ??
                operators.find((o) => o.employeeId === conflict.employeeId)?.fullName ??
                conflict.employeeId,
            );
          }
        }
      }

      if (unexpected.length > 0 && created === 0) {
        setConcurrentNames(unexpected);
        return;
      }

      toast({
        title:
          created > 0
            ? isAssign
              ? copy.savedAssign(created)
              : copy.saved(created)
            : copy.failed,
        description:
          skipped.length > 0 ? `${copy.partial(skipped.length)}: ${skipped[0]!.message ?? ""}` : undefined,
        variant: skipped.length > 0 ? "warning" : "success",
      });
      if (created > 0) {
        onOpenChange(false);
        onDone?.();
      } else if (unexpected.length > 0) {
        setConcurrentNames(unexpected);
      }
    } catch (error) {
      const notPayable =
        isApiError(error) && error.code === COMPENSATION_ERROR_CODES.TEMPLATE_NOT_PAYABLE;
      toast({
        title: copy.failed,
        description: notPayable ? copy.notPayable : getErrorMessage(error),
        variant: "destructive",
      });
    }
  };

  const closedSegment = primary?.timeline?.find((s) => s.change === "closed");
  const newSegment = primary?.timeline?.find((s) => s.change === "new");
  const fromDate = rows[0]?.from;

  const form = (
    <>
      <div className={variant === "sheet" ? "mt-6 flex-1 space-y-5" : "space-y-4"}>
        {concurrentNames.length > 0 ? (
          <Alert variant="warning" data-testid="change-tariff-concurrent">
            <AlertTitle>{copy.concurrentTitle(concurrentNames[0]!)}</AlertTitle>
            <AlertDescription className="space-y-2">
              <p>{copy.concurrentBody}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setConcurrentNames([]);
                  void probe.refetch();
                }}
              >
                {copy.concurrentRefresh}
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="space-y-1.5">
          <Label>{isAssign ? copy.tariffAssign : copy.tariff}</Label>
          {templatesQuery.isLoading ? (
            <Skeleton className="h-9 w-full" />
          ) : selectableTemplates.length === 0 ? (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">{emptyTariffsCopy}</p>
              <Button asChild variant="outline" size="sm">
                <Link to={COMPENSATION_TEMPLATES_PATH}>{copy.goToTariffs}</Link>
              </Button>
            </div>
          ) : (
            <div
              className="space-y-2"
              role="listbox"
              aria-label={isAssign ? copy.tariffAssign : copy.tariff}
              data-testid="change-tariff-template"
            >
              {selectableTemplates.map((tpl) => {
                const selected = templateId === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    data-testid="change-tariff-template-option"
                    data-template-id={tpl.id}
                    className={cn(
                      "flex w-full items-start justify-between gap-3 rounded-md border px-3 py-2 text-left text-sm",
                      selected ? "border-primary bg-primary/5" : "border-border hover:bg-muted/40",
                    )}
                    onClick={() => setTemplateId(tpl.id)}
                  >
                    <span className="font-medium">{copy.version(tpl.name, tpl.version)}</span>
                  </button>
                );
              })}
              {ineligibleTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  className="flex w-full items-start justify-between gap-3 rounded-md border border-dashed border-border px-3 py-2 text-left text-sm text-muted-foreground"
                  data-testid="change-tariff-template-ineligible"
                >
                  <span>
                    <span className="font-medium text-foreground/80">
                      {copy.version(tpl.name, tpl.version)}
                    </span>
                    <span className="mt-0.5 block text-xs">{inactiveReasonLabel(tpl)}</span>
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {templateId ? (
          <div className="space-y-2">
            <Label id="change-tariff-from-label">{copy.from}</Label>
            <div
              className="flex flex-wrap gap-2"
              role="radiogroup"
              aria-labelledby="change-tariff-from-label"
              data-testid="change-tariff-from-seg"
            >
              {isMass ? (
                <>
                  <SegButton
                    active={fromChoice === "suggested"}
                    testId="change-tariff-from-suggested"
                    onClick={() => {
                      setFromChoice("suggested");
                      setOtherDate(null);
                    }}
                  >
                    {copy.fromEachUnpaid}
                  </SegButton>
                  <SegButton
                    active={fromChoice === "other"}
                    testId="change-tariff-from-other"
                    onClick={() => setFromChoice("other")}
                  >
                    {otherDate ? copy.fromOtherWithDate(formatTariffDay(otherDate)) : copy.fromSameDate}
                  </SegButton>
                </>
              ) : isFirstTariff ? (
                <>
                  <SegButton
                    active={fromChoice === "suggested"}
                    testId="change-tariff-from-suggested"
                    onClick={() => {
                      setFromChoice("suggested");
                      setOtherDate(null);
                    }}
                  >
                    {copy.fromFirstTrip(formatTariffDay(primary?.suggestedEffectiveFrom ?? today))}
                  </SegButton>
                  {primary?.nextPeriodStart ? (
                    <SegButton
                      active={fromChoice === "next"}
                      testId="change-tariff-from-next"
                      onClick={() => {
                        setFromChoice("next");
                        setOtherDate(null);
                      }}
                    >
                      {copy.fromCurrentPeriod(formatTariffDay(primary.nextPeriodStart))}
                    </SegButton>
                  ) : null}
                  <SegButton
                    active={fromChoice === "other"}
                    testId="change-tariff-from-other"
                    onClick={() => setFromChoice("other")}
                  >
                    {otherDate ? copy.fromOtherWithDate(formatTariffDay(otherDate)) : copy.fromOther}
                  </SegButton>
                </>
              ) : (
                <>
                  <SegButton
                    active={fromChoice === "suggested"}
                    testId="change-tariff-from-suggested"
                    onClick={() => {
                      setFromChoice("suggested");
                      setOtherDate(null);
                    }}
                  >
                    {copy.fromUnpaidPeriod(formatTariffDay(primary?.suggestedEffectiveFrom ?? today))}
                  </SegButton>
                  {primary?.nextPeriodStart ? (
                    <SegButton
                      active={fromChoice === "next"}
                      testId="change-tariff-from-next"
                      onClick={() => {
                        setFromChoice("next");
                        setOtherDate(null);
                      }}
                    >
                      {copy.fromNextPeriod(formatTariffDay(primary.nextPeriodStart))}
                    </SegButton>
                  ) : null}
                  <SegButton
                    active={fromChoice === "other"}
                    testId="change-tariff-from-other"
                    onClick={() => setFromChoice("other")}
                  >
                    {otherDate ? copy.fromOtherWithDate(formatTariffDay(otherDate)) : copy.fromOther}
                  </SegButton>
                </>
              )}
            </div>

            {fromChoice === "other" ? (
              <Input
                id="change-tariff-from"
                type="date"
                className="w-44"
                value={otherDate ?? ""}
                min={minHintDate ?? undefined}
                onChange={(event) => {
                  setOtherDate(event.target.value || null);
                  setMidPeriodChoice("next");
                }}
                aria-invalid={tooEarly ? true : undefined}
                data-testid="change-tariff-from"
              />
            ) : null}

            <p
              className={tooEarly ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
              data-testid="change-tariff-from-hint"
            >
              {tooEarly
                ? copy.tooEarly
                : midPeriod
                  ? copy.fromHintMid
                  : isFirstTariff
                    ? copy.fromHintFirst
                    : isMass
                      ? copy.fromHintMass
                      : minHintDate
                        ? copy.fromHintMin(formatTariffDay(minHintDate))
                        : copy.fromHint}
            </p>

            {midPeriod && otherDate && primary?.currentPeriod ? (
              <div
                className="space-y-3 rounded-md border border-warning/40 bg-warning-soft p-3 text-sm text-warning-soft-foreground"
                data-testid="change-tariff-mid-period"
              >
                <p className="font-medium">
                  {copy.midPeriodTitle(
                    formatTariffDay(otherDate),
                    formatTariffDay(primary.currentPeriod.start),
                    formatTariffDay(primary.currentPeriod.end),
                  )}
                </p>
                <p>{copy.midPeriodBody}</p>
                <div className="space-y-2" role="radiogroup" aria-label={copy.midPeriodBody}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={midPeriodChoice === "next"}
                    className={cn(
                      "flex w-full gap-2 rounded-md border bg-card p-2.5 text-left",
                      midPeriodChoice === "next" ? "border-primary" : "border-border",
                    )}
                    onClick={() => setMidPeriodChoice("next")}
                    data-testid="change-tariff-mid-next"
                  >
                    <span
                      className={cn(
                        "mt-0.5 size-3.5 shrink-0 rounded-full border border-primary",
                        midPeriodChoice === "next" && "bg-primary",
                      )}
                    />
                    <span>
                      <span className="block font-medium">
                        {copy.midPeriodNext(formatTariffDay(primary.nextPeriodStart ?? otherDate))}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {copy.midPeriodNextHint(
                          closedSegment
                            ? `${closedSegment.templateName} v${closedSegment.templateVersion}`
                            : "la tarifa actual",
                        )}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={midPeriodChoice === "period_start"}
                    className={cn(
                      "flex w-full gap-2 rounded-md border bg-card p-2.5 text-left",
                      midPeriodChoice === "period_start" ? "border-primary" : "border-border",
                    )}
                    onClick={() => setMidPeriodChoice("period_start")}
                    data-testid="change-tariff-mid-start"
                  >
                    <span
                      className={cn(
                        "mt-0.5 size-3.5 shrink-0 rounded-full border border-primary",
                        midPeriodChoice === "period_start" && "bg-primary",
                      )}
                    />
                    <span>
                      <span className="block font-medium">
                        {copy.midPeriodStart(formatTariffDay(primary.currentPeriod.start))}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {copy.midPeriodStartHint(
                          selectedTemplate
                            ? copy.version(selectedTemplate.name, selectedTemplate.version)
                            : "la tarifa nueva",
                        )}
                      </span>
                    </span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {templateId && !isMass && fromDate && !previewsLoading ? (
          <div className="space-y-2" data-testid="change-tariff-what-happens">
            <p className="text-sm font-semibold">{copy.whatHappens}</p>
            <ul className="space-y-1.5 text-sm text-muted-foreground">
              {closedSegment ? (
                <li>
                  {copy.impactClose(
                    `${closedSegment.templateName} v${closedSegment.templateVersion}`,
                    formatTariffDay(closedSegment.effectiveTo ?? shiftTariffDay(fromDate, -1)),
                  )}
                </li>
              ) : null}
              {newSegment || selectedTemplate ? (
                <li>
                  {isFirstTariff
                    ? copy.impactStartFirst(
                        selectedTemplate
                          ? copy.version(selectedTemplate.name, selectedTemplate.version)
                          : `${newSegment?.templateName} v${newSegment?.templateVersion}`,
                        formatTariffDay(fromDate),
                      )
                    : copy.impactStart(
                        selectedTemplate
                          ? copy.version(selectedTemplate.name, selectedTemplate.version)
                          : `${newSegment?.templateName} v${newSegment?.templateVersion}`,
                        formatTariffDay(fromDate),
                        primary?.currentPeriod
                          ? `del ${formatTariffDay(primary.currentPeriod.start)} al ${formatTariffDay(primary.currentPeriod.end)}`
                          : "",
                      )}
                </li>
              ) : null}
              {reason.trim() ? <li>{copy.impactNote}</li> : null}
            </ul>
            {(rows[0]?.employee?.timeline?.length ?? 0) > 0 ? (
              <TariffTimelineBar
                items={(rows[0]?.employee?.timeline ?? []).map((segment, index) => ({
                  key: `${segment.assignmentId ?? "new"}-${index}`,
                  label: `${segment.templateName} v${segment.templateVersion}`,
                  from: segment.effectiveFrom,
                  to: segment.effectiveTo,
                  emphasis: segment.change === "new",
                }))}
                rangeStart={sharedRange?.start ?? shiftTariffDay(fromDate, -28)}
                rangeEnd={sharedRange?.end ?? shiftTariffDay(fromDate, 27)}
                emptyLabel={copy.noTariff}
              />
            ) : null}
          </div>
        ) : null}

        {templateId && isMass ? (
          <div className="space-y-4" aria-busy={previewsLoading} data-testid="change-tariff-mass-groups">
            {(["create", "conflict", "skip"] as const).map((bucket) => {
              const bucketRows = rows.filter((row) => {
                if (bucket === "create") {
                  return (
                    row.employee?.outcome === "create" &&
                    !isScheduledConflict(row.conflict) &&
                    !conflictBlocksConfirm(row.conflict)
                  );
                }
                if (bucket === "conflict") {
                  return isScheduledConflict(row.conflict) || conflictBlocksConfirm(row.conflict);
                }
                return Boolean(
                  (row.conflict &&
                    !isScheduledConflict(row.conflict) &&
                    !conflictBlocksConfirm(row.conflict)) ||
                    (row.employee?.outcome === "skip" && !row.conflict),
                );
              });
              if (bucketRows.length === 0) return null;
              const title =
                bucket === "create"
                  ? copy.groupWillChange
                  : bucket === "conflict"
                    ? copy.groupConflict
                    : copy.groupSkip;
              return (
                <section key={bucket} className="space-y-2">
                  <p className="text-sm font-semibold">
                    {title}{" "}
                    <span className="font-mono text-xs font-medium text-muted-foreground">
                      {bucketRows.length}
                    </span>
                  </p>
                  <ul className="divide-y divide-border rounded-md border border-border">
                    {bucketRows.map((row) => {
                      const conflict = row.conflict;
                      const scheduled =
                        row.employee?.scheduled ??
                        (conflict &&
                        isScheduledConflict(conflict) &&
                        conflict.existingAssignmentId
                          ? {
                              assignmentId: conflict.existingAssignmentId,
                              templateName: conflict.existingTemplateName ?? "Tarifa programada",
                              templateVersion: conflict.existingTemplateVersion ?? 1,
                              effectiveFrom: conflict.existingEffectiveFrom ?? "",
                            }
                          : null);
                      const replacing =
                        scheduled != null && replaceIds.has(scheduled.assignmentId);
                      return (
                        <li
                          key={row.operator.employeeId}
                          className="space-y-1 px-3 py-2"
                          data-testid="change-tariff-row"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <span className="text-sm font-medium">
                              {row.operator.fullName ??
                                row.employee?.employeeFullName ??
                                row.operator.employeeId}
                            </span>
                            {row.from && bucket === "create" ? (
                              <span className="text-xs text-muted-foreground">
                                {copy.fromSuggested(formatTariffDay(row.from))}
                              </span>
                            ) : null}
                            {bucket === "conflict" && scheduled ? (
                              <Button
                                type="button"
                                variant="link"
                                size="sm"
                                className="h-auto p-0"
                                disabled={pending}
                                data-testid="change-tariff-replace-scheduled"
                                onClick={() => {
                                  setReplaceIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(scheduled.assignmentId)) {
                                      next.delete(scheduled.assignmentId);
                                    } else {
                                      next.add(scheduled.assignmentId);
                                    }
                                    return next;
                                  });
                                }}
                              >
                                {replacing ? "✓ " : ""}
                                {copy.replaceScheduled}
                              </Button>
                            ) : null}
                          </div>
                          {bucket === "conflict" && scheduled ? (
                            <p className="text-xs text-muted-foreground">
                              {replacing
                                ? "Se cancela el programado y se aplica el cambio."
                                : copy.replaceScheduledHint(
                                    `${scheduled.templateName} v${scheduled.templateVersion}`,
                                    formatTariffDay(scheduled.effectiveFrom),
                                  )}
                            </p>
                          ) : row.conflict && !isScheduledConflict(row.conflict) ? (
                            <p className="text-sm text-warning" data-testid="change-tariff-conflict">
                              {conflictMessage(row.conflict)}
                            </p>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
            {previewsLoading ? <Skeleton className="h-16 w-full" /> : null}
          </div>
        ) : null}

        {templateId && !isMass ? (
          <ul className="space-y-2" aria-busy={previewsLoading}>
            {rows.map((row) =>
              row.conflict && !isScheduledConflict(row.conflict) ? (
                <li key={row.operator.employeeId}>
                  <p
                    className="text-sm text-warning"
                    data-testid="change-tariff-conflict"
                    data-conflict-code={row.conflict.code}
                  >
                    {conflictMessage(row.conflict)}
                  </p>
                </li>
              ) : null,
            )}
            {previewsLoading ? (
              <li>
                <Skeleton className="h-8 w-full" />
              </li>
            ) : null}
          </ul>
        ) : null}

        {templateId ? (
          <div className="space-y-1.5">
            <Label htmlFor="change-tariff-note">
              {copy.note}{" "}
              <span className="font-normal text-muted-foreground">{copy.noteOptional}</span>
            </Label>
            <Textarea
              id="change-tariff-note"
              rows={2}
              value={reason}
              onChange={(event) => setReason(event.target.value.slice(0, 2000))}
              placeholder={copy.notePlaceholder}
              data-testid="change-tariff-note"
            />
          </div>
        ) : null}
      </div>

      <div
        className={
          variant === "sheet"
            ? "mt-6 flex flex-row justify-end gap-2 border-t border-border pt-4"
            : "flex justify-end gap-2"
        }
      >
        <Button
          variant={variant === "panel" ? "ghost" : "outline"}
          size={variant === "panel" ? "sm" : "default"}
          onClick={() => onOpenChange(false)}
          disabled={pending}
        >
          {copy.cancel}
        </Button>
        <Button
          size={variant === "panel" ? "sm" : "default"}
          onClick={() => void save()}
          disabled={
            !templateId ||
            tooEarly ||
            pending ||
            previewsLoading ||
            willChange === 0 ||
            hasBlockingConflict ||
            concurrentNames.length > 0
          }
          data-testid="change-tariff-save"
        >
          {pending
            ? cancelScheduled.isPending
              ? copy.replacingScheduled
              : copy.saving
            : isAssign
              ? copy.saveAssign(Math.max(willChange, 1))
              : copy.save(Math.max(willChange, 1))}
        </Button>
      </div>
    </>
  );

  if (variant === "panel") {
    if (!open) return null;
    return (
      <div className="space-y-3 rounded-md border border-border p-4" data-testid="change-tariff-sheet">
        <p className="text-sm font-semibold">{isAssign ? copy.titleAssign : copy.title}</p>
        <p className="text-xs text-muted-foreground">
          {isAssign ? copy.descriptionAssign(operators.length) : copy.description(operators.length)}
        </p>
        {form}
      </div>
    );
  }

  return (
    <Sheet open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-lg" data-testid="change-tariff-sheet">
        <SheetHeader className="space-y-1 text-left">
          <SheetTitle>{isAssign ? copy.titleAssign : copy.title}</SheetTitle>
          <SheetDescription>
            {isAssign ? copy.descriptionAssign(operators.length) : copy.description(operators.length)}
          </SheetDescription>
        </SheetHeader>
        {form}
        <SheetFooter className="sr-only" />
      </SheetContent>
    </Sheet>
  );
}
