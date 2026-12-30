import { useState } from "react";
import {
  Eye,
  CheckCircle,
  XCircle,
  Banknote,
  MoreHorizontal,
  ExternalLink,
  Send,
  Pencil,
  Undo2,
  Ban,
  StickyNote,
  History,
  Split,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@shared/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@shared/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@shared/ui/alert-dialog";
import { usePermissions } from "@shared/permissions";
import { useAuth } from "@features/auth";
import { useToast } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import {
  getApprovalGuardCode,
  isIntermediateStep,
  isOwnRecord,
  resolveApprovalActionUi,
} from "@features/approvals/domain";
import {
  useSelfActionForbiddenHandler,
  useSelfApprovalPolicy,
} from "@features/approvals/application";
import {
  approvalActionStateLabel,
  approvalGuardsFor,
  approvalWaitingReason,
  approvalsCopy,
  formatNextStepLabel,
  formatReapprovalConfirmLine,
  guardErrorMessage,
} from "@features/approvals/presentation";
import {
  ApprovalHistorySheet,
  DecisionReasonSheet,
  OwnRequestMenuItem,
  ReapprovalConfirmNote,
  SelfApprovalConfirmDialog,
  type DecisionReasonInput,
  type DecisionReasonMode,
} from "@features/approvals/presentation/components";
import type { DriverAdvance } from "../../domain/entities";
import {
  invalidateAdvanceQueries,
  useSubmitDriverAdvance,
  useApproveDriverAdvance,
  useRejectDriverAdvance,
  useReturnDriverAdvance,
} from "../../application/hooks/useAdvances";
import { adjustmentCopy } from "../copy/adjustmentCopy";
import { disbursementCopy } from "../copy/disbursementCopy";
import { settlementsCopy } from "../copy/settlementsCopy";
import { settlementCreatePath, settlementDetailPath } from "../../application/settlementsRoutes";
import { DisburseAdvanceDialog } from "./DisburseAdvanceDialog";
import { AdvanceEditSheet, type AdvanceEditMode } from "./AdvanceEditSheet";
import { AdvanceAddNoteDialog } from "./AdvanceAddNoteDialog";
import { AdvanceCancelDialog } from "./AdvanceCancelDialog";
import { isOverpaymentBalance } from "../utils/adjustmentLabels";
import { driverAdvanceToApprovableItem } from "../utils/advanceApprovableItem";
import { resolveAdvanceDisbursementUi } from "../utils/disbursementUi";
import {
  isAdvanceDisbursed,
  isAdvanceEditable,
  isAdvanceReturned,
} from "../utils/advanceEditing";

const copy = settlementsCopy;
const flowCopy = settlementsCopy.advanceFlow;

interface AdvanceActionsProps {
  advance: DriverAdvance;
  onActionComplete?: () => void;
  /** D4: Repartir en ⋯ cuando no va inline (solo si no supera pago). */
  onRepartir?: () => void;
}

export function AdvanceActions({
  advance,
  onActionComplete,
  onRepartir,
}: AdvanceActionsProps) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const canUpdate = hasPermission("settlements", "update");
  const canExecute = hasPermission("settlements", "execute");
  const canReadApprovals = hasPermission("finance_approvals", "read");

  const [reasonMode, setReasonMode] = useState<DecisionReasonMode | null>(null);
  const [disburseDialogOpen, setDisburseDialogOpen] = useState(false);
  const [selfApproveDialogOpen, setSelfApproveDialogOpen] = useState(false);
  const [stepConfirmOpen, setStepConfirmOpen] = useState(false);
  const [reapprovalConfirmOpen, setReapprovalConfirmOpen] = useState(false);
  const [editMode, setEditMode] = useState<AdvanceEditMode | null>(null);
  const [noteDialogOpen, setNoteDialogOpen] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const { data: selfApprovalPolicy } = useSelfApprovalPolicy();
  const handleSelfActionForbidden = useSelfActionForbiddenHandler();

  const submitMutation = useSubmitDriverAdvance();
  const approveMutation = useApproveDriverAdvance();
  const rejectMutation = useRejectDriverAdvance();
  const returnMutation = useReturnDriverAdvance();
  const isDeciding = rejectMutation.isPending || returnMutation.isPending;

  const isDraft = advance.status === "draft";
  const isReturned = isAdvanceReturned(advance);
  const isPendingApproval = advance.status === "pending_approval";
  const isDisbursed = isAdvanceDisbursed(advance.status);
  // Un pago de más se corrige o cancela desde su ajuste (409 BALANCE_MANAGED_BY_ADJUSTMENT).
  const isOverpayment = isOverpaymentBalance(advance);
  const canEdit = canUpdate && !isOverpayment && isAdvanceEditable(advance.status);
  const isOwnAdvance = isOwnRecord(user?.id, [
    advance.createdBy,
    advance.submittedBy,
  ]);
  const approvalUi = resolveApprovalActionUi(advance.approval, {
    isOwn: isOwnAdvance,
    selfPolicy: selfApprovalPolicy?.advanceApprove,
    canDecide: canUpdate,
    isPending: isPendingApproval,
    userId: user?.id,
  });
  const approvalStateLabel = approvalActionStateLabel(approvalUi);
  const approvalWaiting = approvalWaitingReason(approvalUi);
  const disburseUi = resolveAdvanceDisbursementUi({
    advance,
    userId: user?.id,
    policy: selfApprovalPolicy,
    canExecute,
  });
  const step = isIntermediateStep(advance.approval)
    ? {
        current: advance.approval.stepCurrent,
        total: advance.approval.stepsTotal,
        nextRole: formatNextStepLabel(advance.approval),
      }
    : null;
  const canOpenHistory = canReadApprovals && advance.approval != null;
  const openBalance =
    advance.availableBalance ?? advance.balanceRemaining ?? 0;
  const canDeductInPayment =
    canUpdate &&
    isDisbursed &&
    openBalance > 0 &&
    Boolean(advance.employeeId);

  const describeActionError = (error: unknown) => {
    const forbidden = handleSelfActionForbidden(error);
    return forbidden
      ? (forbidden.message ?? approvalsCopy.selfApproval.serverRejected)
      : getErrorMessage(error);
  };

  /** Handoff F6 §6: una guarda cierra, avisa y recarga; nunca se reintenta. */
  const handleGuardError = (error: unknown, close: () => void): boolean => {
    const guard = getApprovalGuardCode(error);
    if (!guard) return false;
    close();
    invalidateAdvanceQueries(queryClient);
    toast({ title: guardErrorMessage(guard), variant: "warning" });
    return true;
  };

  const handleSubmit = async () => {
    try {
      await submitMutation.mutateAsync(advance.id);
      toast({
        title: isReturned ? flowCopy.toasts.resubmitted : copy.toasts.submitAdvanceSuccess,
        variant: "success",
      });
      onActionComplete?.();
    } catch (error) {
      toast({
        title: copy.toasts.submitAdvanceError,
        description: getErrorMessage(error),
        variant: "destructive",
      });
    }
  };

  const handleApprove = async () => {
    const closeAll = () => {
      setSelfApproveDialogOpen(false);
      setStepConfirmOpen(false);
      setReapprovalConfirmOpen(false);
    };
    try {
      const result = await approveMutation.mutateAsync({
        id: advance.id,
        guards: approvalGuardsFor(advance),
      });
      toast({
        title:
          result?.outcome === "step_signed" && step
            ? approvalsCopy.flow.stepSignedToast(step.current, step.total, step.nextRole)
            : copy.toasts.approveAdvanceSuccess,
        variant: "success",
      });
      closeAll();
      onActionComplete?.();
    } catch (error) {
      if (handleGuardError(error, closeAll)) return;
      toast({
        title: copy.toasts.approveAdvanceError,
        description: describeActionError(error),
        variant: "destructive",
      });
    }
  };

  const requestApprove = () => {
    if (approvalUi.kind === "act" && approvalUi.selfConfirm) {
      setSelfApproveDialogOpen(true);
      return;
    }
    if (step) {
      setStepConfirmOpen(true);
      return;
    }
    // Handoff 12 D5: sin diálogo salvo que se haya anulado una autorización vigente.
    if (formatReapprovalConfirmLine(advance.approval, "driver_advance_request")) {
      setReapprovalConfirmOpen(true);
      return;
    }
    void handleApprove();
  };

  const closeReasonSheet = () => setReasonMode(null);

  const handleReasonSubmit = async (input: DecisionReasonInput) => {
    const mode = reasonMode;
    if (!mode) return;
    const guards = approvalGuardsFor(advance);
    try {
      if (mode === "return") {
        await returnMutation.mutateAsync({
          id: advance.id,
          reason: input.reason,
          reasonCode: input.reasonCode ?? "other",
          guards,
        });
        toast({ title: flowCopy.toasts.returned, variant: "success" });
      } else {
        await rejectMutation.mutateAsync({ id: advance.id, reason: input.reason, guards });
        toast({ title: copy.toasts.rejectAdvanceSuccess, variant: "default" });
      }
      closeReasonSheet();
      onActionComplete?.();
    } catch (error) {
      if (handleGuardError(error, closeReasonSheet)) return;
      toast({
        title: mode === "return" ? flowCopy.toasts.returnError : copy.toasts.rejectAdvanceError,
        description: describeActionError(error),
        variant: "destructive",
      });
    }
  };

  const canDecide = canUpdate && isPendingApproval;
  const showDecisions = canDecide && approvalUi.kind === "act";
  const showRepartirInMenu = Boolean(onRepartir);
  const showWorkflowSection =
    (canUpdate && isDraft) ||
    canDecide ||
    disburseUi.kind !== "none" ||
    canEdit ||
    (canUpdate && isDisbursed) ||
    canOpenHistory ||
    showRepartirInMenu;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
          <Button variant="ghost" size="icon" className="h-8 w-8">
            <MoreHorizontal className="h-4 w-4" />
            <span className="sr-only">{copy.actions.openActionsMenuSr}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {/* D15: devuelto → corregir primero */}
          {canUpdate && isReturned ? (
            <>
              <DropdownMenuItem
                onClick={() => setEditMode("correct")}
                className="text-primary focus:text-primary font-medium"
              >
                <Pencil className="mr-2 h-4 w-4" />
                {flowCopy.menu.correctAndResubmit}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleSubmit} disabled={submitMutation.isPending}>
                <Send className="mr-2 h-4 w-4" />
                {flowCopy.menu.resubmitUnchanged}
              </DropdownMenuItem>
            </>
          ) : null}

          {canUpdate && isDraft && !isReturned ? (
            <DropdownMenuItem
              onClick={handleSubmit}
              disabled={submitMutation.isPending}
              className="text-primary focus:text-primary font-medium"
            >
              <Send className="mr-2 h-4 w-4" />
              {copy.actions.sendToApproval}
            </DropdownMenuItem>
          ) : null}

          {canDecide ? (
            approvalUi.kind === "own_blocked" ? (
              <OwnRequestMenuItem />
            ) : showDecisions ? (
              <>
                <DropdownMenuItem
                  onClick={requestApprove}
                  disabled={approveMutation.isPending}
                  className="text-success focus:text-success font-medium"
                >
                  <CheckCircle className="mr-2 h-4 w-4" />
                  {copy.actions.authorizeAdvance}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setReasonMode("return")} disabled={isDeciding}>
                  <Undo2 className="mr-2 h-4 w-4" />
                  {flowCopy.menu.returnForCorrection}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setReasonMode("reject")}
                  disabled={isDeciding}
                  className="text-destructive focus:text-destructive"
                >
                  <XCircle className="mr-2 h-4 w-4" />
                  {copy.actions.rejectAdvance}
                </DropdownMenuItem>
              </>
            ) : approvalStateLabel ? (
              approvalWaiting ? (
                <OwnRequestMenuItem label={approvalStateLabel} reason={approvalWaiting} />
              ) : (
                <DropdownMenuItem disabled>{approvalStateLabel}</DropdownMenuItem>
              )
            ) : null
          ) : null}

          {disburseUi.kind === "register" ? (
            <DropdownMenuItem
              onClick={() => setDisburseDialogOpen(true)}
              className="text-primary focus:text-primary font-medium"
            >
              <Banknote className="mr-2 h-4 w-4" />
              {copy.actions.recordAdvanceDisbursement}
            </DropdownMenuItem>
          ) : disburseUi.kind !== "none" ? (
            <OwnRequestMenuItem
              label={
                disburseUi.kind === "participated"
                  ? disbursementCopy.participatedChip
                  : copy.actions.recordAdvanceDisbursement
              }
              reason={disburseUi.reason}
            />
          ) : null}

          {showRepartirInMenu ? (
            <DropdownMenuItem
              onSelect={() => {
                // Diferir apertura tras cerrar el menú (sheet-from-menu-focus).
                setTimeout(() => onRepartir?.(), 0);
              }}
              data-testid={`advance-repartir-menu-${advance.id}`}
            >
              <Split className="mr-2 h-4 w-4" />
              {copy.advancesList.repartir.actionLabel}
            </DropdownMenuItem>
          ) : null}

          {canDeductInPayment ? (
            <DropdownMenuItem
              onClick={() =>
                navigate(
                  settlementCreatePath({ employeeId: advance.employeeId }),
                )
              }
            >
              <ExternalLink className="mr-2 h-4 w-4" />
              {copy.advancesList.deductInPayment}
            </DropdownMenuItem>
          ) : null}

          {canEdit && !isReturned ? (
            <DropdownMenuItem onClick={() => setEditMode("edit")}>
              <Pencil className="mr-2 h-4 w-4" />
              {flowCopy.menu.edit}
            </DropdownMenuItem>
          ) : null}

          {canUpdate && isDisbursed && !isOverpayment ? (
            <DropdownMenuItem onClick={() => setNoteDialogOpen(true)}>
              <StickyNote className="mr-2 h-4 w-4" />
              {flowCopy.menu.addNote}
            </DropdownMenuItem>
          ) : null}

          {canOpenHistory ? (
            <DropdownMenuItem onClick={() => setHistoryOpen(true)}>
              <History className="mr-2 h-4 w-4" />
              {flowCopy.menu.history}
            </DropdownMenuItem>
          ) : null}

          {canEdit ? (
            <DropdownMenuItem
              onClick={() => setCancelDialogOpen(true)}
              className="text-destructive focus:text-destructive"
            >
              <Ban className="mr-2 h-4 w-4" />
              {flowCopy.menu.cancel}
            </DropdownMenuItem>
          ) : null}

          {showWorkflowSection ? <DropdownMenuSeparator /> : null}

          {advance.sourceAdjustmentId ? (
            <DropdownMenuItem asChild>
              <Link to={settlementDetailPath(advance.sourceAdjustmentId)}>
                <ExternalLink className="mr-2 h-4 w-4" />
                {adjustmentCopy.advance.viewSource}
              </Link>
            </DropdownMenuItem>
          ) : null}

          <DropdownMenuItem asChild>
            <Link to={`/employees/${advance.employeeId}`}>
              <Eye className="mr-2 h-4 w-4" />
              {copy.actions.viewDriverFile}
            </Link>
          </DropdownMenuItem>

          {advance.tripId ? (
            <DropdownMenuItem asChild>
              <Link to={`/trips/${advance.tripId}`}>
                <ExternalLink className="mr-2 h-4 w-4" />
                {copy.actions.viewTripPrefix} {advance.tripCode ?? ""}
              </Link>
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <DecisionReasonSheet
        mode={reasonMode ?? "reject"}
        open={reasonMode != null}
        onOpenChange={(open) => {
          if (!open && isDeciding) return;
          if (!open) closeReasonSheet();
        }}
        item={reasonMode ? driverAdvanceToApprovableItem(advance) : null}
        isSubmitting={isDeciding}
        type="driver_advance_request"
        onSubmit={(input) => {
          void handleReasonSubmit(input);
        }}
      />

      <AlertDialog
        open={stepConfirmOpen}
        onOpenChange={(open) => {
          if (!open && !approveMutation.isPending) setStepConfirmOpen(false);
        }}
      >
        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {approvalsCopy.flow.stepConfirmTitle(step?.current ?? 1, step?.total ?? 2)}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {approvalsCopy.flow.stepConfirmBody(step?.current ?? 1, step?.total ?? 2)}
              <ReapprovalConfirmNote approval={advance.approval} type="driver_advance_request" />
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={approveMutation.isPending}>
              {copy.actions.cancel}
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={approveMutation.isPending}
              onClick={() => void handleApprove()}
            >
              {approvalsCopy.flow.stepConfirmAction}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={reapprovalConfirmOpen}
        onOpenChange={(open) => {
          if (!open && !approveMutation.isPending) setReapprovalConfirmOpen(false);
        }}
      >
        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {approvalsCopy.inbox.actions.approveConfirmTitle("driver_advance_request")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {approvalsCopy.inbox.actions.approveConfirmDescription("driver_advance_request")}
              <ReapprovalConfirmNote approval={advance.approval} type="driver_advance_request" />
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={approveMutation.isPending}>
              {copy.actions.cancel}
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={approveMutation.isPending}
              onClick={() => void handleApprove()}
            >
              {approvalsCopy.inbox.actions.approveConfirmAction("driver_advance_request")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <DisburseAdvanceDialog
        open={disburseDialogOpen}
        onOpenChange={setDisburseDialogOpen}
        advance={advance}
        selfConfirm={disburseUi.kind === "register" && disburseUi.selfConfirm}
        onSuccess={onActionComplete}
      />

      <SelfApprovalConfirmDialog
        open={selfApproveDialogOpen}
        onOpenChange={setSelfApproveDialogOpen}
        subject="advance"
        onConfirm={() => void handleApprove()}
        isPending={approveMutation.isPending}
        note={<ReapprovalConfirmNote approval={advance.approval} type="driver_advance_request" />}
      />

      <AdvanceEditSheet
        open={editMode != null}
        onOpenChange={(open) => {
          if (!open) setEditMode(null);
        }}
        advance={advance}
        mode={editMode ?? "edit"}
        onSaved={onActionComplete}
      />

      <AdvanceAddNoteDialog
        open={noteDialogOpen}
        onOpenChange={setNoteDialogOpen}
        advance={advance}
        onSaved={onActionComplete}
      />

      <AdvanceCancelDialog
        open={cancelDialogOpen}
        onOpenChange={setCancelDialogOpen}
        advance={advance}
        onCancelled={onActionComplete}
      />

      {canOpenHistory ? (
        <ApprovalHistorySheet
          open={historyOpen}
          onOpenChange={setHistoryOpen}
          type="driver_advance_request"
          id={advance.id}
          subtitle={advance.folio}
        />
      ) : null}
    </>
  );
}
