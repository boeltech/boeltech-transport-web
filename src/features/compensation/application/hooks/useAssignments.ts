import { useMemo } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useDebounce } from "@shared/hooks";
import { compensationApi } from "../../infrastructure/compensationApi";
import { BATCH_PREVIEW_FRESHNESS, compensationQueryKeys } from "../../domain";
import { BATCH_ASSIGNMENT_MAX_EMPLOYEES } from "../../domain/enums";
import type {
  BatchTemplateAssignmentPayload,
  UpsertFixedAllowanceOverridePayload,
} from "../../domain/entities";

/** Prefijos de React Query en settlements (evitar import circular del barrel). */
const SETTLEMENTS_PREVIEW_KEY = ["settlements", "preview"] as const;
const SETTLEMENTS_WORKBENCH_KEY = ["settlements", "workbench"] as const;
const SETTLEMENTS_OPERATORS_KEY = ["settlements", "operators"] as const;
/** Lista de cortes y detalle de cada ritmo: de ahí sale «Próximo pago» (QA-64). */
const SETTLEMENTS_PAY_RUNS_KEY = ["settlements", "pay-runs"] as const;

export function useTemplateAssignments(params?: {
  templateId?: string;
  employeeId?: string;
  activeOn?: string;
  page?: number;
  pageSize?: number;
  enabled?: boolean;
}) {
  const { enabled = true, ...queryParams } = params ?? {};
  const hasScope = Boolean(
    queryParams.templateId || queryParams.employeeId || queryParams.activeOn,
  );

  return useQuery({
    queryKey: compensationQueryKeys.assignmentsList(queryParams),
    queryFn: () => compensationApi.listAssignments(queryParams),
    enabled: enabled && hasScope,
  });
}

export function useTemplateAssignment(
  id: string | null | undefined,
  options: { enabled?: boolean } = {},
) {
  const { enabled = true } = options;
  return useQuery({
    queryKey: compensationQueryKeys.assignmentDetail(id ?? ""),
    queryFn: () => compensationApi.getAssignment(id!),
    enabled: enabled && Boolean(id),
  });
}

/** CA-U4: lista de pagos ligados a una asignación. */
export function useAssignmentSettlements(
  assignmentId: string | null | undefined,
  options: { page?: number; pageSize?: number; enabled?: boolean } = {},
) {
  const { page = 1, pageSize = 20, enabled = true } = options;
  return useQuery({
    queryKey: compensationQueryKeys.assignmentSettlements(assignmentId ?? "", {
      page,
      pageSize,
    }),
    queryFn: () =>
      compensationApi.listAssignmentSettlements(assignmentId!, { page, pageSize }),
    enabled: enabled && Boolean(assignmentId),
  });
}

export const BATCH_ASSIGNMENT_PREVIEW_DEBOUNCE_MS = 300;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

type BatchPreviewParams = Required<
  Pick<
    BatchTemplateAssignmentPayload,
    "templateId" | "employeeIds" | "effectiveFrom" | "effectiveTo" | "closePreviousAssignment"
  >
>;

/** `reason` no entra: la vista previa lo ignora y no debe volver a pedirse al escribirlo. */
function toBatchPreviewParams(
  payload: BatchTemplateAssignmentPayload | null | undefined,
): BatchPreviewParams | null {
  if (!payload) return null;
  return {
    templateId: payload.templateId,
    employeeIds: [...new Set(payload.employeeIds)],
    effectiveFrom: payload.effectiveFrom,
    effectiveTo: payload.effectiveTo?.trim() ? payload.effectiveTo.trim() : null,
    closePreviousAssignment: payload.closePreviousAssignment ?? true,
  };
}

function canPreviewBatch(params: BatchPreviewParams | null): params is BatchPreviewParams {
  if (!params?.templateId) return false;
  const count = params.employeeIds.length;
  if (count === 0 || count > BATCH_ASSIGNMENT_MAX_EMPLOYEES) return false;
  if (!ISO_DATE.test(params.effectiveFrom)) return false;
  if (params.effectiveTo === null) return true;
  return ISO_DATE.test(params.effectiveTo) && params.effectiveTo >= params.effectiveFrom;
}

/** Misma regla que habilita la vista previa: fuera de ella, sus datos previos no aplican. */
export function isBatchPreviewPayloadReady(
  payload: BatchTemplateAssignmentPayload | null | undefined,
): boolean {
  return canPreviewBatch(toBatchPreviewParams(payload));
}

/**
 * Vista previa del lote en el servidor, con espera tras el último cambio.
 * Orientativa: si falla, el formulario sigue permitiendo confirmar.
 */
export function useBatchAssignmentPreview(
  payload: BatchTemplateAssignmentPayload | null | undefined,
  options: { enabled?: boolean } = {},
) {
  const { enabled = true } = options;
  const serialized = JSON.stringify(toBatchPreviewParams(payload));
  const debounced = useDebounce(serialized, BATCH_ASSIGNMENT_PREVIEW_DEBOUNCE_MS);
  const params = useMemo(
    () => JSON.parse(debounced) as BatchPreviewParams | null,
    [debounced],
  );
  const ready = canPreviewBatch(params);

  return useQuery({
    queryKey: compensationQueryKeys.assignmentBatchPreview(params ?? {}),
    queryFn: () => compensationApi.previewBatchAssignments(params!),
    enabled: enabled && ready,
    placeholderData: keepPreviousData,
    retry: false,
    ...BATCH_PREVIEW_FRESHNESS,
  });
}

export function useBatchCreateTemplateAssignments() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: BatchTemplateAssignmentPayload) =>
      compensationApi.batchCreateAssignments(payload),
    onSuccess: () => invalidateAfterAssignmentChange(queryClient),
  });
}

/** TEC-A C3 — Sheet F2 «Reemplazar el programado» (antes del lote). */
export function useCancelScheduledAssignment(
  /** `beforeReplace`: enseguida se crea la que la sustituye; el corte se recarga hasta entonces. */
  options: { beforeReplace?: boolean } = {},
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string | null }) =>
      compensationApi.cancelScheduledAssignment(id, { reason }),
    onSuccess: () =>
      invalidateAfterAssignmentChange(queryClient, {
        // Recargarlo a medio guardado daría un aviso falso de «el corte cambió» en «Armar corte».
        payRunsRefetchType: options.beforeReplace ? "none" : "active",
      }),
  });
}

/** TEC-A C2 — F3 ScheduledChangeSheet; expuesto ya desde F2 por el cliente API. */
export function useRescheduleAssignment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      effectiveFrom,
      reason,
    }: {
      id: string;
      effectiveFrom: string;
      reason?: string | null;
    }) => compensationApi.rescheduleAssignment(id, { effectiveFrom, reason }),
    onSuccess: () => invalidateAfterAssignmentChange(queryClient),
  });
}

/** Lista, detalle y vista previa cuelgan de `assignments()`; los conteos, de `templates()`. */
function invalidateAfterAssignmentChange(
  queryClient: ReturnType<typeof useQueryClient>,
  { payRunsRefetchType = "active" }: { payRunsRefetchType?: "active" | "none" } = {},
) {
  queryClient.invalidateQueries({ queryKey: compensationQueryKeys.assignments() });
  queryClient.invalidateQueries({ queryKey: compensationQueryKeys.templates() });
  // F2+F3: delete/update/batch de asignación afecta preview, workbench y Operadores
  queryClient.invalidateQueries({ queryKey: SETTLEMENTS_PREVIEW_KEY });
  queryClient.invalidateQueries({ queryKey: SETTLEMENTS_WORKBENCH_KEY });
  queryClient.invalidateQueries({ queryKey: SETTLEMENTS_OPERATORS_KEY });
  queryClient.invalidateQueries({
    queryKey: SETTLEMENTS_PAY_RUNS_KEY,
    refetchType: payRunsRefetchType,
  });
}

export function useFixedAllowanceOverrides(params?: {
  employeeId?: string;
  periodStart?: string;
  periodEnd?: string;
  enabled?: boolean;
}) {
  const { enabled = true, employeeId, periodStart, periodEnd } = params ?? {};
  const hasScope = Boolean(employeeId && periodStart && periodEnd);

  return useQuery({
    queryKey: compensationQueryKeys.allowanceOverridesList({
      employeeId,
      periodStart,
      periodEnd,
    }),
    queryFn: () =>
      compensationApi.listFixedAllowanceOverrides({
        employeeId: employeeId!,
        periodStart: periodStart!,
        periodEnd: periodEnd!,
      }),
    enabled: enabled && hasScope,
    // La llave no lleva versión de tarifa: al abrir otra, la lista en caché no trae sus fijos.
    staleTime: 0,
  });
}

export function useUpsertFixedAllowanceOverride() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: UpsertFixedAllowanceOverridePayload) =>
      compensationApi.upsertFixedAllowanceOverride(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: compensationQueryKeys.allowanceOverrides(),
      });
      // Misma Comp→Set que assign/activate: preview, workbench, Operadores
      queryClient.invalidateQueries({ queryKey: SETTLEMENTS_PREVIEW_KEY });
      queryClient.invalidateQueries({ queryKey: SETTLEMENTS_WORKBENCH_KEY });
      queryClient.invalidateQueries({ queryKey: SETTLEMENTS_OPERATORS_KEY });
    },
  });
}

