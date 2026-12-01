import { useQuery } from "@tanstack/react-query";
import { clientInvoicePaymentsApi } from "@features/finance/infrastructure/clientInvoicePaymentsApi";
import { financeQueryKeys } from "../../domain/financeQueryKeys";

export function useClientInvoicePayments(
  clientId: string | null | undefined,
  params?: { page?: number; limit?: number },
  options?: { enabled?: boolean },
) {
  const page = params?.page ?? 1;
  const limit = params?.limit ?? 20;
  const enabled = Boolean(clientId) && (options?.enabled ?? true);

  return useQuery({
    queryKey: financeQueryKeys.clientInvoicePayments(clientId ?? "", page, limit),
    queryFn: () =>
      clientInvoicePaymentsApi.list(clientId!, { page, limit }),
    enabled,
  });
}
