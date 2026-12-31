import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationOptions,
} from "@tanstack/react-query";
import { useAuth } from "@features/auth";
import { isSubscriptionPaywallExemptRole } from "@shared/constants/roles";
import {
  billingQueryKeys,
  type BillingFiscalReceiver,
  type BillingFiscalReceiverInput,
} from "../../domain/entities";
import { billingApi } from "../../infrastructure/billingApi";

export function useBillingQueryEnabled(): boolean {
  const { isAuthenticated, user } = useAuth();
  return Boolean(
    isAuthenticated && user && !isSubscriptionPaywallExemptRole(user.role),
  );
}

type BillingQueryOptions = {
  /** Extra gate (e.g. billing.read for commercial payloads). */
  enabled?: boolean;
};

/** Soft-gate + module paywall — available without billing.read. */
export const useBillingAccess = (options?: BillingQueryOptions) => {
  const enabled = useBillingQueryEnabled() && (options?.enabled ?? true);
  return useQuery({
    queryKey: billingQueryKeys.access(),
    queryFn: () => billingApi.getAccess(),
    staleTime: 60_000,
    /** T8: ~90 s peor caso v1; refrescar al enfocar ventana tras alta en Ops. */
    refetchOnWindowFocus: true,
    enabled,
  });
};

export const useBillingSubscription = (options?: BillingQueryOptions) => {
  const enabled = useBillingQueryEnabled() && (options?.enabled ?? true);
  return useQuery({
    queryKey: billingQueryKeys.subscription(),
    queryFn: () => billingApi.getSubscription(),
    staleTime: 60_000,
    enabled,
  });
};

export const useBillingUsage = (options?: BillingQueryOptions) => {
  const enabled = useBillingQueryEnabled() && (options?.enabled ?? true);
  return useQuery({
    queryKey: billingQueryKeys.usage(),
    queryFn: () => billingApi.getUsage(),
    staleTime: 60_000,
    enabled,
  });
};

export const useBillingEntitlements = (options?: BillingQueryOptions) => {
  const enabled = useBillingQueryEnabled() && (options?.enabled ?? true);
  return useQuery({
    queryKey: billingQueryKeys.entitlements(),
    queryFn: () => billingApi.getEntitlements(),
    staleTime: 60_000,
    enabled,
  });
};

export const useBillingArrears = (options?: BillingQueryOptions) => {
  const enabled = useBillingQueryEnabled() && (options?.enabled ?? true);
  return useQuery({
    queryKey: billingQueryKeys.arrears(),
    queryFn: () => billingApi.getArrears(),
    staleTime: 60_000,
    enabled,
  });
};

/**
 * Datos para transferir. Solo con billing.read.
 * La caché vive en memoria de React Query; no se escribe en localStorage.
 */
export const useBankTransfer = (options?: BillingQueryOptions) => {
  const enabled = useBillingQueryEnabled() && (options?.enabled ?? true);
  return useQuery({
    queryKey: billingQueryKeys.bankTransfer(),
    queryFn: () => billingApi.getBankTransfer(),
    staleTime: 60_000,
    enabled,
  });
};

/** Historial paid+void últimos 12 meses. No usa GET /billing/arrears. */
export const useBillingSaasInvoices = (options?: BillingQueryOptions) => {
  const enabled = useBillingQueryEnabled() && (options?.enabled ?? true);
  return useQuery({
    queryKey: billingQueryKeys.saasInvoices(),
    queryFn: () =>
      billingApi.listSaasInvoices({ months: 12, status: "paid,void" }),
    staleTime: 60_000,
    enabled,
  });
};

/** Receptor fiscal de la cuenta (FS3–FS4). */
export const useBillingFiscalReceiver = (options?: BillingQueryOptions) => {
  const enabled = useBillingQueryEnabled() && (options?.enabled ?? true);
  return useQuery({
    queryKey: billingQueryKeys.fiscalReceiver(),
    queryFn: () => billingApi.getFiscalReceiver(),
    staleTime: 60_000,
    enabled,
  });
};

export const usePutBillingFiscalReceiver = (
  options?: Omit<
    UseMutationOptions<
      BillingFiscalReceiver,
      Error,
      BillingFiscalReceiverInput
    >,
    "mutationFn"
  >,
) => {
  const queryClient = useQueryClient();
  const { onSuccess, ...rest } = options ?? {};
  return useMutation({
    mutationFn: (input: BillingFiscalReceiverInput) =>
      billingApi.putFiscalReceiver(input),
    onSuccess: (data, vars, ...more) => {
      void queryClient.invalidateQueries({
        queryKey: billingQueryKeys.fiscalReceiver(),
      });
      void queryClient.invalidateQueries({
        queryKey: billingQueryKeys.saasInvoices(),
      });
      onSuccess?.(data, vars, ...more);
    },
    ...rest,
  });
};

/**
 * Module entitlement for paywall UI. Uses slim /billing/access so roles
 * without billing.read do not treat 403 as “not entitled”.
 */
export const useHasBillingModule = (moduleCode: string) => {
  const query = useBillingAccess();
  const hasModule =
    query.isSuccess &&
    (query.data?.effectiveModuleCodes.includes(moduleCode) ?? false);
  return { ...query, hasModule };
};
