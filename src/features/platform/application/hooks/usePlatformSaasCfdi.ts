import { useMutation, useQuery, useQueryClient, type UseMutationOptions } from "@tanstack/react-query";
import { platformAccountQueryKeys } from "../../domain/accounts";
import {
  platformSaasCfdiQueryKeys,
  type PlatformEmitterUpdateInput,
  type PlatformFiscalReceiverInput,
} from "../../domain/saasCfdi";
import { platformSaasCfdiApi } from "../../infrastructure/platformSaasCfdiApi";

export const usePlatformInvoiceCfdis = (
  tenantId: string | null,
  invoiceId: string | null,
  enabled = true,
) =>
  useQuery({
    queryKey: platformSaasCfdiQueryKeys.invoiceCfdis(tenantId ?? "", invoiceId ?? ""),
    queryFn: () => platformSaasCfdiApi.getInvoiceCfdis(tenantId!, invoiceId!),
    enabled: enabled && Boolean(tenantId && invoiceId),
    staleTime: 15_000,
  });

export const usePlatformEmitter = (enabled = true) =>
  useQuery({
    queryKey: platformSaasCfdiQueryKeys.emitter(),
    queryFn: () => platformSaasCfdiApi.getEmitter(),
    enabled,
    staleTime: 30_000,
  });

export const useUpdatePlatformEmitter = (
  options?: Omit<
    UseMutationOptions<Awaited<ReturnType<typeof platformSaasCfdiApi.putEmitter>>, Error, PlatformEmitterUpdateInput>,
    "mutationFn"
  >,
) => {
  const queryClient = useQueryClient();
  const { onSuccess, ...rest } = options ?? {};
  return useMutation({
    mutationFn: (input) => platformSaasCfdiApi.putEmitter(input),
    onSuccess: (data, vars, ...more) => {
      void queryClient.invalidateQueries({ queryKey: platformSaasCfdiQueryKeys.emitter() });
      onSuccess?.(data, vars, ...more);
    },
    ...rest,
  });
};

export const useUploadPlatformEmitterCsd = (
  options?: Omit<
    UseMutationOptions<
      Awaited<ReturnType<typeof platformSaasCfdiApi.uploadCsd>>,
      Error,
      { certificate: File; privateKey: File; password: string }
    >,
    "mutationFn"
  >,
) => {
  const queryClient = useQueryClient();
  const { onSuccess, ...rest } = options ?? {};
  return useMutation({
    mutationFn: (files) => platformSaasCfdiApi.uploadCsd(files),
    onSuccess: (data, vars, ...more) => {
      void queryClient.invalidateQueries({ queryKey: platformSaasCfdiQueryKeys.emitter() });
      void queryClient.invalidateQueries({ queryKey: ["platform", "today"] });
      onSuccess?.(data, vars, ...more);
    },
    ...rest,
  });
};

export const useRetryPlatformSaasCfdi = (
  options?: Omit<UseMutationOptions<void, Error, string>, "mutationFn">,
) => {
  const queryClient = useQueryClient();
  const { onSuccess, ...rest } = options ?? {};
  return useMutation({
    mutationFn: (cfdiId) => platformSaasCfdiApi.retry(cfdiId),
    onSuccess: (data, vars, ...more) => {
      void queryClient.invalidateQueries({ queryKey: platformSaasCfdiQueryKeys.all() });
      void queryClient.invalidateQueries({ queryKey: ["platform", "ar"] });
      void queryClient.invalidateQueries({ queryKey: ["platform", "today"] });
      onSuccess?.(data, vars, ...more);
    },
    ...rest,
  });
};

export const useRequeuePlatformSaasCfdiAfterOps = (
  options?: Omit<UseMutationOptions<void, Error, string>, "mutationFn">,
) => {
  const queryClient = useQueryClient();
  const { onSuccess, ...rest } = options ?? {};
  return useMutation({
    mutationFn: (cfdiId) => platformSaasCfdiApi.requeueAfterOps(cfdiId),
    onSuccess: (data, vars, ...more) => {
      void queryClient.invalidateQueries({ queryKey: platformSaasCfdiQueryKeys.all() });
      void queryClient.invalidateQueries({ queryKey: ["platform", "ar"] });
      void queryClient.invalidateQueries({ queryKey: ["platform", "today"] });
      onSuccess?.(data, vars, ...more);
    },
    ...rest,
  });
};

export const useResendPlatformSaasCfdi = (
  options?: Omit<UseMutationOptions<void, Error, string>, "mutationFn">,
) => {
  const { onSuccess, ...rest } = options ?? {};
  return useMutation({
    mutationFn: (cfdiId) => platformSaasCfdiApi.resend(cfdiId),
    onSuccess,
    ...rest,
  });
};

export const useRequestPlatformFiscalReceiver = (
  options?: Omit<UseMutationOptions<{ sentAt: string }, Error, string>, "mutationFn">,
) => {
  const { onSuccess, ...rest } = options ?? {};
  return useMutation({
    mutationFn: (accountId) => platformSaasCfdiApi.requestFiscalReceiver(accountId),
    onSuccess,
    ...rest,
  });
};

export const usePutPlatformFiscalReceiver = (
  options?: Omit<
    UseMutationOptions<
      Awaited<ReturnType<typeof platformSaasCfdiApi.putFiscalReceiver>>,
      Error,
      { accountId: string; input: PlatformFiscalReceiverInput }
    >,
    "mutationFn"
  >,
) => {
  const queryClient = useQueryClient();
  const { onSuccess, ...rest } = options ?? {};
  return useMutation({
    mutationFn: ({ accountId, input }) => platformSaasCfdiApi.putFiscalReceiver(accountId, input),
    onSuccess: (data, vars, ...more) => {
      void queryClient.invalidateQueries({
        queryKey: platformAccountQueryKeys.detail(vars.accountId),
      });
      void queryClient.invalidateQueries({ queryKey: ["platform", "ar"] });
      void queryClient.invalidateQueries({ queryKey: ["platform", "today"] });
      void queryClient.invalidateQueries({ queryKey: platformSaasCfdiQueryKeys.all() });
      onSuccess?.(data, vars, ...more);
    },
    ...rest,
  });
};
