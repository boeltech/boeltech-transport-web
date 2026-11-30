import { useQuery } from "@tanstack/react-query";
import { platformTodayQueryKeys } from "../../domain/today";
import { platformTodayApi } from "../../infrastructure/platformTodayApi";

/** Hoy (pedido consola-hoy-y-cobranza F1): GET /platform/today con el alcance del operador. */
export const usePlatformToday = (product: string | null) =>
  useQuery({
    queryKey: platformTodayQueryKeys.today(product),
    queryFn: () => platformTodayApi.getToday(product),
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });
