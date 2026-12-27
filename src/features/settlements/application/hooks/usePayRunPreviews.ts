import { useMemo } from "react";
import { queryOptions, useQueries, useQuery, type UseQueryResult } from "@tanstack/react-query";
import { settlementsApi } from "../../infrastructure/settlementsApi";
import { settlementsQueryKeys } from "../../domain";
import type { PayRunOperator, PayRunPeriod } from "../../domain/payRun";
import type {
  PayRunLineAdjustment,
  PayRunOperatorPreview,
} from "../../domain/payRunAdjustments";

interface PreviewRequest {
  salaryPeriod: PayRunPeriod;
  payDate: string;
  employeeId: string;
  lineAdjustments: readonly PayRunLineAdjustment[];
}

/**
 * Los ajustes van en la llave: una respuesta que llega tarde queda en la suya y nunca se
 * muestra como la de otros ajustes. Se vuelve a pedir cuando la página recarga el corte.
 */
function previewOptions(request: PreviewRequest) {
  return queryOptions({
    queryKey: settlementsQueryKeys.payRunPreview(request),
    queryFn: () =>
      settlementsApi.previewPayRunOperator(
        request.salaryPeriod,
        request.employeeId,
        request.payDate,
        request.lineAdjustments,
      ),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

interface PreviewState extends PayRunOperatorPreview {
  readonly fetching: boolean;
}

function toPreviewStates(results: UseQueryResult<PayRunOperator, Error>[]): PreviewState[] {
  return results.map(({ data, isError, isFetching }) => ({
    // Un recálculo con error cuenta como error aunque quede el importe anterior.
    status: isError && !isFetching ? "error" : data ? "ready" : "loading",
    operator: data,
    fetching: isFetching,
  }));
}

/** Importes del API para los operadores ajustados que ya están en el corte. */
export function usePayRunOperatorPreviews(
  salaryPeriod: PayRunPeriod,
  payDate: string | undefined,
  operators: ReadonlyArray<{
    employeeId: string;
    lineAdjustments: readonly PayRunLineAdjustment[];
  }>,
): { previews: ReadonlyMap<string, PayRunOperatorPreview>; fetching: boolean } {
  const states = useQueries({
    queries: payDate
      ? operators.map((operator) => previewOptions({ salaryPeriod, payDate, ...operator }))
      : [],
    combine: toPreviewStates,
  });
  return useMemo(
    () => ({
      previews: new Map(
        operators.flatMap(({ employeeId }, index) => {
          const state = states[index];
          return state ? [[employeeId, state] as const] : [];
        }),
      ),
      fetching: states.some((state) => state.fetching),
    }),
    [operators, states],
  );
}

/** Vista previa de lo que se está escribiendo en «Ajustar». `null` = no hace falta pedirla. */
export function usePayRunOperatorPreview(request: PreviewRequest | null) {
  return useQuery({
    ...previewOptions(
      request ?? { salaryPeriod: "weekly", payDate: "", employeeId: "", lineAdjustments: [] },
    ),
    enabled: request !== null,
  });
}
