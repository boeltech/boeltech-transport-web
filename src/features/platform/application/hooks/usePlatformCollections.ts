import { useMutation, useQuery, useQueryClient, type UseMutationOptions } from "@tanstack/react-query";
import { SEND_ONCE } from "@shared/api/sendOnce";
import {
  accountPaymentPreviewQueryKey,
  platformCollectionsQueryKeys,
  type AccountPaymentPreviewParams,
  type PlatformCollectionsListParams,
  type RecordAccountPaymentPayload,
  type RecordAccountPaymentResult,
  type SendSaasChargeNoticeResult,
} from "../../domain/collections";
import { platformQueryKeys } from "../../domain/entities";
import { platformSaasCfdiQueryKeys } from "../../domain/saasCfdi";
import { platformCollectionsApi } from "../../infrastructure/platformCollectionsApi";

/** F3 · Registrar pago: cobros abiertos de todas las suscripciones de una cuenta (máx. 100). */
export const usePlatformAccountOpenInvoices = (accountId: string | null, enabled = true) =>
  useQuery({
    queryKey: platformCollectionsQueryKeys.list({ view: "to_collect", accountId: accountId ?? "", pageSize: 100 }),
    queryFn: () => platformCollectionsApi.list({ view: "to_collect", accountId: accountId!, page: 1, pageSize: 100 }),
    enabled: enabled && Boolean(accountId),
    staleTime: 0,
  });

/**
 * Qué comprobantes saldrían de este depósito. Si falla no se reintenta ni se avisa: la API revisa
 * otra vez al registrar. Al cambiar fecha, método o forma se conserva la respuesta anterior de los
 * mismos cobros (`isPlaceholderData`), para que las casillas no desaparezcan; la de otros cobros, nunca.
 */
export const useAccountPaymentPreview = (
  accountId: string | null,
  params: AccountPaymentPreviewParams,
  enabled: boolean,
) => {
  const queryKey = accountPaymentPreviewQueryKey(accountId ?? "", params);
  const sameCharges = JSON.stringify([queryKey[2], queryKey[3]]);
  return useQuery({
    queryKey,
    queryFn: () => platformCollectionsApi.previewAccountPayment(accountId!, params),
    enabled: enabled && Boolean(accountId),
    placeholderData: (previous, previousQuery) =>
      previousQuery && JSON.stringify([previousQuery.queryKey[2], previousQuery.queryKey[3]]) === sameCharges
        ? previous
        : undefined,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
};

/**
 * F3 · POST /platform/accounts/:id/payments. Al registrar se refrescan Cobranza (`["platform","ar"]`),
 * Hoy, Cuentas y las fichas de suscripción (tenants): todas cuentan los mismos cobros (X2).
 */
export const useRecordAccountPayment = (
  options?: Omit<
    UseMutationOptions<
      RecordAccountPaymentResult,
      Error,
      { accountId: string; payload: RecordAccountPaymentPayload }
    >,
    "mutationFn"
  >,
) => {
  const queryClient = useQueryClient();
  const { onSuccess, ...rest } = options ?? {};
  return useMutation({
    mutationFn: ({ accountId, payload }) => platformCollectionsApi.recordAccountPayment(accountId, payload),
    onSuccess: (result, variables, ...more) => {
      void queryClient.invalidateQueries({ queryKey: platformQueryKeys.ar() });
      void queryClient.invalidateQueries({ queryKey: ["platform", "today"] });
      void queryClient.invalidateQueries({ queryKey: ["platform", "accounts"] });
      void queryClient.invalidateQueries({ queryKey: platformQueryKeys.tenants() });
      void queryClient.invalidateQueries({ queryKey: platformSaasCfdiQueryKeys.all() });
      onSuccess?.(result, variables, ...more);
    },
    ...rest,
    ...SEND_ONCE,
  });
};

/**
 * Cobranza (pedido consola-hoy-y-cobranza F2). Las claves cuelgan de `["platform", "ar"]`,
 * así que las mutaciones de cobros existentes (emitir, registrar pago, cobrar, anular) las refrescan.
 */
export const usePlatformCollectionsList = (params: PlatformCollectionsListParams) =>
  useQuery({
    queryKey: platformCollectionsQueryKeys.list(params),
    queryFn: () => platformCollectionsApi.list(params),
    staleTime: 15_000,
    placeholderData: (previous) => previous,
  });

export const usePlatformArCloseSummary = (periodKey: string | null, product: string | null) =>
  useQuery({
    queryKey: platformCollectionsQueryKeys.closeSummary(periodKey, product),
    queryFn: () => platformCollectionsApi.getCloseSummary(periodKey, product),
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });

export const usePlatformArAging = (product: string | null, tenantId: string | null) =>
  useQuery({
    queryKey: platformCollectionsQueryKeys.aging(product, tenantId),
    queryFn: () => platformCollectionsApi.getAging(product, tenantId),
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });

export const usePlatformArCounts = (filters: {
  periodKey?: string;
  tenantId?: string;
  product: string | null;
}) =>
  useQuery({
    queryKey: platformCollectionsQueryKeys.counts(filters),
    queryFn: () => platformCollectionsApi.getCounts(filters),
    staleTime: 15_000,
    placeholderData: (previous) => previous,
  });

/**
 * F8 · POST …/charge-notice. Al terminar invalida Cobranza, ficha y «Hoy».
 */
export const useSendSaasChargeNotice = (
  options?: Omit<
    UseMutationOptions<
      SendSaasChargeNoticeResult,
      Error,
      { tenantId: string; invoiceId: string }
    >,
    "mutationFn"
  >,
) => {
  const queryClient = useQueryClient();
  const { onSuccess, onError, ...rest } = options ?? {};
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: platformQueryKeys.ar() });
    void queryClient.invalidateQueries({ queryKey: ["platform", "today"] });
    void queryClient.invalidateQueries({ queryKey: platformQueryKeys.tenants() });
  };
  return useMutation({
    mutationFn: ({ tenantId, invoiceId }) => platformCollectionsApi.sendChargeNotice(tenantId, invoiceId),
    onSuccess: (result, variables, ...more) => {
      refresh();
      onSuccess?.(result, variables, ...more);
    },
    onError: (error, variables, ...more) => {
      refresh();
      onError?.(error, variables, ...more);
    },
    ...rest,
  });
};
