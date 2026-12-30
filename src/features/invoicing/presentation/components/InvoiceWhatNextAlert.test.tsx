import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { InvoiceWhatNext } from "../helpers/resolveInvoiceWhatNext";
import { InvoiceWhatNextAlert } from "./InvoiceWhatNextAlert";

const whatNext = {
  kind: "pue_overdue_substitute",
  tone: "critical",
  title: "Qué sigue · Sustituir por PPD",
  body: "PUE sin cobro",
  action: "substitute",
  ctaLabel: "Sustituir por PPD",
  secondaryAction: "register_payment",
  secondaryCtaLabel: "Registrar cobro de diciembre",
} as unknown as InvoiceWhatNext;

describe("InvoiceWhatNextAlert (HS-51)", () => {
  it("el sólido va a la derecha en computadora y arriba en celular", async () => {
    const onAction = vi.fn();
    render(
      <MemoryRouter>
        <InvoiceWhatNextAlert whatNext={whatNext} onAction={onAction} />
      </MemoryRouter>,
    );

    const buttons = screen.getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual([
      "Registrar cobro de diciembre",
      "Sustituir por PPD",
    ]);
    expect(buttons[0].parentElement).toHaveClass(
      "flex-col-reverse",
      "sm:flex-row",
    );

    await userEvent.click(buttons[0]);
    expect(onAction).toHaveBeenCalledWith("register_payment");
  });
});
