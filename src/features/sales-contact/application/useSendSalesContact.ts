import { useMutation } from "@tanstack/react-query";
import { salesContactApi } from "../infrastructure/salesContactApi";
import type { SalesContact } from "../domain/entities";

export function useSendSalesContact() {
  return useMutation({
    mutationFn: (input: {
      contact: SalesContact;
      captchaToken: string | null;
    }) => salesContactApi.send(input.contact, input.captchaToken),
    retry: false,
  });
}
