/** QA-43 · Menú ⋯ por operador en «Por armar». */

import { MoreHorizontal } from "lucide-react";
import { Button } from "@shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@shared/ui/dropdown-menu";
import { cn } from "@shared/lib/utils/cn";
import { externalPaymentsCopy } from "../../copy/externalPaymentsCopy";
import { settlementsCopy } from "../../copy/settlementsCopy";
import { resolveBacklogCreatePath } from "../../utils/backlogPeriodOverlap";
import type {
  BacklogRhythm,
  SettlementBacklogOperatorGroup,
} from "../../utils/groupSettlementBacklog";

const copy = externalPaymentsCopy.menu;

const PERIOD_NOUN = { weekly: "week", biweekly: "biweek", monthly: "month" } as const;

/** `aria-disabled` en vez de `disabled`: con teclado se llega a la opción y se lee el motivo. */
function MenuOption({
  title,
  hint,
  disabledReason,
  onSelect,
}: {
  title: string;
  hint: string;
  disabledReason: string | null;
  onSelect: () => void;
}) {
  return (
    <DropdownMenuItem
      aria-disabled={disabledReason !== null || undefined}
      className={cn("items-start", disabledReason && "text-muted-foreground")}
      onSelect={(event) => {
        if (disabledReason) event.preventDefault();
        else onSelect();
      }}
    >
      <span className="flex flex-col gap-0.5">
        <span>{title}</span>
        <span className="text-xs text-muted-foreground">{disabledReason ?? hint}</span>
      </span>
    </DropdownMenuItem>
  );
}

export function BacklogRowMenu({
  group,
  rhythm,
  canCreate,
  externalTrips,
  onNavigateCreate,
}: {
  group: SettlementBacklogOperatorGroup;
  rhythm: BacklogRhythm;
  canCreate: boolean;
  /** `undefined` = el API no registra viajes pagados fuera. */
  externalTrips?: { canDeclare: boolean; onMark: (employee: { id: string; name: string }) => void };
  onNavigateCreate: (path: string) => void;
}) {
  const rows = [...group.rows, ...group.outOfCycleRows];
  const periodRows = rows
    .filter((row) => row.rowType !== "reimbursement_only")
    .sort((a, b) => a.periodStart.localeCompare(b.periodStart));
  const row = periodRows[0] ?? rows[0]!;
  const onlyReimbursements = periodRows.length === 0;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          aria-label={copy.trigger(group.employeeFullName)}
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80">
        <MenuOption
          title={onlyReimbursements ? settlementsCopy.reimbursements.createAction : copy.outOfCycle}
          hint={
            onlyReimbursements
              ? copy.reimbursementsHint
              : copy.outOfCycleHint(PERIOD_NOUN[rhythm], periodRows.length > 1)
          }
          disabledReason={canCreate ? null : settlementsCopy.hub.outOfCycleDisabledReason}
          onSelect={() => onNavigateCreate(resolveBacklogCreatePath(row))}
        />
        {externalTrips ? (
          <MenuOption
            title={copy.mark}
            hint={copy.markHint}
            disabledReason={externalTrips.canDeclare ? null : externalPaymentsCopy.onlyAuthorizers}
            onSelect={() =>
              externalTrips.onMark({ id: group.employeeId, name: group.employeeFullName })
            }
          />
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
