import { useQueries } from "@tanstack/react-query";
import type { CompensationTemplateListQuery } from "../../domain/entities";
import { compensationQueryKeys } from "../../domain";
import { compensationApi } from "../../infrastructure/compensationApi";

/** Segmentos Tar-Lista (mismo orden que la UI). */
export const TARIFF_LIST_SEGMENT_KEYS = [
  "current",
  "draft",
  "without_operators",
  "deactivated",
  "all",
] as const;

export type TariffListSegmentKey = (typeof TARIFF_LIST_SEGMENT_KEYS)[number];

export type TariffListSegmentCounts = Partial<Record<TariffListSegmentKey, number>>;

function segmentToListQuery(segment: TariffListSegmentKey): CompensationTemplateListQuery {
  switch (segment) {
    case "current":
      return { scope: "current" };
    case "draft":
      return { status: "draft" };
    case "without_operators":
      return { scope: "without_operators" };
    case "deactivated":
      return { status: "inactive", inactiveReason: "manual" };
    case "all":
      return {};
  }
}

/**
 * Conteos por segmento Tar-Lista (pageSize=1 → `pagination.total`).
 * TB5-P3-1 · artboard Operate-Tar-Lista.
 */
export function useTariffListSegmentCounts(search?: string): TariffListSegmentCounts {
  const trimmed = search?.trim() || undefined;
  const results = useQueries({
    queries: TARIFF_LIST_SEGMENT_KEYS.map((segment) => {
      const params: CompensationTemplateListQuery = {
        ...segmentToListQuery(segment),
        search: trimmed,
        page: 1,
        pageSize: 1,
      };
      return {
        queryKey: compensationQueryKeys.templatesList({ ...params }),
        queryFn: () => compensationApi.listTemplates(params),
        staleTime: 30_000,
      };
    }),
  });

  const counts: TariffListSegmentCounts = {};
  TARIFF_LIST_SEGMENT_KEYS.forEach((segment, index) => {
    const total = results[index]?.data?.pagination.total;
    if (typeof total === "number") counts[segment] = total;
  });
  return counts;
}

export function segmentCountLabel(
  label: string,
  count: number | undefined,
): string {
  if (count === undefined) return label;
  return `${label} ${count}`;
}
