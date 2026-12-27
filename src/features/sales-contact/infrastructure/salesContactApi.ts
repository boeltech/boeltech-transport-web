import {
  apiClient,
  mapActionResponse,
  type ApiActionResponse,
} from "@shared/api";
import type { SalesContact } from "../domain/entities";

export const salesContactApi = {
  /** POST /public/sales-contact. El cliente serializa el cuerpo a snake_case. */
  send: async (
    contact: SalesContact,
    captchaToken: string | null,
    /** Hubo un intento sin confirmar: el correo sale como posible repetido. */
    previousUnconfirmed: boolean,
  ): Promise<{ message: string }> => {
    const raw = await apiClient.post<ApiActionResponse>(
      "/public/sales-contact",
      {
        ...contact,
        captchaToken,
        ...(previousUnconfirmed ? { previousUnconfirmed } : {}),
      },
    );
    return mapActionResponse(raw);
  },
};
