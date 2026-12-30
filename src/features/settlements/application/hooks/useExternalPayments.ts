import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SEND_ONCE } from "@shared/api/sendOnce";
import { usePermissions } from "@shared/permissions";
import { settlementsQueryKeys } from "../../domain/settlementsQueryKeys";
import type { MarkTripsPaidOutsideInput } from "../../domain/externalPayments";
import {
  settlementsApi,
  type ListExternalTripPaymentsParams,
} from "../../infrastructure/settlementsApi";
import { useSettlementSettings } from "./useSettlementSettings";

/** `isSupported: false` = API anterior o ajustes sin leer: no se ofrece nada de «pagado fuera». */
export function useExternalPaymentAccess(): { isSupported: boolean; canDeclare: boolean } {
  const { data } = useSettlementSettings();
  return {
    isSupported: data?.viewerCanDeclareExternalPayment !== undefined,
    canDeclare: data?.viewerCanDeclareExternalPayment === true,
  };
}

export function useExternalTripPayments(
  params: ListExternalTripPaymentsParams & { enabled?: boolean } = {},
) {
  const { enabled = true, ...queryParams } = params;
  const { hasPermission } = usePermissions();
  return useQuery({
    queryKey: settlementsQueryKeys.externalTrips(queryParams),
    queryFn: () => settlementsApi.listExternalTripPayments(queryParams),
    enabled: enabled && hasPermission("settlements", "read"),
    staleTime: 30_000,
  });
}

export function useExternalTripCandidates(employeeId: string, enabled: boolean) {
  return useQuery({
    queryKey: settlementsQueryKeys.externalTripCandidates(employeeId),
    queryFn: () => settlementsApi.listExternalTripCandidates(employeeId),
    enabled: enabled && Boolean(employeeId),
    staleTime: 0,
  });
}

/** Marcar o deshacer cambia Pagos, contadores, corte y vistas previas a la vez. */
function useExternalPaymentMutation<TInput, TResult>(
  mutationFn: (input: TInput) => Promise<TResult>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    ...SEND_ONCE,
    mutationFn,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: settlementsQueryKeys.all });
    },
  });
}

export function useMarkTripsPaidOutside() {
  return useExternalPaymentMutation((input: MarkTripsPaidOutsideInput) =>
    settlementsApi.markTripsPaidOutside(input),
  );
}

export function useVoidExternalTripPayment() {
  return useExternalPaymentMutation((id: string) => settlementsApi.voidExternalTripPayment(id));
}

export function useVoidExternalPeriodDeclaration() {
  return useExternalPaymentMutation((id: string) =>
    settlementsApi.voidExternalPeriodDeclaration(id),
  );
}
