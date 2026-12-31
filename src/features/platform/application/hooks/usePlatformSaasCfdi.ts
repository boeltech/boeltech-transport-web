import { useMutation, useQuery, useQueryClient, type UseMutationOptions } from "@tanstack/react-query";
import { SEND_ONCE } from "@shared/api/sendOnce";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { platformAccountQueryKeys } from "../../domain/accounts";
import type { PlatformSaasCfdiCloseExternalInput } from "../../domain/externalClose";
import {
  platformSaasCfdiQueryKeys,
  type PlatformEmitterUpdateInput,
  type PlatformFiscalReceiverInput,
  type PlatformSaasCfdiCancelRetryResult,
  type PlatformSaasCfdiReleaseInput,
} from "../../domain/saasCfdi";
import { platformSaasCfdiApi } from "../../infrastructure/platformSaasCfdiApi";
import { refreshCharges } from "./refreshCharges";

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
    ...SEND_ONCE,
  });
};

export const useRetryPlatformSaasCfdiCancellation = (
  options?: Omit<
    UseMutationOptions<PlatformSaasCfdiCancelRetryResult, Error, string>,
    "mutationFn"
  >,
) => {
  const queryClient = useQueryClient();
  const { onSuccess, onError, ...rest } = options ?? {};
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: platformSaasCfdiQueryKeys.all() });
    void queryClient.invalidateQueries({ queryKey: ["platform", "ar"] });
    void queryClient.invalidateQueries({ queryKey: ["platform", "today"] });
  };
  return useMutation({
    mutationFn: (cfdiId) => platformSaasCfdiApi.retryCancellation(cfdiId),
    onSuccess: (data, vars, ...more) => {
      refresh();
      onSuccess?.(data, vars, ...more);
    },
    onError: (error, vars, ...more) => {
      // La factura ya cambió de estado: lo que muestra la pantalla está vencido.
      if (isApiError(error) && error.code === "SAAS_CFDI_CANCEL_RETRY_NOT_APPLICABLE") refresh();
      onError?.(error, vars, ...more);
    },
    ...rest,
    ...SEND_ONCE,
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
    ...SEND_ONCE,
  });
};

/** Se lee cada vez que se abre la hoja: el pago y sus complementos pueden haber cambiado. */
export const usePlatformExternalClosePreview = (cfdiId: string) =>
  useQuery({
    queryKey: platformSaasCfdiQueryKeys.externalClose(cfdiId),
    queryFn: () => platformSaasCfdiApi.getExternalClose(cfdiId),
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });

export const useCheckPlatformExternalClose = () =>
  useMutation({
    ...SEND_ONCE,
    mutationFn: ({ cfdiId, receiverRfc }: { cfdiId: string; receiverRfc: string }) =>
      platformSaasCfdiApi.checkExternalClose(cfdiId, receiverRfc),
  });

export const useClosePlatformSaasCfdiExternally = () => {
  const queryClient = useQueryClient();
  return useMutation({
    ...SEND_ONCE,
    mutationFn: ({ cfdiId, input }: { cfdiId: string; input: PlatformSaasCfdiCloseExternalInput }) =>
      platformSaasCfdiApi.closeExternal(cfdiId, input),
    onSuccess: () => refreshCharges(queryClient),
    onError: (error) => {
      // Un 409 dice que la factura ya no está como se ve en pantalla, salvo si el folio está repetido.
      if (
        isApiError(error) &&
        error.status === 409 &&
        error.code !== "SAAS_CFDI_EXTERNAL_UUID_IN_USE"
      ) {
        refreshCharges(queryClient);
      }
    },
  });
};

export const useReleasePlatformSaasCfdi = () => {
  const queryClient = useQueryClient();
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: platformSaasCfdiQueryKeys.all() });
    void queryClient.invalidateQueries({ queryKey: ["platform", "ar"] });
    void queryClient.invalidateQueries({ queryKey: ["platform", "today"] });
    void queryClient.invalidateQueries({ queryKey: ["platform", "accounts"] });
  };
  return useMutation({
    ...SEND_ONCE,
    mutationFn: ({ cfdiId, input }: { cfdiId: string; input: PlatformSaasCfdiReleaseInput }) =>
      platformSaasCfdiApi.release(cfdiId, input),
    onSuccess: refresh,
    onError: (error) => {
      // Un 409 dice que la factura ya no está como se ve en pantalla.
      if (isApiError(error) && error.status === 409) refresh();
    },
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
        queryKey: platformAccountQueryKeys.detailAll(vars.accountId),
      });
      void queryClient.invalidateQueries({ queryKey: ["platform", "ar"] });
      void queryClient.invalidateQueries({ queryKey: ["platform", "today"] });
      void queryClient.invalidateQueries({ queryKey: platformSaasCfdiQueryKeys.all() });
      onSuccess?.(data, vars, ...more);
    },
    ...rest,
  });
};
