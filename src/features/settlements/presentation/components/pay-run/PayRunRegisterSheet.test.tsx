import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { UNCONFIRMED_REQUEST_COPY } from "@shared/api/sendOnce";
import type { PayRunRegisterOperator } from "../../../domain/payRunGroups";
import { PayRunRegisterSheet } from "./PayRunRegisterSheet";

const { mutateAsync, toast } = vi.hoisted(() => ({ mutateAsync: vi.fn(), toast: vi.fn() }));

vi.mock("@shared/hooks", () => ({ useToast: () => ({ toast }) }));
vi.mock("../../../application/hooks/usePayRunRegister", () => ({
  PayRunRevisionMissingError: class extends Error {},
  usePayRunRegister: () => ({ mutateAsync, isPending: false }),
}));

const operator = (id: string, paymentMethod: "bank_transfer" | "cash") =>
  ({
    employeeId: id,
    employeeFullName: id,
    paymentMethod,
    total: 100,
    settlementIds: [id],
    payRunDates: [],
  }) as unknown as PayRunRegisterOperator;

it("CA3: vacío pide la referencia en Transferencia y el folio en Efectivo", async () => {
  render(
    <PayRunRegisterSheet
      open
      onOpenChange={vi.fn()}
      payDate="2026-12-11"
      operators={[operator("a", "bank_transfer"), operator("b", "cash")]}
    />,
  );
  await userEvent.click(screen.getByRole("button", { name: /^Registrar \$/ }));

  const transfer = within(screen.getByTestId("pay-run-register-block-bank_transfer"));
  const cash = within(screen.getByTestId("pay-run-register-block-cash"));
  expect(transfer.getByText("Falta la referencia")).toBeInTheDocument();
  expect(cash.getByText("Falta el folio del recibo")).toBeInTheDocument();
  expect(cash.queryByText("Falta la referencia")).not.toBeInTheDocument();
  expect(mutateAsync).not.toHaveBeenCalled();
});

it("sin respuesta del servidor no afirma que el pago no se registró", async () => {
  mutateAsync.mockRejectedValueOnce(new ApiError("Error de conexión.", 0, "NETWORK_ERROR"));
  render(
    <PayRunRegisterSheet
      open
      onOpenChange={vi.fn()}
      payDate="2026-12-11"
      operators={[operator("a", "cash")]}
    />,
  );
  await userEvent.type(screen.getByRole("textbox"), "F-1");
  await userEvent.click(screen.getByRole("button", { name: /^Registrar \$/ }));

  expect(toast).toHaveBeenCalledWith({ ...UNCONFIRMED_REQUEST_COPY, variant: "destructive" });
});

it.each([
  [0, null],
  [1, "Incluye 1 pago en el que participaste. Quedará marcado como «Autorregistrado»."],
  [3, "Incluye 3 pagos en los que participaste. Quedarán marcados como «Autorregistrado»."],
])("avisa antes de registrar cuántos quedarán marcados (%s)", (count, text) => {
  render(
    <PayRunRegisterSheet
      open
      onOpenChange={vi.fn()}
      payDate="2026-12-11"
      operators={[operator("a", "cash")]}
      selfRegisteredCount={count}
    />,
  );
  const notice = screen.queryByTestId("pay-run-register-self-notice");
  if (text) expect(notice).toHaveTextContent(text);
  else expect(notice).not.toBeInTheDocument();
});
