import { Calendar, Route } from "lucide-react";
import { Card, CardContent, CardHeader } from "@shared/ui/card";
import { Button } from "@shared/ui/button";
import { Badge } from "@shared/ui/badge";
import { Skeleton } from "@shared/ui/skeleton/skeleton";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { ReturnedChip } from "@features/approvals/presentation/components";
import type { DriverSettlement } from "../../domain/entities";
import { roundCents } from "../../domain/settlementTotals";
import { isSettlementReturned } from "../utils/settlementEditing";
import { adjustmentCopy } from "../copy/adjustmentCopy";
import { adjustmentStatusLabel } from "../utils/adjustmentLabels";
import { AdjustmentStatusBadge } from "./adjustments/AdjustmentStatusBadge";
import { SignedMoney } from "./adjustments/SignedMoney";
import { SettlementActions } from "./SettlementActions";
import { SettlementKindBadge } from "./SettlementKindBadge";
import { SettlementMotiveBadge } from "./SettlementMotiveBadge";
import { settlementsCopy } from "../copy/settlementsCopy";
import { settlementPeriodLabel } from "../utils/reimbursementLines";

const copy = settlementsCopy;

interface SettlementCardProps {
  settlement: DriverSettlement;
  onView: (id: string) => void;
  onDisburse?: (settlement: DriverSettlement) => void;
  onActionComplete?: () => void;
  approvalLinkOnly?: boolean;
  showRejectedCorrection?: boolean;
}

export function SettlementCard({
  settlement,
  onView,
  onDisburse,
  onActionComplete,
  approvalLinkOnly = false,
  showRejectedCorrection = false,
}: SettlementCardProps) {
  const tripsCount =
    settlement.tripsCount !== undefined && settlement.tripsCount !== null
      ? settlement.tripsCount
      : (settlement.items ? new Set(settlement.items.filter((it) => it.tripId).map((it) => it.tripId)).size : 0);
  const totalDiscounts = roundCents(
    settlement.totalAdvancesDeducted + settlement.totalOtherDeductions,
  );

  return (
    <Card
      className="cursor-pointer hover:border-primary/50 transition-colors shadow-sm"
      onClick={() => onView(settlement.id)}
    >
      <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground truncate">
            {settlement.employeeFullName ?? "—"}
          </p>
          <span className="inline-flex items-center gap-1.5">
            <span className="whitespace-nowrap font-mono text-xs text-muted-foreground">
              {settlement.settlementNumber}
            </span>
            <SettlementKindBadge
              kind={settlement.settlementKind}
              motive={settlement.motive}
              className="text-[10px]"
            />
            <SettlementMotiveBadge motive={settlement.motive} className="text-[10px]" />
          </span>
        </div>
        <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
          <div className="flex flex-col items-end gap-1">
            <AdjustmentStatusBadge
              status={settlement.status}
              label={adjustmentStatusLabel(settlement)}
              showIcon
            />
            {isSettlementReturned(settlement) ? (
              <ReturnedChip approval={settlement.approval} />
            ) : null}
            {showRejectedCorrection && settlement.status === "rejected" ? (
              <Badge variant="destructive" tone="soft" className="text-xs">
                {settlementsCopy.workbench.backlog.correctBadge}
              </Badge>
            ) : null}
          </div>
          <SettlementActions
            settlement={settlement}
            onView={onView}
            onDisburse={onDisburse}
            onActionComplete={onActionComplete}
            approvalLinkOnly={approvalLinkOnly}
          />
        </div>
      </CardHeader>

      <CardContent className="space-y-3 text-xs">
        <div className="rounded-md bg-primary/5 p-2.5 flex justify-between items-center gap-2">
          <span className="text-muted-foreground font-medium">
            {settlement.adjustment ? adjustmentCopy.lines.difference : copy.fields.netAmount}
          </span>
          <span className="text-lg font-extrabold tabular-nums text-primary">
            {settlement.adjustment ? (
              <SignedMoney value={settlement.adjustment.delta} />
            ) : (
              formatMxCurrency(settlement.netAmount)
            )}
          </span>
        </div>

        <div className="flex items-center gap-1.5 text-muted-foreground">
          <Calendar className="h-3.5 w-3.5 shrink-0" />
          <span>{settlementPeriodLabel(settlement)}</span>
        </div>

        <div className="flex items-center justify-between gap-2 text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Route className="h-3.5 w-3.5" />
            {settlement.adjusts
              ? adjustmentCopy.adjustmentOf(settlement.adjusts.settlementNumber)
              : `${tripsCount} viajes`}
          </span>
          {totalDiscounts > 0 ? (
            <span className="tabular-nums text-destructive">
              -{formatMxCurrency(totalDiscounts)} descuentos
            </span>
          ) : null}
        </div>

        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-between text-primary hover:text-primary"
          onClick={(e) => {
            e.stopPropagation();
            onView(settlement.id);
          }}
        >
          {copy.actions.viewDetail}
        </Button>
      </CardContent>
    </Card>
  );
}

export function SettlementCardSkeleton() {
  return (
    <Card className="shadow-sm">
      <CardHeader className="pb-2 space-y-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-3 w-28" />
      </CardHeader>
      <CardContent className="space-y-3">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-3 w-36" />
        <Skeleton className="h-3 w-24" />
      </CardContent>
    </Card>
  );
}
