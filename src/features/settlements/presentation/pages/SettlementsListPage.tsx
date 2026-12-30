import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  MoreHorizontal,
  Plus,
  Wallet,
} from "lucide-react";
import { WorkbenchPageShell } from "@shared/ui/page-shells";
import { Button } from "@shared/ui/button";
import { Checkbox } from "@shared/ui/checkbox";
import { Label } from "@shared/ui/label";
import { DetailAlertCard } from "@shared/ui/data-display";
import { EmptyState } from "@shared/ui/feedback-states";
import { TooltipProvider } from "@shared/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@shared/ui/dropdown-menu";
import {
  ListingResultsFrame,
  type ActiveFilterChip,
} from "@shared/ui/listing";
import { useListingFilters, useToast } from "@shared/hooks";
import { usePermissions } from "@shared/permissions";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { useBranches } from "@features/branches";
import { useAuth } from "@features/auth";
import { useSelfApprovalPolicy } from "@features/approvals/application";
import {
  DecisionReasonSheet,
  type DecisionReasonInput,
} from "@features/approvals/presentation/components";
import { useHelpEmptySupport } from "@features/help-center/presentation";
import { approvalPoliciesPath } from "@features/approval-policies/application";
import { COMPENSATION_TEMPLATES_PATH } from "@features/compensation/application";
import { settlementsCopy } from "../copy/settlementsCopy";
import {
  useBatchApproveSettlements,
  useBatchRejectSettlements,
  useExternalPaymentAccess,
  useExternalTripPayments,
  useOperatorPaymentReadiness,
  usePayRun,
  usePayRunHistory,
  usePayRuns,
  useSettlements,
  useSettlementWorkbench,
  useSettlementWorkbenchCounts,
  useSettlementsReadiness,
} from "../../application/hooks";
import {
  resolveSettlementsListRedirect,
  payRunPath,
  settlementCreatePath,
  settlementDetailPath,
  SETTLEMENTS_LIST_PATH,
} from "../../application/settlementsRoutes";
import { useSettlementQueueFromState } from "../utils/settlementWayfinding";
import {
  BUCKET_PIPELINE_STATUSES,
  isWorkbenchBucketParam,
  normalizeWorkbenchBucketParam,
  resolveDefaultWorkbenchBucket,
  SETTLEMENT_WORKBENCH_BUCKETS,
  type SettlementWorkbenchNavBucket,
} from "../config/settlementWorkbenchConfig";
import {
  DisburseSettlementDialog,
  PaidViewToggle,
  type PaidViewMode,
  PayRunHistoryTable,
  SettlementBacklogTable,
  SettlementBatchRegisterSheet,
  SettlementBulkBar,
  SettlementClosedPeriodBanner,
  SettlementOpenAdvancesBridge,
  SettlementPipelineChevrons,
  SettlementPipelineQueue,
  SettlementListFilters,
  SettlementsSetupChecklist,
} from "../components";
import { ExternalTripsBridge } from "../components/external-payments/ExternalTripsBridge";
import { MarkTripsPaidOutsideDialog } from "../components/external-payments/MarkTripsPaidOutsideDialog";
import { filterSettlementBacklog } from "../utils/filterSettlementBacklog";
import {
  pickArmCutPayRun,
  pickRegisterPayRun,
  resolveClosedPeriodBanner,
} from "../utils/closedPeriodBanner";
import {
  countBacklogRhythms,
  groupSettlementBacklog,
  resolveBacklogRhythm,
  type BacklogRhythm,
} from "../utils/groupSettlementBacklog";
import { useEmployeeFilterChipLabel } from "../hooks/useEmployeeFilterChipLabel";
import { settlementToApprovableItem } from "../utils/settlementApprovableItem";
import {
  partitionSettlementsForBatch,
  summarizeBatchOmits,
} from "../utils/settlementBatchOmit";
import type { DriverSettlement } from "../../domain/entities";
import { roundCents } from "../../domain/settlementTotals";
import { getTodayString } from "@shared/utils/dateUtils";
import { payRunCopy } from "../copy/payRunCopy";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@shared/ui/select";

const copy = settlementsCopy;
const workbenchCopy = settlementsCopy.workbench;
const hubCopy = settlementsCopy.hub;

/**
 * Workbench de pagos a operadores — WorkbenchPageShell (ADR-0090 / F2 sin hub tabs).
 * Historial → ?bucket=closed · Anticipos → /finance/operator-payments/advances
 */
export function SettlementsListPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const fromState = useSettlementQueueFromState();
  const { toast } = useToast();
  const { user } = useAuth();
  const { hasPermission } = usePermissions();
  const canCreate = hasPermission("settlements", "create");
  const canUpdate = hasPermission("settlements", "update");
  const canExecute = hasPermission("settlements", "execute");
  const canReadSettlements = hasPermission("settlements", "read");
  const canReadApprovalPolicies = hasPermission("approval_policies", "read");
  const { data: selfApprovalPolicy } = useSelfApprovalPolicy();
  const batchApproveMutation = useBatchApproveSettlements();
  const batchRejectMutation = useBatchRejectSettlements();
  const defaultsAppliedRef = useRef(false);
  const [backlogRhythm, setBacklogRhythm] =
    useState<BacklogRhythm>("weekly");
  /** Operate-Pag-Pagados: default Por corte. */
  const [paidView, setPaidView] = useState<PaidViewMode>("by_cut");
  /** TB4-P3-4: filtro cliente sobre history (API solo `limit` ≤100). */
  const [paidHistoryWindow, setPaidHistoryWindow] = useState<
    "last_3_months" | "all"
  >("last_3_months");

  const { data: branchesData } = useBranches({
    limit: 100,
    filters: { isActive: true },
  });
  const branches = useMemo(
    () => branchesData?.data ?? [],
    [branchesData?.data],
  );

  const branchLabelById = useMemo(() => {
    const map = new Map<string, string>();
    for (const branch of branches) {
      map.set(branch.id, branch.name);
    }
    return map;
  }, [branches]);

  const filters = useListingFilters<
    | "bucket"
    | "branchId"
    | "includeContractors"
    | "employeeId"
    | "showCovered"
  >({
    filters: {
      bucket: {},
      branchId: {},
      includeContractors: {},
      employeeId: {},
      showCovered: {},
    },
    preserveParamsOnClear: ["bucket"],
  });

  const activeBucket: SettlementWorkbenchNavBucket = isWorkbenchBucketParam(
    filters.filters.bucket,
  )
    ? normalizeWorkbenchBucketParam(filters.filters.bucket)
    : "pending";
  const branchIdFilter = filters.filters.branchId || "";
  const includeContractors = filters.filters.includeContractors === "true";
  const employeeIdFilter = filters.filters.employeeId || "";
  /** Los rechazados que otro folio ya pagó salen de «En revisión»; se ven a petición. */
  const showCovered =
    activeBucket === "draft" && filters.filters.showCovered === "true";

  const workbenchParams = useMemo(
    () => ({
      branchId: branchIdFilter || undefined,
      includeContractors,
    }),
    [branchIdFilter, includeContractors],
  );

  const {
    summary: workbenchSummary,
    isLoading: workbenchCountsLoading,
    isFetching: workbenchCountsFetching,
    isWorkbenchAvailable,
    refetch: refetchWorkbenchCounts,
  } = useSettlementWorkbenchCounts(workbenchParams);

  const {
    data: workbenchData,
    isLoading: workbenchLoading,
    isFetching: workbenchFetching,
    isError: isWorkbenchError,
    refetch: refetchWorkbench,
  } = useSettlementWorkbench(workbenchParams);

  const externalAccess = useExternalPaymentAccess();
  const { data: externalTripsCount } = useExternalTripPayments({
    pageSize: 1,
    enabled: externalAccess.isSupported,
  });
  const [markTripsEmployee, setMarkTripsEmployee] = useState<{
    id: string;
    name: string;
  } | null>(null);

  /** TEC-B F2: días tarde del aviso de periodo cerrado (PayRunSummary). */
  const payRunsQuery = usePayRuns();
  const { refetch: refetchPayRuns } = payRunsQuery;

  const listRedirect = resolveSettlementsListRedirect(location.search);

  useEffect(() => {
    if (activeBucket !== "pending" && includeContractors) {
      filters.setFilter("includeContractors", "");
    }
  }, [activeBucket, filters, includeContractors]);

  useEffect(() => {
    if (activeBucket !== "approval" && employeeIdFilter) {
      filters.setFilter("employeeId", "");
    }
  }, [activeBucket, employeeIdFilter, filters]);

  useEffect(() => {
    // Evitar flicker de bucket default cuando hay redirect legacy (?tab= / ?view=).
    if (listRedirect) return;
    if (defaultsAppliedRef.current) return;
    if (filters.filters.bucket) {
      defaultsAppliedRef.current = true;
      return;
    }
    if (workbenchCountsLoading) return;

    defaultsAppliedRef.current = true;
    filters.setFilter("bucket", resolveDefaultWorkbenchBucket());
  }, [filters, workbenchCountsLoading, listRedirect]);

  const [disburseSettlement, setDisburseSettlement] =
    useState<DriverSettlement | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [registerSheetOpen, setRegisterSheetOpen] = useState(false);
  const [registerEligible, setRegisterEligible] = useState<DriverSettlement[]>(
    [],
  );
  const [rejectSheetOpen, setRejectSheetOpen] = useState(false);
  const [rejectEligible, setRejectEligible] = useState<DriverSettlement[]>([]);

  const isPaidBucket = activeBucket === "closed";
  const showPaidByCut = isPaidBucket && paidView === "by_cut";

  const {
    data: payRunHistoryRows = [],
    isLoading: isPayRunHistoryLoading,
    isFetching: isPayRunHistoryFetching,
    isError: isPayRunHistoryError,
    refetch: refetchPayRunHistory,
  } = usePayRunHistory(100);

  const visiblePayRunHistoryRows = useMemo(() => {
    if (paidHistoryWindow === "all") return payRunHistoryRows;
    const today = getTodayString();
    const [y, m] = today.split("-").map(Number);
    const cutoffMonth = (m ?? 1) - 3;
    const cutoffYear = (y ?? 2026) + Math.floor((cutoffMonth - 1) / 12);
    const normalizedMonth = ((cutoffMonth - 1 + 12 * 4) % 12) + 1;
    const cutoff = `${cutoffYear}-${String(normalizedMonth).padStart(2, "0")}-01`;
    return payRunHistoryRows.filter((row) => row.payDate >= cutoff);
  }, [paidHistoryWindow, payRunHistoryRows]);

  const pipelineStatus =
    activeBucket !== "pending"
      ? BUCKET_PIPELINE_STATUSES[activeBucket][0]
      : undefined;

  const {
    data: pipelineData,
    isLoading: isPipelineLoading,
    isFetching: isPipelineFetching,
    isError: isPipelineError,
    refetch: refetchPipelinePrimary,
  } = useSettlements({
    status: pipelineStatus,
    employeeId:
      activeBucket === "approval" && employeeIdFilter
        ? employeeIdFilter
        : undefined,
    branchId: branchIdFilter || undefined,
    search: filters.search.trim() || undefined,
    page: filters.page,
    pageSize: 25,
    enabled: activeBucket !== "pending" && !showPaidByCut,
  });

  const {
    data: rejectedPipelineData,
    isLoading: isRejectedPipelineLoading,
    isFetching: isRejectedPipelineFetching,
    isError: isRejectedPipelineError,
    refetch: refetchRejectedPipeline,
  } = useSettlements({
    status: "rejected",
    excludeCovered: !showCovered,
    branchId: branchIdFilter || undefined,
    search: filters.search.trim() || undefined,
    page: filters.page,
    pageSize: 25,
    enabled: activeBucket === "draft",
  });

  const pipelineSettlements = useMemo(() => {
    if (activeBucket === "pending") return [];

    if (activeBucket === "draft") {
      const merged = [
        ...(pipelineData?.data ?? []),
        ...(rejectedPipelineData?.data ?? []),
      ];
      const unique = new Map(merged.map((item) => [item.id, item]));
      return Array.from(unique.values()).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      );
    }

    return pipelineData?.data ?? [];
  }, [activeBucket, pipelineData?.data, rejectedPipelineData?.data]);

  const employeeFilterChipLabel = useEmployeeFilterChipLabel(
    employeeIdFilter,
    pipelineSettlements,
  );

  const handleRefresh = useCallback(async () => {
    await Promise.all([
      refetchWorkbenchCounts(),
      refetchWorkbench(),
      refetchPayRuns(),
    ]);
    if (showPaidByCut) {
      await refetchPayRunHistory();
    } else if (activeBucket !== "pending") {
      await refetchPipelinePrimary();
      if (activeBucket === "draft") await refetchRejectedPipeline();
    }
    toast({ title: copy.toasts.dataRefreshed, variant: "success" });
  }, [
    activeBucket,
    refetchPayRunHistory,
    refetchPayRuns,
    refetchPipelinePrimary,
    refetchRejectedPipeline,
    refetchWorkbench,
    refetchWorkbenchCounts,
    showPaidByCut,
    toast,
  ]);

  const handleRetryLoad = useCallback(() => {
    if (activeBucket === "pending") {
      void refetchWorkbench();
      void refetchWorkbenchCounts();
      void refetchPayRuns();
      return;
    }
    if (showPaidByCut) {
      void refetchPayRunHistory();
      return;
    }
    void refetchPipelinePrimary();
    if (activeBucket === "draft") void refetchRejectedPipeline();
  }, [
    activeBucket,
    refetchPayRunHistory,
    refetchPayRuns,
    refetchPipelinePrimary,
    refetchRejectedPipeline,
    showPaidByCut,
    refetchWorkbench,
    refetchWorkbenchCounts,
  ]);

  const handleBucketChange = useCallback(
    (bucket: SettlementWorkbenchNavBucket) => {
      // Una sola llamada a setSearchParams: setFilters ya resetea page=1.
      // Un setPage() seguido sobrescribe la URL (RR no encadena updaters).
      // Contratistas / employeeId no aplican fuera de su bucket: limpiar.
      setSelectedIds(new Set());
      filters.setFilters({
        bucket,
        includeContractors: "",
        employeeId: "",
        showCovered: "",
      });
    },
    [filters],
  );

  /** ST-12: solo «Por armar» sigue el filtro de sucursal; los demás conteos lo aclaran. */
  const hasBranchFilter = Boolean(branchIdFilter);
  const allBranchesNote = hasBranchFilter ? workbenchCopy.filter.branchAll : undefined;
  const cutBranchNote = hasBranchFilter
    ? workbenchCopy.filter.cutIncludesAllBranches(branchLabelById.get(branchIdFilter) ?? null)
    : undefined;

  const pipelineChevrons = useMemo(
    () =>
      SETTLEMENT_WORKBENCH_BUCKETS.map((bucket) => {
        const count =
          bucket === "pending"
            ? workbenchSummary.pending
            : bucket === "draft"
              ? workbenchSummary.draft
              : bucket === "approval"
                ? workbenchSummary.approval
                : bucket === "payable"
                  ? workbenchSummary.payable
                  : workbenchSummary.closed;
        // TB2-P3-1: in_review/paid del API; si faltan → null («Ver tabla» si count>0).
        const amount =
          bucket === "pending"
            ? workbenchSummary.kpis?.toArm.amount
            : bucket === "draft"
              ? workbenchSummary.kpis?.inReview?.amount
              : bucket === "approval"
                ? workbenchSummary.kpis?.inApproval.amount
                : bucket === "payable"
                  ? workbenchSummary.kpis?.authorizedUnpaid.amount
                  : bucket === "closed"
                    ? workbenchSummary.kpis?.paid?.amount
                    : null;
        return {
          id: bucket,
          label: workbenchCopy.buckets[bucket],
          count,
          amount,
          scopeNote: bucket === "pending" ? undefined : allBranchesNote,
          isActive: activeBucket === bucket,
          onClick: () => handleBucketChange(bucket),
        };
      }),
    [activeBucket, allBranchesNote, handleBucketChange, workbenchSummary],
  );

  const closedPeriod = useMemo(
    () => resolveClosedPeriodBanner(payRunsQuery.data ?? []),
    [payRunsQuery.data],
  );

  const selectionEnabled =
    activeBucket === "payable" || activeBucket === "approval";

  const { data: operatorsData } = useOperatorPaymentReadiness({
    attention: "all",
    page: 1,
    pageSize: 100,
    enabled: selectionEnabled,
  });

  const hasClabeByEmployeeId = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const row of operatorsData?.data ?? []) {
      map.set(row.employeeId, row.hasClabe);
    }
    return map;
  }, [operatorsData?.data]);

  /** Corte de los pagos que se registran; sin uno solo, no hay día de pago que citar. */
  const registerPayRun = useMemo(
    () => pickRegisterPayRun(payRunsQuery.data ?? [], registerEligible),
    [payRunsQuery.data, registerEligible],
  );

  /** Ese corte (o el que falta por armar) para `clabe_last4` en Registrar. */
  const registerPayRunSummary = useMemo(() => {
    const payRuns = payRunsQuery.data ?? [];
    return registerPayRun ?? pickArmCutPayRun(payRuns) ?? payRuns[0] ?? null;
  }, [payRunsQuery.data, registerPayRun]);

  const registerPayRunDetailQuery = usePayRun(
    selectionEnabled || registerSheetOpen
      ? (registerPayRunSummary?.salaryPeriod ?? null)
      : null,
    registerPayRunSummary?.payDate,
  );

  /** TB5-P3-4 · SPEI · últimos 4 desde PayRunOperator.clabe_last4. */
  const clabeLastFourByEmployeeId = useMemo(() => {
    const map = new Map<string, string>();
    const groups = registerPayRunDetailQuery.data?.groups;
    if (!groups) return map;
    for (const operators of Object.values(groups)) {
      for (const operator of operators ?? []) {
        const last4 = operator.clabeLast4?.trim();
        if (last4) map.set(operator.employeeId, last4.slice(-4));
      }
    }
    return map;
  }, [registerPayRunDetailQuery.data?.groups]);

  const selectedSettlements = useMemo(
    () => pipelineSettlements.filter((s) => selectedIds.has(s.id)),
    [pipelineSettlements, selectedIds],
  );
  const hasSelection = selectedIds.size > 0 && selectionEnabled;
  const selectedTotal = useMemo(
    () =>
      roundCents(
        selectedSettlements.reduce((sum, s) => sum + s.netAmount, 0),
      ),
    [selectedSettlements],
  );
  const withoutClabeCount = useMemo(
    () =>
      selectedSettlements.filter(
        (s) => hasClabeByEmployeeId.get(s.employeeId) === false,
      ).length,
    [hasClabeByEmployeeId, selectedSettlements],
  );

  const notifyLocalOmits = useCallback(
    (omitted: ReturnType<typeof partitionSettlementsForBatch>["omitted"]) => {
      if (omitted.length === 0) return;
      toast({
        title: workbenchCopy.bulkBar.omittedLeaveBatch(
          omitted.length,
          summarizeBatchOmits(omitted),
        ),
        variant: "warning",
      });
    },
    [toast],
  );

  const handleOpenRegisterBatch = useCallback(() => {
    const { eligible, omitted } = partitionSettlementsForBatch({
      settlements: selectedSettlements,
      kind: "disburse",
      userId: user?.id,
      selfApprovalPolicy,
      canUpdate,
      canExecute,
    });
    notifyLocalOmits(omitted);
    if (eligible.length === 0) {
      toast({
        title: workbenchCopy.batchRegister.emptyEligible,
        variant: "warning",
      });
      return;
    }
    setRegisterEligible([...eligible]);
    setRegisterSheetOpen(true);
  }, [
    canExecute,
    canUpdate,
    notifyLocalOmits,
    selectedSettlements,
    selfApprovalPolicy,
    toast,
    user?.id,
  ]);

  const handleApproveBatch = useCallback(async () => {
    const { eligible, omitted } = partitionSettlementsForBatch({
      settlements: selectedSettlements,
      kind: "approve",
      userId: user?.id,
      selfApprovalPolicy,
      canUpdate,
      canExecute,
    });
    notifyLocalOmits(omitted);
    if (eligible.length === 0) {
      toast({
        title: workbenchCopy.batchApprove.emptyEligible,
        variant: "warning",
      });
      return;
    }
    try {
      const result = await batchApproveMutation.mutateAsync({
        settlementIds: eligible.map((s) => s.id),
      });
      const processed = result.processed.length;
      const apiOmitted = result.omitted.length;
      toast({
        title:
          apiOmitted > 0
            ? workbenchCopy.batchApprove.successPartial(processed, apiOmitted)
            : workbenchCopy.batchApprove.successTitle(processed),
        description:
          apiOmitted > 0
            ? result.omitted.map((o) => o.reason).slice(0, 3).join("; ")
            : undefined,
        variant: "success",
      });
      setSelectedIds(new Set());
      void refetchPipelinePrimary();
      void refetchWorkbenchCounts();
    } catch (error) {
      toast({
        title: workbenchCopy.batchApprove.errorTitle,
        description: getErrorMessage(error),
        variant: "destructive",
      });
    }
  }, [
    batchApproveMutation,
    canExecute,
    canUpdate,
    notifyLocalOmits,
    refetchPipelinePrimary,
    refetchWorkbenchCounts,
    selectedSettlements,
    selfApprovalPolicy,
    toast,
    user?.id,
  ]);

  const handleOpenRejectBatch = useCallback(() => {
    const { eligible, omitted } = partitionSettlementsForBatch({
      settlements: selectedSettlements,
      kind: "reject",
      userId: user?.id,
      selfApprovalPolicy,
      canUpdate,
      canExecute,
    });
    notifyLocalOmits(omitted);
    if (eligible.length === 0) {
      toast({
        title: workbenchCopy.batchReject.emptyEligible,
        variant: "warning",
      });
      return;
    }
    setRejectEligible([...eligible]);
    setRejectSheetOpen(true);
  }, [
    canExecute,
    canUpdate,
    notifyLocalOmits,
    selectedSettlements,
    selfApprovalPolicy,
    toast,
    user?.id,
  ]);

  const handleRejectBatchSubmit = useCallback(
    async (input: DecisionReasonInput) => {
      try {
        const result = await batchRejectMutation.mutateAsync({
          settlementIds: rejectEligible.map((s) => s.id),
          reason: input.reason,
        });
        const processed = result.processed.length;
        const apiOmitted = result.omitted.length;
        toast({
          title:
            apiOmitted > 0
              ? workbenchCopy.batchReject.successPartial(processed, apiOmitted)
              : workbenchCopy.batchReject.successTitle(processed),
          description:
            apiOmitted > 0
              ? result.omitted.map((o) => o.reason).slice(0, 3).join("; ")
              : undefined,
          variant: "success",
        });
        setRejectSheetOpen(false);
        setRejectEligible([]);
        setSelectedIds(new Set());
        void refetchPipelinePrimary();
        void refetchWorkbenchCounts();
      } catch (error) {
        toast({
          title: workbenchCopy.batchReject.errorTitle,
          description: getErrorMessage(error),
          variant: "destructive",
        });
      }
    },
    [
      batchRejectMutation,
      refetchPipelinePrimary,
      refetchWorkbenchCounts,
      rejectEligible,
      toast,
    ],
  );

  const rejectApprovableItems = useMemo(
    () => rejectEligible.map(settlementToApprovableItem),
    [rejectEligible],
  );

  const handleToggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleToggleSelectAll = useCallback(
    (checked: boolean) => {
      if (!checked) {
        setSelectedIds(new Set());
        return;
      }
      setSelectedIds(new Set(pipelineSettlements.map((s) => s.id)));
    },
    [pipelineSettlements],
  );

  useEffect(() => {
    if (!selectionEnabled) setSelectedIds(new Set());
  }, [selectionEnabled]);

  const activeLoading = useMemo(() => {
    if (activeBucket === "pending") {
      return workbenchLoading || workbenchCountsLoading;
    }
    if (showPaidByCut) {
      return isPayRunHistoryLoading;
    }
    return (
      isPipelineLoading ||
      (activeBucket === "draft" && isRejectedPipelineLoading)
    );
  }, [
    activeBucket,
    isPayRunHistoryLoading,
    isPipelineLoading,
    isRejectedPipelineLoading,
    showPaidByCut,
    workbenchCountsLoading,
    workbenchLoading,
  ]);

  const activeError = useMemo(() => {
    if (activeBucket === "pending") {
      return isWorkbenchError || !isWorkbenchAvailable;
    }
    if (showPaidByCut) {
      // PayRunHistoryTable posee el estado de error (C8 / historial).
      return false;
    }
    if (activeBucket === "draft") {
      return isPipelineError || isRejectedPipelineError;
    }
    return isPipelineError;
  }, [
    activeBucket,
    isPipelineError,
    isRejectedPipelineError,
    isWorkbenchAvailable,
    isWorkbenchError,
    showPaidByCut,
  ]);

  const handleViewSettlement = useCallback(
    (id: string) => navigate(settlementDetailPath(id), { state: fromState }),
    [fromState, navigate],
  );

  const isRefreshing =
    isPipelineFetching ||
    isRejectedPipelineFetching ||
    isPayRunHistoryFetching ||
    workbenchCountsFetching ||
    workbenchFetching;

  const {
    items: readinessItems,
    isReady: isSettlementsReady,
    isLoading: readinessLoading,
  } = useSettlementsReadiness();

  const backlogRows = useMemo(
    () => workbenchData?.backlog ?? [],
    [workbenchData?.backlog],
  );
  const visibleBacklogRows = useMemo(
    () => filterSettlementBacklog(backlogRows, filters.search),
    [backlogRows, filters.search],
  );
  const backlogRhythmCounts = useMemo(
    () => countBacklogRhythms(visibleBacklogRows),
    [visibleBacklogRows],
  );
  const effectiveBacklogRhythm = resolveBacklogRhythm(
    backlogRhythmCounts,
    backlogRhythm,
  );
  const visibleBacklogGroups = useMemo(
    () =>
      groupSettlementBacklog(visibleBacklogRows, effectiveBacklogRhythm),
    [effectiveBacklogRhythm, visibleBacklogRows],
  );

  /** Pie T8: pipeline = API; pending sin API → síntesis (summary sin controles). */
  const activePagination = useMemo(() => {
    if (activeBucket === "pending") {
      const total = visibleBacklogGroups.length;
      return {
        page: 1,
        totalPages: 1,
        total,
        limit: total || 25,
      };
    }

    if (showPaidByCut) {
      const total = visiblePayRunHistoryRows.length;
      return {
        page: 1,
        totalPages: 1,
        total,
        limit: total || 20,
      };
    }

    if (activeBucket === "draft" && pipelineData?.pagination) {
      const total =
        (pipelineData.pagination.total ?? 0) +
        (rejectedPipelineData?.pagination.total ?? 0);
      return {
        page: filters.page,
        totalPages: Math.max(
          pipelineData.pagination.totalPages,
          rejectedPipelineData?.pagination.totalPages ?? 1,
        ),
        total,
        limit: pipelineData.pagination.limit,
      };
    }
    if (pipelineData?.pagination) {
      return {
        page: filters.page,
        totalPages: pipelineData.pagination.totalPages,
        total: pipelineData.pagination.total,
        limit: pipelineData.pagination.limit,
      };
    }
    return undefined;
  }, [
    activeBucket,
    filters.page,
    pipelineData,
    rejectedPipelineData,
    showPaidByCut,
    visibleBacklogGroups.length,
    visiblePayRunHistoryRows.length,
  ]);
  const hasContractorFilter = includeContractors && activeBucket === "pending";
  const hasEmployeeFilter =
    activeBucket === "approval" && Boolean(employeeIdFilter);
  const hasToolbarFilters =
    Boolean(filters.search.trim()) ||
    hasBranchFilter ||
    hasContractorFilter ||
    hasEmployeeFilter;
  const activeFilterChips: ActiveFilterChip[] = [
    ...(hasBranchFilter
      ? [
          {
            id: "branch",
            label: branchLabelById.get(branchIdFilter)
              ? workbenchCopy.chip.branch(branchLabelById.get(branchIdFilter)!)
              : workbenchCopy.chip.branchUnknown,
            onRemove: () => filters.setFilter("branchId", ""),
          },
        ]
      : []),
    ...(hasContractorFilter
      ? [
          {
            id: "include-contractors",
            label: workbenchCopy.chip.includeContractors,
            onRemove: () => filters.setFilter("includeContractors", ""),
          },
        ]
      : []),
    ...(hasEmployeeFilter
      ? [
          {
            id: "employee",
            label: employeeFilterChipLabel,
            onRemove: () => filters.setFilter("employeeId", ""),
          },
        ]
      : []),
  ];

  const isPendingBucket = activeBucket === "pending";
  const isSurfaceEmpty = isPendingBucket
    ? visibleBacklogRows.length === 0
    : showPaidByCut
      ? visiblePayRunHistoryRows.length === 0
      : pipelineSettlements.length === 0;

  // D5: checklist XOR bridge XOR EmptyState — solo cuando la cola está vacía.
  const showChecklist =
    isPendingBucket &&
    isSurfaceEmpty &&
    !activeLoading &&
    !activeError &&
    !readinessLoading &&
    !isSettlementsReady;
  const showSchemesBridge =
    isPendingBucket &&
    isSurfaceEmpty &&
    !activeLoading &&
    !activeError &&
    !readinessLoading &&
    !showChecklist &&
    backlogRows.length === 0 &&
    !hasToolbarFilters;

  const helpEmpty = useHelpEmptySupport(
    SETTLEMENTS_LIST_PATH,
    isPendingBucket &&
      isSurfaceEmpty &&
      !activeLoading &&
      !activeError &&
      !showChecklist &&
      !showSchemesBridge &&
      !hasToolbarFilters,
  );

  if (listRedirect) {
    return <Navigate to={listRedirect} replace />;
  }

  const resolveArmCutPayRun = () => {
    const payRuns = payRunsQuery.data ?? [];
    return (
      pickArmCutPayRun(payRuns) ??
      payRuns.find(
        (run) =>
          run.state === "to_review" ||
          run.attentionCount > 0 ||
          run.operatorsCount > 0,
      ) ??
      payRuns[0] ??
      null
    );
  };

  /** TB3-P3-3: el corte solo se arma desde una corrida. */
  const armCutPayRun = resolveArmCutPayRun();
  const armCut = () => {
    if (!armCutPayRun) {
      toast({
        title: hubCopy.createCutNoPayRunReason,
        variant: "warning",
      });
      return;
    }
    navigate(payRunPath(armCutPayRun.salaryPeriod, armCutPayRun.payDate), {
      state: fromState,
    });
  };

  return (
    <TooltipProvider delayDuration={0}>
      <WorkbenchPageShell
        title={hubCopy.title}
        description={hubCopy.description}
        showHeader
        primaryAction={
          canReadSettlements && !hasSelection
            ? {
                label: hubCopy.createCut,
                onClick: armCut,
                icon: <Plus className="mr-2 h-4 w-4" />,
                dataHelpAnchor: "stl-liquidar-periodo",
                // F5 R1: Gerente ve CTA + motivo; Contador/Admin arman.
                // TB3-P3-3: sin corrida no hay Armar corte.
                disabled: !canCreate || !armCutPayRun,
                disabledTitle: !canCreate
                  ? hubCopy.createCutDisabledReason
                  : !armCutPayRun
                    ? hubCopy.createCutNoPayRunReason
                    : undefined,
              }
            : undefined
        }
        actionsOrder="primary-first"
        secondaryActions={
          <>
            {canReadSettlements && hasSelection ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="gap-2"
                onClick={armCut}
                disabled={!canCreate || !armCutPayRun}
                title={
                  !canCreate
                    ? hubCopy.createCutDisabledReason
                    : !armCutPayRun
                      ? hubCopy.createCutNoPayRunReason
                      : undefined
                }
                data-help-anchor="stl-liquidar-periodo"
              >
                <Plus className="h-4 w-4" />
                {hubCopy.createCut}
              </Button>
            ) : null}
            {canReadSettlements ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!canCreate}
                title={
                  !canCreate ? hubCopy.outOfCycleDisabledReason : undefined
                }
                onClick={() =>
                  navigate(settlementCreatePath(), { state: fromState })
                }
                data-testid="pago-fuera-de-ciclo"
              >
                {hubCopy.outOfCycle}
              </Button>
            ) : null}
            {canReadSettlements && cutBranchNote ? (
              // Renglón propio bajo los botones, sin ensanchar el encabezado.
              <p
                className="order-last w-0 min-w-full text-xs text-muted-foreground"
                data-testid="arm-cut-branch-note"
              >
                {cutBranchNote}
              </p>
            ) : null}
          </>
        }
        overflowAction={
          canReadApprovalPolicies ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={hubCopy.moreAria}
                >
                  <MoreHorizontal className="mr-2 h-4 w-4" />
                  {hubCopy.more}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  onClick={() =>
                    navigate(approvalPoliciesPath("settlement"), {
                      state: {
                        from: `${location.pathname}${location.search}`,
                      },
                    })
                  }
                >
                  {hubCopy.approvalPoliciesAction}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : null
        }
        buckets={[]}
        beforeAwareness={
          <div className="space-y-4">
            {closedPeriod ? (
              <SettlementClosedPeriodBanner
                model={closedPeriod}
                onArmCut={armCut}
                branchNote={cutBranchNote}
                canArmCut={canCreate && Boolean(armCutPayRun)}
                armCutDisabledReason={
                  !canCreate
                    ? hubCopy.createCutDisabledReason
                    : !armCutPayRun
                      ? hubCopy.createCutNoPayRunReason
                      : undefined
                }
              />
            ) : null}
            <div className="flex flex-col gap-2">
              <SettlementPipelineChevrons
                buckets={pipelineChevrons}
                isLoading={workbenchCountsLoading}
              />
              <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                <SettlementOpenAdvancesBridge
                  openAdvances={workbenchSummary.openAdvances}
                  advancesDeductibleEstimate={
                    workbenchSummary.advancesDeductibleEstimate
                  }
                  openOverpayments={workbenchSummary.openOverpayments}
                  scopeNote={allBranchesNote}
                />
                <ExternalTripsBridge
                  count={externalTripsCount?.pagination.total ?? 0}
                  scopeNote={allBranchesNote}
                />
              </div>
            </div>
          </div>
        }
        toolbar={{
          search: {
            ...filters.searchProps,
            placeholder:
              activeBucket === "pending"
                ? workbenchCopy.filter.searchPending
                : workbenchCopy.filter.searchPipeline,
            className: "sm:w-auto sm:min-w-[20rem] sm:max-w-xl sm:flex-1",
          },
          onRefresh: handleRefresh,
          isRefreshing,
          activeFilterChips,
          onClearFilters: filters.clearAll,
          hasFilters: hasToolbarFilters,
          // V-M7: Operate fija tabla; toggle lista/grid fuera del toolbar.
          filters: (
            <>
              {isPaidBucket ? (
                <PaidViewToggle value={paidView} onChange={setPaidView} />
              ) : null}
              {showPaidByCut ? (
                <Select
                  value={paidHistoryWindow}
                  onValueChange={(value) =>
                    setPaidHistoryWindow(
                      value === "all" ? "all" : "last_3_months",
                    )
                  }
                >
                  <SelectTrigger
                    className="w-[11.5rem]"
                    aria-label={payRunCopy.history.periodFilterAria}
                    data-testid="paid-history-window"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="last_3_months">
                      {payRunCopy.history.lastThreeMonths}
                    </SelectItem>
                    <SelectItem value="all">
                      {payRunCopy.history.allCuts}
                    </SelectItem>
                  </SelectContent>
                </Select>
              ) : null}
              {activeBucket === "pending" ? (
                <div className="flex items-center gap-2 px-1">
                  <Checkbox
                    id="include-contractors"
                    checked={includeContractors}
                    onCheckedChange={(checked) =>
                      filters.setFilter(
                        "includeContractors",
                        checked === true ? "true" : "",
                      )
                    }
                  />
                  <Label
                    htmlFor="include-contractors"
                    className="flex flex-col gap-0.5 text-sm font-normal"
                  >
                    {workbenchCopy.actions.includeContractors}
                    <span className="text-xs text-muted-foreground">
                      {workbenchCopy.actions.includeContractorsHint}
                    </span>
                  </Label>
                </div>
              ) : null}
              {!showPaidByCut ? (
                <SettlementListFilters
                  branchId={branchIdFilter}
                  branches={branches}
                  activePanelFilterCount={Number(hasBranchFilter)}
                  onBranchChange={(value) =>
                    filters.setFilter("branchId", value === "all" ? "" : value)
                  }
                />
              ) : null}
            </>
          ),
        }}
        renderContent={() => {
          // Sustituyen el frame: error / checklist / bridge tarifas
          if (activeError) {
            return (
              <DetailAlertCard
                severity="critical"
                icon={<AlertCircle className="h-5 w-5" aria-hidden />}
                title={workbenchCopy.loadErrorTitle}
                items={[{ text: workbenchCopy.loadError }]}
                action={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRetryLoad}
                  >
                    {workbenchCopy.retry}
                  </Button>
                }
              />
            );
          }

          if (!activeLoading && isSurfaceEmpty && showChecklist) {
            return (
              <SettlementsSetupChecklist
                items={readinessItems}
                isReady={isSettlementsReady}
                isLoading={readinessLoading}
              />
            );
          }

          if (!activeLoading && isSurfaceEmpty && showSchemesBridge) {
            return (
              <DetailAlertCard
                severity="info"
                icon={<Wallet className="h-5 w-5" aria-hidden />}
                title={workbenchCopy.empty.schemesBridgeTitle}
                items={[{ text: workbenchCopy.empty.schemesBridgeDescription }]}
                action={
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => navigate(COMPENSATION_TEMPLATES_PATH)}
                    >
                      {workbenchCopy.empty.schemesBridgeAction}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => navigate("/employees")}
                    >
                      {workbenchCopy.empty.schemesBridgeEmployeesAction}
                    </Button>
                  </div>
                }
              />
            );
          }

          const entityLabelPlural = isPendingBucket
            ? copy.operatorsList.entityLabelPlural
            : showPaidByCut
              ? payRunCopy.history.entityLabelPluralCuts
              : copy.registry.entityLabelPlural;

          const emptyTitle = hasToolbarFilters
            ? workbenchCopy.empty.withFiltersTitle
            : isPendingBucket
              ? workbenchCopy.empty.backlogTitle
              : workbenchCopy.empty.pipelineTitle;
          const emptyDescription = hasToolbarFilters
            ? workbenchCopy.empty.withFiltersDescription
            : isPendingBucket
              ? (helpEmpty?.phrase ?? workbenchCopy.empty.backlogDescription)
              : workbenchCopy.empty.pipelineDescription;

          const resultsBody = showPaidByCut ? (
            <>
              {allBranchesNote ? (
                <p className="px-4 py-2 text-sm text-muted-foreground">{allBranchesNote}</p>
              ) : null}
              <PayRunHistoryTable
                rows={visiblePayRunHistoryRows}
                isLoading={activeLoading}
                isError={isPayRunHistoryError}
                onRetry={() => void refetchPayRunHistory()}
              />
            </>
          ) : activeLoading ? (
            isPendingBucket ? (
              <SettlementBacklogTable
                rows={[]}
                isLoading
                viewMode="table"
                fromState={fromState}
                onNavigateCreate={(path) =>
                  navigate(path, { state: fromState })
                }
                rhythm={effectiveBacklogRhythm}
                onRhythmChange={setBacklogRhythm}
              />
            ) : (
              <SettlementPipelineQueue
                bucket={activeBucket}
                settlements={[]}
                isLoading
                viewMode="table"
                onView={handleViewSettlement}
              />
            )
          ) : isSurfaceEmpty ? (
            <EmptyState
              icon={<Wallet className="h-10 w-10 text-muted-foreground" />}
              title={emptyTitle}
              description={emptyDescription}
              cta={
                hasToolbarFilters
                  ? {
                      label: workbenchCopy.empty.clearFilters,
                      onClick: filters.clearAll,
                      variant: "outline",
                    }
                  : helpEmpty
                    ? helpEmpty.viewHelpCta
                    : undefined
              }
            />
          ) : isPendingBucket ? (
            <SettlementBacklogTable
              rows={visibleBacklogRows}
              isLoading={false}
              viewMode="table"
              fromState={fromState}
              onNavigateCreate={(path) =>
                navigate(path, { state: fromState })
              }
              rhythm={effectiveBacklogRhythm}
              onRhythmChange={setBacklogRhythm}
              externalTrips={
                externalAccess.isSupported
                  ? { canDeclare: externalAccess.canDeclare, onMark: setMarkTripsEmployee }
                  : undefined
              }
            />
          ) : (
            <SettlementPipelineQueue
              bucket={activeBucket}
              settlements={pipelineSettlements}
              isLoading={false}
              viewMode="table"
              onView={handleViewSettlement}
              onDisburse={setDisburseSettlement}
              selectedIds={selectionEnabled ? selectedIds : undefined}
              onToggleSelect={
                selectionEnabled ? handleToggleSelect : undefined
              }
              onToggleSelectAll={
                selectionEnabled ? handleToggleSelectAll : undefined
              }
              hasClabeByEmployeeId={
                activeBucket === "payable" ? hasClabeByEmployeeId : undefined
              }
              onActionComplete={() => {
                void refetchPipelinePrimary();
                if (activeBucket === "draft") void refetchRejectedPipeline();
                void refetchWorkbenchCounts();
              }}
            />
          );

          // BulkBar entre toolbar y card (fuera del frame)
          const showBulkBar =
            !activeLoading &&
            !isSurfaceEmpty &&
            (activeBucket === "payable" || activeBucket === "approval");

          return (
            <div className="space-y-2">
              {showBulkBar && activeBucket === "payable" ? (
                <SettlementBulkBar
                  mode="payable"
                  selectedCount={selectedIds.size}
                  selectedTotal={selectedTotal}
                  withoutClabeCount={withoutClabeCount}
                  onRegisterBatch={handleOpenRegisterBatch}
                />
              ) : null}
              {showBulkBar && activeBucket === "approval" ? (
                <SettlementBulkBar
                  mode="approval"
                  selectedCount={selectedIds.size}
                  selectedTotal={selectedTotal}
                  onApproveBatch={() => void handleApproveBatch()}
                  onRejectBatch={handleOpenRejectBatch}
                  isBusy={
                    batchApproveMutation.isPending ||
                    batchRejectMutation.isPending
                  }
                />
              ) : null}
              <ListingResultsFrame
                entityLabelPlural={entityLabelPlural}
                pagination={activePagination}
                onPageChange={
                  isPendingBucket ? undefined : filters.setPage
                }
              >
                {resultsBody}
              </ListingResultsFrame>
              {activeBucket === "draft" &&
              (showCovered || (workbenchSummary.rejectedCovered ?? 0) > 0) ? (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="px-1"
                  onClick={() =>
                    filters.setFilters({ showCovered: showCovered ? "" : "true" })
                  }
                  data-testid="toggle-covered-rejected"
                >
                  {showCovered
                    ? workbenchCopy.backlog.rejectedCovered.hide
                    : workbenchCopy.backlog.rejectedCovered.show(
                        workbenchSummary.rejectedCovered ?? 0,
                      )}
                  {!showCovered && allBranchesNote ? ` · ${allBranchesNote}` : null}
                </Button>
              ) : null}
            </div>
          );
        }}
      />

      {markTripsEmployee ? (
        <MarkTripsPaidOutsideDialog
          employee={markTripsEmployee}
          onClose={() => setMarkTripsEmployee(null)}
        />
      ) : null}

      {disburseSettlement ? (
        <DisburseSettlementDialog
          open={Boolean(disburseSettlement)}
          onOpenChange={(open) => {
            if (!open) setDisburseSettlement(null);
          }}
          settlement={disburseSettlement}
          hasClabe={hasClabeByEmployeeId.get(disburseSettlement.employeeId)}
          onSuccess={() => {
            void refetchPipelinePrimary();
            void refetchWorkbenchCounts();
            setDisburseSettlement(null);
          }}
        />
      ) : null}

      {registerSheetOpen ? (
        <SettlementBatchRegisterSheet
          open={registerSheetOpen}
          onOpenChange={(open) => {
            setRegisterSheetOpen(open);
            if (!open) setRegisterEligible([]);
          }}
          settlements={registerEligible}
          hasClabeByEmployeeId={hasClabeByEmployeeId}
          clabeLastFourByEmployeeId={clabeLastFourByEmployeeId}
          payDate={registerPayRun?.payDate ?? null}
          currentUserId={user?.id}
          onSuccess={() => {
            setSelectedIds(new Set());
            void refetchPipelinePrimary();
            void refetchWorkbenchCounts();
          }}
        />
      ) : null}

      {rejectSheetOpen ? (
        <DecisionReasonSheet
          mode="reject"
          open={rejectSheetOpen}
          onOpenChange={(open) => {
            setRejectSheetOpen(open);
            if (!open) setRejectEligible([]);
          }}
          item={rejectApprovableItems[0] ?? null}
          bulkItems={rejectApprovableItems}
          isSubmitting={batchRejectMutation.isPending}
          type="internal_staff_compensation"
          onSubmit={(input) => {
            void handleRejectBatchSubmit(input);
          }}
        />
      ) : null}
    </TooltipProvider>
  );
}
