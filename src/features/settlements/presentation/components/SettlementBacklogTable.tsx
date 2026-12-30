/**
 * SettlementBacklogTable — Por armar backlog (`EntityListTable` en modo tabla).
 *
 * Conform SoT §7 / TB2-P3-3: una fila por operador, ritmo segmentado y columnas
 * Operador · Qué se le debe · Estimado · Aviso.
 * Empty → null (SettlementsListPage). `framed={false}` bajo workbench.
 * Cards: misma tipografía Operate (medium / mono tabular); layout cards sin rediseño.
 */

import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent, CardHeader } from "@shared/ui/card";
import { Button } from "@shared/ui/button";
import { Badge } from "@shared/ui/badge";
import { Skeleton } from "@shared/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@shared/ui/tooltip";
import {
  EntityListTable,
  type EntityListColumnDef,
  type EntityListStackedValue,
} from "@shared/ui/table";
import { cn } from "@shared/lib/utils/cn";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { usePermissions } from "@shared/permissions";
import type { SettlementBacklogRow } from "../../domain/entities";
import { externalPaymentsCopy } from "../copy/externalPaymentsCopy";
import { settlementsCopy } from "../copy/settlementsCopy";
import { resolveBacklogPeriodTooltip } from "../utils/backlogPeriodTooltip";
import {
  formatPeriodOverlapFolioLabel,
  resolveBacklogCreatePath,
  resolvePeriodOverlapCtaPath,
  resolvePeriodOverlapTooltip,
  resolvePeriodOverlapWarningCopy,
} from "../utils/backlogPeriodOverlap";
import { resolveTemplateChangeTooltip } from "../utils/templateChangeNotice";
import { resolveTemplateSupersededText } from "../utils/templateSupersededNotice";
import { OperatorPaymentStatusBadge } from "../config/operatorPaymentStatusConfig";
import { settlementDetailPath } from "../../application/settlementsRoutes";
import {
  formatArrears,
  formatDayShort,
  formatPeriodCount,
  formatPeriodShort,
} from "../utils/payRunFormat";
import {
  BACKLOG_RHYTHMS,
  countBacklogRhythms,
  groupSettlementBacklog,
  inferBacklogRhythm,
  isOpenPeriodRow,
  resolveBacklogRhythm,
  type BacklogRhythm,
  type SettlementBacklogOperatorGroup,
} from "../utils/groupSettlementBacklog";
import { BacklogRowMenu } from "./external-payments/BacklogRowMenu";

const copy = settlementsCopy.workbench;
const fieldsCopy = settlementsCopy.fields;
const reimbursementCopy = settlementsCopy.reimbursements;
const outOfCycleCopy = copy.backlog.outOfCycle;

interface SettlementBacklogTableProps {
  rows: readonly SettlementBacklogRow[];
  isLoading: boolean;
  viewMode: "table" | "cards";
  onNavigateCreate: (path: string) => void;
  /** Misma cola que Armar pago / Ver detalle (`state.from`). */
  fromState?: { from: string };
  rhythm?: BacklogRhythm;
  onRhythmChange?: (rhythm: BacklogRhythm) => void;
  /** QA-43: ausente con un API que no registra viajes pagados fuera. */
  externalTrips?: { canDeclare: boolean; onMark: (employee: { id: string; name: string }) => void };
}

function RowTypeBadge({ row }: { row: SettlementBacklogRow }) {
  if (row.rowType === "reimbursement_only") {
    return (
      <Badge variant="info" tone="soft" className="text-xs">
        {reimbursementCopy.backlog.rowType}
      </Badge>
    );
  }
  if (row.rowType === "salary_close") {
    return (
      <Badge variant="info" tone="soft" className="text-xs">
        {copy.backlog.rowTypes.salary_close}
      </Badge>
    );
  }
  if (row.rowType === "mixed") {
    return (
      <Badge variant="warning" tone="soft" className="text-xs">
        {copy.backlog.rowTypes.mixed}
      </Badge>
    );
  }
  return (
    <Badge variant="neutral" tone="soft" className="text-xs">
      {copy.backlog.rowTypes.trips_pending(row.pendingTripsCount)}
    </Badge>
  );
}

/** D10: un pago de reembolsos no lleva período. */
function BacklogPeriod({ row }: { row: SettlementBacklogRow }) {
  const notApplicable = row.rowType === "reimbursement_only";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            "inline-flex cursor-help whitespace-nowrap border-b border-dotted border-muted-foreground/50 text-sm",
            notApplicable ? "text-muted-foreground" : "text-foreground",
          )}
        >
          {notApplicable
            ? reimbursementCopy.backlog.periodNotApplicable
            : formatPeriodShort(row.periodStart, row.periodEnd)}
        </span>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs text-xs">
        {resolveBacklogPeriodTooltip(row.rowType)}
      </TooltipContent>
    </Tooltip>
  );
}

function backlogCtaLabel(row: SettlementBacklogRow): string {
  return row.rowType === "reimbursement_only"
    ? reimbursementCopy.createAction
    : copy.actions.settlePeriod;
}

/**
 * UI ignores no_client_invoice (D5/D8): payload may still include the code.
 * Los tardíos entran solos al siguiente pago (E11-F3 B.4): sin insignia propia.
 */
const IGNORED_BACKLOG_WARNINGS = new Set([
  "no_client_invoice",
  "late_reimbursement",
]);

/** D10: folio de solape → gasto por definir → anticipo; el resto después. */
const WARNING_ORDER = [
  "period_overlap",
  "template_change_in_period",
  "template_version_superseded",
  "reimbursement_payee_required",
  "open_advance",
];

function warningRank(warning: string): number {
  const index = WARNING_ORDER.indexOf(warning);
  return index === -1 ? WARNING_ORDER.length : index;
}

/** Un código sin copy no se pinta: el API puede adelantarse a la web. */
function genericWarningLabel(warning: string): string | null {
  const label: unknown = copy.warnings[warning as keyof typeof copy.warnings];
  return typeof label === "string" ? label : null;
}

const WARNINGS_WITH_OWN_BADGE = new Set([
  "period_overlap",
  "reimbursement_payee_required",
  "template_change_in_period",
  "template_version_superseded",
]);

function visibleBacklogWarnings(
  warnings: SettlementBacklogRow["warnings"],
): Array<SettlementBacklogRow["warnings"][number]> {
  return warnings
    .filter((w) => !IGNORED_BACKLOG_WARNINGS.has(w))
    .filter(
      (w) =>
        WARNINGS_WITH_OWN_BADGE.has(w) || genericWarningLabel(w) !== null,
    )
    .sort((a, b) => warningRank(a) - warningRank(b));
}

function PeriodWarnings({
  row,
  fromState,
}: {
  row: SettlementBacklogRow;
  fromState?: { from: string };
}) {
  const { employeeId, periodOverlap } = row;
  const visible = visibleBacklogWarnings(row.warnings);
  if (visible.length === 0) return null;

  return (
    <ul className="flex flex-nowrap items-center gap-1">
      {visible.map((warning) => {
        if (warning === "reimbursement_payee_required") {
          return (
            <li key={warning}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    tabIndex={0}
                    className="inline-flex cursor-help"
                  >
                    <Badge
                      variant="warning"
                      tone="soft"
                      className="text-xs"
                      data-testid="backlog-payee-required-badge"
                    >
                      {reimbursementCopy.backlog.payeeRequiredBadge(
                        row.reimbursementsRequiringPayeeCount ?? 0,
                      )}
                    </Badge>
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs text-xs">
                  {reimbursementCopy.backlog.payeeRequiredTooltip}
                </TooltipContent>
              </Tooltip>
            </li>
          );
        }
        if (warning === "period_overlap") {
          const overlapHref = resolvePeriodOverlapCtaPath(
            employeeId,
            periodOverlap,
          );
          const overlapCopy = resolvePeriodOverlapWarningCopy(
            periodOverlap?.status,
          );
          return (
            <li key={warning}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Link
                    to={overlapHref}
                    state={fromState}
                    className="inline-flex focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    aria-label={copy.warnings.period_overlap_cta}
                  >
                    <Badge
                      variant="warning"
                      tone="soft"
                      className="text-xs"
                    >
                      {formatPeriodOverlapFolioLabel(periodOverlap) ??
                        overlapCopy.badge}
                    </Badge>
                  </Link>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs text-xs">
                  {resolvePeriodOverlapTooltip(row)}
                </TooltipContent>
              </Tooltip>
            </li>
          );
        }

        if (warning === "template_change_in_period") {
          const badge = (
            <Badge
              variant="warning"
              tone="soft"
              className="text-xs"
              data-testid="backlog-template-change-badge"
            >
              {copy.warnings.template_change_in_period}
            </Badge>
          );
          if (!row.templateChange) {
            return <li key={warning}>{badge}</li>;
          }
          return (
            <li key={warning}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    tabIndex={0}
                    className="inline-flex cursor-help"
                  >
                    {badge}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs text-xs">
                  {resolveTemplateChangeTooltip(
                    row.templateChange,
                    row.pendingTripsCount > 0,
                  )}
                </TooltipContent>
              </Tooltip>
            </li>
          );
        }

        if (warning === "template_version_superseded") {
          const badge = (
            <Badge
              variant="warning"
              tone="soft"
              className="text-xs"
              data-testid="backlog-template-superseded-badge"
            >
              {copy.warnings.template_version_superseded}
            </Badge>
          );
          if (!row.templateSuperseded) {
            return <li key={warning}>{badge}</li>;
          }
          return (
            <li key={warning}>
              <Tooltip>
                <TooltipTrigger asChild>
                  <span
                    tabIndex={0}
                    className="inline-flex cursor-help"
                  >
                    {badge}
                  </span>
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-xs text-xs">
                  {resolveTemplateSupersededText(row.templateSuperseded)}
                </TooltipContent>
              </Tooltip>
            </li>
          );
        }

        return (
          <li key={warning}>
            <Badge variant="warning" tone="soft" className="text-xs">
              {genericWarningLabel(warning)}
            </Badge>
          </li>
        );
      })}
    </ul>
  );
}

/** ST-1 · por qué el periodo va sin sueldo o por días; el texto llega del API. */
function HireNotices({ rows }: { rows: readonly SettlementBacklogRow[] }) {
  const messages = new Set(rows.flatMap((row) => row.hireNotice?.message ?? []));
  return [...messages].map((message) => (
    <p key={message} className="w-full whitespace-normal text-xs text-muted-foreground">
      {message}
    </p>
  ));
}

function GroupWarnings({
  group,
  fromState,
}: {
  group: SettlementBacklogOperatorGroup;
  fromState?: { from: string };
}) {
  const seen = new Set<string>();
  const allRows = [...group.rows, ...group.outOfCycleRows];
  const missingTemplate = allRows.some(
    (row) =>
      row.estimatedNetAmount == null &&
      (row.estimateStatus ?? "no_template") === "no_template" &&
      row.outOfCycleReason !== "no_payable_template" &&
      row.outOfCycleReason !== "rhythm_mismatch",
  );
  const rowsWithUniqueWarnings = allRows.flatMap((row) => {
    const warnings = visibleBacklogWarnings(row.warnings).filter((warning) => {
      // El renglón ya dice qué folio cubre el periodo.
      if (warning === "period_overlap" && row.coveredBySettlement) return false;
      if (seen.has(warning)) return false;
      seen.add(warning);
      return true;
    });
    return warnings.length > 0 ? [{ ...row, warnings }] : [];
  });

  const hasHireNotice = allRows.some((row) => row.hireNotice);

  if (!missingTemplate && rowsWithUniqueWarnings.length === 0 && !hasHireNotice) {
    return (
      <span className="text-muted-foreground">
        {group.outOfCycleRows.length > 0
          ? copy.backlog.outOfCycle.notice
          : copy.backlog.noNotice}
      </span>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-1">
      {missingTemplate ? (
        <OperatorPaymentStatusBadge status="no_template" size="sm" />
      ) : null}
      {rowsWithUniqueWarnings.map((row) => (
        <PeriodWarnings
          key={`${row.periodStart}-${row.periodEnd}`}
          row={row}
          fromState={fromState}
        />
      ))}
      <HireNotices rows={allRows} />
    </div>
  );
}

function describeOutOfCycle(row: SettlementBacklogRow): string {
  const period = formatPeriodShort(row.periodStart, row.periodEnd);
  if (row.pendingTripsCount === 0) return outOfCycleCopy.salary(period);
  return row.includesSalary
    ? outOfCycleCopy.tripsAndSalary(row.pendingTripsCount, period)
    : outOfCycleCopy.trips(row.pendingTripsCount, period);
}

/** Lo que el corte no toma: por qué, el folio que ya cubre el periodo y cómo se paga. */
function OutOfCycleLine({
  row,
  fromState,
  canCreate,
}: {
  row: SettlementBacklogRow;
  fromState?: { from: string };
  canCreate: boolean;
}) {
  const reason = row.outOfCycleReason;
  if (!reason) return null;
  const cover = row.coveredBySettlement;
  const reasonText =
    reason === "period_already_settled"
      ? cover?.status === "disbursed"
        ? outOfCycleCopy.reasons.period_paid
        : outOfCycleCopy.reasons.period_in_progress
      : (outOfCycleCopy.reasons[reason] ?? outOfCycleCopy.unknownReason);
  const linkClass =
    "font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  return (
    <div data-testid="backlog-out-of-cycle">
      <p className="text-sm text-foreground">
        {describeOutOfCycle(row)}
        {row.estimatedNetAmount != null ? (
          <span className="font-mono tabular-nums">
            {" · "}
            {formatMxCurrency(row.estimatedNetAmount)}
          </span>
        ) : null}
      </p>
      <p className="max-w-md text-xs text-muted-foreground">
        {reasonText}
        {cover ? (
          <>
            {" "}
            <Link
              to={settlementDetailPath(cover.id)}
              state={fromState}
              className={linkClass}
            >
              {cover.settlementNumber}
            </Link>
            .
          </>
        ) : null}{" "}
        {canCreate ? (
          <Link
            to={resolveBacklogCreatePath(row)}
            state={fromState}
            className={cn(linkClass, "whitespace-nowrap")}
          >
            {outOfCycleCopy.action}
          </Link>
        ) : null}
      </p>
    </div>
  );
}

function cutOwedText(
  group: SettlementBacklogOperatorGroup,
  rhythm: BacklogRhythm,
): EntityListStackedValue {
  if (group.rows.every((row) => row.rowType === "reimbursement_only")) {
    return {
      primary: <BacklogPeriod row={group.rows[0]!} />,
      secondary: reimbursementCopy.backlog.rowType,
    };
  }
  return {
    primary:
      group.periodCount === 1 ? (
        <BacklogPeriod row={group.rows[0]!} />
      ) : (
        `${formatPeriodCount(rhythm, group.periodCount)} · desde ${formatDayShort(group.rows[0]!.periodStart)}`
      ),
    secondary:
      group.arrearsPeriods > 0 ? (
        <Badge variant="warning" tone="soft" className="text-xs">
          {formatArrears(rhythm, group.arrearsPeriods)}
        </Badge>
      ) : undefined,
  };
}

function owedText(
  group: SettlementBacklogOperatorGroup,
  rhythm: BacklogRhythm,
  fromState: { from: string } | undefined,
  canCreate: boolean,
): EntityListStackedValue | ReactNode {
  const cut = group.rows.length > 0 ? cutOwedText(group, rhythm) : null;
  if (cut && group.outOfCycleRows.length === 0) return cut;
  return (
    <div className="space-y-2 whitespace-normal">
      {cut ? (
        <div>
          <div>{cut.primary}</div>
          {cut.secondary ? (
            <div className="text-xs text-muted-foreground">{cut.secondary}</div>
          ) : null}
        </div>
      ) : null}
      {group.outOfCycleRows.map((row) => (
        <OutOfCycleLine
          key={`${row.outOfCycleReason}-${row.periodStart}-${row.periodEnd}`}
          row={row}
          fromState={fromState}
          canCreate={canCreate}
        />
      ))}
    </div>
  );
}

/** Lo que se va juntando en el periodo que aún no cierra: informativo, no suma. */
function OpenPeriodSection({ rows }: { rows: readonly SettlementBacklogRow[] }) {
  const allWeeks = rows.every((row) => inferBacklogRhythm(row) === "weekly");
  const openCopy = copy.backlog.openPeriod;
  return (
    <section
      className="border-t border-border"
      data-testid="backlog-open-period"
    >
      <div className="px-3 py-3">
        <h3 className="text-sm font-medium text-foreground">
          {allWeeks ? openCopy.titleWeek : openCopy.title}
        </h3>
        <p className="text-xs text-muted-foreground">
          {allWeeks ? openCopy.hintWeek : openCopy.hint}
        </p>
      </div>
      <EntityListTable
        framed={false}
        density="list"
        aria-label={openCopy.tableAriaLabel}
        columns={OPEN_PERIOD_COLUMNS}
        rows={[...rows]}
        getRowId={(row) => `${row.employeeId}-${row.periodStart}`}
      />
    </section>
  );
}

const OPEN_PERIOD_COLUMNS: EntityListColumnDef<SettlementBacklogRow>[] = [
  {
    id: "employee",
    header: fieldsCopy.employee,
    kind: "primary",
    className: "min-w-[180px] whitespace-nowrap",
    accessor: (row) => row.employeeFullName,
  },
  {
    id: "accrued",
    header: fieldsCopy.period,
    kind: "stacked",
    stackedWeight: "normal",
    className: "min-w-[240px]",
    accessor: (row) => ({
      primary: formatPeriodShort(row.periodStart, row.periodEnd),
      secondary: copy.backlog.rowTypes.trips_pending(row.pendingTripsCount),
    }),
  },
  {
    id: "estimatedAmount",
    header: copy.backlog.estimate,
    kind: "money",
    className: "min-w-[120px]",
    accessor: (row) => row.estimatedNetAmount ?? copy.backlog.uncalculated,
  },
  {
    id: "notice",
    header: copy.backlog.notice,
    kind: "text",
    className: "min-w-[220px]",
    accessor: (row) => (
      <>
        <span className="text-muted-foreground">
          {copy.backlog.openPeriod.notice}
        </span>
        <HireNotices rows={[row]} />
      </>
    ),
  },
];

function buildTableColumns(opts: {
  rhythm: BacklogRhythm;
  fromState?: { from: string };
  canCreate: boolean;
  renderMenu: (group: SettlementBacklogOperatorGroup) => ReactNode;
}): EntityListColumnDef<SettlementBacklogOperatorGroup>[] {
  const { rhythm, fromState, canCreate, renderMenu } = opts;

  return [
    {
      id: "employee",
      header: fieldsCopy.employee,
      kind: "primary",
      className: "min-w-[180px] whitespace-nowrap",
      accessor: (group) => group.employeeFullName,
    },
    {
      id: "owed",
      header: copy.backlog.whatIsOwed,
      kind: "stacked",
      stackedWeight: "normal",
      className: "min-w-[240px]",
      accessor: (group) => owedText(group, rhythm, fromState, canCreate),
    },
    {
      id: "estimatedAmount",
      header: copy.backlog.estimate,
      kind: "money",
      className: "min-w-[120px]",
      accessor: (group) =>
        group.estimatedNetAmount ?? copy.backlog.uncalculated,
    },
    {
      id: "notice",
      header: copy.backlog.notice,
      kind: "text",
      className: "min-w-[220px]",
      accessor: (group) => (
        <GroupWarnings group={group} fromState={fromState} />
      ),
    },
    {
      id: "actions",
      header: externalPaymentsCopy.menu.column,
      kind: "actions",
      className: "w-12",
      accessor: renderMenu,
    },
  ];
}

export function SettlementBacklogTable({
  rows,
  isLoading,
  viewMode,
  onNavigateCreate,
  fromState,
  rhythm,
  onRhythmChange,
  externalTrips,
}: SettlementBacklogTableProps) {
  const { hasPermission } = usePermissions();
  const canCreate = hasPermission("settlements", "create");
  const rhythmCounts = countBacklogRhythms(rows);
  const activeRhythm = rhythm ?? resolveBacklogRhythm(rhythmCounts);

  if (viewMode === "cards") {
    if (isLoading) {
      return (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <Card key={index} className="shadow-sm">
              <CardHeader className="pb-2 space-y-2">
                <Skeleton className="h-4 w-48" />
                <Skeleton className="h-3 w-24" />
              </CardHeader>
              <CardContent className="space-y-3">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-2/3" />
              </CardContent>
            </Card>
          ))}
        </div>
      );
    }

    // Empty lo resuelve SettlementsListPage (EmptyState XOR checklist/bridge).
    if (rows.length === 0) return null;

    return (
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((row) => {
          const createPath = resolveBacklogCreatePath(row);

          return (
            <Card
              key={`${row.employeeId}-${row.periodStart}-${row.periodEnd}`}
              className="shadow-sm"
            >
              <CardHeader className="pb-2 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 text-sm font-medium text-foreground truncate">
                    {row.employeeFullName}
                  </p>
                  <RowTypeBadge row={row} />
                </div>
              </CardHeader>

              <CardContent className="space-y-3">
                <div className="rounded-md bg-primary/5 p-2.5 flex justify-between items-center gap-2">
                  <span className="text-xs text-muted-foreground">
                    {fieldsCopy.estimatedAmount}
                  </span>
                  {row.estimatedNetAmount != null ? (
                    <span className="font-mono text-sm tabular-nums text-foreground">
                      {formatMxCurrency(row.estimatedNetAmount)}
                    </span>
                  ) : (
                    <OperatorPaymentStatusBadge status="no_template" size="sm" />
                  )}
                </div>

                <div className="space-y-1">
                  <BacklogPeriod row={row} />
                  <PeriodWarnings row={row} fromState={fromState} />
                  <HireNotices rows={[row]} />
                </div>

                <div className="pt-1">
                  {canCreate ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={() => onNavigateCreate(createPath)}
                      data-help-anchor="stl-liquidar-periodo"
                    >
                      {backlogCtaLabel(row)}
                    </Button>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {copy.backlog.readOnly}
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    );
  }

  const groupedRows = groupSettlementBacklog(rows, activeRhythm);
  const columns = buildTableColumns({
    rhythm: activeRhythm,
    fromState,
    renderMenu: (group) => (
      <BacklogRowMenu
        group={group}
        rhythm={activeRhythm}
        canCreate={canCreate}
        externalTrips={externalTrips}
        onNavigateCreate={onNavigateCreate}
      />
    ),
    canCreate,
  });
  const openPeriodRows = rows.filter(isOpenPeriodRow);

  if (!isLoading && groupedRows.length === 0 && openPeriodRows.length > 0) {
    return (
      <>
        <p className="px-3 py-4 text-sm text-muted-foreground">
          {copy.backlog.nothingDue}
        </p>
        <OpenPeriodSection rows={openPeriodRows} />
      </>
    );
  }

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-3 py-2">
        <div
          role="radiogroup"
          aria-label={copy.backlog.rhythmLabel}
          className="inline-flex items-center rounded-lg border border-border bg-muted p-1"
        >
          {BACKLOG_RHYTHMS.filter(
            (option) => option !== "monthly" || rhythmCounts.monthly > 0,
          ).map((option) => {
            const active = activeRhythm === option;
            const count = rhythmCounts[option];
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={count === 0}
                onClick={() => {
                  if (!active && count > 0) onRhythmChange?.(option);
                }}
                className={cn(
                  "rounded-md px-3 py-1 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                  active
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {copy.backlog[option]}{" "}
                <span className="font-mono text-xs tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">
          Primero lo atrasado, luego lo que tiene aviso
        </p>
      </div>
      <EntityListTable
        framed={false}
        density="list"
        aria-label={copy.backlog.tableAriaLabel}
        columns={columns}
        rows={groupedRows}
        getRowId={(group) => group.employeeId}
        isLoading={isLoading}
      />
      {openPeriodRows.length > 0 ? (
        <OpenPeriodSection rows={openPeriodRows} />
      ) : null}
    </>
  );
}
