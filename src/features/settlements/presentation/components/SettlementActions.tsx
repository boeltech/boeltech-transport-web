import { useMemo, useState } from "react";
import {
  Archive,
  Download,
  Loader2,
  Eye,
  Check,
  CheckCircle,
  Banknote,
  XCircle,
  MoreHorizontal,
  ChevronDown,
  ExternalLink,
  Send,
  Pencil,
  Undo2,
  History,
  Scale,
} from "lucide-react";
import { Link } from "react-router-dom";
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
  AlertDialogAction,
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
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import {
  getApprovalGuardCode,
  isIntermediateStep,
  resolveApprovalActionUi,
} from "@features/approvals/domain";
import {
  useSelfActionForbiddenHandler,
  useSelfApprovalPolicy,
} from "@features/approvals/application";
import {
  approvalActionStateLabel,
  approvalWaitingReason,
  approvalsCopy,
  formatNextStepLabel,
  guardErrorMessage,
} from "@features/approvals/presentation";
import {
  ApprovalActionStateChip,
  ApprovalHistorySheet,
  DecisionReasonSheet,
  OwnRequestChip,
  OwnRequestMenuItem,
  ReapprovalConfirmNote,
  SelfApprovalConfirmDialog,
  type DecisionReasonInput,
  type DecisionReasonMode,
} from "@features/approvals/presentation/components";
import type { DriverSettlement } from "../../domain/entities";
import {
  invalidateSettlementQueries,
  useApproveSettlement,
  useRejectSettlement,
  useReturnSettlement,
  useSubmitSettlement,
} from "../../application/hooks/useSettlements";
import { useAdjustmentApproval } from "../../application/hooks/useAdjustments";
import { isDeductionNoticeError } from "../utils/adjustmentLabels";
import { useSettlementSettings } from "../../application/hooks/useSettlementSettings";
import { settlementsApprovalsInboxPath } from "../config/settlementWorkbenchConfig";
import { adjustmentCopy } from "../copy/adjustmentCopy";
import { disbursementCopy } from "../copy/disbursementCopy";
import { settlementsCopy } from "../copy/settlementsCopy";
import { AdjustmentApprovalDetails } from "./adjustments/AdjustmentApprovalDetails";
import { DisburseSettlementDialog } from "./DisburseSettlementDialog";
import { SettlementCancelDialog } from "./SettlementCancelDialog";
import { MissingDataAckGate } from "./MissingDataAckGate";
import { ReimbursementsAckGate } from "./ReimbursementsAckGate";
import {
  canSubmitVobo,
  isSettlementAwaitingDisbursement,
  isSettlementMaker,
} from "../utils/settlementCta";
import { resolveSettlementDisbursementUi } from "../utils/disbursementUi";
import {
  isAdjustmentEditable,
  isSettlementCorrectable,
  isSettlementReturned,
  settlementDocument,
  settlementGuards,
} from "../utils/settlementEditing";
import { isDeductionsExceedGrossError } from "../utils/settlementDeductionCapacity";
import { settlementToApprovableItem } from "../utils/settlementApprovableItem";
import { isMissingDataAckRequiredError } from "../utils/settlementCreateConflicts";
import { missingDataGapsFromItems } from "../utils/missingDataGapsFromItems";

const copy = settlementsCopy;
const flowCopy = settlementsCopy.settlementFlow;
const missingDataGateCopy = settlementsCopy.createPage.missingDataGate;

interface SettlementActionsProps {
  settlement: DriverSettlement;
  /** Requerido en dropdown; omitible en detail (variant buttons). */
  onView?: (id: string) => void;
  onDisburse?: (settlement: DriverSettlement) => void;
  onActionComplete?: () => void;
  /** Oculta approve/reject inline y muestra link a bandeja central (D6). */
  approvalLinkOnly?: boolean;
  variant?: "dropdown" | "buttons";
  /** D21: abre el Sheet «Corregir pago» (solo en el detalle, que trae partidas). */
  onCorrect?: () => void;
  /** Pago ya hecho que se puede ajustar: abre «Ajustar un pago ya hecho». */
  onAdjust?: () => void;
  /** Si se pasa, el historial lo monta el contenedor (detalle) — H-13. */
  onOpenHistory?: () => void;
  /**
   * Detalle: descarga el recibo. Solo se ofrece en autorizado y pagado (el API no
   * lo emite antes). En pagado es primaria; en autorizado vive en Más &lt;2xl.
   */
  onReceiptClick?: () => void;
  isReceiptDownloading?: boolean;
  /**
   * HB-T5: solo boolean. Desde mapa Por pagar o readiness del detalle.
   * `undefined` → dialog usa default SPEI legado (CA8).
   */
  hasClabe?: boolean;
}

export function SettlementActions({
  settlement,
  onView,
  onDisburse,
  onActionComplete,
  approvalLinkOnly = false,
  variant = "dropdown",
  onCorrect,
  onAdjust,
  onOpenHistory,
  onReceiptClick,
  isReceiptDownloading = false,
  hasClabe,
}: SettlementActionsProps) {
  const { toast } = useToast();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const canUpdate = hasPermission("settlements", "update");
  const canExecute = hasPermission("settlements", "execute");
  const canReadApprovals = hasPermission("finance_approvals", "read");
  const { isError: settingsError } = useSettlementSettings();
  const { data: selfApprovalPolicy } = useSelfApprovalPolicy();
  const handleSelfActionForbidden = useSelfActionForbiddenHandler();

  const [approveDialogOpen, setApproveDialogOpen] = useState(false);
  const [stepConfirmOpen, setStepConfirmOpen] = useState(false);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [reasonMode, setReasonMode] = useState<DecisionReasonMode | null>(null);
  const [disburseDialogOpen, setDisburseDialogOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [acknowledgeMissingData, setAcknowledgeMissingData] = useState(false);
  const [missingDataAckError, setMissingDataAckError] = useState(false);
  const [acknowledgeReimbursements, setAcknowledgeReimbursements] = useState(false);
  const [reimbursementsAckError, setReimbursementsAckError] = useState(false);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);

  const submitMutation = useSubmitSettlement();
  const approveMutation = useApproveSettlement();
  const rejectMutation = useRejectSettlement();
  const returnMutation = useReturnSettlement();
  const isDeciding = rejectMutation.isPending || returnMutation.isPending;

  const isPendingApproval = settlement.status === "pending_approval";
  const isDraft = settlement.status === "draft";
  const isAdjustment = settlement.settlementKind === "adjustment";
  // El aviso del descuento se pide solo con el diálogo abierto; sin él no se autoriza.
  const adjustmentApproval = useAdjustmentApproval(
    isAdjustment && (approveDialogOpen || stepConfirmOpen) ? settlement.id : null,
  );
  const approveBlocked = isAdjustment && adjustmentApproval.status !== "ready";
  const adjustmentDetails = isAdjustment ? (
    <AdjustmentApprovalDetails approval={adjustmentApproval} />
  ) : null;
  const isApproved = settlement.status === "approved";
  const isReturned = isSettlementReturned(settlement);
  const missingDataGaps = useMemo(
    () => missingDataGapsFromItems(settlement.items),
    [settlement.items],
  );
  const hasMissingDataGaps = missingDataGaps.length > 0;
  const totalReimbursements = settlement.totalReimbursableExpenses ?? 0;
  const hasReimbursementsSubtotal = totalReimbursements > 0;
  const isOwn = isSettlementMaker(settlement, user?.id);
  // ADR-0099: una sola función decide la acción (con o sin bloque `approval`).
  const approvalUi = resolveApprovalActionUi(settlement.approval, {
    isOwn,
    selfPolicy: selfApprovalPolicy?.settlementApprove,
    canDecide: canUpdate,
    isPending: isPendingApproval,
    userId: user?.id,
  });
  const approvalStateLabel = approvalActionStateLabel(approvalUi);
  const approvalWaiting = approvalWaitingReason(approvalUi);
  const isSelfApprove = approvalUi.kind === "act" && approvalUi.selfConfirm;
  const disburseUi = resolveSettlementDisbursementUi({
    settlement,
    userId: user?.id,
    policy: selfApprovalPolicy,
    canExecute,
  });
  const isSelfDisburse = disburseUi.kind === "register" && disburseUi.selfConfirm;
  const step = isIntermediateStep(settlement.approval)
    ? {
        current: settlement.approval.stepCurrent,
        total: settlement.approval.stepsTotal,
        nextRole: formatNextStepLabel(settlement.approval),
      }
    : null;

  const canSubmit = canSubmitVobo({ settlement, canUpdate });
  // Sin dispersar: el API anula la autorización vigente y libera anticipos.
  const canCancel = canUpdate && (isDraft || isPendingApproval || isApproved);
  /** En el detalle, «Archivar» vive en el aviso del rechazo. */
  const canArchive =
    variant === "dropdown" && canUpdate && settlement.status === "rejected";
  const canDecideNow = canUpdate && isPendingApproval;
  const canApprove = canDecideNow && approvalUi.kind === "act";
  const canReject = canApprove;
  const canDisburseAction = disburseUi.kind === "register";
  const showOwnApproveBlocked = canDecideNow && approvalUi.kind === "own_blocked";
  const showApprovalStateChip =
    canDecideNow &&
    (approvalUi.kind === "already_signed" ||
      approvalUi.kind === "waiting" ||
      approvalUi.kind === "no_active_eligible");
  const showAwaitingTreasuryHint =
    disburseUi.kind === "none" && isSettlementAwaitingDisbursement(settlement);
  const canCorrect =
    Boolean(onCorrect) &&
    canUpdate &&
    (isSettlementCorrectable(settlement.status, settlement.settlementKind) ||
      isAdjustmentEditable(settlement)) &&
    !isReturned;
  const canOpenHistory = canReadApprovals && settlement.approval != null;
  // Aviso informativo del umbral; no bloquea CTAs — el API es la autoridad.
  const showSettingsUnavailable =
    settingsError &&
    (canUpdate || canExecute) &&
    (isDraft || isPendingApproval || isApproved);
  const submitLabel = isReturned
    ? flowCopy.returnedAlert.resubmitUnchanged
    : copy.actions.sendToApproval;

  const describeActionError = (error: unknown) => {
    const forbidden = handleSelfActionForbidden(error);
    return forbidden
      ? (forbidden.message ?? approvalsCopy.selfApproval.serverRejected)
      : getErrorMessage(error);
  };

  /** 422 de tope de descuentos: el texto del API dice qué corregir (y si hay que volver a borrador). */
  const handleDeductionsExceedError = (error: unknown, close?: () => void): boolean => {
    if (!isDeductionsExceedGrossError(error)) return false;
    close?.();
    toast({
      title: flowCopy.deductionsCap.actionErrorTitle,
      description: getErrorMessage(error),
      variant: "error",
    });
    return true;
  };

  /** Handoff F6 §6: una guarda cierra, avisa y recarga; nunca se reintenta. */
  const handleGuardError = (error: unknown, close: () => void): boolean => {
    const guard = getApprovalGuardCode(error);
    if (!guard) return false;
    close();
    invalidateSettlementQueries(queryClient, settlement.id);
    toast({ title: guardErrorMessage(guard), variant: "warning" });
    return true;
  };

  const resetSubmitAcks = () => {
    setAcknowledgeMissingData(false);
    setMissingDataAckError(false);
    setAcknowledgeReimbursements(false);
    setReimbursementsAckError(false);
  };

  const reimbursementsAckBlocked =
    hasReimbursementsSubtotal && !acknowledgeReimbursements;
  const missingDataAckBlocked = hasMissingDataGaps && !acknowledgeMissingData;
  const submitAckBlocked = reimbursementsAckBlocked || missingDataAckBlocked;

  const runSubmit = async () => {
    try {
      const vars =
        hasMissingDataGaps && acknowledgeMissingData
          ? {
              id: settlement.id,
              acknowledgeZeroKmTrips: true,
              acknowledgeZeroFreightTrips: true,
            }
          : settlement.id;
      await submitMutation.mutateAsync(vars);
      setSubmitConfirmOpen(false);
      resetSubmitAcks();
      toast({
        title: isReturned ? flowCopy.toasts.resubmitted : copy.toasts.submitSettlementSuccess,
        variant: "success",
      });
      onActionComplete?.();
    } catch (error) {
      if (isMissingDataAckRequiredError(error)) {
        setAcknowledgeMissingData(false);
        setMissingDataAckError(true);
        toast({
          title: copy.toasts.submitSettlementError,
          description: missingDataGateCopy.serverAckRequired,
          variant: "error",
        });
        return;
      }
      if (handleDeductionsExceedError(error)) return;
      toast({
        title: copy.toasts.submitSettlementError,
        description: getErrorMessage(error),
        variant: "destructive",
      });
    }
  };

  const handleSubmit = () => {
    if (submitAckBlocked) {
      if (variant === "dropdown") {
        setSubmitConfirmOpen(true);
        return;
      }
      if (reimbursementsAckBlocked) setReimbursementsAckError(true);
      if (missingDataAckBlocked) setMissingDataAckError(true);
      return;
    }
    void runSubmit();
  };

  const handleApprove = async () => {
    const closeAll = () => {
      setApproveDialogOpen(false);
      setStepConfirmOpen(false);
    };
    try {
      const { notice } = adjustmentApproval;
      const guards = notice
        ? { ...settlementGuards(settlement), deductionNoticeSeen: notice }
        : settlementGuards(settlement);
      const result = await approveMutation.mutateAsync(
        guards ? { id: settlement.id, guards } : settlement.id,
      );
      toast({
        title:
          result?.outcome === "step_signed" && step
            ? approvalsCopy.flow.stepSignedToast(step.current, step.total, step.nextRole)
            : copy.toasts.approveSettlementSuccess,
        variant: "success",
      });
      closeAll();
      onActionComplete?.();
    } catch (error) {
      if (handleGuardError(error, closeAll)) return;
      if (handleDeductionsExceedError(error, closeAll)) return;
      if (isDeductionNoticeError(error)) {
        // Cambió mientras estaba abierto: se vuelve a cargar y se lee otra vez.
        adjustmentApproval.refetch();
        toast({ title: adjustmentCopy.approve.noticeChanged, variant: "warning" });
        return;
      }
      toast({
        title: copy.toasts.approveSettlementError,
        description: describeActionError(error),
        variant: "destructive",
      });
    }
  };

  const requestApprove = () => {
    if (!isSelfApprove && step) {
      setStepConfirmOpen(true);
      return;
    }
    setApproveDialogOpen(true);
  };

  const closeReasonSheet = () => setReasonMode(null);

  const handleReasonSubmit = async (input: DecisionReasonInput) => {
    const mode = reasonMode;
    if (!mode) return;
    const guards = settlementGuards(settlement);
    try {
      if (mode === "return") {
        await returnMutation.mutateAsync({
          id: settlement.id,
          reason: input.reason,
          reasonCode: input.reasonCode ?? "other",
          guards,
        });
        toast({ title: flowCopy.toasts.returned, variant: "success" });
      } else {
        await rejectMutation.mutateAsync({ id: settlement.id, reason: input.reason, guards });
        toast({ title: copy.toasts.rejectSettlementSuccess, variant: "default" });
      }
      closeReasonSheet();
      onActionComplete?.();
    } catch (error) {
      if (handleGuardError(error, closeReasonSheet)) return;
      toast({
        title: mode === "return" ? flowCopy.toasts.returnError : copy.toasts.rejectSettlementError,
        description: describeActionError(error),
        variant: "destructive",
      });
    }
  };

  // La autoacción usa el diálogo propio para mostrar el aviso explícito.
  const usesOwnDisburseDialog = !onDisburse || isSelfDisburse;

  const openDisburse = () => {
    if (!usesOwnDisburseDialog && onDisburse) {
      onDisburse(settlement);
      return;
    }
    setDisburseDialogOpen(true);
  };

  const dialogs = (
    <>
      {isSelfApprove ? (
        <SelfApprovalConfirmDialog
          open={approveDialogOpen}
          onOpenChange={setApproveDialogOpen}
          subject="settlement"
          onConfirm={handleApprove}
          isPending={approveMutation.isPending}
          note={
            <ReapprovalConfirmNote
              approval={settlement.approval}
              type="internal_staff_compensation"
            />
          }
          details={adjustmentDetails}
          confirmDisabled={approveBlocked}
        />
      ) : (
        <AlertDialog open={approveDialogOpen} onOpenChange={setApproveDialogOpen}>
          <AlertDialogContent
            className="max-h-[92dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <AlertDialogHeader>
              <AlertDialogTitle>
                {isAdjustment
                  ? adjustmentCopy.approve.title
                  : copy.actionDialogs.approveSettlement.title}
              </AlertDialogTitle>
              <AlertDialogDescription>
                {copy.actionDialogs.approveSettlement.descriptionPart1}{" "}
                <span className="font-semibold text-foreground">
                  {settlement.settlementNumber}
                </span>{" "}
                {copy.actionDialogs.approveSettlement.descriptionPart2}{" "}
                <span className="font-semibold text-foreground">
                  {settlement.employeeFullName ?? "—"}
                </span>{" "}
                {isAdjustment ? (
                  adjustmentCopy.approve.after[
                    settlement.adjustment?.resolution ?? "separate_payment"
                  ]
                ) : (
                  <>
                    {copy.actionDialogs.approveSettlement.descriptionPart3}{" "}
                    <span className="font-bold text-foreground tabular-nums">
                      {formatMxCurrency(settlement.netAmount)}
                    </span>
                    {copy.actionDialogs.approveSettlement.descriptionPart4}
                  </>
                )}
                <ReapprovalConfirmNote
                  approval={settlement.approval}
                  type="internal_staff_compensation"
                />
              </AlertDialogDescription>
            </AlertDialogHeader>
            {adjustmentDetails}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={approveMutation.isPending}>
                {copy.actionDialogs.approveSettlement.cancel}
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleApprove}
                disabled={approveMutation.isPending || approveBlocked}
                className="bg-primary hover:bg-primary/90"
              >
                {approveMutation.isPending
                  ? copy.actionDialogs.approveSettlement.pending
                  : isAdjustment
                    ? adjustmentCopy.approve.confirm
                    : copy.actionDialogs.approveSettlement.confirm}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}

      <AlertDialog
        open={stepConfirmOpen}
        onOpenChange={(open) => {
          if (!open && !approveMutation.isPending) setStepConfirmOpen(false);
        }}
      >
        <AlertDialogContent
          className="max-h-[92dvh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              {approvalsCopy.flow.stepConfirmTitle(step?.current ?? 1, step?.total ?? 2)}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {approvalsCopy.flow.stepConfirmBody(step?.current ?? 1, step?.total ?? 2)}
              <ReapprovalConfirmNote
                approval={settlement.approval}
                type="internal_staff_compensation"
              />
            </AlertDialogDescription>
          </AlertDialogHeader>
          {adjustmentDetails}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={approveMutation.isPending}>
              {copy.actions.cancel}
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={approveMutation.isPending || approveBlocked}
              onClick={() => void handleApprove()}
            >
              {approvalsCopy.flow.stepConfirmAction}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {canCancel || canArchive ? (
        <SettlementCancelDialog
          open={cancelDialogOpen}
          onOpenChange={setCancelDialogOpen}
          settlement={settlement}
          onCancelled={() => onActionComplete?.()}
        />
      ) : null}

      <DecisionReasonSheet
        mode={reasonMode ?? "reject"}
        open={reasonMode != null}
        onOpenChange={(open) => {
          if (!open && isDeciding) return;
          if (!open) closeReasonSheet();
        }}
        item={reasonMode ? settlementToApprovableItem(settlement) : null}
        isSubmitting={isDeciding}
        type="internal_staff_compensation"
        onSubmit={(input) => {
          void handleReasonSubmit(input);
        }}
      />

      {usesOwnDisburseDialog && (
        <DisburseSettlementDialog
          open={disburseDialogOpen}
          onOpenChange={setDisburseDialogOpen}
          settlement={settlement}
          hasClabe={hasClabe}
          onSuccess={() => onActionComplete?.()}
          selfConfirm={isSelfDisburse}
        />
      )}

      {canOpenHistory && !onOpenHistory ? (
        <ApprovalHistorySheet
          open={historyOpen}
          onOpenChange={setHistoryOpen}
          type="internal_staff_compensation"
          id={settlement.id}
          subtitle={settlement.settlementNumber}
        />
      ) : null}

      <AlertDialog
        open={submitConfirmOpen}
        onOpenChange={(open) => {
          if (!open && !submitMutation.isPending) {
            setSubmitConfirmOpen(false);
            resetSubmitAcks();
          }
        }}
      >
        <AlertDialogContent onClick={(e) => e.stopPropagation()}>
          <AlertDialogHeader>
            <AlertDialogTitle>{submitLabel}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-3">
                <ReimbursementsAckGate
                  amount={totalReimbursements}
                  acknowledged={acknowledgeReimbursements}
                  onAcknowledgedChange={(value) => {
                    setAcknowledgeReimbursements(value);
                    if (value) setReimbursementsAckError(false);
                  }}
                  errorMessage={
                    reimbursementsAckError
                      ? copy.createPage.reimbursementsAckGate.submitBlockedHint
                      : null
                  }
                  checkboxId="acknowledge-reimbursements-actions-menu"
                />
                <MissingDataAckGate
                  gaps={missingDataGaps}
                  acknowledged={acknowledgeMissingData}
                  onAcknowledgedChange={(value) => {
                    setAcknowledgeMissingData(value);
                    if (value) setMissingDataAckError(false);
                  }}
                  errorMessage={
                    missingDataAckError ? missingDataGateCopy.submitBlockedHint : null
                  }
                  checkboxId="acknowledge-missing-data-actions-menu"
                />
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={submitMutation.isPending}>
              {copy.actions.cancel}
            </AlertDialogCancel>
            <Button
              type="button"
              disabled={submitMutation.isPending || submitAckBlocked}
              onClick={() => void runSubmit()}
            >
              <Send className="mr-2 h-4 w-4" />
              {submitLabel}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );

  if (variant === "buttons") {
    const document = settlementDocument(settlement);
    const showReceipt = Boolean(onReceiptClick) && document !== null;
    const receiptIsPrimary = settlement.status === "disbursed";
    const receiptOverflow = showReceipt && !receiptIsPrimary;
    const receiptIdleLabel =
      document === "agreement"
        ? adjustmentCopy.agreementDocument
        : document === "notice"
          ? adjustmentCopy.noticeDocument
          : receiptIsPrimary
            ? flowCopy.header.receipt
            : flowCopy.header.receiptPendingPayment;
    const receiptLabel = isReceiptDownloading
      ? flowCopy.header.receiptWorking
      : receiptIdleLabel;
    /**
     * D3/D5 (PRD CTAs detalle): en En autorización + puede decidir,
     * Corregir vive solo en Más (tope ≤1 outline + primaria).
     */
    const correctAlwaysInMore = canApprove && canCorrect;
    const showCorrectOutline = canCorrect && !canApprove;
    const correctInMore = canCorrect;

    /** Secundarias que en &lt;2xl viven en «Más» (paridad InvoiceActions / H2). */
    const hasResponsiveOverflow =
      receiptOverflow || showCorrectOutline || canReject;
    const hasAlwaysInMore =
      correctAlwaysInMore ||
      canReject ||
      canCancel ||
      canOpenHistory;
    const showMoreMenu = hasAlwaysInMore || hasResponsiveOverflow || Boolean(onAdjust);
    // «Ajustar este pago» solo se guarda en «Más» en el teléfono.
    const moreTriggerClassName = hasAlwaysInMore
      ? undefined
      : hasResponsiveOverflow
        ? "2xl:hidden"
        : "sm:hidden";
    const showMoreSeparatorBeforeDestructive =
      (receiptOverflow || correctInMore || canReject) && (canReject || canCancel);

    return (
      <>
        <div className="flex max-w-full flex-col items-end gap-2">
          {canSubmit && !isReturned && (hasReimbursementsSubtotal || hasMissingDataGaps) ? (
            <div className="w-full max-w-md space-y-2">
              <ReimbursementsAckGate
                amount={totalReimbursements}
                acknowledged={acknowledgeReimbursements}
                onAcknowledgedChange={(value) => {
                  setAcknowledgeReimbursements(value);
                  if (value) setReimbursementsAckError(false);
                }}
                errorMessage={
                  reimbursementsAckError
                    ? copy.createPage.reimbursementsAckGate.submitBlockedHint
                    : null
                }
                checkboxId="acknowledge-reimbursements-actions"
              />
              <MissingDataAckGate
                gaps={missingDataGaps}
                acknowledged={acknowledgeMissingData}
                onAcknowledgedChange={(value) => {
                  setAcknowledgeMissingData(value);
                  if (value) setMissingDataAckError(false);
                }}
                errorMessage={
                  missingDataAckError ? missingDataGateCopy.submitBlockedHint : null
                }
                checkboxId="acknowledge-missing-data-actions"
              />
            </div>
          ) : null}
          <div className="flex max-w-full flex-nowrap items-center justify-end gap-2">
            {onAdjust ? (
              <Button variant="outline" className="hidden sm:inline-flex" onClick={onAdjust}>
                <Scale className="mr-2 h-4 w-4" aria-hidden />
                {adjustmentCopy.action}
              </Button>
            ) : null}
            {showReceipt && receiptIsPrimary ? (
              <Button
                onClick={onReceiptClick}
                isLoading={isReceiptDownloading}
                leftIcon={<Download className="h-4 w-4" aria-hidden />}
              >
                {receiptLabel}
              </Button>
            ) : null}
            {/* D15: devuelta → reenviar desde la alerta del detalle. */}
            {canSubmit && !isReturned ? (
              <div className="flex flex-col items-end gap-1">
                <Button
                  onClick={handleSubmit}
                  disabled={submitMutation.isPending || submitAckBlocked}
                >
                  <Send className="mr-2 h-4 w-4" />
                  {submitLabel}
                </Button>
                {reimbursementsAckBlocked ? (
                  <p className="max-w-[14rem] text-xs leading-snug text-warning">
                    {copy.createPage.reimbursementsAckGate.submitBlockedHint}
                  </p>
                ) : missingDataAckBlocked ? (
                  <p className="max-w-[14rem] text-xs leading-snug text-warning">
                    {missingDataGateCopy.submitBlockedHint}
                  </p>
                ) : null}
              </div>
            ) : null}
            {canApprove ? (
              <Button onClick={requestApprove} disabled={approveMutation.isPending}>
                <Check className="mr-2 h-4 w-4" aria-hidden />
                {copy.actions.approve}
              </Button>
            ) : null}
            {showApprovalStateChip ? <ApprovalActionStateChip actionUi={approvalUi} /> : null}
            {showOwnApproveBlocked ? <OwnRequestChip /> : null}
            {disburseUi.kind === "participated" ? (
              <OwnRequestChip
                label={disbursementCopy.participatedChip}
                reason={disburseUi.reason}
              />
            ) : null}
            {disburseUi.kind === "blocked" ? (
              <div className="flex flex-col items-end gap-1">
                <Button disabled aria-describedby="settlement-disburse-blocked">
                  <Banknote className="mr-2 h-4 w-4" />
                  {copy.actions.disburse}
                </Button>
                <p
                  id="settlement-disburse-blocked"
                  className="max-w-[16rem] text-right text-xs leading-snug text-muted-foreground"
                >
                  {disburseUi.reason}
                </p>
              </div>
            ) : null}
            {showAwaitingTreasuryHint ? (
              <p className="max-w-[14rem] text-xs leading-snug text-muted-foreground sm:max-w-[16rem]">
                {copy.actions.awaitingTreasuryDisburse}
              </p>
            ) : null}
            {canDisburseAction ? (
              <Button onClick={openDisburse}>
                <Banknote className="mr-2 h-4 w-4" />
                {copy.actions.disburse}
              </Button>
            ) : null}
            {canReject ? (
              <Button
                variant="outline"
                className="hidden 2xl:inline-flex"
                onClick={() => setReasonMode("return")}
                disabled={isDeciding}
              >
                <Undo2 className="mr-2 h-4 w-4" />
                {flowCopy.header.returnForCorrection}
              </Button>
            ) : null}
            {receiptOverflow ? (
              <Button
                variant="outline"
                className="hidden 2xl:inline-flex"
                onClick={onReceiptClick}
                isLoading={isReceiptDownloading}
                leftIcon={<Download className="h-4 w-4" aria-hidden />}
              >
                {receiptLabel}
              </Button>
            ) : null}
            {showCorrectOutline ? (
              <Button
                variant="outline"
                className="hidden 2xl:inline-flex"
                onClick={onCorrect}
              >
                <Pencil className="mr-2 h-4 w-4" />
                {flowCopy.header.correct}
              </Button>
            ) : null}
            {showMoreMenu ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="outline"
                    className={
                      moreTriggerClassName
                        ? `shrink-0 gap-1 ${moreTriggerClassName}`
                        : "shrink-0 gap-1"
                    }
                    aria-label={flowCopy.header.moreActionsSr}
                  >
                    <MoreHorizontal className="h-4 w-4 shrink-0" />
                    <span>{flowCopy.header.moreActions}</span>
                    <ChevronDown className="h-4 w-4 shrink-0 opacity-70" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  {onAdjust ? (
                    <DropdownMenuItem
                      className="sm:hidden"
                      // La hoja se abre cuando el menú ya soltó el foco.
                      onSelect={() => setTimeout(onAdjust, 0)}
                    >
                      <Scale className="mr-2 h-4 w-4" />
                      {adjustmentCopy.action}
                    </DropdownMenuItem>
                  ) : null}
                  {receiptOverflow ? (
                    <DropdownMenuItem
                      className="2xl:hidden"
                      onClick={onReceiptClick}
                      disabled={isReceiptDownloading}
                    >
                      <Download className="mr-2 h-4 w-4" />
                      {receiptLabel}
                    </DropdownMenuItem>
                  ) : null}
                  {correctInMore ? (
                    <DropdownMenuItem
                      className={correctAlwaysInMore ? undefined : "2xl:hidden"}
                      onClick={onCorrect}
                    >
                      <Pencil className="mr-2 h-4 w-4" />
                      {flowCopy.header.correct}
                    </DropdownMenuItem>
                  ) : null}
                  {canReject ? (
                    <DropdownMenuItem
                      className="2xl:hidden"
                      onClick={() => setReasonMode("return")}
                      disabled={isDeciding}
                    >
                      <Undo2 className="mr-2 h-4 w-4" />
                      {flowCopy.header.returnForCorrection}
                    </DropdownMenuItem>
                  ) : null}
                  {showMoreSeparatorBeforeDestructive ? (
                    <DropdownMenuSeparator
                      className={
                        correctAlwaysInMore ? undefined : "2xl:hidden"
                      }
                    />
                  ) : null}
                  {canReject ? (
                    <DropdownMenuItem
                      onClick={() => setReasonMode("reject")}
                      disabled={isDeciding}
                      className="text-destructive focus:text-destructive"
                    >
                      <XCircle className="mr-2 h-4 w-4" />
                      {copy.actions.reject}
                    </DropdownMenuItem>
                  ) : null}
                  {canCancel ? (
                    <DropdownMenuItem
                      onClick={() => setCancelDialogOpen(true)}
                      className="text-destructive focus:text-destructive"
                    >
                      <XCircle className="mr-2 h-4 w-4" />
                      {copy.actions.cancelSettlement}
                    </DropdownMenuItem>
                  ) : null}
                  {canOpenHistory ? (
                    <>
                      {canReject || canCancel ? <DropdownMenuSeparator /> : null}
                      <DropdownMenuItem
                        onClick={() =>
                          onOpenHistory ? onOpenHistory() : setHistoryOpen(true)
                        }
                      >
                        <History className="mr-2 h-4 w-4" />
                        {flowCopy.header.menuHistory}
                      </DropdownMenuItem>
                    </>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
            {showSettingsUnavailable ? (
              <span className="px-1 text-xs text-destructive">
                {copy.toasts.settingsUnavailable}
              </span>
            ) : null}
          </div>
          {/* Bajo 2xl el recibo se pide desde «Más», que ya se cerró: el avance se dice aquí. */}
          {receiptOverflow && isReceiptDownloading ? (
            <p
              role="status"
              className="flex items-center gap-1.5 text-xs text-muted-foreground 2xl:hidden"
            >
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
              {flowCopy.header.receiptWorking}
            </p>
          ) : null}
        </div>
        {dialogs}
      </>
    );
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
          <Button variant="ghost" size="icon" className="h-8 w-8">
            <MoreHorizontal className="h-4 w-4" />
            <span className="sr-only">{copy.actions.openActionsMenuSr}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {onView && (
            <DropdownMenuItem onClick={() => onView(settlement.id)}>
              <Eye className="mr-2 h-4 w-4" />
              {copy.actions.viewDetails}
            </DropdownMenuItem>
          )}

          {approvalLinkOnly && isPendingApproval && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link to={settlementsApprovalsInboxPath()}>
                  <ExternalLink className="mr-2 h-4 w-4" />
                  {settlementsCopy.workbench.actions.reviewInApprovals}
                </Link>
              </DropdownMenuItem>
            </>
          )}

          {!approvalLinkOnly && canSubmit && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleSubmit}
                disabled={submitMutation.isPending}
              >
                <Send className="mr-2 h-4 w-4" />
                {submitLabel}
              </DropdownMenuItem>
            </>
          )}

          {!approvalLinkOnly && canDecideNow && (
            <>
              <DropdownMenuSeparator />
              {showOwnApproveBlocked ? (
                <OwnRequestMenuItem />
              ) : canApprove ? (
                <>
                  <DropdownMenuItem
                    onClick={requestApprove}
                    disabled={approveMutation.isPending}
                    className="text-success focus:text-success"
                  >
                    <CheckCircle className="mr-2 h-4 w-4" />
                    {copy.actions.approve}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setReasonMode("return")}
                    disabled={isDeciding}
                  >
                    <Undo2 className="mr-2 h-4 w-4" />
                    {flowCopy.header.returnForCorrection}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => setReasonMode("reject")}
                    disabled={isDeciding}
                    className="text-destructive focus:text-destructive"
                  >
                    <XCircle className="mr-2 h-4 w-4" />
                    {copy.actions.reject}
                  </DropdownMenuItem>
                </>
              ) : approvalStateLabel ? (
                approvalWaiting ? (
                  <OwnRequestMenuItem label={approvalStateLabel} reason={approvalWaiting} />
                ) : (
                  <DropdownMenuItem disabled>{approvalStateLabel}</DropdownMenuItem>
                )
              ) : null}
            </>
          )}

          {canDisburseAction && (onDisburse || variant === "dropdown") && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={openDisburse}
                className="text-primary font-medium focus:text-primary"
              >
                <Banknote className="mr-2 h-4 w-4" />
                {copy.actions.disburse}
              </DropdownMenuItem>
            </>
          )}
          {(disburseUi.kind === "participated" || disburseUi.kind === "blocked") && (
            <>
              <DropdownMenuSeparator />
              <OwnRequestMenuItem
                label={
                  disburseUi.kind === "participated"
                    ? disbursementCopy.participatedChip
                    : copy.actions.disburse
                }
                reason={disburseUi.reason}
              />
            </>
          )}
          {canOpenHistory && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() =>
                  onOpenHistory ? onOpenHistory() : setHistoryOpen(true)
                }
              >
                <History className="mr-2 h-4 w-4" />
                {flowCopy.header.menuHistory}
              </DropdownMenuItem>
            </>
          )}
          {canCancel && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => setCancelDialogOpen(true)}
                className="text-destructive focus:text-destructive"
              >
                <XCircle className="mr-2 h-4 w-4" />
                {copy.actions.cancelSettlement}
              </DropdownMenuItem>
            </>
          )}
          {canArchive && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setCancelDialogOpen(true)}>
                <Archive className="mr-2 h-4 w-4" />
                {copy.detailPage.rejection.archive}
              </DropdownMenuItem>
            </>
          )}
          {showSettingsUnavailable && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                disabled
                className="text-xs text-destructive italic cursor-not-allowed"
              >
                {copy.toasts.settingsUnavailable}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      {dialogs}
    </>
  );
}
