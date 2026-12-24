import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { PayRunRegisterOperator } from "../../../domain/payRunGroups";
import { PayRunRegisterSheet } from "./PayRunRegisterSheet";

const { mutateAsync } = vi.hoisted(() => ({ mutateAsync: vi.fn() }));

vi.mock("@shared/hooks", () => ({ useToast: () => ({ toast: vi.fn() }) }));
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
