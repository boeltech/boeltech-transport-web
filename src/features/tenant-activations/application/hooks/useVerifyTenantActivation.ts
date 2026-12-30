import { useLinkCheck } from "@pages/auth/useLinkCheck";
import { tenantActivationQueryKeys } from "../../domain/entities";
import { tenantActivationsApi } from "../../infrastructure/tenantActivationsApi";

export function useVerifyTenantActivation(token: string | null) {
  return useLinkCheck({
    queryKey: tenantActivationQueryKeys.verify(token ?? ""),
    queryFn: () => tenantActivationsApi.verify(token ?? ""),
    enabled: !!token,
    // Al volver después de activar se revisa otra vez: ya está usado.
    gcTime: 0,
  });
}
