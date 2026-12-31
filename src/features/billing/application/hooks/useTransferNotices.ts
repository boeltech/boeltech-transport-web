import { useQuery } from "@tanstack/react-query";
import { usePermissions } from "@shared/permissions";
import { billingQueryKeys } from "../../domain/entities";
import { billingApi } from "../../infrastructure/billingApi";
import { useBillingQueryEnabled } from "./useBilling";

/**
 * Avisos de transferencia sin resolver, con su detalle.
 * Solo administrador y contador. Si falla o la API no tiene la ruta, la pantalla
 * no lo dice: el estado de cada cargo llega en GET /billing/arrears.
 * Mismo `staleTime` que atrasos, para que se actualicen juntos al volver a la pestaña.
 */
export const useTransferNotices = (options?: { enabled?: boolean }) => {
  const { hasPermission } = usePermissions();
  const enabled =
    useBillingQueryEnabled() &&
    hasPermission("billing_transfer_notices", "read") &&
    (options?.enabled ?? true);
  return useQuery({
    queryKey: billingQueryKeys.transferNotices(),
    queryFn: () => billingApi.getTransferNotices(),
    staleTime: 60_000,
    enabled,
  });
};
