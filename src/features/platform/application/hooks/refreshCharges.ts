import type { QueryClient } from "@tanstack/react-query";
import { platformQueryKeys } from "../../domain/entities";
import { externalComplementQueryKeys } from "../../domain/externalComplements";
import { platformSaasCfdiQueryKeys } from "../../domain/saasCfdi";

/** Cobranza, Hoy, Cuentas, fichas, comprobantes y complementos cuentan los mismos cobros. */
export function refreshCharges(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: platformQueryKeys.ar() });
  void queryClient.invalidateQueries({ queryKey: ["platform", "today"] });
  void queryClient.invalidateQueries({ queryKey: ["platform", "accounts"] });
  void queryClient.invalidateQueries({ queryKey: platformQueryKeys.tenants() });
  void queryClient.invalidateQueries({ queryKey: platformSaasCfdiQueryKeys.all() });
  void queryClient.invalidateQueries({ queryKey: externalComplementQueryKeys.all() });
}
