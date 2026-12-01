import { useQuery } from "@tanstack/react-query";
import { invoiceQueryKeys } from "@features/invoicing/domain";
import { invoicingApi } from "@features/invoicing/infrastructure";

export function useStampingReadiness(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: invoiceQueryKeys.stampingReadiness(),
    queryFn: () => invoicingApi.getStampingReadiness(),
    staleTime: 60_000,
    enabled: options?.enabled ?? true,
  });
}
