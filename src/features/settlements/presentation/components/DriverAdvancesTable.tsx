/**
 * DriverAdvancesTable — listado Operate (`EntityListTable`).
 *
 * Variante `pipeline` (Por autorizar / Por entregar / Descontados):
 *   Folio · Operador · Categoría · Saldo · Entrega · Estado · Acciones.
 * Variante `open` (Ant-Abiertos / TEC-B F7):
 *   Operador · Entregado · Descontado · Saldo · Se descuenta en · Acción.
 *
 * Empty → null (SettlementsAdvancesPage). `framed={false}`.
 */

import { Button } from "@shared/ui/button";
import {
  EntityListTable,
  type EntityListColumnDef,
  type EntityListStackedValue,
} from "@shared/ui/table";
import { formatDate } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { DriverAdvance } from "../../domain/entities";
import {
  ADVANCE_CATEGORY_LABELS,
  DISBURSEMENT_METHOD_LABELS,
  type AdvanceCategory,
  type DisbursementMethod,
} from "../../domain/enums";
import { showsSelfApprovedBadge } from "@features/approvals/domain";
import {
  ApprovalFlowLines,
  SelfApprovedBadge,
} from "@features/approvals/presentation/components";
import { AdvanceStatusBadge } from "./SettlementStatusBadge";
import { AdvanceActions } from "./AdvanceActions";
import { settlementsCopy } from "../copy/settlementsCopy";
import {
  advanceDeductedAmount,
  advanceDeliveredAmount,
  advanceVisibleBalance,
} from "../utils/advanceOpenAmounts";
import {
  formatAdvanceDeductionCutLabel,
  type AdvanceDeductionPeriod,
} from "../utils/advanceDeductionPeriod";

const copy = settlementsCopy;
const advancesCopy = settlementsCopy.advancesList;

export type DriverAdvancesTableVariant = "pipeline" | "open";

interface DriverAdvancesTableProps {
  advances: DriverAdvance[];
  isLoading: boolean;
  onRepartir?: (advance: DriverAdvance) => void;
  estimatedByEmployee?: ReadonlyMap<string, number>;
  /** Default `pipeline`. Abiertos usa columnas Ant-Abiertos. */
  variant?: DriverAdvancesTableVariant;
  /** Periodo de descuento por operador (fallback compartido si falta). */
  deductionPeriodByEmployee?: ReadonlyMap<string, AdvanceDeductionPeriod>;
  fallbackDeductionPeriod?: AdvanceDeductionPeriod | null;
}

function canOfferRepartir(adv: DriverAdvance): boolean {
  return adv.status === "disbursed" || adv.status === "partially_applied";
}

function advanceExceedsPayment(
  adv: DriverAdvance,
  estimatedByEmployee?: ReadonlyMap<string, number>,
): boolean {
  const balance = advanceVisibleBalance(adv);
  const estimated = estimatedByEmployee?.get(adv.employeeId);
  return (
    estimated != null &&
    balance > estimated &&
    canOfferRepartir(adv)
  );
}

function deliveryMethodLabel(adv: DriverAdvance): string {
  return (
    DISBURSEMENT_METHOD_LABELS[adv.paymentMethod as DisbursementMethod] ??
    adv.paymentMethod
  );
}

function categoryLabel(adv: DriverAdvance): string {
  return (
    ADVANCE_CATEGORY_LABELS[adv.category as AdvanceCategory] ?? adv.category
  );
}

function showRepartirInlineFor(
  adv: DriverAdvance,
  onRepartir: DriverAdvancesTableProps["onRepartir"],
  estimatedByEmployee: DriverAdvancesTableProps["estimatedByEmployee"],
): boolean {
  return Boolean(
    onRepartir &&
      canOfferRepartir(adv) &&
      advanceExceedsPayment(adv, estimatedByEmployee),
  );
}

function moneyCell(amount: number, emphasize = false): EntityListStackedValue {
  return {
    primary: (
      <span
        className={
          emphasize
            ? "font-mono tabular-nums font-semibold"
            : "font-mono tabular-nums"
        }
      >
        {formatMxCurrency(amount)}
      </span>
    ),
  };
}

function resolveDeductionPeriodFor(
  adv: DriverAdvance,
  deductionPeriodByEmployee: DriverAdvancesTableProps["deductionPeriodByEmployee"],
  fallbackDeductionPeriod: DriverAdvancesTableProps["fallbackDeductionPeriod"],
): AdvanceDeductionPeriod | null {
  return (
    deductionPeriodByEmployee?.get(adv.employeeId) ??
    fallbackDeductionPeriod ??
    null
  );
}

function deductsInLabel(
  adv: DriverAdvance,
  period: AdvanceDeductionPeriod | null,
  exceeds: boolean,
): EntityListStackedValue {
  const balance = advanceVisibleBalance(adv);
  const hasPlan =
    adv.periodDeductionCap != null && adv.periodDeductionCap > 0;

  let primaryText: string;
  if (hasPlan) {
    primaryText = advancesCopy.planPerPeriod(
      formatMxCurrency(adv.periodDeductionCap!),
      Math.max(1, Math.ceil(balance / (adv.periodDeductionCap ?? 1))),
    );
  } else if (period) {
    primaryText = formatAdvanceDeductionCutLabel(
      period.periodStart,
      period.periodEnd,
    );
  } else {
    primaryText = "—";
  }

  return {
    primary: (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <span>{primaryText}</span>
        {exceeds ? (
          <span className="rounded-sm bg-warning px-1.5 py-0.5 text-[0.65rem] font-medium text-warning-foreground">
            {advancesCopy.exceedsBadge}
          </span>
        ) : null}
      </span>
    ),
  };
}

function buildOpenColumns(
  props: Pick<
    DriverAdvancesTableProps,
    | "onRepartir"
    | "estimatedByEmployee"
    | "advances"
    | "deductionPeriodByEmployee"
    | "fallbackDeductionPeriod"
  >,
): EntityListColumnDef<DriverAdvance>[] {
  const {
    onRepartir,
    estimatedByEmployee,
    advances,
    deductionPeriodByEmployee,
    fallbackDeductionPeriod,
  } = props;
  const widenActions = advances.some((adv) =>
    showRepartirInlineFor(adv, onRepartir, estimatedByEmployee),
  );

  return [
    {
      id: "employee",
      header: copy.fields.employee,
      kind: "stacked",
      className: "w-[22ch] max-w-[22ch]",
      accessor: (adv): EntityListStackedValue => ({
        primary: (
          <span className="max-w-[22ch] truncate block font-medium">
            {adv.employeeFullName ?? "—"}
          </span>
        ),
        secondary: (
          <span className="max-w-[22ch] truncate">
            {advancesCopy.operatorSecondary(
              categoryLabel(adv),
              adv.tripCode,
            )}
          </span>
        ),
      }),
    },
    {
      id: "delivered",
      header: advancesCopy.deliveredLabel,
      kind: "stacked",
      stackedWeight: "normal",
      className: "w-[8.5rem] text-right",
      headerClassName: "w-[8.5rem] text-right",
      accessor: (adv) => moneyCell(advanceDeliveredAmount(adv)),
    },
    {
      id: "deducted",
      header: advancesCopy.deductedLabel,
      kind: "stacked",
      stackedWeight: "normal",
      className: "w-[8.5rem] text-right",
      headerClassName: "w-[8.5rem] text-right",
      accessor: (adv) => moneyCell(advanceDeductedAmount(adv)),
    },
    {
      id: "balance",
      header: advancesCopy.balanceLabel,
      kind: "stacked",
      stackedWeight: "normal",
      className: "w-[8.5rem] text-right",
      headerClassName: "w-[8.5rem] text-right",
      accessor: (adv) => moneyCell(advanceVisibleBalance(adv), true),
    },
    {
      id: "deductsIn",
      header: advancesCopy.deductsInLabel,
      kind: "stacked",
      className: "w-[16rem]",
      accessor: (adv) =>
        deductsInLabel(
          adv,
          resolveDeductionPeriodFor(
            adv,
            deductionPeriodByEmployee,
            fallbackDeductionPeriod,
          ),
          advanceExceedsPayment(adv, estimatedByEmployee),
        ),
    },
    {
      id: "actions",
      header: copy.fields.action,
      kind: "actions",
      className: widenActions ? "w-[10rem]" : "w-12",
      headerClassName: widenActions
        ? "w-[10rem] text-right"
        : "w-12 text-right",
      accessor: (adv) => {
        const offerRepartir = Boolean(onRepartir && canOfferRepartir(adv));
        const showRepartirInline = showRepartirInlineFor(
          adv,
          onRepartir,
          estimatedByEmployee,
        );
        return (
          <div className="flex items-center justify-end gap-0.5">
            {showRepartirInline ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                onClick={() => onRepartir?.(adv)}
                data-testid={`advance-repartir-${adv.id}`}
              >
                {advancesCopy.repartir.actionLabel}
              </Button>
            ) : null}
            <AdvanceActions
              advance={adv}
              onRepartir={
                offerRepartir && !showRepartirInline
                  ? () => onRepartir?.(adv)
                  : undefined
              }
            />
          </div>
        );
      },
    },
  ];
}

function buildPipelineColumns(
  props: Pick<
    DriverAdvancesTableProps,
    "onRepartir" | "estimatedByEmployee" | "advances"
  >,
): EntityListColumnDef<DriverAdvance>[] {
  const { onRepartir, estimatedByEmployee, advances } = props;
  const widenActions = advances.some((adv) =>
    showRepartirInlineFor(adv, onRepartir, estimatedByEmployee),
  );

  return [
    {
      id: "folio",
      header: copy.fields.folio,
      kind: "code",
      className: "w-[7.5rem]",
      accessor: (adv) => adv.folio,
    },
    {
      id: "employee",
      header: copy.fields.employee,
      kind: "stacked",
      className: "w-[20ch] max-w-[20ch]",
      accessor: (adv): EntityListStackedValue => ({
        primary: (
          <span className="max-w-[20ch] truncate block">
            {adv.employeeFullName ?? "—"}
          </span>
        ),
        secondary: adv.tripCode ? (
          <span className="max-w-[20ch] truncate font-mono">
            Viaje: {adv.tripCode}
          </span>
        ) : undefined,
      }),
    },
    {
      id: "category",
      header: copy.fields.category,
      kind: "text",
      className: "w-[11rem]",
      accessor: (adv) => categoryLabel(adv),
    },
    {
      id: "balanceRemaining",
      header: copy.fields.balanceRemaining,
      kind: "stacked",
      stackedWeight: "normal",
      className: "w-[9rem] text-right",
      headerClassName: "w-[9rem] text-right",
      accessor: (adv): EntityListStackedValue => {
        const balance = advanceVisibleBalance(adv);
        const hasPlan =
          adv.periodDeductionCap != null && adv.periodDeductionCap > 0;
        return {
          primary: (
            <span className="font-mono tabular-nums">
              {formatMxCurrency(balance)}
            </span>
          ),
          secondary: hasPlan
            ? advancesCopy.planPerPeriod(
                formatMxCurrency(adv.periodDeductionCap!),
                Math.max(
                  1,
                  Math.ceil(balance / (adv.periodDeductionCap ?? 1)),
                ),
              )
            : undefined,
        };
      },
    },
    {
      id: "deliveryDate",
      header: copy.fields.deliveryDate,
      kind: "stacked",
      className: "w-[8.5rem]",
      accessor: (adv): EntityListStackedValue => ({
        primary: adv.disbursedAt
          ? formatDate(adv.disbursedAt)
          : copy.fields.deliveryPending,
        secondary: `${deliveryMethodLabel(adv)}${
          adv.bankReference ? ` · ${adv.bankReference}` : ""
        }`,
      }),
    },
    {
      id: "status",
      header: copy.fields.status,
      kind: "status",
      className: "w-[9rem]",
      accessor: (adv) => (
        <div className="flex flex-col items-start gap-1">
          <AdvanceStatusBadge status={adv.status} showIcon size="sm" />
          {showsSelfApprovedBadge({
            kind: "advance",
            status: adv.status,
            selfSegregatedApproval: adv.selfSegregatedApproval,
          }) ? (
            <SelfApprovedBadge />
          ) : null}
          <ApprovalFlowLines approval={adv.approval} />
        </div>
      ),
    },
    {
      id: "actions",
      header: "",
      kind: "actions",
      className: widenActions ? "w-[10rem]" : "w-12",
      headerClassName: widenActions ? "w-[10rem] text-right" : "w-12 text-right",
      accessor: (adv) => {
        const offerRepartir = Boolean(onRepartir && canOfferRepartir(adv));
        const showRepartirInline = showRepartirInlineFor(
          adv,
          onRepartir,
          estimatedByEmployee,
        );
        return (
          <div className="flex items-center justify-end gap-0.5">
            {showRepartirInline ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="shrink-0 px-1.5"
                onClick={() => onRepartir?.(adv)}
                data-testid={`advance-repartir-${adv.id}`}
              >
                {advancesCopy.repartir.actionLabel}
              </Button>
            ) : null}
            <AdvanceActions
              advance={adv}
              onRepartir={
                offerRepartir && !showRepartirInline
                  ? () => onRepartir?.(adv)
                  : undefined
              }
            />
          </div>
        );
      },
    },
  ];
}

export function DriverAdvancesTable({
  advances,
  isLoading,
  onRepartir,
  estimatedByEmployee,
  variant = "pipeline",
  deductionPeriodByEmployee,
  fallbackDeductionPeriod = null,
}: DriverAdvancesTableProps) {
  const columns =
    variant === "open"
      ? buildOpenColumns({
          onRepartir,
          estimatedByEmployee,
          advances,
          deductionPeriodByEmployee,
          fallbackDeductionPeriod,
        })
      : buildPipelineColumns({ onRepartir, estimatedByEmployee, advances });

  return (
    <EntityListTable
      framed={false}
      density="list"
      aria-label="Listado de anticipos"
      className="[&_table]:w-full [&_table]:table-fixed"
      columns={columns}
      rows={advances}
      getRowId={(row) => row.id}
      isLoading={isLoading}
    />
  );
}
