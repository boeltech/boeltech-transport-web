import { useMemo } from "react";
import { getTodayString } from "@shared/utils/dateUtils";
import {
  useBatchAssignmentPreview,
  useCompensationTemplates,
} from "@features/compensation/application/hooks";

/**
 * CA-U3: «Se puede cambiar desde» without opening the Sheet.
 * Reuses batch preview suggestedEffectiveFrom for the first active payable tariff.
 */
export function useOperatorChangeFromHint(
  employeeId: string | null | undefined,
  options: { enabled?: boolean; preferredTemplateId?: string | null } = {},
) {
  const { enabled = true, preferredTemplateId } = options;
  const today = getTodayString();
  const templatesQuery = useCompensationTemplates(
    { groupBy: "family", status: "active", page: 1, pageSize: 100 },
    { enabled: enabled && Boolean(employeeId) },
  );
  const activeTemplates = (templatesQuery.data?.data ?? []).filter(
    (tpl) => tpl.status === "active",
  );
  const probeTemplateId =
    (preferredTemplateId &&
    activeTemplates.some((tpl) => tpl.id === preferredTemplateId)
      ? preferredTemplateId
      : activeTemplates[0]?.id) ?? "";

  const preview = useBatchAssignmentPreview(
    employeeId && probeTemplateId
      ? {
          templateId: probeTemplateId,
          employeeIds: [employeeId],
          effectiveFrom: today,
          closePreviousAssignment: true,
        }
      : null,
    { enabled: enabled && Boolean(employeeId) && Boolean(probeTemplateId) },
  );

  const suggested = useMemo(() => {
    if (!employeeId) return null;
    const row = preview.data?.employees.find((e) => e.employeeId === employeeId);
    return row?.suggestedEffectiveFrom ?? (preview.isSuccess ? today : null);
  }, [employeeId, preview.data, preview.isSuccess, today]);

  return {
    suggestedFrom: suggested,
    isLoading:
      (enabled && Boolean(employeeId) && templatesQuery.isLoading) ||
      (Boolean(probeTemplateId) && preview.isFetching && !suggested),
    hasActiveTariffs: activeTemplates.length > 0,
  };
}
