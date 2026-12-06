import { useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/alert-dialog";
import { Button } from "@shared/ui/button";
import { Skeleton } from "@shared/ui/skeleton";
import { getTodayString } from "@shared/utils/dateUtils";
import { useTemplateDeactivationImpact } from "../../../application/hooks";
import type { CompensationTemplate } from "../../../domain/entities";
import { tariffCopy } from "../../copy/tariffCopy";
import { formatTariffDay } from "../../utils/tariffDates";
import { operatorsLeftWithoutTariff } from "../../utils/tariffChangePlan";
import { ChangeTariffSheet } from "./ChangeTariffSheet";

const copy = tariffCopy.deactivate;

/**
 * Desactivar con su efecto a la vista (addendum ADR-0085 F8, PRD D14 · CA-11): antes del
 * clic dice quién se queda sin tarifa y desde cuándo, y recomienda cambiarles la tarifa.
 */
export function DeactivateTariffDialog({
  template,
  open,
  onOpenChange,
  onConfirm,
  pending,
}: {
  template: CompensationTemplate;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  pending: boolean;
}) {
  const today = getTodayString();
  const impactQuery = useTemplateDeactivationImpact(template.id, today, { enabled: open });
  const impact = impactQuery.data;
  const affected = impact ? operatorsLeftWithoutTariff(impact) : [];
  const [changeOpen, setChangeOpen] = useState(false);

  return (
    <>
      <AlertDialog open={open && !changeOpen} onOpenChange={(next) => !next && onOpenChange(false)}>
        <AlertDialogContent data-testid="deactivate-tariff-dialog">
          <AlertDialogHeader className="min-w-0">
            <AlertDialogTitle>{copy.title}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="min-w-0 space-y-3 text-sm text-muted-foreground">
                {impactQuery.isLoading ? (
                  <>
                    <span className="sr-only">{copy.loading}</span>
                    <Skeleton className="h-4 w-3/4" />
                  </>
                ) : impactQuery.isError || !impact ? (
                  <p>{copy.impactError}</p>
                ) : affected.length === 0 ? (
                  <p>{copy.noImpact}</p>
                ) : (
                  <>
                    {impact.active.length > 0 ? (
                      <p className="font-medium text-foreground">
                        {copy.impact(impact.active.length, copy.today)}
                      </p>
                    ) : null}
                    {impact.scheduled.length > 0 ? <p>{copy.scheduled(impact.scheduled.length)}</p> : null}
                    <ul className="max-h-48 w-full space-y-1 overflow-y-auto" data-testid="deactivate-impact-list">
                      {[...impact.active, ...impact.scheduled].map((row) => (
                        <li key={row.assignmentId} className="flex gap-2">
                          <span className="min-w-0 break-words text-foreground">
                            {row.employeeFullName ?? row.employeeId}
                          </span>
                          <span className="ml-auto shrink-0">{copy.since(formatTariffDay(row.effectiveFrom))}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:flex-wrap sm:space-x-0">
            <AlertDialogCancel>{copy.cancel}</AlertDialogCancel>
            {affected.length > 0 ? (
              <>
                <Button variant="outline" disabled={pending} onClick={onConfirm}>
                  {pending ? copy.pending : copy.confirm}
                </Button>
                <Button disabled={pending} onClick={() => setChangeOpen(true)}>
                  {copy.recommended}
                </Button>
              </>
            ) : (
              <AlertDialogAction
                disabled={pending || impactQuery.isLoading}
                onClick={(event) => {
                  event.preventDefault();
                  onConfirm();
                }}
              >
                {pending ? copy.pending : copy.confirmPlain}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {changeOpen ? (
        <ChangeTariffSheet
          open={changeOpen}
          onOpenChange={(next) => {
            setChangeOpen(next);
            if (!next) void impactQuery.refetch();
          }}
          operators={affected}
          excludeTemplateId={template.id}
        />
      ) : null}
    </>
  );
}
