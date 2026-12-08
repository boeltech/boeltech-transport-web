import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQueries } from "@tanstack/react-query";
import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { Skeleton } from "@shared/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@shared/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { useToast } from "@shared/hooks";
import { getErrorMessage, isApiError } from "@shared/api/interceptors/error-handler";
import { getTodayString } from "@shared/utils/dateUtils";
import {
  useBatchAssignmentPreview,
  useBatchCreateTemplateAssignments,
  useCompensationTemplates,
} from "../../../application/hooks";
import { COMPENSATION_TEMPLATES_PATH } from "../../../application/compensationRoutes";
import { compensationApi } from "../../../infrastructure/compensationApi";
import { compensationQueryKeys, COMPENSATION_ERROR_CODES } from "../../../domain";
import type { BatchAssignmentConflict, BatchAssignmentPreviewEmployee } from "../../../domain/entities";
import { tariffCopy } from "../../copy/tariffCopy";
import { formatTariffDay, shiftTariffDay } from "../../utils/tariffDates";
import { overrideTooEarly, planTariffChange } from "../../utils/tariffChangePlan";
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

/**
 * Mutación UI única de asignación (D19 · CA-U5/U6/U7/U8).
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
  const employeeIds = useMemo(() => operators.map((o) => o.employeeId), [operators]);
  const templatesQuery = useCompensationTemplates(
    { groupBy: "family", scope: "current", page: 1, pageSize: 50 },
    { enabled: open },
  );
  const templates = (templatesQuery.data?.data ?? []).filter(
    (tpl) => tpl.status === "active" && tpl.id !== excludeTemplateId,
  );
  const [templateId, setTemplateId] = useState("");
  const [override, setOverride] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setTemplateId("");
      setOverride(null);
      return;
    }
    if (
      initialTemplateId &&
      templates.some((tpl) => tpl.id === initialTemplateId) &&
      !templateId
    ) {
      setTemplateId(initialTemplateId);
    }
  }, [open, initialTemplateId, templates, templateId]);

  const probe = useBatchAssignmentPreview(
    templateId
      ? { templateId, employeeIds, effectiveFrom: today, closePreviousAssignment: true }
      : null,
    { enabled: open },
  );
  const suggested = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const employee of probe.data?.employees ?? []) {
      map.set(employee.employeeId, employee.suggestedEffectiveFrom);
    }
    return map;
  }, [probe.data]);

  const tooEarly = overrideTooEarly(override, suggested);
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

  const willChange = rows.filter((row) => row.employee?.outcome === "create").length;
  const hasBlockingConflict = rows.some((row) => conflictBlocksConfirm(row.conflict));
  const previewsLoading = probe.isFetching || groupPreviews.some((q) => q.isFetching);
  const create = useBatchCreateTemplateAssignments();
  const emptyTariffsCopy = isAssign ? copy.noTariffsAssign : copy.noTariffs;

  const save = async () => {
    if (!templateId || tooEarly || groups.length === 0 || hasBlockingConflict) return;
    let created = 0;
    const skipped: BatchAssignmentConflict[] = [];
    try {
      for (const group of groups) {
        const result = await create.mutateAsync({
          templateId,
          employeeIds: [...group.employeeIds],
          effectiveFrom: group.effectiveFrom,
          closePreviousAssignment: true,
        });
        created += result.createdCount;
        skipped.push(...result.conflicts);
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

  const form = (
    <>
      <div className={variant === "sheet" ? "mt-6 flex-1 space-y-5" : "space-y-4"}>
        <div className="space-y-1.5">
          <Label htmlFor="change-tariff-template">{isAssign ? copy.tariffAssign : copy.tariff}</Label>
          {templatesQuery.isLoading ? (
            <Skeleton className="h-9 w-full" />
          ) : templates.length === 0 ? (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">{emptyTariffsCopy}</p>
              <Button asChild variant="outline" size="sm">
                <Link to={COMPENSATION_TEMPLATES_PATH}>{copy.goToTariffs}</Link>
              </Button>
            </div>
          ) : (
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger id="change-tariff-template" data-testid="change-tariff-template">
                <SelectValue placeholder={copy.tariffPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                {templates.map((tpl) => (
                  <SelectItem key={tpl.id} value={tpl.id}>
                    {copy.version(tpl.name, tpl.version)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        {templateId ? (
          <div className="space-y-1.5">
            <Label htmlFor="change-tariff-from">{copy.from}</Label>
            <div className="flex items-center gap-2">
              <Input
                id="change-tariff-from"
                type="date"
                className="w-44"
                value={override ?? ""}
                onChange={(event) => setOverride(event.target.value || null)}
                aria-invalid={tooEarly ? true : undefined}
                data-testid="change-tariff-from"
              />
              {override ? (
                <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setOverride(null)}>
                  {copy.useSuggested}
                </Button>
              ) : null}
            </div>
            <p
              className={tooEarly ? "text-xs text-destructive" : "text-xs text-muted-foreground"}
              data-testid="change-tariff-from-hint"
            >
              {tooEarly ? copy.tooEarly : copy.fromHint}
            </p>
          </div>
        ) : null}

        {templateId ? (
          <ul className="space-y-4" aria-busy={previewsLoading}>
            {rows.map((row) => {
              const from = row.from;
              const timeline = row.employee?.timeline ?? [];
              return (
                <li
                  key={row.operator.employeeId}
                  className="space-y-2 rounded-md border border-border p-3"
                  data-testid="change-tariff-row"
                >
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="min-w-0 break-words text-sm font-medium">
                      {row.operator.fullName ?? row.employee?.employeeFullName ?? row.operator.employeeId}
                    </span>
                    {from ? (
                      <span className="text-xs text-muted-foreground">
                        {override
                          ? copy.fromTyped(formatTariffDay(from))
                          : copy.fromSuggested(formatTariffDay(from))}
                      </span>
                    ) : null}
                  </div>
                  {row.conflict ? (
                    <p
                      className="text-sm text-warning"
                      data-testid="change-tariff-conflict"
                      data-conflict-code={row.conflict.code}
                    >
                      {conflictMessage(row.conflict)}
                    </p>
                  ) : from && timeline.length > 0 ? (
                    <TariffTimelineBar
                      items={timeline.map((segment, index) => ({
                        key: `${segment.assignmentId ?? "new"}-${index}`,
                        label: `${segment.templateName} v${segment.templateVersion}`,
                        from: segment.effectiveFrom,
                        to: segment.effectiveTo,
                        emphasis: segment.change === "new",
                      }))}
                      rangeStart={sharedRange?.start ?? shiftTariffDay(from, -28)}
                      rangeEnd={sharedRange?.end ?? shiftTariffDay(from, 27)}
                      emptyLabel={copy.noTariff}
                    />
                  ) : (
                    <Skeleton className="h-8 w-full" />
                  )}
                </li>
              );
            })}
          </ul>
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
          disabled={create.isPending}
        >
          {copy.cancel}
        </Button>
        <Button
          size={variant === "panel" ? "sm" : "default"}
          onClick={() => void save()}
          disabled={
            !templateId ||
            tooEarly ||
            create.isPending ||
            previewsLoading ||
            willChange === 0 ||
            hasBlockingConflict
          }
          data-testid="change-tariff-save"
        >
          {create.isPending
            ? copy.saving
            : isAssign
              ? copy.saveAssign(willChange)
              : copy.save(willChange)}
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
    <Sheet open={open} onOpenChange={(next) => !create.isPending && onOpenChange(next)}>
      <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-lg" data-testid="change-tariff-sheet">
        <SheetHeader className="space-y-1 text-left">
          <SheetTitle>{isAssign ? copy.titleAssign : copy.title}</SheetTitle>
          <SheetDescription>
            {isAssign ? copy.descriptionAssign(operators.length) : copy.description(operators.length)}
          </SheetDescription>
        </SheetHeader>
        {form}
        {/* Footer already inside form for sheet; SheetFooter wrapper kept via form classes */}
        <SheetFooter className="sr-only" />
      </SheetContent>
    </Sheet>
  );
}
