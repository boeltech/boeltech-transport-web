import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SEND_ONCE } from "@shared/api/sendOnce";
import { invalidateApprovalsRelatedQueries } from "@features/approvals/application";
import { settlementsApi } from "../../infrastructure/settlementsApi";
import type { PayRunPaymentMethod } from "../../domain/payRun";
import type { SettlementBatchActionResult } from "../../domain/settlementBatch";
import type { SettlementPaySchedule } from "../../domain/entities";
import { settlementsQueryKeys } from "../../domain/settlementsQueryKeys";

/** Un bloque de «Registrar pago» (D6): una forma de pago con su referencia y fecha. */
export interface PayRunRegisterBlock {
  readonly method: PayRunPaymentMethod;
  readonly settlementIds: readonly string[];
  readonly reference: string;
  /** ISO 8601 con zona; nunca futura (el API lo valida). */
  readonly disbursedAt: string;
}

export interface PayRunRegisterResult {
  readonly method: PayRunPaymentMethod;
  readonly result: SettlementBatchActionResult;
}

export class PayRunRevisionMissingError extends Error {
  constructor() {
    super("PAY_RUN_REVISION_MISSING");
  }
}

/**
 * `approval_revision` de los pagos autorizados de la corrida (ADR-0099).
 * A1-T (TL-2): se busca por cada `pay_run_date` que traen los pagos, no solo por la
 * fecha de la corrida: tras cambiar el día de pago pueden diferir.
 */
async function revisionsForPayRun(payDates: readonly string[]): Promise<Map<string, string>> {
  const revisions = new Map<string, string>();
  for (const payDate of new Set(payDates)) {
    await collectRevisions(payDate, revisions);
  }
  return revisions;
}

async function collectRevisions(payDate: string, revisions: Map<string, string>): Promise<void> {
  let page = 1;
  for (;;) {
    const result = await settlementsApi.listSettlements({
      payRunDate: payDate,
      status: "approved",
      page,
      pageSize: 100,
    });
    for (const settlement of result.data) {
      if (settlement.approvalRevision) revisions.set(settlement.id, settlement.approvalRevision);
    }
    if (page >= result.pagination.totalPages) break;
    page += 1;
  }
}

/**
 * Registrar pago desde la corrida (addendum ADR-0085 F7, D6): un `batch/disburse`
 * por forma de pago, con `references` de su método (F4).
 */
export function usePayRunRegister() {
  const queryClient = useQueryClient();
  return useMutation({
    ...SEND_ONCE,
    mutationFn: async (input: {
      payDate: string;
      /** Fechas guardadas en los pagos a registrar (A1-T). */
      payRunDates?: readonly string[];
      blocks: readonly PayRunRegisterBlock[];
    }): Promise<PayRunRegisterResult[]> => {
      const revisions = await revisionsForPayRun([input.payDate, ...(input.payRunDates ?? [])]);
      const results: PayRunRegisterResult[] = [];
      for (const block of input.blocks) {
        if (block.settlementIds.length === 0) continue;
        const expectedRevisions: Record<string, string> = {};
        for (const id of block.settlementIds) {
          const revision = revisions.get(id);
          if (!revision) throw new PayRunRevisionMissingError();
          expectedRevisions[id] = revision;
        }
        const result = await settlementsApi.batchDisburseSettlements({
          settlementIds: block.settlementIds,
          references: { [block.method]: block.reference.trim() },
          disbursedAt: block.disbursedAt,
          expectedRevisions,
        });
        results.push({ method: block.method, result });
      }
      return results;
    },
    onSettled: () => {
      invalidateApprovalsRelatedQueries(queryClient);
      void queryClient.invalidateQueries({ queryKey: settlementsQueryKeys.all });
    },
  });
}

/** Historial de corridas (D7). */
export function usePayRunHistory(limit = 20) {
  return useQuery({
    queryKey: [...settlementsQueryKeys.payRuns(), "history", limit] as const,
    queryFn: () => settlementsApi.listPayRunHistory(limit),
  });
}

/** Guardar el día de pago por ritmo (D3). */
export function useUpdatePaySchedule() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (schedule: SettlementPaySchedule) => settlementsApi.updatePaySchedule(schedule),
    onSuccess: () => {
      invalidateApprovalsRelatedQueries(queryClient);
      void queryClient.invalidateQueries({ queryKey: settlementsQueryKeys.all });
    },
  });
}
