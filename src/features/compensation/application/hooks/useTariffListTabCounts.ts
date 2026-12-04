import { useCompensationTemplates } from "./useTemplates";
import { useCorridorTariffs } from "./useCorridors";

/**
 * Totales de catálogo (NL6) para tabs Tarifas / Rutas.
 * Query ligera `pageSize: 1` — inventario total, no el filtro de la tabla.
 */
export function useTariffListTabCounts() {
  const { data: tariffsCatalog } = useCompensationTemplates({
    groupBy: "family",
    page: 1,
    pageSize: 1,
  });
  const { data: routesCatalog } = useCorridorTariffs({
    page: 1,
    pageSize: 1,
  });

  return {
    tariffsCount: tariffsCatalog?.pagination.total,
    routesCount: routesCatalog?.pagination.total,
  };
}
