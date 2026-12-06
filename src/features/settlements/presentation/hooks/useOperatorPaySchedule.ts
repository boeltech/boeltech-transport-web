import { useMemo } from "react";
import { useQueries } from "@tanstack/react-query";
import { useSettlementSettings } from "../../application/hooks/useSettlementSettings";
import { usePayRuns } from "../../application/hooks/usePayRuns";
import { settlementsQueryKeys } from "../../domain";
import { settlementsApi } from "../../infrastructure/settlementsApi";
import type { PayRunDetail } from "../../domain/payRun";
import { buildOperatorPaySchedule, type OperatorPaySchedule } from "../utils/operatorPaySchedule";

/**
 * «Próximo pago» y «Adeuda desde» por operador, de las corridas abiertas (D15).
 * Con el flag de corridas apagado no pide nada y `enabled` es `false`.
 */
export function useOperatorPaySchedule(): {
  enabled: boolean;
  isLoading: boolean;
  /** Alguna corrida no cargó: mejor no mostrar columnas que digan «Al día» sin saberlo. */
  failed: boolean;
  schedule: Map<string, OperatorPaySchedule>;
} {
  const settings = useSettlementSettings();
  const enabled = settings.data?.payRunsEnabled === true;
  const runsQuery = usePayRuns({ enabled });
  const runs = useMemo(() => (enabled ? runsQuery.data ?? [] : []), [enabled, runsQuery.data]);
  const details = useQueries({
    queries: runs.map((run) => ({
      queryKey: settlementsQueryKeys.payRun(run.salaryPeriod),
      queryFn: () => settlementsApi.getPayRun(run.salaryPeriod),
    })),
  });
  const loaded = details.map((q) => q.data).filter((d): d is PayRunDetail => Boolean(d));
  // Pocas corridas y pocos operadores: se arma en cada render sin memo.
  const schedule = buildOperatorPaySchedule(loaded);
  return {
    enabled,
    isLoading: enabled && (runsQuery.isLoading || details.some((q) => q.isLoading)),
    failed: enabled && (runsQuery.isError || details.some((q) => q.isError)),
    schedule,
  };
}
