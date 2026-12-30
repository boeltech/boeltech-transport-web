/**
 * Quién puede cambiar depende de lo que otros guarden: la vista previa del lote se pide de nuevo
 * al abrir la hoja y al volver a la ventana (ST-15).
 */
export const BATCH_PREVIEW_FRESHNESS = {
  staleTime: 0,
  refetchOnMount: "always",
  refetchOnWindowFocus: "always",
} as const;

export const compensationQueryKeys = {
  all: ["compensation"] as const,
  templates: () => [...compensationQueryKeys.all, "templates"] as const,
  templatesList: (params?: Record<string, unknown>) =>
    [...compensationQueryKeys.templates(), "list", params] as const,
  templateDetail: (id: string) =>
    [...compensationQueryKeys.templates(), "detail", id] as const,
  templateVersions: (id: string) =>
    [...compensationQueryKeys.templates(), "versions", id] as const,
  templateDeactivationImpact: (id: string, on: string) =>
    [...compensationQueryKeys.templates(), "deactivation-impact", id, on] as const,
  templateActivity: (id: string, params?: Record<string, unknown>) =>
    [...compensationQueryKeys.templates(), "activity", id, params] as const,
  corridors: () => [...compensationQueryKeys.all, "corridors"] as const,
  corridorsList: (params?: Record<string, unknown>) =>
    [...compensationQueryKeys.corridors(), "list", params] as const,
  corridorsDuplicateCatalog: () =>
    [...compensationQueryKeys.corridors(), "duplicate-catalog"] as const,
  corridorDetail: (id: string) =>
    [...compensationQueryKeys.corridors(), "detail", id] as const,
  frequentCityPairs: (params?: Record<string, unknown>) =>
    [...compensationQueryKeys.all, "frequent-city-pairs", params] as const,
  assignments: () => [...compensationQueryKeys.all, "assignments"] as const,
  assignmentsList: (params?: Record<string, unknown>) =>
    [...compensationQueryKeys.assignments(), "list", params] as const,
  assignmentDetail: (id: string) =>
    [...compensationQueryKeys.assignments(), "detail", id] as const,
  assignmentSettlements: (id: string, params?: Record<string, unknown>) =>
    [...compensationQueryKeys.assignments(), "settlements", id, params] as const,
  assignmentBatchPreviews: () =>
    [...compensationQueryKeys.assignments(), "batch-preview"] as const,
  assignmentBatchPreview: (params: Record<string, unknown>) =>
    [...compensationQueryKeys.assignmentBatchPreviews(), params] as const,
  allowanceOverrides: () => [...compensationQueryKeys.all, "allowance-overrides"] as const,
  allowanceOverridesList: (params?: Record<string, unknown>) =>
    [...compensationQueryKeys.allowanceOverrides(), "list", params] as const,
};
