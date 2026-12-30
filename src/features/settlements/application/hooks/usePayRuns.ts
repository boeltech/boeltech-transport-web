import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SEND_ONCE } from "@shared/api/sendOnce";
import { invalidateApprovalsRelatedQueries } from "@features/approvals/application";
import { settlementsApi } from "../../infrastructure/settlementsApi";
import { settlementsQueryKeys } from "../../domain";
import type { DriverAdvance } from "../../domain/entities";
import type { AdvanceStatus } from "../../domain/enums";
import type { PayRunPeriod, PayRunWritePayload } from "../../domain/payRun";

/** Addendum ADR-0085 · F6: corridas abiertas (una por ritmo). */
export function usePayRuns(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: settlementsQueryKeys.payRuns(),
    queryFn: () => settlementsApi.listPayRuns(),
    enabled: options?.enabled ?? true,
  });
}

export function usePayRun(
  salaryPeriod: PayRunPeriod | null,
  payDate?: string,
  /** «Armar corte» pide datos frescos al abrir: de ellos sale la capacidad del anticipo. */
  options?: { refreshOnOpen?: boolean },
) {
  return useQuery({
    queryKey: settlementsQueryKeys.payRun(salaryPeriod ?? "none", payDate),
    queryFn: () => {
      if (!salaryPeriod) throw new Error("Ritmo requerido");
      return settlementsApi.getPayRun(salaryPeriod, payDate);
    },
    enabled: salaryPeriod !== null,
    ...(options?.refreshOnOpen ? { refetchOnMount: "always" as const } : {}),
  });
}

const ADVANCES_PAGE_SIZE = 100;

/**
 * Todos los anticipos de un estado. El orden del API admite empates entre páginas: si
 * faltan filas respecto de `total` falla, para no enviar un pago sin su descuento.
 */
async function collectAdvances(status: AdvanceStatus): Promise<DriverAdvance[]> {
  const byId = new Map<string, DriverAdvance>();
  let page = 1;
  for (;;) {
    const result = await settlementsApi.listAdvances({
      status,
      page,
      pageSize: ADVANCES_PAGE_SIZE,
    });
    for (const advance of result.data) byId.set(advance.id, advance);
    if (page >= result.pagination.totalPages) {
      if (byId.size < result.pagination.total) {
        throw new Error("La lista de anticipos llegó incompleta");
      }
      return [...byId.values()];
    }
    page += 1;
  }
}

/** Anticipos entregados que la corrida puede descontar; siempre frescos al abrir. */
export function usePayRunOpenAdvances(enabled: boolean) {
  return useQuery({
    queryKey: settlementsQueryKeys.advancesList({ scope: "pay-run-open" }),
    queryFn: async () => {
      const [disbursed, partial] = await Promise.all([
        collectAdvances("disbursed"),
        collectAdvances("partially_applied"),
      ]);
      return [
        ...new Map(
          [...disbursed, ...partial].map((advance) => [advance.id, advance]),
        ).values(),
      ];
    },
    enabled,
    // `enabled` cambia después de montar: solo un dato vencido se vuelve a pedir.
    staleTime: 0,
  });
}

export type PayRunWriteMode = "create" | "review_and_pay";

/** Crear desde la corrida o «Revisar y pagar»; refresca todo Pagos al terminar. */
export function usePayRunWrite() {
  const queryClient = useQueryClient();
  return useMutation({
    ...SEND_ONCE,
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
