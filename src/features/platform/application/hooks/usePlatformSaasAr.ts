import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { SEND_ONCE } from "@shared/api/sendOnce";
import {
  platformQueryKeys,
  type IssuePlatformSaasInvoicePayload,
  type IssuePlatformSaasInvoiceDraftPayload,
  type ChangeSaasInvoiceDueDatePayload,
  type PlatformArListQueryParams,
  type PlatformChargeRunQueryParams,
  type PlatformCloseRunQueryParams,
  type VoidPlatformSaasInvoicePayload,
} from "../../domain/entities";
import { platformSaasCfdiQueryKeys } from "../../domain/saasCfdi";
import { isSaasInvoiceVoidedError } from "../saasInvoiceVoidedError";
import { platformApi } from "../../infrastructure/platformApi";

function invalidateArQueries(
  queryClient: ReturnType<typeof useQueryClient>,
  tenantId: string,
) {
  queryClient.invalidateQueries({ queryKey: platformQueryKeys.ar() });
  queryClient.invalidateQueries({
    queryKey: platformQueryKeys.tenantSaasInvoices(tenantId),
  });
  queryClient.invalidateQueries({
    queryKey: platformQueryKeys.tenantDetail(tenantId),
  });
  queryClient.invalidateQueries({
    queryKey: platformQueryKeys.tenantSubscription(tenantId),
  });
  queryClient.invalidateQueries({
    queryKey: platformQueryKeys.tenantPaymentMethods(tenantId),
  });
  queryClient.invalidateQueries({ queryKey: platformQueryKeys.tenantLists() });
  // F3: Hoy y Cuentas cuentan los mismos cobros (X2) — se refrescan con cualquier mutación de cobros.
  queryClient.invalidateQueries({ queryKey: ["platform", "today"] });
  queryClient.invalidateQueries({ queryKey: ["platform", "accounts"] });
  queryClient.invalidateQueries({ queryKey: platformSaasCfdiQueryKeys.all() });
}

export const usePlatformArList = (params?: PlatformArListQueryParams) =>
  useQuery({
    queryKey: platformQueryKeys.arList(params),
    queryFn: () => platformApi.listAr(params),
    staleTime: 15_000,
  });

export const usePlatformArCloseRun = (
  params?: PlatformCloseRunQueryParams,
  options?: { enabled?: boolean },
) =>
  useQuery({
    queryKey: platformQueryKeys.arCloseRun(params),
    queryFn: () => platformApi.getArCloseRun(params),
    staleTime: 15_000,
    placeholderData: (previous) => previous,
    enabled: options?.enabled ?? true,
  });

export const usePlatformArChargeRun = (
  params?: PlatformChargeRunQueryParams,
  options?: { enabled?: boolean },
) =>
  useQuery({
    queryKey: platformQueryKeys.arChargeRun(params),
    queryFn: () => platformApi.getArChargeRun(params),
    staleTime: 15_000,
    placeholderData: (previous) => previous,
    enabled: options?.enabled ?? true,
  });

export type PlatformArView = "pending" | "overdue" | "all";

/** Query params for view-count chips (`pageSize: 1` → `pagination.total`). */
export function arViewCountParams(
  view: PlatformArView,
  filters: Pick<PlatformArListQueryParams, "periodKey" | "tenantId"> = {},
): PlatformArListQueryParams {
  const shared: PlatformArListQueryParams = {
    page: 1,
    pageSize: 1,
    periodKey: filters.periodKey,
    tenantId: filters.tenantId,
  };
  if (view === "pending") return { ...shared, status: "open" };
  if (view === "overdue") {
    return { ...shared, status: "open", minDaysOverdue: 1 };
  }
  return shared;
}

export function usePlatformArViewCounts(
  filters: Pick<PlatformArListQueryParams, "periodKey" | "tenantId"> = {},
) {
  const pending = usePlatformArList(arViewCountParams("pending", filters));
  const overdue = usePlatformArList(arViewCountParams("overdue", filters));
  const all = usePlatformArList(arViewCountParams("all", filters));

  return {
    pending: pending.data?.pagination.total,
    overdue: overdue.data?.pagination.total,
    all: all.data?.pagination.total,
    refetch: () =>
      Promise.all([pending.refetch(), overdue.refetch(), all.refetch()]),
  };
}

export const usePlatformTenantSaasInvoices = (tenantId: string) =>
  useQuery({
    queryKey: platformQueryKeys.tenantSaasInvoices(tenantId),
    queryFn: () => platformApi.listTenantSaasInvoices(tenantId),
    enabled: !!tenantId,
    staleTime: 15_000,
  });

/** Un cobro que no existe no se reintenta: la pantalla lo dice de inmediato. */
const retryUnlessNotFound = (failureCount: number, error: unknown) =>
  !(isApiError(error) && error.status === 404) && failureCount < 2;

export const usePlatformTenantSaasInvoice = (tenantId: string, invoiceId: string) =>
  useQuery({
    queryKey: platformQueryKeys.tenantSaasInvoice(tenantId, invoiceId),
    queryFn: () => platformApi.getTenantSaasInvoice(tenantId, invoiceId),
    enabled: Boolean(tenantId && invoiceId),
    staleTime: 15_000,
    retry: retryUnlessNotFound,
  });

export const usePlatformTenantSaasInvoiceTimeline = (tenantId: string, invoiceId: string) =>
  useQuery({
    queryKey: platformQueryKeys.tenantSaasInvoiceTimeline(tenantId, invoiceId),
    queryFn: () => platformApi.getTenantSaasInvoiceTimeline(tenantId, invoiceId),
    enabled: Boolean(tenantId && invoiceId),
    staleTime: 15_000,
    retry: retryUnlessNotFound,
  });

export const usePlatformTenantPaymentMethods = (
  tenantId: string,
  options?: { enabled?: boolean },
) =>
  useQuery({
    queryKey: platformQueryKeys.tenantPaymentMethods(tenantId),
    queryFn: () => platformApi.listTenantPaymentMethods(tenantId),
    enabled: !!tenantId && (options?.enabled ?? true),
    staleTime: 30_000,
    retry: false,
  });

export const useTenantReconciliationPreview = (
  tenantId: string,
  periodKey: string,
  enabled = true,
) =>
  useQuery({
    queryKey: platformQueryKeys.tenantReconciliationPreview(
      tenantId,
      periodKey,
    ),
    queryFn: () =>
      platformApi.getTenantReconciliationJson(tenantId, periodKey),
    enabled: enabled && !!tenantId && /^\d{4}-\d{2}$/.test(periodKey),
    staleTime: 30_000,
  });

export const useIssueSaasInvoice = (
  options?: Omit<
    UseMutationOptions<
      Awaited<ReturnType<typeof platformApi.issueSaasInvoice>>,
      Error,
      { tenantId: string; payload: IssuePlatformSaasInvoicePayload }
    >,
    "mutationFn"
  >,
) => {
  const queryClient = useQueryClient();
  const { onSuccess, ...restOptions } = options ?? {};
  return useMutation({
    mutationFn: ({ tenantId, payload }) =>
      platformApi.issueSaasInvoice(tenantId, payload),
    onSuccess: (result, variables, ...rest) => {
      invalidateArQueries(queryClient, variables.tenantId);
      onSuccess?.(result, variables, ...rest);
    },
    ...restOptions,
    ...SEND_ONCE,
  });
};

export const useIssueSaasInvoiceDraft = (
  options?: Omit<
    UseMutationOptions<
      Awaited<ReturnType<typeof platformApi.issueSaasInvoiceDraft>>,
      Error,
      {
        tenantId: string;
        invoiceId: string;
        payload?: IssuePlatformSaasInvoiceDraftPayload;
      }
    >,
    "mutationFn"
  >,
) => {
  const queryClient = useQueryClient();
  const { onSuccess, ...restOptions } = options ?? {};
  return useMutation({
    mutationFn: ({ tenantId, invoiceId, payload }) =>
      platformApi.issueSaasInvoiceDraft(tenantId, invoiceId, payload),
    onSuccess: (result, variables, ...rest) => {
      invalidateArQueries(queryClient, variables.tenantId);
      onSuccess?.(result, variables, ...rest);
    },
    ...restOptions,
    ...SEND_ONCE,
  });
};

export const useChangeSaasInvoiceDueDate = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      tenantId,
      invoiceId,
      payload,
    }: {
      tenantId: string;
      invoiceId: string;
      payload: ChangeSaasInvoiceDueDatePayload;
    }) => platformApi.changeSaasInvoiceDueDate(tenantId, invoiceId, payload),
    onSuccess: (_result, variables) => invalidateArQueries(queryClient, variables.tenantId),
    ...SEND_ONCE,
  });
};

export const useChargeSaasInvoiceStripe = (
  options?: Omit<
    UseMutationOptions<
      Awaited<ReturnType<typeof platformApi.chargeSaasInvoiceStripe>>,
      Error,
      { tenantId: string; invoiceId: string }
    >,
    "mutationFn"
  >,
) => {
  const queryClient = useQueryClient();
  const { onSuccess, ...restOptions } = options ?? {};
  return useMutation({
    mutationFn: ({ tenantId, invoiceId }) =>
      platformApi.chargeSaasInvoiceStripe(tenantId, invoiceId),
    onSuccess: (result, variables, ...rest) => {
      invalidateArQueries(queryClient, variables.tenantId);
      onSuccess?.(result, variables, ...rest);
    },
    ...restOptions,
    ...SEND_ONCE,
  });
};

export const useVoidSaasInvoice = (
  options?: Omit<
    UseMutationOptions<
      Awaited<ReturnType<typeof platformApi.voidSaasInvoice>>,
      Error,
      {
        tenantId: string;
        invoiceId: string;
        payload: VoidPlatformSaasInvoicePayload;
      }
    >,
    "mutationFn"
  >,
) => {
  const queryClient = useQueryClient();
  const { onSuccess, onError, ...restOptions } = options ?? {};
  return useMutation({
    mutationFn: ({ tenantId, invoiceId, payload }) =>
      platformApi.voidSaasInvoice(tenantId, invoiceId, payload),
    onSuccess: (result, variables, ...rest) => {
      invalidateArQueries(queryClient, variables.tenantId);
      onSuccess?.(result, variables, ...rest);
    },
    onError: (error, variables, ...rest) => {
      // El cobro sí se anuló; solo falló la cancelación ante el SAT.
      if (isSaasInvoiceVoidedError(error)) {
        invalidateArQueries(queryClient, variables.tenantId);
      }
      onError?.(error, variables, ...rest);
    },
    ...restOptions,
    ...SEND_ONCE,
  });
};
