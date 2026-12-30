import { Fragment, useId, useMemo, useState } from "react";
import { User } from "lucide-react";
import { Button } from "@shared/ui/button";
import { cn } from "@shared/lib/utils/cn";
import type { CompensationTemplate } from "../../domain/entities";
import { buildPaysHowProse } from "../utils/buildPaysHowProse";
import type { TemplateVersionDiff } from "../utils/diffTemplateVersions";
import {
  buildWeekComparison,
  formatWeekAmount,
  type ComparisonTrips,
  type WeekComparisonRow,
  type WeekTemplate,
} from "../utils/weekComparison";
import { compensationCopy } from "../copy/compensationCopy";
import { BuilderHistoryPanel } from "./BuilderHistoryPanel";
import { tariffCopy } from "../copy/tariffCopy";

const copy = compensationCopy.builder;
const COMPACT_TRIPS = 2;

const WEEK_GROUPS = [
  { group: "trips", title: copy.weekGroupTrips },
  { group: "allowances", title: copy.weekGroupAllowances },
  { group: "deductions", title: copy.weekGroupDeductions },
] as const;

interface BuilderPaysHowInspectorProps {
  template: CompensationTemplate;
  /** Lo que dice el formulario ahora, guardado o no. */
  draft: WeekTemplate & Pick<CompensationTemplate, "corridorIds" | "salaryOnly" | "paymentPeriod">;
  /** Viajes de ejemplo de las dos versiones, los mismos que usa la fórmula. */
  weekTrips: ComparisonTrips;
  /** Versión activa de la familia para la semana en 2 columnas. */
  activeVersionTemplate?: CompensationTemplate | null;
  versionDiff?: TemplateVersionDiff | null;
  /** Abre la hoja C6. */
  onTryOperator?: () => void;
  canTryOperator?: boolean;
  /** Por qué no se puede probar; se lee junto al botón. */
  tryOperatorHint?: string | null;
}

export function BuilderPaysHowInspector({
  template,
  draft,
  weekTrips,
  activeVersionTemplate = null,
  versionDiff = null,
  onTryOperator,
  canTryOperator = false,
  tryOperatorHint = null,
}: BuilderPaysHowInspectorProps) {
  const [compactTrips, setCompactTrips] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const tryHintId = useId();

  const prose = useMemo(() => buildPaysHowProse(draft), [draft]);

  const trips = useMemo<ComparisonTrips>(
    () =>
      compactTrips
        ? {
            draft: weekTrips.draft.slice(0, COMPACT_TRIPS),
            active: weekTrips.active?.slice(0, COMPACT_TRIPS) ?? null,
          }
        : weekTrips,
    [compactTrips, weekTrips],
  );

  const week = useMemo(
    () => buildWeekComparison(draft, activeVersionTemplate, trips),
    [activeVersionTemplate, draft, trips],
  );
  const overflowVersions = [week.active, week.draft].flatMap((totals) =>
    totals?.deductionsOverflow ? [totals.version] : [],
  );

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
          <ul className="list-disc space-y-1 py-3 pl-9 pr-5 text-[13px]">
            {versionDiff.changes.map((change) => (
              <li key={change.id}>{change.text}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-xl border bg-card">
        <div className="flex items-start gap-2 px-5 pt-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-base font-semibold leading-6">{copy.weekExampleTitle[draft.paymentPeriod ?? "weekly"]}</h2>
            <p className="mt-0.5 text-[13px] text-muted-foreground">
              {template.lockedForEdit
                ? copy.weekExampleSubtitleLocked
                : copy.weekExampleSubtitle}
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
          {week.active ? (
            <div data-testid="builder-week-compare">
              <table className="w-full text-[13px]">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="py-1.5 font-medium">Concepto</th>
                    <th className="py-1.5 pl-3 text-right font-medium">
                      {copy.weekCompareColumn(week.active.version)}
                    </th>
                    <th className="py-1.5 pl-3 text-right font-medium">
                      {copy.weekCompareColumn(week.draft.version)}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {week.rows.map((row) => (
                    <Fragment key={row.id}>
                      <tr data-testid="week-compare-row">
                        <td className="pt-1.5">{row.label}</td>
                        <td
                          className={cn(
                            "pl-3 pt-1.5 text-right font-mono tabular-nums",
                            row.group === "deductions" && "text-destructive",
                            (row.changed || row.activeAmount == null) && "text-muted-foreground",
                          )}
                        >
                          {formatWeekAmount(row.activeAmount)}
                        </td>
                        <td
                          className={cn(
                            "pl-3 pt-1.5 text-right font-mono tabular-nums",
                            row.group === "deductions" && "text-destructive",
                            row.draftAmount == null && "text-muted-foreground",
                            row.changed && row.draftAmount != null && "font-medium",
                          )}
                        >
                          {formatWeekAmount(row.draftAmount)}
                        </td>
                      </tr>
                      <tr className="border-b border-border/60">
                        <td colSpan={3} className="pb-1.5 text-[11px] text-muted-foreground">
                          {row.why}
                        </td>
                      </tr>
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            WEEK_GROUPS.map(({ group, title }) => {
              const rows = week.rows.filter((row) => row.group === group);
              if (rows.length === 0) return null;
              return (
                <div key={group} className="mt-3 first:mt-0">
                  <p className="text-xs font-medium text-muted-foreground">
                    {title}
                  </p>
                  {rows.map((row) => (
                    <WeekLine key={row.id} row={row} />
                  ))}
                </div>
              );
            })
          )}
          <div className="mt-1 flex items-baseline justify-between border-t-2 border-foreground pt-3">
            <span className="font-semibold">{copy.weekTotalLabel}</span>
            <div className="flex items-baseline gap-4">
              {week.active ? (
                <span
                  className={cn(
                    "font-mono text-sm",
                    week.active.formattedTotal !== week.draft.formattedTotal &&
                      "text-muted-foreground",
                  )}
                  data-testid="week-example-active-total"
                >
                  {week.active.formattedTotal}
                </span>
              ) : null}
              <b className="font-mono text-xl" data-testid="week-example-total">
                {week.draft.formattedTotal}
              </b>
            </div>
          </div>
          {overflowVersions.map((version) => (
            <p key={version} className="mt-1.5 text-xs text-muted-foreground">
              {copy.weekCompare.deductionsOverflow(version)}
            </p>
          ))}
          <p className="mt-2.5 text-xs text-muted-foreground">
            {copy.weekFooter(trips.draft.length)}
          </p>
          <div className="mt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<User className="h-3.5 w-3.5" />}
              disabled={!canTryOperator}
              aria-describedby={tryOperatorHint ? tryHintId : undefined}
              onClick={() => onTryOperator?.()}
            >
              {copy.weekTryOperator}
            </Button>
            {tryOperatorHint ? (
              <p id={tryHintId} className="mt-1.5 text-xs text-muted-foreground">
                {tryOperatorHint}
              </p>
            ) : null}
          </div>
        </div>
      </section>
    </div>
  );
}

function WeekLine({ row }: { row: WeekComparisonRow }) {
  return (
    <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 border-b border-border py-1.5 text-[13px]">
      <span>{row.label}</span>
      <span
        className={cn(
          "text-right font-mono tabular-nums",
          row.group === "deductions" && "text-destructive",
        )}
      >
        {formatWeekAmount(row.draftAmount)}
      </span>
      <span className="col-span-2 text-[11px] text-muted-foreground">{row.why}</span>
    </div>
  );
}
