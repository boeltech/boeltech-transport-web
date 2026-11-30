import { useQuery } from "@tanstack/react-query";
import {
  platformCollectionsQueryKeys,
  type PlatformCollectionsListParams,
} from "../../domain/collections";
import { platformCollectionsApi } from "../../infrastructure/platformCollectionsApi";

/**
 * Cobranza (pedido consola-hoy-y-cobranza F2). Las claves cuelgan de `["platform", "ar"]`,
 * así que las mutaciones de cobros existentes (emitir, registrar pago, cobrar, anular) las refrescan.
 */
export const usePlatformCollectionsList = (params: PlatformCollectionsListParams) =>
  useQuery({
    queryKey: platformCollectionsQueryKeys.list(params),
    queryFn: () => platformCollectionsApi.list(params),
    staleTime: 15_000,
    placeholderData: (previous) => previous,
  });

export const usePlatformArCloseSummary = (periodKey: string | null, product: string | null) =>
  useQuery({
    queryKey: platformCollectionsQueryKeys.closeSummary(periodKey, product),
    queryFn: () => platformCollectionsApi.getCloseSummary(periodKey, product),
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });

export const usePlatformArAging = (product: string | null, tenantId: string | null) =>
  useQuery({
    queryKey: platformCollectionsQueryKeys.aging(product, tenantId),
    queryFn: () => platformCollectionsApi.getAging(product, tenantId),
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });

export const usePlatformArCounts = (filters: {
  periodKey?: string;
  tenantId?: string;
  product: string | null;
}) =>
  useQuery({
    queryKey: platformCollectionsQueryKeys.counts(filters),
    queryFn: () => platformCollectionsApi.getCounts(filters),
    staleTime: 15_000,
    placeholderData: (previous) => previous,
  });
