/** Cobrar con tarjeta una factura a crédito hecha por fuera: antes de confirmar se dice que falta el complemento. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type { PlatformSaasInvoice } from "../../domain/entities";
import { OpsChargeSaasInvoiceStripeSheet } from "./OpsChargeSaasInvoiceStripeSheet";

const mocks = vi.hoisted(() => ({ charge: vi.fn(), toast: vi.fn() }));
vi.mock("../../application/hooks/usePlatformSaasAr", () => ({
  useChargeSaasInvoiceStripe: () => ({ mutateAsync: mocks.charge, isPending: false }),
  usePlatformTenantPaymentMethods: () => ({
    data: [{ id: "pm", brand: "visa", last4: "4242", isDefault: true }],
    isLoading: false,
    isError: false,
  }),
}));
vi.mock("@shared/hooks", async (original) => ({
  ...(await original<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast: mocks.toast }),
}));

function setup(externalCreditInvoice: PlatformSaasInvoice["externalCreditInvoice"]) {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const invoice = {
    id: "inv-1",
    tenantId: "t-1",
    periodKey: "2026-10",
    amountDueCents: 259028,
    externalCreditInvoice,
  } as PlatformSaasInvoice;
  render(
    <QueryClientProvider client={client}>
      <OpsChargeSaasInvoiceStripeSheet open onOpenChange={vi.fn()} invoice={invoice} />
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), invalidate };
}

describe("Cobrar con tarjeta", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    [
      { responsibleName: "Laura Ortiz" },
      "Si el cobro pasa, su complemento se hace a mano: Laura Ortiz, a más tardar el día 5 del mes siguiente.",
    ],
    [
      { responsibleName: null },
      "Si el cobro pasa, su complemento se hace a mano, a más tardar el día 5 del mes siguiente. Falta confirmar quién lo hace.",
    ],
  ])("factura a crédito por fuera %j", (external, text) => {
    setup(external);
    expect(screen.getByTestId("ops-charge-external-credit")).toHaveTextContent(text);
  });

  it("de contado o nuestra: sin aviso", () => {
    setup(null);
    expect(screen.queryByTestId("ops-charge-external-credit")).toBeNull();
  });

  it.each([
    ["SAAS_CHARGE_PAUSED", "La tarjeta está en pausa para este cobro. Quita la pausa primero."],
    ["SAAS_CHARGE_TRANSFER_IN_REVIEW", "Hay una transferencia por confirmar. Revísala antes de cobrar."],
  ])("%s después de abrirla: lo dice y refresca la lista", async (code, message) => {
    mocks.charge.mockRejectedValue(new ApiError(message, 409, code));
    const { user, invalidate } = setup(null);
    await user.click(screen.getByRole("button", { name: "Confirmar cobro" }));
    await waitFor(() => expect(JSON.stringify(mocks.toast.mock.calls)).toContain(message));
    expect(invalidate).toHaveBeenCalled();
  });
});
