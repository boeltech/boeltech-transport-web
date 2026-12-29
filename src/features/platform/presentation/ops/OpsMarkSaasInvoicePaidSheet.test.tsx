import { describe, expect, it, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { UNCONFIRMED_REQUEST_COPY } from "@shared/api/sendOnce";
import { renderWithTheme } from "@/test/renderWithTheme";
import type { PlatformSaasInvoice } from "../../domain/entities";
import { OpsMarkSaasInvoicePaidSheet } from "./OpsMarkSaasInvoicePaidSheet";

const mutate = vi.fn();
const toast = vi.fn();
let onError: ((error: Error) => void) | undefined;

vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast }),
}));

vi.mock("../../application/hooks/usePlatformSaasAr", () => ({
  useMarkSaasInvoicePaid: (options: { onError?: (error: Error) => void }) => {
    onError = options.onError;
    return { mutate, isPending: false };
  },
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
    expect(mutate).not.toHaveBeenCalled();
  });

  it("sin respuesta del servidor no afirma que el pago no se registró", () => {
    renderWithTheme(
      <OpsMarkSaasInvoicePaidSheet invoice={invoice} open onOpenChange={vi.fn()} />,
    );
    act(() => onError?.(new ApiError("Error de conexión.", 0, "NETWORK_ERROR")));

    expect(toast).toHaveBeenCalledWith({ ...UNCONFIRMED_REQUEST_COPY, variant: "error" });
  });
});
