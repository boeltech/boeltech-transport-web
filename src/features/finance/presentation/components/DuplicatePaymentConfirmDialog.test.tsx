import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";

import type { DuplicatePayment } from "@features/finance/infrastructure/financePaymentsApi";

import { DuplicatePaymentConfirmDialog } from "./DuplicatePaymentConfirmDialog";

const payment = (
  id: string,
  over: Partial<DuplicatePayment> = {},
): DuplicatePayment => ({
  id,
  invoices: [{ invoiceId: "inv-1", label: "F-1211", amount: 2000 }],
  paymentDate: "2026-11-12",
  paymentForm: "03",
  paymentFormName: "Transferencia electrónica de fondos",
  reference: "SPEI 7710299",
  createdByName: "Iván Cárdenas",
  createdAt: "2026-11-12T19:11:00.000Z",
  ...over,
});

function setup(
  payments: DuplicatePayment[],
  over: Partial<ComponentProps<typeof DuplicatePaymentConfirmDialog>> = {},
  total = payments.length,
) {
  const onBack = vi.fn();
  const onConfirm = vi.fn();
  render(
    <DuplicatePaymentConfirmDialog
      open
      notice={{
        paymentIds: Array.from({ length: total }, (_, i) => `p-${i}`),
        total,
        payments,
      }}
      invoiceCount={1}
      emitsComplement
      onBack={onBack}
      onConfirm={onConfirm}
      {...over}
    />,
  );
  return { onBack, onConfirm, dialog: screen.getByRole("alertdialog") };
}

describe("DuplicatePaymentConfirmDialog", () => {
  it("un cobro: datos, consecuencia y foco en la acción segura", async () => {
    const { dialog, onBack, onConfirm } = setup([payment("p-0")]);
    expect(dialog).toHaveAccessibleName("Ya hay un cobro igual");
    expect(dialog).toHaveAccessibleDescription(
      "Revisa si es el mismo pago antes de registrar otro.",
    );
    expect(dialog).toHaveTextContent("F-1211");
    expect(dialog).toHaveTextContent("$2,000.00");
    expect(dialog).toHaveTextContent(/Iván Cárdenas · 12 nov\.? 2026, 13:11/);
    expect(
      screen.getByText(
        "Si lo registras, bajará otra vez el saldo y se generará otro complemento de pago. Un cobro con factura no se puede anular en tlamx.",
      ),
    ).toBeInTheDocument();
    const back = screen.getByRole("button", { name: "Volver y revisar" });
    expect(back).toHaveFocus();
    await userEvent.click(
      screen.getByRole("button", { name: "Registrar otro cobro" }),
    );
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onBack).not.toHaveBeenCalled();
    await userEvent.click(back);
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("más de tres: total en el título, «y {n} más», sin referencia y sin usuario", () => {
    const { dialog } = setup(
      [
        payment("p-0", { reference: null, createdByName: null }),
        payment("p-1"),
        payment("p-2"),
      ],
      {},
      5,
    );
    expect(dialog).toHaveAccessibleName("Ya hay 5 cobros iguales");
    expect(dialog).toHaveAccessibleDescription(
      "Revisa si alguno es el mismo pago antes de registrar otro.",
    );
    const list = screen.getByRole("region", {
      name: "Cobros iguales ya registrados",
    });
    expect(list).toHaveAttribute("tabindex", "0");
    expect(within(list).getAllByText("F-1211")).toHaveLength(3);
    expect(within(list).getByText("y 2 más")).toBeInTheDocument();
    expect(within(list).getByText("Sin referencia")).toBeInTheDocument();
    expect(
      within(list).getByText(/^Usuario no disponible · 12 nov\.? 2026, 13:11$/),
    ).toBeInTheDocument();
  });

  it("coincide una de tres facturas", () => {
    const { dialog } = setup([payment("p-0")], { invoiceCount: 3 });
    expect(dialog).toHaveAccessibleDescription(
      "Coincide 1 de las 3 facturas de este cobro. Revisa si es el mismo pago antes de registrar otro.",
    );
    expect(dialog).toHaveTextContent(
      "Si lo registras, se guardará el cobro completo de las 3 facturas. En F-1211 bajará otra vez el saldo y se generará otro complemento de pago. Un cobro con factura no se puede anular en tlamx.",
    );
  });

  it("coinciden varias facturas de un mismo cobro", () => {
    const { dialog } = setup(
      [
        payment("p-0", {
          invoices: [
            { invoiceId: "inv-1", label: "F-1211", amount: 2000 },
            { invoiceId: "inv-2", label: "F-1224", amount: 500 },
          ],
        }),
      ],
      { invoiceCount: 3 },
    );
    expect(dialog).toHaveAccessibleDescription(
      "Coinciden 2 de las 3 facturas de este cobro. Revisa si es el mismo pago antes de registrar otro.",
    );
    expect(dialog).toHaveTextContent("$500.00");
    expect(dialog).toHaveTextContent(
      "En las que coinciden bajará otra vez el saldo",
    );
  });

  it("con cobros sin describir no afirma cuántas facturas coinciden", () => {
    const { dialog } = setup([payment("p-0")], { invoiceCount: 3 }, 4);
    expect(dialog).not.toHaveTextContent(/Coincide 1/);
    expect(dialog).toHaveTextContent("En las que coinciden");
  });

  it("PUE: no menciona el complemento", () => {
    const { dialog } = setup([payment("p-0")], { emitsComplement: false });
    expect(dialog).toHaveTextContent(
      "Si lo registras, bajará otra vez el saldo. Un cobro con factura no se puede anular en tlamx.",
    );
    expect(dialog).not.toHaveTextContent(/complemento/);
  });

  it("mientras guarda: botones apagados y Escape no cierra", async () => {
    const { onBack } = setup([payment("p-0")], { isPending: true });
    expect(screen.getByRole("button", { name: "Guardando..." })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Volver y revisar" }),
    ).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(onBack).not.toHaveBeenCalled();
  });
});
