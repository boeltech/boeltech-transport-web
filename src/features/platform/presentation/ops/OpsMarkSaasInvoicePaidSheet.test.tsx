import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import type { PlatformSaasInvoice } from "../../domain/entities";
import { OpsMarkSaasInvoicePaidSheet } from "./OpsMarkSaasInvoicePaidSheet";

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

describe("OpsMarkSaasInvoicePaidSheet", () => {
  it("shows the «Fecha de pago» error next to the field", async () => {
    const user = userEvent.setup();
    renderWithTheme(
      <div className="platform-ops">
        <OpsMarkSaasInvoicePaidSheet
          invoice={invoice}
          open
          onOpenChange={vi.fn()}
        />
      </div>,
    );

    const input = screen.getByLabelText("Fecha de pago");
    await user.clear(input);
    await user.click(screen.getByRole("button", { name: "Marcar pagado" }));

    const fieldError = await screen.findByText("Indica la fecha de pago", {
      selector: "#ops-paidAt-error",
    });
    expect(fieldError).toHaveClass("ops-field-error");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-describedby", "ops-paidAt-error");
    expect(input.parentElement).toContainElement(fieldError);
    expect(mutateAsync).not.toHaveBeenCalled();
  });
});
