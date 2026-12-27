import type { QueryClient } from "@tanstack/react-query";
import { invalidateApprovalsRelatedQueries } from "@features/approvals/application";
import { settlementsQueryKeys } from "../domain";

/**
 * Liquidaciones, detalle, anticipos y bandeja.
 * Incluye fan-out al hub de aprobaciones (ADR-0099: recargar, no reintentar).
 */
export function invalidateSettlementQueries(
  queryClient: QueryClient,
  id?: string,
): void {
  if (id) {
    void queryClient.invalidateQueries({
      queryKey: settlementsQueryKeys.settlementDetail(id),
    });
  }
  void queryClient.invalidateQueries({
    queryKey: settlementsQueryKeys.settlements(),
  });
  void queryClient.invalidateQueries({
    queryKey: settlementsQueryKeys.advances(),
  });
  void queryClient.invalidateQueries({
    queryKey: settlementsQueryKeys.workbench(),
  });
  // Los cortes dicen qué falta por armar: cambian con cualquier alta, rechazo o cancelación.
  void queryClient.invalidateQueries({
    queryKey: settlementsQueryKeys.payRuns(),
  });
  void queryClient.invalidateQueries({
    queryKey: [...settlementsQueryKeys.all, "adjustment-context"],
  });
  void queryClient.invalidateQueries({
    queryKey: settlementsQueryKeys.operators(),
  });
  void queryClient.invalidateQueries({
    queryKey: settlementsQueryKeys.navBadges(),
  });
  invalidateApprovalsRelatedQueries(queryClient);
}
