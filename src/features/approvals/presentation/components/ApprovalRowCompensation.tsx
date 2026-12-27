import { Link, useLocation } from "react-router-dom";
import { Badge } from "@shared/ui/badge";
import { Checkbox } from "@shared/ui/checkbox";
import { TableCell, TableRow } from "@shared/ui/table";
import { formatDate } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import type { ApprovableItem } from "../../domain";
import { APPROVAL_STATUS_LABELS, type ApprovalStatus } from "../../domain";
import { approvalTypeConfig } from "../config/approvalTypeConfig";
import { approvalsCopy } from "../copy/approvalsCopy";
import {
  ApprovalActionsCell,
  ApprovalStatusCell,
  type ApprovalRowDecisionProps,
} from "./ApprovalRowCells";
import { SignedMoney } from "@features/settlements/presentation/components/adjustments/SignedMoney";
import {
  SETTLEMENTS_LIST_PATH,
  settlementDetailPath,
} from "@features/settlements/application";

const copy = approvalsCopy.inbox;

export interface ApprovalRowCompensationProps extends ApprovalRowDecisionProps {
  item: ApprovableItem;
  selected: boolean;
  selectable: boolean;
  onSelectChange: (checked: boolean) => void;
  hideTypeColumn?: boolean;
}

export function ApprovalRowCompensation({
  item,
  selected,
  selectable,
  onSelectChange,
  hideTypeColumn = true,
  ...decision
}: ApprovalRowCompensationProps) {
  const location = useLocation();
  const inboxHref = `${location.pathname}${location.search}`;

  if (item.context.approvableType !== "internal_staff_compensation") {
    return null;
  }

  const ctx = item.context;
  const typeConfig = approvalTypeConfig.internal_staff_compensation;
  const TypeIcon = typeConfig.icon;
  const statusLabel =
    APPROVAL_STATUS_LABELS[item.status as ApprovalStatus] ?? item.status;

  const targetLink = ctx.settlementId
    ? settlementDetailPath(ctx.settlementId)
    : SETTLEMENTS_LIST_PATH;

  const kind = ctx.settlementKind ?? "regular";
  const isReimbursementOnly = kind === "reimbursement_only";
  const isAdjustment = kind === "adjustment";
  const adjustmentDelta =
    isAdjustment && ctx.adjustmentDelta != null ? Number(ctx.adjustmentDelta) : null;
  const kindBadge =
    kind === "regular"
      ? null
      : kind === "complement" && ctx.motive === "finiquito"
        ? copy.table.finiquitoBadge
        : (copy.table.settlementKinds[kind] ?? copy.table.settlementKinds.other);
  const grossLabel =
    kind === "regular"
      ? copy.table.settlementGross.trips
      : isReimbursementOnly
        ? copy.table.settlementGross.reimbursements
        : copy.table.settlementGross.concepts;
  const periodLabel =
    isReimbursementOnly && ctx.createdAt
      ? formatDate(ctx.createdAt)
      : ctx.periodStart && ctx.periodEnd && !isReimbursementOnly
        ? `${formatDate(ctx.periodStart)} – ${formatDate(ctx.periodEnd)}`
        : copy.table.noDescription;

  return (
    <TableRow data-state={selected ? "selected" : undefined}>
      <TableCell className="w-10">
        {selectable ? (
          <Checkbox
            checked={selected}
            onCheckedChange={(checked) => onSelectChange(checked === true)}
            aria-label={`${copy.table.select} ${ctx.settlementNumber ?? item.id}`}
          />
        ) : null}
      </TableCell>
      {hideTypeColumn ? null : (
        <TableCell>
          <Badge
            variant={typeConfig.badge.variant}
            tone={typeConfig.badge.tone ?? "soft"}
          >
            <TypeIcon className="mr-1 h-3 w-3" />
            {typeConfig.label}
          </Badge>
        </TableCell>
      )}
      <TableCell>
        <Link
          to={targetLink}
          state={{ from: inboxHref }}
          className="whitespace-nowrap font-medium text-primary hover:underline"
        >
          {ctx.settlementNumber || "Liquidación"}
        </Link>
        {kindBadge ? (
          <Badge
            variant="neutral"
            tone="soft"
            className="ml-1.5 whitespace-nowrap text-[10px] font-normal"
          >
            {kindBadge}
          </Badge>
        ) : null}
        <p className="text-xs text-muted-foreground">
          {ctx.employeeFullName ?? "—"}
          {typeof ctx.tripsCount === "number" && kind === "regular"
            ? ` · ${ctx.tripsCount} viajes`
            : ""}
        </p>
        {/* Sub-línea de balance operativo */}
        {isAdjustment ? (
          ctx.adjustmentReason ? (
            <p className="max-w-[320px] truncate text-[11px] text-muted-foreground">
              {ctx.adjustmentReason}
            </p>
          ) : null
        ) : typeof ctx.grossAmount === "number" && typeof ctx.totalDeductions === "number" ? (
          <p className="text-[11px] text-muted-foreground font-medium">
            <span className="text-foreground">
              {grossLabel} {formatMxCurrency(ctx.grossAmount)}
            </span>
            {ctx.totalDeductions > 0 ? (
              <span className="text-destructive"> · Descuentos -{formatMxCurrency(ctx.totalDeductions)}</span>
            ) : null}
          </p>
        ) : null}
      </TableCell>
      <TableCell>
        <span className="font-medium">Liquidación</span>
      </TableCell>
      <TableCell className="max-w-[220px] truncate text-xs text-muted-foreground">
        {periodLabel}
      </TableCell>
      <TableCell className="whitespace-nowrap text-right font-mono tabular-nums">
        {adjustmentDelta === null ? (
          formatMxCurrency(item.amount)
        ) : (
          <SignedMoney value={adjustmentDelta} />
        )}
      </TableCell>
      <TableCell>{formatDate(item.submittedAt)}</TableCell>
      <ApprovalStatusCell statusLabel={statusLabel} item={item} />
      <ApprovalActionsCell item={item} {...decision} />
    </TableRow>
  );
}
