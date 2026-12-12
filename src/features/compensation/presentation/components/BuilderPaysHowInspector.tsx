import { useMemo, useState } from "react";
import { useWatch, type Control } from "react-hook-form";
import { User } from "lucide-react";
import { Button } from "@shared/ui/button";
import { cn } from "@shared/lib/utils/cn";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { CompensationTemplate } from "../../domain/entities";
import type { CompensationTemplateFormData } from "../validation/compensationSchemas";
import { buildPaysHowProse } from "../utils/buildPaysHowProse";
import {
  buildSampleWeekTrips,
  simulateCompensationWeek,
} from "../utils/simulateCompensation";
import type { TemplateVersionDiff } from "../utils/diffTemplateVersions";
import { compensationCopy } from "../copy/compensationCopy";
import { BuilderHistoryPanel } from "./BuilderHistoryPanel";
import { tariffCopy } from "../copy/tariffCopy";

const copy = compensationCopy.builder;

interface BuilderPaysHowInspectorProps {
  control: Control<CompensationTemplateFormData>;
  template: CompensationTemplate;
  /** Abre la hoja C6; si falta, el botón queda deshabilitado. */
  onTryOperator?: () => void;
  canTryOperator?: boolean;
  weekTotalFormatted: string | null;
  onWeekTotalChange?: (formatted: string | null) => void;
  /** Versión activa de la familia para la semana en 2 columnas. */
  activeVersionTemplate?: CompensationTemplate | null;
  versionDiff?: TemplateVersionDiff | null;
}

function formSnapshot(
  template: CompensationTemplate,
  values: Partial<CompensationTemplateFormData>,
): CompensationTemplate {
  return {
    ...template,
    name: values.name ?? template.name,
    description: values.description ?? template.description ?? null,
    paymentPeriod: values.paymentPeriod ?? template.paymentPeriod,
    salaryOnly: values.salaryOnly ?? template.salaryOnly,
    rules: values.rules ?? template.rules ?? [],
    fixedAllowances: values.fixedAllowances ?? template.fixedAllowances ?? [],
    deductions: values.deductions ?? template.deductions ?? [],
    corridorIds: values.corridorIds ?? template.corridorIds ?? [],
    corridors: template.corridors.filter((corridor) =>
      (values.corridorIds ?? template.corridorIds ?? []).includes(corridor.id),
    ),
  };
}

export function BuilderPaysHowInspector({
  control,
  template,
  onTryOperator,
  canTryOperator = false,
  activeVersionTemplate = null,
  versionDiff = null,
}: BuilderPaysHowInspectorProps) {
  const [compactTrips, setCompactTrips] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const values = useWatch({ control });

  const snapshot = useMemo(
    () => formSnapshot(template, (values ?? {}) as Partial<CompensationTemplateFormData>),
    [template, values],
  );

  const sampleTrips = useMemo(
    () => buildSampleWeekTrips(snapshot.corridors),
    [snapshot.corridors],
  );

  const trips = useMemo(
    () => (compactTrips ? sampleTrips.slice(0, 2) : sampleTrips),
    [compactTrips, sampleTrips],
  );

  const prose = useMemo(() => buildPaysHowProse(snapshot), [snapshot]);

  const week = useMemo(
    () =>
      simulateCompensationWeek(
        snapshot.rules,
        snapshot.fixedAllowances,
        trips,
        snapshot.deductions,
      ),
    [snapshot, trips],
  );

  const activeWeek = useMemo(() => {
    if (!activeVersionTemplate) return null;
    return simulateCompensationWeek(
      activeVersionTemplate.rules,
      activeVersionTemplate.fixedAllowances,
      trips,
      activeVersionTemplate.deductions,
    );
  }, [activeVersionTemplate, trips]);

  const tripLines = week.lines.filter((line) => line.group === "trips");
  const allowanceLines = week.lines.filter((line) => line.group === "allowances");
  const deductionLines = week.lines.filter((line) => line.group === "deductions");

  const compareRows = useMemo(() => {
    if (!activeWeek || !activeVersionTemplate) return null;
    const byId = new Map(activeWeek.lines.map((line) => [line.id, line]));
    const rows = week.lines.map((line) => ({
      id: line.id,
      label: line.label,
      why: line.why,
      group: line.group,
      draftAmount: line.formattedAmount,
      activeAmount: byId.get(line.id)?.formattedAmount ?? "—",
      changed: byId.get(line.id)?.formattedAmount !== line.formattedAmount,
    }));
    return {
      rows,
      activeTotal: activeWeek.formattedTotal,
      draftTotal: week.formattedTotal,
      activeVersion: activeVersionTemplate.version,
      draftVersion: template.version,
    };
  }, [activeWeek, activeVersionTemplate, week, template.version]);

  if (showHistory) {
    return (
      <div className="space-y-3">
        <Button type="button" variant="ghost" size="sm" onClick={() => setShowHistory(false)}>
          ← Así le pagas
        </Button>
        <BuilderHistoryPanel template={template} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4" data-testid="builder-pays-how-inspector">
      <section className="rounded-xl border bg-card">
        <div className="flex items-start gap-2 px-5 pt-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold leading-6">{copy.paysHowTitle}</h2>
            <p className="mt-0.5 text-[13px] text-muted-foreground">{copy.paysHowSubtitle}</p>
            <p className="mt-1 text-[13px] font-medium" data-testid="builder-used-by">
              {template.activeAssignmentsCount > 0
                ? tariffCopy.builder.usedBy(template.activeAssignmentsCount)
                : tariffCopy.usage.noOperators}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="shrink-0 text-muted-foreground"
            onClick={() => setShowHistory(true)}
          >
            {copy.historyTabLabel}
          </Button>
        </div>
        <ul className="space-y-1.5 px-5 py-4 text-[13px] leading-5">
          {prose.map((line) => (
            <li key={line} className="list-disc list-inside">
              {line}
            </li>
          ))}
          {prose.length === 0 ? (
            <li className="list-none text-muted-foreground">{copy.reviewEmpty}</li>
          ) : null}
        </ul>
      </section>

      {versionDiff?.hasAnyChange && versionDiff.activeVersion != null ? (
        <section
          className="rounded-xl border bg-card"
          data-testid="builder-changes-against"
        >
          <div className="flex items-baseline gap-2 px-5 pt-4">
            <h2 className="text-base font-semibold leading-6">
              {copy.changesAgainstTitle(versionDiff.activeVersion)}
            </h2>
            <span className="text-[12px] text-muted-foreground">
              {copy.changesAgainstSubtitle}
            </span>
          </div>
          <ul className="space-y-1 px-5 py-3 text-[13px]">
            {versionDiff.rules
              .filter((row) => row.changed)
              .map((row) => (
                <li key={row.routeType} className="list-disc list-inside">
                  {copy.changeAgainstVersion(versionDiff.activeVersion!)} ·{" "}
                  {row.routeType}
                </li>
              ))}
            {versionDiff.allowances
              .filter((row) => row.changed)
              .map((row) => (
                <li key={row.key} className="list-disc list-inside">
                  {row.label}:{" "}
                  <span className="line-through text-muted-foreground">
                    {row.previousAmount != null
                      ? formatMxCurrency(row.previousAmount)
                      : "—"}
                  </span>{" "}
                  →{" "}
                  {row.currentAmount != null
                    ? formatMxCurrency(row.currentAmount)
                    : "—"}
                </li>
              ))}
            {versionDiff.deductions
              .filter((row) => row.changed)
              .map((row) => (
                <li key={row.key} className="list-disc list-inside">
                  {row.label}:{" "}
                  <span className="line-through text-muted-foreground">
                    {row.previousAmount != null
                      ? formatMxCurrency(row.previousAmount)
                      : "—"}
                  </span>{" "}
                  →{" "}
                  {row.currentAmount != null
                    ? formatMxCurrency(row.currentAmount)
                    : "—"}
                </li>
              ))}
            {versionDiff.corridorIdsChanged ? (
              <li className="list-disc list-inside">Rutas con tarifa fija</li>
            ) : null}
          </ul>
        </section>
      ) : null}

      <section className="rounded-xl border bg-card">
        <div className="flex items-start gap-2 px-5 pt-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold leading-6">{copy.weekExampleTitle}</h2>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              {copy.weekExampleSubtitle}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setCompactTrips((current) => !current)}
          >
            {compactTrips ? copy.weekShowMoreTrips : copy.weekShowFewerTrips}
          </Button>
        </div>
        <div className="px-5 pb-5 pt-3">
          {compareRows ? (
            <div data-testid="builder-week-compare">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="border-b text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="py-1.5 font-semibold">Concepto</th>
                    <th className="py-1.5 text-right font-semibold">
                      {copy.weekCompareColumn(compareRows.activeVersion)}
                    </th>
                    <th className="py-1.5 text-right font-semibold">
                      {copy.weekCompareColumn(compareRows.draftVersion)}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {compareRows.rows.map((row) => (
                    <tr key={row.id} className="border-b border-border/60">
                      <td className="py-1.5">
                        <div>{row.label}</div>
                        <div className="text-[11px] text-muted-foreground">{row.why}</div>
                      </td>
                      <td
                        className={cn(
                          "py-1.5 text-right font-mono tabular-nums",
                          row.group === "deductions" && "text-destructive",
                          row.changed && "line-through text-muted-foreground",
                        )}
                      >
                        {row.activeAmount}
                      </td>
                      <td
                        className={cn(
                          "py-1.5 text-right font-mono tabular-nums",
                          row.group === "deductions" && "text-destructive",
                        )}
                      >
                        {row.draftAmount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-1 flex items-baseline justify-between border-t-2 border-foreground pt-3">
                <span className="font-semibold">{copy.weekTotalLabel}</span>
                <div className="flex items-baseline gap-4">
                  <span className="font-mono text-sm text-muted-foreground line-through">
                    {compareRows.activeTotal}
                  </span>
                  <b className="font-mono text-xl" data-testid="week-example-total">
                    {compareRows.draftTotal}
                  </b>
                </div>
              </div>
            </div>
          ) : (
            <>
              {tripLines.length > 0 ? (
                <>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {copy.weekGroupTrips}
                  </p>
                  {tripLines.map((line) => (
                    <WeekLine key={line.id} line={line} />
                  ))}
                </>
              ) : null}
              {allowanceLines.length > 0 ? (
                <>
                  <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {copy.weekGroupAllowances}
                  </p>
                  {allowanceLines.map((line) => (
                    <WeekLine key={line.id} line={line} />
                  ))}
                </>
              ) : null}
              {deductionLines.length > 0 ? (
                <>
                  <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {copy.weekGroupDeductions}
                  </p>
                  {deductionLines.map((line) => (
                    <WeekLine key={line.id} line={line} negative />
                  ))}
                </>
              ) : null}

              <div className="mt-1 flex items-baseline justify-between border-t-2 border-foreground pt-3">
                <span className="font-semibold">{copy.weekTotalLabel}</span>
                <b className="font-mono text-xl" data-testid="week-example-total">
                  {week.formattedTotal}
                </b>
              </div>
            </>
          )}
          <p className="mt-2.5 text-xs text-muted-foreground">
            {copy.weekFooter(tripLines.length || trips.length)}
          </p>
          <div className="mt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<User className="h-3.5 w-3.5" />}
              disabled={!canTryOperator}
              onClick={() => onTryOperator?.()}
            >
              {copy.weekTryOperator}
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}

function WeekLine({
  line,
  negative,
}: {
  line: { label: string; formattedAmount: string; why: string };
  negative?: boolean;
}) {
  return (
    <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 border-b border-border py-1.5 text-[13px]">
      <span>{line.label}</span>
      <span
        className={cn(
          "text-right font-mono tabular-nums",
          negative && "text-destructive",
        )}
      >
        {line.formattedAmount}
      </span>
      <span className="col-span-2 text-[11px] text-muted-foreground">{line.why}</span>
    </div>
  );
}

/** Expuesto para que el builder lea el total de la semana sin remontar el inspector. */
export function computeWeekTotalFormatted(
  template: CompensationTemplate,
  values: Partial<CompensationTemplateFormData>,
  trips?: ReturnType<typeof buildSampleWeekTrips>,
): string {
  const snapshot = formSnapshot(template, values);
  return simulateCompensationWeek(
    snapshot.rules,
    snapshot.fixedAllowances,
    trips ?? buildSampleWeekTrips(snapshot.corridors),
    snapshot.deductions,
  ).formattedTotal;
}
