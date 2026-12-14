import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { InvoiceLastStampError } from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";
import { InvoiceStampErrorPanel } from "./InvoiceStampErrorPanel";

const copy = invoicingCopy.detail.stampError;

function stampError(
  overrides: Partial<InvoiceLastStampError> = {},
): InvoiceLastStampError {
  return {
    code: "PAC_VALIDATION_ERROR",
    message: "El PAC rechazó el CFDI por validación fiscal/XSD.",
    pacCode: "CFDI40143",
    hint: "El RFC del receptor no está en la lista de RFC inscritos no cancelados del SAT.",
    satMessageSafe: null,
    at: "2026-12-14T18:00:00.000Z",
    byName: "Daniel",
    fieldRef: { kind: "receptor" },
    ...overrides,
  };
}

function supportBody(): HTMLElement {
  const summary = screen.getByText(copy.pacOriginalTitle);
  const details = summary.closest("details");
  const body = details?.querySelector("p");
  if (!body) throw new Error("support body missing");
  return body;
}

describe("InvoiceStampErrorPanel (F1 sat_message_safe)", () => {
  it("muestra PAC · código + sat_message_safe en Texto original del PAC", async () => {
    const user = userEvent.setup();
    const incidencia = "RFC del receptor no encontrado en el listado del SAT";
    render(
      <InvoiceStampErrorPanel
        error={stampError({ satMessageSafe: incidencia })}
        onCorrectDraft={vi.fn()}
        onCorrectReceptor={vi.fn()}
      />,
    );

    await user.click(screen.getByText(copy.pacOriginalTitle));

    const body = supportBody();
    expect(body.textContent).toContain("PAC · CFDI40143");
    expect(body.textContent).toContain(incidencia);
    // Preferir sat_message_safe sobre el genérico XSD en el bloque de soporte.
    expect(body.textContent).not.toMatch(/validación fiscal\/XSD/);
    expect(body.textContent).not.toMatch(/<soap|SOAP|Envelope/i);
  });

  it("unknown sin field_ref: CTA genérica + sat_message_safe en soporte", async () => {
    const user = userEvent.setup();
    const onCorrectDraft = vi.fn();
    const incidencia = "MensajeIncidencia sanitizado desconocido";
    render(
      <InvoiceStampErrorPanel
        error={stampError({
          pacCode: "CFDI99999",
          hint: null,
          fieldRef: null,
          satMessageSafe: incidencia,
        })}
        onCorrectDraft={onCorrectDraft}
        onCorrectReceptor={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: copy.actionCorrectGeneric }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.actionCorrectReceptor }),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: copy.actionCorrectGeneric }),
    );
    expect(onCorrectDraft).toHaveBeenCalledTimes(1);

    await user.click(screen.getByText(copy.pacOriginalTitle));
    const body = supportBody();
    expect(body.textContent).toContain("PAC · CFDI99999");
    expect(body.textContent).toContain(incidencia);
  });

  it("sin sat_message_safe: cae a message client-safe (F0)", async () => {
    const user = userEvent.setup();
    render(
      <InvoiceStampErrorPanel
        error={stampError({ satMessageSafe: null })}
        onCorrectDraft={vi.fn()}
        onCorrectReceptor={vi.fn()}
      />,
    );

    await user.click(screen.getByText(copy.pacOriginalTitle));
    const body = supportBody();
    expect(body.textContent).toContain("PAC · CFDI40143");
    expect(body.textContent).toContain(
      "El PAC rechazó el CFDI por validación fiscal/XSD.",
    );
  });
});
