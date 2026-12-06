import { useMemo, useState } from "react";
import { Button } from "@shared/ui/button";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { Skeleton } from "@shared/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import { useToast } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import {
  useBatchAssignmentPreview,
  useBatchCreateTemplateAssignments,
  useCompensationTemplates,
} from "@features/compensation/application/hooks";
import { payRunCopy } from "../../copy/payRunCopy";
import { formatDayShort } from "../../utils/payRunFormat";
import { TariffTimelineBar } from "@features/compensation/presentation/components/tariff-change/TariffTimelineBar";

const copy = payRunCopy.changeTariff;

/**
 * D12 dentro del panel (D10, sin Sheet sobre Sheet): elegir tarifa, «Desde» sugerido
 * por el API (F5) y la línea de tiempo antes de guardar. El 409 del API sigue siendo
 * la red para días liquidados. El Sheet completo de «Cambiar de tarifa» es F8.
 */
export function PayRunChangeTariff({
  employeeId,
  rangeStart,
  rangeEnd,
  onDone,
  onCancel,
}: {
  employeeId: string;
  rangeStart: string;
  rangeEnd: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const { toast } = useToast();
  const templatesQuery = useCompensationTemplates({
    groupBy: "family",
    scope: "current",
    page: 1,
    pageSize: 50,
  });
  const templates = (templatesQuery.data?.data ?? []).filter((tpl) => tpl.status === "active");
  const [templateId, setTemplateId] = useState<string>("");
  // `null` = la persona no ha tocado la fecha: manda el «Desde» sugerido por el API.
  const [typedDate, setTypedDate] = useState<string | null>(null);
  const [suggestedSeen, setSuggestedSeen] = useState<string | null>(null);
  const effectiveFrom = typedDate ?? suggestedSeen ?? "";

  const previewPayload = useMemo(
    () =>
      templateId
        ? {
            templateId,
            employeeIds: [employeeId],
            effectiveFrom: effectiveFrom || rangeStart,
            closePreviousAssignment: true,
          }
        : null,
    [templateId, employeeId, effectiveFrom, rangeStart],
  );
  const preview = useBatchAssignmentPreview(previewPayload);
  const previewEmployee = preview.data?.employees.find((e) => e.employeeId === employeeId);
  const suggested = previewEmployee?.suggestedEffectiveFrom ?? null;

  if (suggested && suggested !== suggestedSeen) setSuggestedSeen(suggested);

  const conflict = preview.data?.conflicts.find((c) => c.employeeId === employeeId) ?? null;
  const create = useBatchCreateTemplateAssignments();

  const save = async () => {
    if (!templateId || !effectiveFrom) return;
    try {
      const result = await create.mutateAsync({
        templateId,
        employeeIds: [employeeId],
        effectiveFrom,
        closePreviousAssignment: true,
      });
      if (result.createdCount === 0) {
        toast({
          title: copy.skipped,
          description: result.conflicts[0]?.message,
          variant: "destructive",
        });
        return;
      }
      toast({ title: copy.saved, variant: "success" });
      onDone();
    } catch (error) {
      toast({ title: copy.skipped, description: getErrorMessage(error), variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4 rounded-md border border-border p-4" data-testid="pay-run-change-tariff">
      <p className="text-sm font-semibold">{copy.title}</p>
      <div className="space-y-1.5">
        <Label htmlFor="pay-run-tariff">{copy.tariff}</Label>
        {templatesQuery.isLoading ? (
          <Skeleton className="h-9 w-full" />
        ) : templates.length === 0 ? (
          <p className="text-sm text-muted-foreground">{copy.noTariffs}</p>
        ) : (
          <Select value={templateId} onValueChange={setTemplateId}>
            <SelectTrigger id="pay-run-tariff">
              <SelectValue placeholder={copy.tariffPlaceholder} />
            </SelectTrigger>
            <SelectContent>
              {templates.map((tpl) => (
                <SelectItem key={tpl.id} value={tpl.id}>
                  {`${tpl.name} · versión ${tpl.version}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>
      {templateId ? (
        <div className="space-y-1.5">
          <Label htmlFor="pay-run-tariff-from">{copy.from}</Label>
          <Input
            id="pay-run-tariff-from"
            type="date"
            value={effectiveFrom}
            onChange={(event) => {
              setTypedDate(event.target.value);
            }}
          />
          {suggested ? (
            <p className="text-xs text-muted-foreground">{copy.suggested(formatDayShort(suggested))}</p>
          ) : null}
        </div>
      ) : null}
      {previewEmployee && previewEmployee.timeline.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted-foreground">{copy.timeline}</p>
          <TariffTimelineBar
            items={previewEmployee.timeline.map((segment, index) => ({
              key: `${segment.assignmentId ?? "new"}-${index}`,
              label: `${segment.templateName} v${segment.templateVersion}`,
              from: segment.effectiveFrom,
              to: segment.effectiveTo,
              emphasis: segment.change === "new",
            }))}
            rangeStart={rangeStart < effectiveFrom || !effectiveFrom ? rangeStart : effectiveFrom}
            rangeEnd={rangeEnd}
            emptyLabel={payRunCopy.panel.noTariff}
          />
        </div>
      ) : null}
      {conflict ? <p className="text-sm text-warning">{conflict.message}</p> : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {copy.cancel}
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={save}
          disabled={!templateId || !effectiveFrom || create.isPending || conflict !== null}
        >
          {create.isPending ? copy.saving : copy.save}
        </Button>
      </div>
    </div>
  );
}
