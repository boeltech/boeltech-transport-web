/**
 * Pulido 2026-12-06-envio-sin-destinatarios-pulido (H-3) · D5 del pedido
 * enviar-cliente-sin-destinatarios: al volver de la ficha del cliente, el
 * detalle vuelve a pedir `send-recipients` aunque el dato siga «fresco»
 * (staleTime 30 s), para que el correo recién agregado cambie el «Qué sigue».
 */
import { describe, expect, it, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { useInvoiceSendRecipients } from "./useInvoices";
import { invoicingApi } from "@features/invoicing/infrastructure";

vi.mock("@features/invoicing/infrastructure", () => ({
  invoicingApi: { getSendRecipients: vi.fn() },
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

const getSendRecipients = vi.mocked(invoicingApi.getSendRecipients);

const noRecipients = {
  clientId: "client-1",
  clientName: "CLIENTE",
  recipients: [],
  isGlobalInvoice: false,
};
const withRecipient = {
  ...noRecipients,
  recipients: [{ key: "billing", kind: "billing_email", label: "Correo de facturación", email: "facturas@cliente.example.com" }],
};

function wrapperFor(queryClient: QueryClient) {
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe("useInvoiceSendRecipients · alwaysFresh (D5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("al volver a montar (regreso desde la ficha) vuelve a consultar y trae el correo nuevo", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    getSendRecipients
      .mockResolvedValueOnce(noRecipients as never)
      .mockResolvedValueOnce(withRecipient as never);

    const first = renderHook(
      () => useInvoiceSendRecipients("inv-1", true, { alwaysFresh: true }),
      { wrapper: wrapperFor(queryClient) },
    );
    await waitFor(() => expect(first.result.current.data).toEqual(noRecipients));
    first.unmount(); // sale a la ficha del cliente

    const back = renderHook(
      () => useInvoiceSendRecipients("inv-1", true, { alwaysFresh: true }),
      { wrapper: wrapperFor(queryClient) },
    );
    await waitFor(() => expect(back.result.current.data).toEqual(withRecipient));
    expect(getSendRecipients).toHaveBeenCalledTimes(2);
  });

  it("sin alwaysFresh (diálogo de envío) reutiliza el dato fresco", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    getSendRecipients.mockResolvedValue(noRecipients as never);

    const first = renderHook(() => useInvoiceSendRecipients("inv-1", true), {
      wrapper: wrapperFor(queryClient),
    });
    await waitFor(() => expect(first.result.current.data).toEqual(noRecipients));
    first.unmount();

    const again = renderHook(() => useInvoiceSendRecipients("inv-1", true), {
      wrapper: wrapperFor(queryClient),
    });
    expect(again.result.current.data).toEqual(noRecipients);
    expect(getSendRecipients).toHaveBeenCalledTimes(1);
  });
});
