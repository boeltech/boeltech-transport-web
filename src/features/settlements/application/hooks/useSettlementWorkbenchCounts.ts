import { useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import { usePermissions } from "@shared/permissions";
import { settlementsApi } from "../../infrastructure/settlementsApi";
import { settlementsQueryKeys } from "../../domain";
import { roundCents } from "../../domain/settlementTotals";
import { OPEN_ADVANCE_STATUSES } from "../../presentation/config/settlementWorkbenchConfig";
import type { SettlementWorkbenchSummary } from "../../domain/entities";
import { useSettlementWorkbench } from "./useSettlementWorkbench";
import type { ListWorkbenchParams } from "../../infrastructure/settlementsApi";

export type SettlementWorkbenchBucket =
  | "pending"
  | "draft"
  | "approval"
  | "payable"
  | "closed";

function settlementCountQuery(
  status: string,
  branchId?: string,
  excludeCovered = false,
) {
  const covered = excludeCovered ? { excludeCovered: true } : {};
  return {
    queryKey: settlementsQueryKeys.settlementsList({
      status,
      page: 1,
      pageSize: 1,
      ...(branchId ? { branchId } : {}),
      ...covered,
    }),
    queryFn: () =>
      settlementsApi.listSettlements({
        status,
        page: 1,
        pageSize: 1,
        ...(branchId ? { branchId } : {}),
        ...covered,
      }),
    staleTime: 30_000,
  };
}

function advanceCountQuery(status: string) {
  return {
    queryKey: settlementsQueryKeys.advancesList({
      status,
      page: 1,
      pageSize: 1,
    }),
    queryFn: () =>
      settlementsApi.listAdvances({
        status,
        page: 1,
        pageSize: 1,
      }),
    staleTime: 30_000,
  };
}

function sumTotals(
  queries: ReadonlyArray<{ data?: { pagination: { total: number } } }>,
): number {
  return queries.reduce((sum, query) => sum + (query.data?.pagination.total ?? 0), 0);
}

/** Un pago de más nace entregado: no pasa por «por entregar». */
const OPEN_OVERPAYMENT_STATUSES = ["disbursed", "partially_applied"] as const;

function openOverpaymentsQuery(status: string) {
  const params = { status, category: "overpayment", page: 1, pageSize: 100 };
  return {
    queryKey: settlementsQueryKeys.advancesList(params),
    queryFn: () => settlementsApi.listAdvances(params),
    staleTime: 30_000,
  };
}

export function useSettlementWorkbenchCounts(
  workbenchParams: ListWorkbenchParams = {},
) {
  const { hasPermission } = usePermissions();
  const canRead = hasPermission("settlements", "read");

  const workbenchQuery = useSettlementWorkbench(workbenchParams);

  const branchId = workbenchParams.branchId;

  const countQueries = useMemo(
    () =>
      canRead
        ? [
            settlementCountQuery("draft", branchId),
            settlementCountQuery("rejected", branchId, true),
            settlementCountQuery("pending_approval", branchId),
            settlementCountQuery("approved", branchId),
            settlementCountQuery("disbursed", branchId),
            ...OPEN_ADVANCE_STATUSES.map((status) => advanceCountQuery(status)),
          ]
        : [],
    [branchId, canRead],
  );

  const pipelineQueries = useQueries({ queries: countQueries });
  const overpaymentQueries = useQueries({
    queries: canRead ? OPEN_OVERPAYMENT_STATUSES.map(openOverpaymentsQuery) : [],
  });

  const draftQuery = pipelineQueries[0];
  const rejectedQuery = pipelineQueries[1];
  const approvalQuery = pipelineQueries[2];
  const payableQuery = pipelineQueries[3];
  const closedQuery = pipelineQueries[4];
  const advanceQueries = pipelineQueries.slice(5);

  const summary = useMemo<SettlementWorkbenchSummary>(() => {
    const draft =
      (draftQuery?.data?.pagination.total ?? 0) +
      (rejectedQuery?.data?.pagination.total ?? 0);
    const approval = approvalQuery?.data?.pagination.total ?? 0;
    const payable = payableQuery?.data?.pagination.total ?? 0;
    const closed = closedQuery?.data?.pagination.total ?? 0;
    const overpayments = overpaymentQueries
      .flatMap((query) => query.data?.data ?? [])
      .map((row) => row.availableBalance ?? row.balanceRemaining)
      .filter((balance) => balance > 0);
    const openOverpayments = {
      count: overpayments.length,
      amount: roundCents(overpayments.reduce((sum, balance) => sum + balance, 0)),
    };
    const openAdvances = Math.max(
      0,
      sumTotals(advanceQueries) - sumTotals(overpaymentQueries),
    );

    const workbenchSummary = workbenchQuery.data?.summary;
    const pending =
      workbenchSummary?.pending ??
      workbenchQuery.data?.backlog.length ??
      0;

    if (workbenchSummary) {
      return {
        ...workbenchSummary,
        draft: workbenchSummary.draft || draft,
        approval: workbenchSummary.approval || approval,
        payable: workbenchSummary.payable || payable,
        closed: workbenchSummary.closed || closed,
        // `openAdvances` queda como lo manda el servidor: su cero es un dato.
        openOverpayments,
      };
    }

    return {
      pending,
      draft,
      approval,
      payable,
      closed,
      openAdvances,
      openOverpayments,
    };
  }, [
    advanceQueries,
    overpaymentQueries,
    approvalQuery?.data?.pagination.total,
    closedQuery?.data?.pagination.total,
    draftQuery?.data?.pagination.total,
    payableQuery?.data?.pagination.total,
    rejectedQuery?.data?.pagination.total,
    workbenchQuery.data?.backlog.length,
    workbenchQuery.data?.summary,
  ]);

  const isLoading =
    workbenchQuery.isLoading ||
    pipelineQueries.some((query) => query.isLoading);

  const isFetching =
    workbenchQuery.isFetching ||
    pipelineQueries.some((query) => query.isFetching);

  return {
    summary,
    isLoading,
    isFetching,
    workbenchError: workbenchQuery.error,
    isWorkbenchAvailable: !workbenchQuery.error,
    refetch: () => {
      void workbenchQuery.refetch();
      [...pipelineQueries, ...overpaymentQueries].forEach((query) => {
        void query.refetch();
      });
    },
  };
}
