import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  platformProductScopeQueryKeys,
  type PlatformOperatorPreferences,
} from "../../domain/productScope";
import { platformProductsApi } from "../../infrastructure/platformProductsApi";

export const usePlatformProducts = () =>
  useQuery({
    queryKey: platformProductScopeQueryKeys.products(),
    queryFn: () => platformProductsApi.listProducts(),
    staleTime: 3_600_000,
    retry: false,
  });

export const usePlatformOperatorPreferences = () =>
  useQuery({
    queryKey: platformProductScopeQueryKeys.preferences(),
    queryFn: () => platformProductsApi.getPreferences(),
    staleTime: 300_000,
    retry: false,
  });

/** Persiste el alcance (X8) con actualización optimista; revierte si falla. */
export const useUpdatePlatformOperatorPreferences = () => {
  const queryClient = useQueryClient();
  const key = platformProductScopeQueryKeys.preferences();
  return useMutation({
    mutationFn: (prefs: PlatformOperatorPreferences) =>
      platformProductsApi.updatePreferences(prefs),
    onMutate: async (prefs) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous =
        queryClient.getQueryData<PlatformOperatorPreferences>(key);
      queryClient.setQueryData(key, prefs);
      return { previous };
    },
    onError: (_error, _prefs, context) => {
      queryClient.setQueryData(key, context?.previous ?? { productScope: null });
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(key, saved);
    },
  });
};
