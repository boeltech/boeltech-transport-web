import { Link, useLocation } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import { Badge } from "@shared/ui/badge";
import { Checkbox } from "@shared/ui/checkbox";
import { TableCell, TableRow } from "@shared/ui/table";
import { formatDate } from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { ADVANCE_CATEGORY_LABELS } from "@features/settlements/domain";
import type { ApprovableItem } from "../../domain";
import { APPROVAL_STATUS_LABELS, type ApprovalStatus } from "../../domain";
import { approvalTypeConfig } from "../config/approvalTypeConfig";
import { approvalsCopy } from "../copy/approvalsCopy";
import {
  ApprovalActionsCell,
  ApprovalStatusCell,
  type ApprovalRowDecisionProps,
} from "./ApprovalRowCells";

const copy = approvalsCopy.inbox;

/** Un código sin nombre en español no se muestra (ST-13). */
function labelOf(labels: Readonly<Record<string, string>>, code: string | undefined): string | null {
  return code && Object.hasOwn(labels, code) ? labels[code]! : null;
}

export interface ApprovalRowAdvanceProps extends ApprovalRowDecisionProps {
  item: ApprovableItem;
  selected: boolean;
  selectable: boolean;
  onSelectChange: (checked: boolean) => void;
  hideTypeColumn?: boolean;
}

export function ApprovalRowAdvance({
  item,
  selected,
  selectable,
  onSelectChange,
  hideTypeColumn = true,
  ...decision
}: ApprovalRowAdvanceProps) {
  const location = useLocation();
  const inboxHref = `${location.pathname}${location.search}`;

  if (item.context.approvableType !== "driver_advance_request") {
    return null;
  }

  const ctx = item.context;
  const typeConfig = approvalTypeConfig.driver_advance_request;
  const TypeIcon = typeConfig.icon;
  const categoryLabel = labelOf(ADVANCE_CATEGORY_LABELS, ctx.category);
  const methodLabel = labelOf(copy.table.advancePaymentMethods, ctx.paymentMethod);
  const statusLabel =
    APPROVAL_STATUS_LABELS[item.status as ApprovalStatus] ?? item.status;

  const openBalance = ctx.openAdvancesBalance;
  const hasOpenDebt = typeof openBalance === "number" && openBalance > 0;

  return (
    <TableRow data-state={selected ? "selected" : undefined}>
      <TableCell className="w-10">
        {selectable ? (
          <Checkbox
            checked={selected}
            onCheckedChange={(checked) => onSelectChange(checked === true)}
            aria-label={`${copy.table.select} ${ctx.folio ?? item.id}`}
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
        <span className="font-medium text-primary font-mono">
          {ctx.folio || "Anticipo"}
        </span>
        <p className="text-xs text-muted-foreground">
          {ctx.employeeFullName ?? "—"}
        </p>

        {/* Micro-señal de saldo deudor abierto del chofer (D2) */}
        {typeof openBalance === "number" ? (
          hasOpenDebt ? (
            <div className="mt-1 flex items-center gap-1">
              <Badge variant="warning" tone="soft" className="text-[11px] h-5 px-1.5 gap-1 font-medium">
                <AlertCircle className="h-3 w-3 text-warning-foreground" />
                {copy.table.openDebtAlert(
                  formatMxCurrency(openBalance),
                  ctx.openAdvancesCount,
                )}
              </Badge>
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground/80 mt-0.5">
              {copy.table.noOpenDebt}
            </p>
          )
        ) : null}

        {ctx.tripCode && ctx.tripId ? (
          <p className="text-[11px] text-muted-foreground mt-0.5">
            <Link
              to={`/trips/${ctx.tripId}`}
              state={{ from: inboxHref }}
              className="text-primary hover:underline font-mono"
            >
              Viaje: {ctx.tripCode}
            </Link>
          </p>
        ) : (
          <p className="text-[11px] text-muted-foreground/80 mt-0.5">
            {copy.table.advanceNoTrip}
          </p>
        )}
      </TableCell>
      <TableCell>
        <div className="space-y-0.5">
          <span className="block font-medium">
            {categoryLabel ?? (ctx.category ? "Anticipo" : ADVANCE_CATEGORY_LABELS.travel_advance)}
          </span>
          {methodLabel ? (
            <span className="text-[11px] text-muted-foreground block">
              Método: {methodLabel}
            </span>
          ) : null}
        </div>
      </TableCell>
      <TableCell className="max-w-[220px] truncate text-xs text-muted-foreground">
        {ctx.notes || copy.table.noDescription}
      </TableCell>
      <TableCell className="text-right font-mono tabular-nums">
        {formatMxCurrency(item.amount)}
      </TableCell>
      <TableCell>{formatDate(item.submittedAt)}</TableCell>
      <ApprovalStatusCell statusLabel={statusLabel} item={item} />
      <ApprovalActionsCell item={item} {...decision} />
    </TableRow>
  );
}
