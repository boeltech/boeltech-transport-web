/**
 * A1-F2: la card Cliente · Viaje · Total salió; queda la franja split_share / CP.
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

import { InvoiceCreateContextCards } from "./InvoiceCreateContextCards";
import { invoicingCopy } from "../copy/invoicingCopy";

const splitShareCopy = invoicingCopy.splitShare;

function renderSplitShareCp(opts: {
  attachCartaPorte: boolean;
  cartaPorteAlreadyAttached?: boolean;
}) {
  return render(
    <MemoryRouter>
      <InvoiceCreateContextCards
        mode="create"
        receiverName="Cliente A SA"
        receiverRfc="AAA010101AAA"
        total={6960}
        sharePercent={60}
        splitLegsInvoiced={0}
        splitLegsTotal={2}
        attachCartaPorte={opts.attachCartaPorte}
        showCartaPorte
        cartaPorteAlreadyAttached={opts.cartaPorteAlreadyAttached ?? false}
      />
    </MemoryRouter>,
  );
}

describe("InvoiceCreateContextCards — A1-F2 split_share strip", () => {
  it("sin split ni CP no renderiza (viaje va en encabezado)", () => {
    const { container } = render(
      <MemoryRouter>
        <InvoiceCreateContextCards
          mode="create"
          receiverName="Cliente A SA"
          receiverRfc="AAA010101AAA"
          total={100}
        />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("edit mode no renderiza", () => {
    const { container } = render(
      <MemoryRouter>
        <InvoiceCreateContextCards mode="edit" />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("muestra checkbox Carta Porte solo lectura", () => {
    renderSplitShareCp({ attachCartaPorte: true });
    const checkbox = screen.getByRole("checkbox", {
      name: new RegExp(splitShareCopy.attachCartaPorteLabel, "i"),
    });
    expect(checkbox).toBeChecked();
    expect(checkbox).toBeDisabled();
    expect(
      screen.getByText(splitShareCopy.attachCartaPorteHint),
    ).toBeInTheDocument();
  });

  it("hint cuando Carta Porte ya va en otra porción", () => {
    renderSplitShareCp({
      attachCartaPorte: false,
      cartaPorteAlreadyAttached: true,
    });
    const checkbox = screen.getByRole("checkbox", {
      name: new RegExp(splitShareCopy.attachCartaPorteLabel, "i"),
    });
    expect(checkbox).not.toBeChecked();
    expect(
      screen.getByText(splitShareCopy.attachCartaPorteDisabledHint),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(splitShareCopy.attachCartaPorteHint),
    ).not.toBeInTheDocument();
  });
});
