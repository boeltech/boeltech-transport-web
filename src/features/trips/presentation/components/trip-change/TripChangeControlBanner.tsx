import { useQueryClient } from "@tanstack/react-query";

import { useConsultPac } from "@features/invoicing/application";
import {
  tripQueryKeys,
  type Trip,
} from "@features/trips/domain";
import { usePermissions } from "@shared/permissions";
import { useToast } from "@shared/hooks";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";

import { tripChangeCopy } from "../../copy/tripChangeCopy";
import { TripChangeStampingBanner } from "./TripChangeStampingBanner";

export type TripChangeControlBannerProps = {
  trip: Trip | null | undefined;
};

/**
 * Monta el aviso de timbrado/colgado encima de un control de edición.
 * Sin `changePolicy` o sin factura en stamping → no renderiza.
 */
export function TripChangeControlBanner({ trip }: TripChangeControlBannerProps) {
  const queryClient = useQueryClient();
  const { hasPermission } = usePermissions();
  const { toast } = useToast();
  const consultPac = useConsultPac({
    onError: (error) => {
      toast({
        title: tripChangeCopy.stamping.consultPac,
        description: getErrorMessage(error),
        variant: "error",
      });
    },
  });

  if (!trip?.changePolicy) return null;

  const invoiceId = trip.changePolicy.invoice.id;

  return (
    <TripChangeStampingBanner
      policy={trip.changePolicy}
      canConsultPac={hasPermission("invoices", "execute")}
      canViewInvoice={hasPermission("invoices", "read")}
      onRetry={() => {
        void queryClient.invalidateQueries({
          queryKey: tripQueryKeys.detail(trip.id),
        });
      }}
      onConsultPac={() => {
        if (!invoiceId) return;
        consultPac.mutate(invoiceId);
      }}
    />
  );
}
