import { useEffect, useMemo, useState } from "react";
import { Info } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { Button } from "@shared/ui/button";
import { Label } from "@shared/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { cn } from "@shared/lib/utils/cn";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import {
  buildSuggestedSettlementPeriod,
  getPreviousPeriod,
  type SalaryPeriodKind,
} from "@features/settlements/application";
import type { SettlementPreview } from "@features/settlements";
import { formatPeriodShort } from "@features/settlements/presentation/utils/payRunFormat";
import type { CompensationTemplate } from "../../domain/entities";
import type { TemplatePaymentPeriod } from "../../domain/enums";
import { usePreviewCompensationTemplateVersion } from "../../application/hooks";
import { compensationCopy } from "../copy/compensationCopy";
import { getTryOperatorNotice } from "../utils/getTryOperatorNotice";
import { formatWeekAmount } from "../utils/weekComparison";

const copy = compensationCopy.builder.tryOperatorSheet;

export interface TryOperatorOption {
  employeeId: string;
  fullName: string | null;
  /** Versión de tarifa en uso (si se conoce); para el label del select. */
  currentVersion?: number | null;
}

interface BuilderTryOperatorSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: CompensationTemplate;
  /** Versión activa de la familia (para columnas); null si no hay. */
  activeVersion: number | null;
  operators: TryOperatorOption[];
}

function toSalaryPeriod(period: TemplatePaymentPeriod | undefined): SalaryPeriodKind {
  if (period === "biweekly" || period === "monthly") return period;
  return "weekly";
}

interface PreviewRow {
  label: string;
  value: (summary: SettlementPreview["summary"]) => number;
  /** Se resta del pago: se pinta con «−». */
  subtracts?: boolean;
  /** Solo se muestra si alguna columna tiene importe. */
  optional?: boolean;
  /** Resultado de las demás filas. */
  total?: boolean;
}

/** Orden del cálculo: las filas visibles suman «Recibe», que siempre es del API. */
const PREVIEW_ROWS: PreviewRow[] = [
  { label: copy.tripsLabel, value: (s) => s.totalCommissions },
  { label: copy.salaryLabel, value: (s) => s.totalBaseSalary },
  { label: copy.allowancesLabel, value: (s) => s.totalFixedAllowances ?? 0 },
  { label: copy.reimbursementsLabel, value: (s) => s.totalReimbursements, optional: true },
  { label: copy.deductionsLabel, value: (s) => s.totalDeductions ?? 0, subtracts: true },
  {
    label: copy.advancesLabel,
    value: (s) => s.suggestedAdvanceDeduction,
    subtracts: true,
    optional: true,
  },
  { label: copy.netLabel, value: (s) => s.netAmount, total: true },
];

function PreviewRows({
  current,
  candidate,
  activeVersion,
  candidateVersion,
}: {
  current: SettlementPreview | null;
  candidate: SettlementPreview;
  activeVersion: number | null;
  candidateVersion: number;
}) {
  const rows = PREVIEW_ROWS.map(({ label, value, subtracts, optional, total }) => {
    const amount = (preview: SettlementPreview) => {
      const raw = value(preview.summary);
      return subtracts && raw > 0 ? -raw : raw;
    };
    return {
      label,
      optional,
      total,
      current: current ? amount(current) : null,
      candidate: amount(candidate),
    };
  }).filter((row) => !row.optional || Boolean(row.current) || row.candidate !== 0);

  const delta =
    current != null ? candidate.summary.netAmount - current.summary.netAmount : null;

  return (
    <div className="space-y-2" data-testid="builder-try-preview-table">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b text-left text-xs text-muted-foreground">
            <th className="py-2 font-medium">{copy.conceptLabel}</th>
            <th className="py-2 text-right font-medium">
              {activeVersion != null
                ? copy.columnCurrent(activeVersion)
                : copy.columnCurrentNoTariff}
            </th>
            <th className="py-2 text-right font-medium">
              {copy.columnCandidate(candidateVersion)}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.label}
              className={cn("border-b border-border/60", row.total && "font-semibold")}
            >
              <td className="py-2">{row.label}</td>
              <td
                className={cn(
                  "py-2 text-right font-mono tabular-nums",
                  !row.total && "text-muted-foreground",
                )}
              >
                {formatWeekAmount(row.current)}
              </td>
              <td className="py-2 text-right font-mono tabular-nums">
                {formatWeekAmount(row.candidate)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {current == null ? (
        <p className="text-xs text-muted-foreground" data-testid="builder-try-no-current">
          {copy.noCurrentTariffHint}
        </p>
      ) : delta != null && delta !== 0 ? (
        <p className="text-xs text-muted-foreground">
          {copy.deltaHint(
            `${delta > 0 ? "+" : ""}${formatWeekAmount(delta)}`,
          )}
        </p>
      ) : null}
    </div>
  );
}

/**
 * TEC-B F6 · hoja «Probar con un operador real» sobre C6 (Bld-Probar).
 * Contempla `current: null` (R2-8).
 */
export function BuilderTryOperatorSheet({
  open,
  onOpenChange,
  template,
  activeVersion,
  operators,
}: BuilderTryOperatorSheetProps) {
  const previewMutation = usePreviewCompensationTemplateVersion();
  const [employeeId, setEmployeeId] = useState<string>("");

  const rhythm = toSalaryPeriod(template.paymentPeriod);
  const period = useMemo(() => {
    const current = buildSuggestedSettlementPeriod({ salaryPeriod: rhythm });
    return getPreviousPeriod(rhythm, current.periodStart);
  }, [rhythm]);

  useEffect(() => {
    if (!open) {
      setEmployeeId("");
      previewMutation.reset();
      return;
    }
    if (!employeeId && operators[0]) {
      setEmployeeId(operators[0].employeeId);
    }
    // Solo al abrir / cambiar lista — no re-disparar previewMutation en cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, operators]);

  useEffect(() => {
    if (!open || !employeeId) return;
    previewMutation.mutate({
      id: template.id,
      employeeId,
      periodStart: period.periodStart,
      periodEnd: period.periodEnd,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, employeeId, period.periodStart, period.periodEnd, template.id]);

  const selected = operators.find((row) => row.employeeId === employeeId);
  const notice = previewMutation.data ? getTryOperatorNotice(previewMutation.data) : null;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col sm:max-w-lg"
        data-testid="builder-try-operator-sheet"
      >
        <SheetHeader>
          <SheetTitle>{copy.title}</SheetTitle>
          <SheetDescription>{copy.description(template.version)}</SheetDescription>
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto py-4">
          {operators.length === 0 ? (
            <p className="text-sm text-muted-foreground">{copy.emptyOperators}</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="builder-try-operator">{copy.operatorLabel}</Label>
                <Select value={employeeId || undefined} onValueChange={setEmployeeId}>
                  <SelectTrigger id="builder-try-operator">
                    <SelectValue placeholder={copy.pickOperator} />
                  </SelectTrigger>
                  <SelectContent>
                    {operators.map((row) => (
                      <SelectItem key={row.employeeId} value={row.employeeId}>
                        {row.fullName?.trim() || row.employeeId}
                        {row.currentVersion != null ? ` · v${row.currentVersion}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>{copy.periodLabel}</Label>
                <div className="flex h-9 items-center rounded-md border bg-muted/40 px-3 text-sm">
                  {formatPeriodShort(period.periodStart, period.periodEnd)}
                </div>
              </div>
            </div>
          )}

          {previewMutation.isError ? (
            <Alert variant="destructive">
              <AlertTitle>{copy.errorTitle}</AlertTitle>
              <AlertDescription>
                {getErrorMessage(previewMutation.error)}
              </AlertDescription>
            </Alert>
          ) : null}

          {previewMutation.isPending ? (
            <p className="text-sm text-muted-foreground" aria-busy="true">
              {copy.loading}
            </p>
          ) : null}

          {notice && selected ? (
            <Alert variant="info" data-testid="builder-try-notice">
              <Info aria-hidden />
              <AlertDescription>{notice}</AlertDescription>
            </Alert>
          ) : null}

          {previewMutation.data && selected ? (
            <PreviewRows
              current={previewMutation.data.current}
              candidate={previewMutation.data.candidate}
              activeVersion={
                previewMutation.data.current == null
                  ? null
                  : (previewMutation.data.current.template?.version ?? activeVersion)
              }
              candidateVersion={template.version}
            />
          ) : null}

          {operators.length > 0 ? (
            <p className="text-xs text-muted-foreground">{copy.operatorsNote}</p>
          ) : null}
        </div>

        <SheetFooter className="gap-2 sm:justify-between">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={operators.length <= 1}
            onClick={() => {
              if (operators.length <= 1) return;
              const idx = operators.findIndex((row) => row.employeeId === employeeId);
              const next = operators[(idx + 1) % operators.length];
              if (next) setEmployeeId(next.employeeId);
            }}
          >
            {copy.tryAnother}
          </Button>
          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            {copy.done}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
