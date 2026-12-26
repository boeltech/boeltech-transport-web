/** QA-43 · Detalle del pago: qué se pagó fuera, quién lo indicó y cuándo; y deshacerlo. */

import { useState } from "react";
import { AlertTriangle, Info } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@shared/ui/button";
import { DetailAlertCard } from "@shared/ui/data-display";
import { useToast } from "@shared/hooks";
import { formatDateTime } from "@shared/utils/dateUtils";
import type { DriverSettlement } from "../../../domain/entities";
import {
  useExternalPaymentAccess,
  useVoidExternalPeriodDeclaration,
} from "../../../application/hooks/useExternalPayments";
import { settlementCreatePath } from "../../../application/settlementsRoutes";
import { externalPaymentsCopy } from "../../copy/externalPaymentsCopy";
import { formatPeriodShort } from "../../utils/payRunFormat";
import { UndoPaidOutsideDialog } from "./UndoPaidOutsideDialog";

const copy = externalPaymentsCopy.detail;

export function PeriodPaidOutsideCard({
  settlement,
  canCreate,
}: {
  settlement: DriverSettlement;
  canCreate: boolean;
}) {
  const { toast } = useToast();
  const { canDeclare } = useExternalPaymentAccess();
  const voidMutation = useVoidExternalPeriodDeclaration();
  const [confirmOpen, setConfirmOpen] = useState(false);
  // Al deshacer, el detalle ya no trae la declaración: el aviso guarda su periodo.
  const [offCycle, setOffCycle] = useState<{ periodStart: string; periodEnd: string } | null>(null);
  const declaration = settlement.externalPeriodDeclaration;

  if (offCycle && !declaration) {
    return (
      <div data-testid="settlement-needs-off-cycle">
        <DetailAlertCard
          severity="warning"
          icon={<AlertTriangle className="h-5 w-5" aria-hidden />}
          title={copy.offCycleTitle}
          action={
            canCreate ? (
              <Button type="button" size="sm" variant="outline" asChild>
                <Link
                  to={settlementCreatePath({ employeeId: settlement.employeeId, ...offCycle })}
                >
                  {copy.offCycleAction}
                </Link>
              </Button>
            ) : null
          }
        >
          <p>{copy.offCycleBody}</p>
        </DetailAlertCard>
      </div>
    );
  }
  if (!declaration) return null;

  const { id, periodStart, periodEnd, createdAt, createdByName, reason, covers } = declaration;
  const concepts = externalPaymentsCopy.conceptList(covers);
  const period = formatPeriodShort(periodStart, periodEnd);

  const handleUndo = async () => {
    if (!id) return;
    try {
      const result = await voidMutation.mutateAsync(id);
      setOffCycle(result.needsOffCyclePayment ? { periodStart, periodEnd } : null);
      setConfirmOpen(false);
      toast({ title: copy.undoSuccess, variant: "success" });
    } catch {
      // El diálogo muestra `voidMutation.error`.
    }
  };

  return (
    <div data-testid="settlement-paid-outside">
      <DetailAlertCard
        severity="info"
        icon={<Info className="h-5 w-5" aria-hidden />}
        title={externalPaymentsCopy.declared.title}
        action={
          <div className="space-y-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={!canDeclare || !id}
              aria-describedby={canDeclare ? undefined : "period-paid-outside-reason"}
              onClick={() => {
                voidMutation.reset();
                setConfirmOpen(true);
              }}
            >
              {copy.undo}
            </Button>
            {!canDeclare ? (
              <p id="period-paid-outside-reason" className="text-xs text-muted-foreground">
                {externalPaymentsCopy.onlyAuthorizersUndo}
              </p>
            ) : null}
          </div>
        }
      >
        <p>{copy.description(concepts, period)}</p>
        <p>
          {createdAt
            ? externalPaymentsCopy.declared.by(createdByName, formatDateTime(createdAt))
            : null}{" "}
          {reason ? externalPaymentsCopy.declared.reason(reason) : null}
        </p>
      </DetailAlertCard>
      <UndoPaidOutsideDialog
        open={confirmOpen}
        title={copy.undoTitle}
        body={copy.undoBody(concepts, period)}
        isPending={voidMutation.isPending}
        error={voidMutation.error}
        onConfirm={() => void handleUndo()}
        onClose={() => setConfirmOpen(false)}
      >
        <p className="text-sm text-muted-foreground">{copy.undoKeepsPayment}</p>
      </UndoPaidOutsideDialog>
    </div>
  );
}
