import { useMemo, useState } from "react";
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
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { getTodayString } from "@shared/utils/dateUtils";
import {
  useBatchAssignmentPreview,
  useBatchCreateTemplateAssignments,
  useCompensationTemplates,
} from "../../../application/hooks";
import { compensationApi } from "../../../infrastructure/compensationApi";
import { compensationQueryKeys } from "../../../domain";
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

/**
 * «Cambiar de tarifa» para uno o varios operadores (addendum ADR-0085 F8, PRD D12 · CA-12).
 * Cada operador empieza el día siguiente a su último día pagado; antes de confirmar se ve
 * con qué tarifa queda cada tramo. La tarifa anterior se cierra sola el día previo.
 */
export function ChangeTariffSheet({
  open,
  onOpenChange,
  operators,
  excludeTemplateId,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  operators: readonly ChangeTariffOperator[];
  /** Tarifa que se está dejando (p. ej. la que se va a desactivar). */
  excludeTemplateId?: string;
  onDone?: () => void;
}) {
  const { toast } = useToast();
  const today = getTodayString();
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

  // Primero se pide el «Desde» sugerido de cada uno con la fecha de hoy.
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

  // Luego una vista previa por fecha, para que cada línea de tiempo sea la real.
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

  // A1-5: todos los operadores con el mismo rango, para que las líneas se comparen a simple vista.
  const sharedRange = useMemo(() => {
    const froms = rows.map((row) => row.from).filter((from): from is string => Boolean(from)).sort();
    if (froms.length === 0) return null;
    return { start: shiftTariffDay(froms[0]!, -28), end: shiftTariffDay(froms[froms.length - 1]!, 27) };
  }, [rows]);

  const willChange = rows.filter((row) => row.employee?.outcome === "create").length;
  const previewsLoading = probe.isFetching || groupPreviews.some((q) => q.isFetching);
  const create = useBatchCreateTemplateAssignments();

  const save = async () => {
    if (!templateId || tooEarly || groups.length === 0) return;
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
        title: created > 0 ? copy.saved(created) : copy.failed,
        description:
          skipped.length > 0 ? `${copy.partial(skipped.length)}: ${skipped[0]!.message ?? ""}` : undefined,
        variant: skipped.length > 0 ? "warning" : "success",
      });
      if (created > 0) {
        onOpenChange(false);
        onDone?.();
      }
    } catch (error) {
      toast({ title: copy.failed, description: getErrorMessage(error), variant: "destructive" });
    }
  };

  return (
    <Sheet open={open} onOpenChange={(next) => !create.isPending && onOpenChange(next)}>
      <SheetContent className="flex w-full flex-col overflow-y-auto sm:max-w-lg" data-testid="change-tariff-sheet">
        <SheetHeader className="space-y-1 text-left">
          <SheetTitle>{copy.title}</SheetTitle>
          <SheetDescription>{copy.description(operators.length)}</SheetDescription>
        </SheetHeader>

        <div className="mt-6 flex-1 space-y-5">
          <div className="space-y-1.5">
            <Label htmlFor="change-tariff-template">{copy.tariff}</Label>
            {templatesQuery.isLoading ? (
              <Skeleton className="h-9 w-full" />
            ) : templates.length === 0 ? (
              <p className="text-sm text-muted-foreground">{copy.noTariffs}</p>
            ) : (
              <Select value={templateId} onValueChange={setTemplateId}>
                <SelectTrigger id="change-tariff-template">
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
                />
                {override ? (
                  <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setOverride(null)}>
                    {copy.useSuggested}
                  </Button>
                ) : null}
              </div>
              <p className={tooEarly ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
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
                      <p className="text-sm text-warning">{`${copy.skipped}: ${row.conflict.message ?? ""}`}</p>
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

        <SheetFooter className="mt-6 flex-row justify-end gap-2 border-t border-border pt-4">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={create.isPending}>
            {copy.cancel}
          </Button>
          <Button
            onClick={() => void save()}
            disabled={!templateId || tooEarly || create.isPending || previewsLoading || willChange === 0}
          >
            {create.isPending ? copy.saving : copy.save(willChange)}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
