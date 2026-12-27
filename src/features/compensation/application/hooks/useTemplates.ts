import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { compensationApi } from "../../infrastructure/compensationApi";
import { COMPENSATION_ERROR_CODES } from "../../domain/enums";
import { compensationQueryKeys } from "../../domain";
import type {
  ActivateCompensationTemplatePayload,
  CompensationTemplateListQuery,
  CreateCompensationTemplatePayload,
  ReplaceTemplateConfigurationPayload,
  TemplateVersionPreviewPayload,
  UpdateCompensationTemplatePayload,
} from "../../domain/entities";

/** Prefijos de React Query en settlements (evitar import circular del barrel). */
const SETTLEMENTS_PREVIEW_KEY = ["settlements", "preview"] as const;
const SETTLEMENTS_WORKBENCH_KEY = ["settlements", "workbench"] as const;
const SETTLEMENTS_OPERATORS_KEY = ["settlements", "operators"] as const;
/** Lista de cortes y detalle de cada ritmo: de ahí sale «Próximo pago» (QA-64). */
const SETTLEMENTS_PAY_RUNS_KEY = ["settlements", "pay-runs"] as const;

function invalidateTemplateFamily(
  queryClient: ReturnType<typeof useQueryClient>,
  templateId: string,
) {
  queryClient.invalidateQueries({ queryKey: compensationQueryKeys.templates() });
  queryClient.invalidateQueries({
    queryKey: compensationQueryKeys.templateDetail(templateId),
  });
  queryClient.invalidateQueries({
    queryKey: compensationQueryKeys.templateVersions(templateId),
  });
  queryClient.invalidateQueries({
    queryKey: [...compensationQueryKeys.templates(), "activity", templateId],
  });
}

/** Activate/deactivate cambian payability → preview, workbench, Operadores y cortes. */
function invalidateSettlementsAfterTemplateLifecycleChange(
  queryClient: ReturnType<typeof useQueryClient>,
) {
  queryClient.invalidateQueries({ queryKey: SETTLEMENTS_PREVIEW_KEY });
  queryClient.invalidateQueries({ queryKey: SETTLEMENTS_WORKBENCH_KEY });
  queryClient.invalidateQueries({ queryKey: SETTLEMENTS_OPERATORS_KEY });
  queryClient.invalidateQueries({ queryKey: SETTLEMENTS_PAY_RUNS_KEY });
}

export function useCompensationTemplates(
  params?: CompensationTemplateListQuery,
  options: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: compensationQueryKeys.templatesList(params ? { ...params } : undefined),
    queryFn: () => compensationApi.listTemplates(params),
    enabled: options.enabled ?? true,
  });
}

export function useCompensationTemplate(id: string | undefined) {
  return useQuery({
    queryKey: compensationQueryKeys.templateDetail(id ?? ""),
    queryFn: () => compensationApi.getTemplateById(id!),
    enabled: Boolean(id),
  });
}

/**
 * `keepPrevious`: al cambiar de id (otra versión pasa a ser la fila) se sigue mostrando la
 * lista anterior mientras carga la nueva.
 */
export function useTemplateVersions(
  id: string | undefined,
  enabled = true,
  options: { keepPrevious?: boolean } = {},
) {
  return useQuery({
    queryKey: compensationQueryKeys.templateVersions(id ?? ""),
    queryFn: () => compensationApi.listTemplateVersions(id!),
    enabled: Boolean(id) && enabled,
    placeholderData: options.keepPrevious ? keepPreviousData : undefined,
  });
}

export function useTemplateActivity(
  id: string | undefined,
  params?: { page?: number; pageSize?: number },
  enabled = true,
) {
  return useQuery({
    queryKey: compensationQueryKeys.templateActivity(id ?? "", params),
    queryFn: () => compensationApi.listTemplateActivity(id!, params),
    enabled: Boolean(id) && enabled,
  });
}

export function useCreateCompensationTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateCompensationTemplatePayload) =>
      compensationApi.createTemplate(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: compensationQueryKeys.templates() });
    },
  });
}

export function useUpdateCompensationTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: UpdateCompensationTemplatePayload & { id: string }) =>
      compensationApi.updateTemplate(id, payload),
    onSuccess: (_, variables) => {
      invalidateTemplateFamily(queryClient, variables.id);
    },
    onError: (error, variables) => {
      if (
        isApiError(error) &&
        error.code === COMPENSATION_ERROR_CODES.TEMPLATE_CONFIG_LOCKED
      ) {
        invalidateTemplateFamily(queryClient, variables.id);
      }
    },
  });
}

export function useReplaceTemplateConfiguration() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: ReplaceTemplateConfigurationPayload;
    }) => compensationApi.replaceTemplateConfiguration(id, payload),
    onSuccess: (_, variables) => {
      invalidateTemplateFamily(queryClient, variables.id);
    },
  });
}

export function useActivateCompensationTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: ActivateCompensationTemplatePayload & { id: string }) =>
      compensationApi.activateTemplate(id, payload),
    onSuccess: (template) => {
      invalidateTemplateFamily(queryClient, template.id);
      if (template.familyId !== template.id) {
        invalidateTemplateFamily(queryClient, template.familyId);
      }
      invalidateSettlementsAfterTemplateLifecycleChange(queryClient);
    },
  });
}

/** Operadores que se quedan sin tarifa al desactivar en `on` (PRD D14). */
export function useTemplateDeactivationImpact(
  id: string | undefined,
  on: string,
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: compensationQueryKeys.templateDeactivationImpact(id ?? "", on),
    queryFn: () => compensationApi.getDeactivationImpact(id!, on),
    enabled: Boolean(id) && (options?.enabled ?? true),
    staleTime: 0,
  });
}

export function useDeactivateCompensationTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => compensationApi.deactivateTemplate(id),
    onSuccess: (template) => {
      invalidateTemplateFamily(queryClient, template.id);
      invalidateSettlementsAfterTemplateLifecycleChange(queryClient);
    },
  });
}

export function useCreateCompensationTemplateVersion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => compensationApi.createTemplateVersion(id),
    onSuccess: (result, sourceId) => {
      invalidateTemplateFamily(queryClient, sourceId);
      invalidateTemplateFamily(queryClient, result.id);
    },
  });
}

/** TEC-B C6 · vista previa borrador vs tarifa en uso (mutation: cada Probar es on-demand). */
export function usePreviewCompensationTemplateVersion() {
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: { id: string } & TemplateVersionPreviewPayload) =>
      compensationApi.previewTemplateVersion(id, payload),
  });
}

export function useDeleteCompensationTemplate() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => compensationApi.deleteTemplate(id),
    onSuccess: (_, id) => {
      // Las versiones de la borrada darían 404 al invalidar el prefijo.
      queryClient.removeQueries({
        queryKey: compensationQueryKeys.templateVersions(id),
        exact: true,
      });
      queryClient.invalidateQueries({ queryKey: compensationQueryKeys.templates() });
    },
  });
}
