/**
 * QA E6 · pedido 2026-10-27-consola-saas-platform-v1 — F3-4A en «Marcar pagado» (D-2): la fecha del
 * pago no puede ser de un día futuro en CDMX; hoy sí se envía.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import type { PlatformSaasInvoice } from "../../domain/entities";
import { OpsMarkSaasInvoicePaidSheet } from "./OpsMarkSaasInvoicePaidSheet";
import { todayMexicoCity } from "./registerPaymentForm";

const mutateAsync = vi.fn();

vi.mock("../../application/hooks/usePlatformSaasAr", () => ({
  useMarkSaasInvoicePaid: () => ({ mutateAsync, isPending: false }),
}));

const invoice = {
  id: "inv-1",
  tenantId: "t1",
  periodKey: "2026-11",
  totalCents: 116000,
} as PlatformSaasInvoice;

function renderSheet() {
  renderWithTheme(
    <div className="platform-ops">
      <OpsMarkSaasInvoicePaidSheet invoice={invoice} open onOpenChange={vi.fn()} />
    </div>,
  );
  return screen.getByLabelText("Fecha de pago");
}

describe("OpsMarkSaasInvoicePaidSheet · QA E6 fecha sin futuro", () => {
  beforeEach(() => {
    mutateAsync.mockReset();
    mutateAsync.mockResolvedValue({});
  });

  it("limita el campo a hoy (CDMX)", () => {
    const input = renderSheet();
    expect(input).toHaveAttribute("max", `${todayMexicoCity()}T23:59`);
  });

  it("una fecha futura muestra el error y no envía", async () => {
    const user = userEvent.setup();
    const input = renderSheet();
    fireEvent.change(input, { target: { value: "2099-01-01T10:00" } });
    await user.click(screen.getByRole("button", { name: "Marcar pagado" }));

    expect(
      await screen.findByText("La fecha del pago no puede ser futura", { selector: "#ops-paidAt-error" }),
    ).toBeInTheDocument();
    expect(mutateAsync).not.toHaveBeenCalled();
  });

  it("hoy sí envía", async () => {
    const user = userEvent.setup();
    const input = renderSheet();
    fireEvent.change(input, { target: { value: `${todayMexicoCity()}T08:30` } });
    await user.click(screen.getByRole("button", { name: "Marcar pagado" }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    expect(mutateAsync.mock.calls[0][0]).toMatchObject({ tenantId: "t1", invoiceId: "inv-1" });
  });
});
