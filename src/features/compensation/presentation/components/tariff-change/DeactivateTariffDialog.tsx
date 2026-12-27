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
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Skeleton } from "@shared/ui/skeleton";
import { getTodayString } from "@shared/utils/dateUtils";
import { useTemplateDeactivationImpact } from "../../../application/hooks";
import type { CompensationTemplate } from "../../../domain/entities";
import { tariffCopy } from "../../copy/tariffCopy";
import { toChangeTariffCurrentTemplate } from "../../utils/changeTariffOperators";
import { formatTariffDay } from "../../utils/tariffDates";
import { operatorsLeftWithoutTariff } from "../../utils/tariffChangePlan";
import { ChangeTariffSheet } from "./ChangeTariffSheet";

const copy = tariffCopy.deactivate;

type DeactivatePath = "change_first" | "deactivate_anyway";

/**
 * Desactivar con su efecto a la vista (TEC-B F5 · Tar-Desactivar / ADR-0085 F8 · CA-11).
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
  const currentIds = new Set(impact?.active.map((row) => row.employeeId));
  const [changeOpen, setChangeOpen] = useState(false);
  const [path, setPath] = useState<DeactivatePath>("change_first");

  return (
    <>
      <AlertDialog
        open={open && !changeOpen}
        onOpenChange={(next) => {
          if (!next) onOpenChange(false);
          else setPath("change_first");
        }}
      >
        <AlertDialogContent data-testid="deactivate-tariff-dialog">
          <AlertDialogHeader className="min-w-0">
            <AlertDialogTitle>{copy.titleNamed(template.name)}</AlertDialogTitle>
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
                    <Alert variant="warning">
                      <AlertTitle>
                        {copy.impactAlert(impact.active.length, impact.scheduled.length)}
                      </AlertTitle>
                      <AlertDescription>{copy.impactAlertBody}</AlertDescription>
                    </Alert>
                    <ul
                      className="max-h-40 w-full space-y-1 overflow-y-auto"
                      data-testid="deactivate-impact-list"
                    >
                      {[...impact.active, ...impact.scheduled].map((row) => (
                        <li key={row.assignmentId} className="flex gap-2">
                          <span className="min-w-0 break-words text-foreground">
                            {row.employeeFullName ?? row.employeeId}
                          </span>
                          <span className="ml-auto shrink-0">
                            {copy.since(formatTariffDay(row.effectiveFrom))}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <div
                      className="space-y-2"
                      role="radiogroup"
                      aria-label="Cómo desactivar"
                    >
                      {(
                        [
                          ["change_first", copy.recommended, copy.recommendedHint],
                          ["deactivate_anyway", copy.confirm, copy.confirmHint],
                        ] as const
                      ).map(([value, label, hint]) => (
                        <button
                          key={value}
                          type="button"
                          role="radio"
                          aria-checked={path === value}
                          className={`flex w-full items-start gap-3 rounded-lg border p-3 text-left text-sm ${
                            path === value
                              ? "border-primary bg-primary/5"
                              : "border-border"
                          }`}
                          onClick={() => setPath(value)}
                        >
                          <span
                            className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border ${
                              path === value
                                ? "border-primary border-[5px]"
                                : "border-muted-foreground"
                            }`}
                            aria-hidden
                          />
                          <span>
                            <span className="font-medium text-foreground">{label}</span>
                            <span className="mt-0.5 block text-xs text-muted-foreground">
                              {hint}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2 sm:flex-wrap sm:space-x-0">
            <AlertDialogCancel>{copy.cancel}</AlertDialogCancel>
            {affected.length > 0 ? (
              path === "change_first" ? (
                <Button disabled={pending} onClick={() => setChangeOpen(true)}>
                  {copy.chooseNew}
                </Button>
              ) : (
                <Button variant="outline" disabled={pending} onClick={onConfirm}>
                  {pending ? copy.pending : copy.confirm}
                </Button>
              )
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
          operators={affected.map((operator) => ({
            ...operator,
            currentTemplate: currentIds.has(operator.employeeId)
              ? toChangeTariffCurrentTemplate(template)
              : null,
          }))}
          excludeTemplateId={template.id}
        />
      ) : null}
    </>
  );
}
