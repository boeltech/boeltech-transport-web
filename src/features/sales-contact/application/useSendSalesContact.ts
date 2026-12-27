import { useMutation } from "@tanstack/react-query";
import { salesContactApi } from "../infrastructure/salesContactApi";
import type { SalesContact } from "../domain/entities";

export function useSendSalesContact() {
  return useMutation({
    mutationFn: (input: {
      contact: SalesContact;
      captchaToken: string | null;
      previousUnconfirmed: boolean;
    }) =>
      salesContactApi.send(
        input.contact,
        input.captchaToken,
        input.previousUnconfirmed,
      ),
    retry: false,
  });
}
