import { useQuery } from "@tanstack/react-query";
import { settlementsApi } from "../../infrastructure/settlementsApi";
import { settlementsQueryKeys } from "../../domain";
import type { OperatorPaymentReadiness } from "../../domain/entities";

const FICHA_PAGE_SIZE = 100;

/**
 * TB3-P3-4: resuelve `?ficha=` sin tope artificial de 100.
 * Pagina `attention=all` hasta encontrar el operador o agotar páginas.
 */
export async function fetchOperatorByIdForFicha(
  employeeId: string,
): Promise<OperatorPaymentReadiness | null> {
  let page = 1;
  let totalPages = 1;
  do {
    const result = await settlementsApi.listOperators({
      attention: "all",
      page,
      pageSize: FICHA_PAGE_SIZE,
    });
    const found = result.data.find((row) => row.employeeId === employeeId);
    if (found) return found;
    totalPages = Math.max(1, result.pagination.totalPages);
    page += 1;
  } while (page <= totalPages);
  return null;
}

export function useOperatorFichaLookup(employeeId: string | null) {
  return useQuery({
    queryKey: settlementsQueryKeys.operatorsList({
      attention: "all",
      page: 0,
      pageSize: FICHA_PAGE_SIZE,
      fichaEmployeeId: employeeId ?? "",
    }),
    queryFn: () => {
      if (!employeeId) throw new Error("employeeId requerido");
      return fetchOperatorByIdForFicha(employeeId);
    },
    enabled: Boolean(employeeId),
  });
}
