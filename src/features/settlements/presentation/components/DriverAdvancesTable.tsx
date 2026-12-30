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

import { Badge } from "@shared/ui/badge";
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
  DISBURSEMENT_METHOD_LABELS,
} from "../../domain/enums";
import { showsSelfApprovedBadge } from "@features/approvals/domain";
import {
  ApprovalFlowLines,
  SelfApprovedBadge,
} from "@features/approvals/presentation/components";
import { AdvanceStatus } from "./AdvanceStatus";
import { AdvanceActions } from "./AdvanceActions";
import { adjustmentCopy } from "../copy/adjustmentCopy";
import { disbursementCopy } from "../copy/disbursementCopy";
import { settlementsCopy } from "../copy/settlementsCopy";
import { advanceCategoryLabel, isOverpaymentBalance } from "../utils/adjustmentLabels";
import {
  advanceAvailableAmount,
  advanceBalance,
  advanceDeductedAmount,
  advanceDeliveredAmount,
  advanceExceedsPayment,
  advanceReservedAmount,
  isAdvanceOpen,
} from "../utils/advanceOpenAmounts";
import {
  formatAdvanceDeductionCutLabel,
  periodFromNextDeduction,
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
}

function canOfferRepartir(adv: DriverAdvance): boolean {
  return isAdvanceOpen(adv) && advanceAvailableAmount(adv) > 0;
}

function deliveryMethodLabel(adv: DriverAdvance): string {
  return adv.paymentMethod
    ? (DISBURSEMENT_METHOD_LABELS[adv.paymentMethod] ?? adv.paymentMethod)
    : "—";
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
): AdvanceDeductionPeriod | null {
  return periodFromNextDeduction(adv.nextDeductionPeriod);
}

function deductsInLabel(
  adv: DriverAdvance,
  period: AdvanceDeductionPeriod | null,
  exceeds: boolean,
): EntityListStackedValue {
  const reserved = advanceReservedAmount(adv);
  if (reserved > 0) {
    return {
      primary: (
        <span className="whitespace-normal">
          {advancesCopy.reservedAmount(formatMxCurrency(reserved))}
        </span>
      ),
      secondary: (
        <span className="whitespace-normal">{advancesCopy.reservedInPendingPayment}</span>
      ),
    };
  }

  const balance = advanceBalance(adv);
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
      <span className="flex flex-col items-start gap-1 whitespace-normal @min-[60rem]:flex-row @min-[60rem]:flex-wrap @min-[60rem]:items-center @min-[60rem]:gap-1.5">
        <span>{primaryText}</span>
        {exceeds ? (
          <Badge variant="warning" tone="soft">
            {advancesCopy.exceedsBadge}
          </Badge>
        ) : null}
      </span>
    ),
  };
}

/**
 * Abiertos se acomoda al ancho de la tabla, no de la ventana: con la barra lateral
 * abierta el contenido es más angosto. Bajo 60rem, la primera columna queda fija.
 */
const PINNED_CELL = "sticky left-0 z-10 @min-[60rem]:static";
const OPEN_MONEY_CELL = "w-[7rem] text-right @min-[60rem]:w-[8.5rem]";

function buildOpenColumns(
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
      id: "employee",
      header: copy.fields.employee,
      kind: "stacked",
      className: `${PINNED_CELL} bg-card group-hover/row:bg-muted @min-[60rem]:w-[22ch] @min-[60rem]:max-w-[22ch]`,
      headerClassName: `${PINNED_CELL} w-[8.5rem] @min-[60rem]:w-auto`,
      accessor: (adv): EntityListStackedValue => ({
        primary: (
          <span className="block truncate font-medium @min-[60rem]:max-w-[22ch]">
            {adv.employeeFullName ?? "—"}
          </span>
        ),
        secondary: (
          <span className="truncate @min-[60rem]:max-w-[22ch]">
            {advancesCopy.operatorSecondary(
              advanceCategoryLabel(adv),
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
      className: OPEN_MONEY_CELL,
      headerClassName: OPEN_MONEY_CELL,
      accessor: (adv) =>
        isOverpaymentBalance(adv)
          ? {
              primary: <span className="text-muted-foreground">—</span>,
              secondary: (
                <span className="whitespace-normal">
                  {adjustmentCopy.advance.overpaidAmount(formatMxCurrency(adv.amount))}
                </span>
              ),
            }
          : moneyCell(advanceDeliveredAmount(adv)),
    },
    {
      id: "deducted",
      header: advancesCopy.deductedLabel,
      kind: "stacked",
      stackedWeight: "normal",
      className: OPEN_MONEY_CELL,
      headerClassName: OPEN_MONEY_CELL,
      accessor: (adv) => moneyCell(advanceDeductedAmount(adv)),
    },
    {
      id: "balance",
      header: advancesCopy.balanceLabel,
      kind: "stacked",
      stackedWeight: "normal",
      className: OPEN_MONEY_CELL,
      headerClassName: OPEN_MONEY_CELL,
      accessor: (adv) => moneyCell(advanceBalance(adv), true),
    },
    {
      id: "deductsIn",
      header: advancesCopy.deductsInLabel,
      kind: "stacked",
      className: "whitespace-normal",
      headerClassName: "w-[11rem] @min-[60rem]:w-auto",
      accessor: (adv) =>
        deductsInLabel(
          adv,
          resolveDeductionPeriodFor(adv),
          advanceExceedsPayment(adv, estimatedByEmployee),
        ),
    },
    {
      id: "actions",
      header: copy.fields.action,
      kind: "actions",
      className: widenActions ? "w-[7.5rem] pl-1 @min-[60rem]:w-[10rem]" : "w-12",
      headerClassName: widenActions
        ? "w-[7.5rem] text-right @min-[60rem]:w-[10rem]"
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
      accessor: (adv) => advanceCategoryLabel(adv),
    },
    {
      id: "balanceRemaining",
      header: copy.fields.balanceRemaining,
      kind: "stacked",
      stackedWeight: "normal",
      className: "w-[9rem] text-right",
      headerClassName: "w-[9rem] text-right",
      accessor: (adv): EntityListStackedValue => {
        const balance = advanceBalance(adv);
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
      accessor: (adv): EntityListStackedValue =>
        isOverpaymentBalance(adv)
          ? {
              primary: (
                <span className="font-normal text-muted-foreground">
                  {adjustmentCopy.advance.noDelivery}
                </span>
              ),
            }
          : {
              primary: adv.disbursedAt
                ? formatDate(adv.disbursedAt)
                : copy.fields.deliveryPending,
              secondary: `${deliveryMethodLabel(adv)}${
                adv.bankReference ? ` · ${adv.bankReference}` : ""
              }`,
            },
    },
    {
      id: "status",
      header: copy.fields.status,
      kind: "status",
      className: "w-[9rem]",
      accessor: (adv) => (
        <div className="flex flex-col items-start gap-1">
          <AdvanceStatus advance={adv} />
          {showsSelfApprovedBadge({
            kind: "advance",
            status: adv.status,
            selfSegregatedApproval: adv.selfSegregatedApproval,
          }) ? (
            <SelfApprovedBadge />
          ) : null}
          {adv.selfSegregatedDisbursement ? (
            <SelfApprovedBadge
              label={disbursementCopy.badge}
              tooltip={disbursementCopy.badgeTooltip.advance}
            />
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
}: DriverAdvancesTableProps) {
  const columns =
    variant === "open"
      ? buildOpenColumns({
          onRepartir,
          estimatedByEmployee,
          advances,
        })
      : buildPipelineColumns({ onRepartir, estimatedByEmployee, advances });

  return (
    <EntityListTable
      framed={false}
      density="list"
      aria-label="Listado de anticipos"
      className={
        variant === "open"
          ? "@container [&_table]:w-full [&_table]:min-w-[48rem] [&_table]:table-fixed"
          : "[&_table]:w-full [&_table]:table-fixed"
      }
      columns={columns}
      rows={advances}
      getRowId={(row) => row.id}
      getRowClassName={() => "group/row"}
      isLoading={isLoading}
    />
  );
}
