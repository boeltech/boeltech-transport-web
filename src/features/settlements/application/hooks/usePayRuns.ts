import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { invalidateApprovalsRelatedQueries } from "@features/approvals/application";
import { settlementsApi } from "../../infrastructure/settlementsApi";
import { settlementsQueryKeys } from "../../domain";
import type { PayRunPeriod, PayRunWritePayload } from "../../domain/payRun";

/** Addendum ADR-0085 · F6: corridas abiertas (una por ritmo). */
export function usePayRuns(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: settlementsQueryKeys.payRuns(),
    queryFn: () => settlementsApi.listPayRuns(),
    enabled: options?.enabled ?? true,
  });
}

export function usePayRun(salaryPeriod: PayRunPeriod | null, payDate?: string) {
  return useQuery({
    queryKey: settlementsQueryKeys.payRun(salaryPeriod ?? "none", payDate),
    queryFn: () => {
      if (!salaryPeriod) throw new Error("Ritmo requerido");
      return settlementsApi.getPayRun(salaryPeriod, payDate);
    },
    enabled: salaryPeriod !== null,
  });
}

/** Anticipos entregados que C5 puede aplicar al armar la corrida. */
export function usePayRunOpenAdvances(enabled: boolean) {
  const params = { scope: "pay-run-open", pageSize: 100 };
  return useQuery({
    queryKey: settlementsQueryKeys.advancesList(params),
    queryFn: async () => {
      const [disbursed, partial] = await Promise.all([
        settlementsApi.listAdvances({
          status: "disbursed",
          page: 1,
          pageSize: params.pageSize,
        }),
        settlementsApi.listAdvances({
          status: "partially_applied",
          page: 1,
          pageSize: params.pageSize,
        }),
      ]);
      return [...disbursed.data, ...partial.data];
    },
    enabled,
  });
}

export type PayRunWriteMode = "create" | "review_and_pay";

/** Crear desde la corrida o «Revisar y pagar»; refresca todo Pagos al terminar. */
export function usePayRunWrite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      mode,
      salaryPeriod,
      payload,
      idempotencyKey,
    }: {
      mode: PayRunWriteMode;
      salaryPeriod: PayRunPeriod;
      payload: PayRunWritePayload;
      idempotencyKey: string;
    }) =>
      mode === "review_and_pay"
        ? settlementsApi.reviewAndPayPayRun(salaryPeriod, payload, idempotencyKey)
        : settlementsApi.createFromPayRun(salaryPeriod, payload, idempotencyKey),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: settlementsQueryKeys.all });
      invalidateApprovalsRelatedQueries(queryClient);
    },
  });
}
