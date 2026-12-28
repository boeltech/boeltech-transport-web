import type { FormEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { Invoice, InvoiceLastStampError, InvoiceStampAttempt } from "@features/invoicing/domain";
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

describe("InvoiceStampErrorPanel (M2-0 O-2 transport)", () => {
  it("no renderiza panel SAT con PAC_TRANSPORT_ERROR", () => {
    const { container } = render(
      <InvoiceStampErrorPanel
        error={stampError({
          code: "PAC_TRANSPORT_ERROR",
          message: "No se pudo conectar con el PAC",
          hint: null,
          pacCode: null,
        })}
      />,
    );
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByText(copy.panelTitle)).not.toBeInTheDocument();
  });
});

describe("InvoiceStampErrorPanel (T1/T2 no-submit CTAs)", () => {
  it("Corregir receptor: type=button y click no dispara submit del form", async () => {
    const user = userEvent.setup();
    const onCorrectReceptor = vi.fn();
    const onFormSubmit = vi.fn((event: FormEvent) => {
      event.preventDefault();
    });

    render(
      <form onSubmit={onFormSubmit}>
        <InvoiceStampErrorPanel
          error={stampError()}
          onCorrectDraft={vi.fn()}
          onCorrectReceptor={onCorrectReceptor}
        />
        <button type="submit">Timbrar factura</button>
      </form>,
    );

    const correctBtn = screen.getByRole("button", {
      name: copy.actionCorrectReceptor,
    });
    expect(correctBtn).toHaveAttribute("type", "button");

    await user.click(correctBtn);

    expect(onCorrectReceptor).toHaveBeenCalledTimes(1);
    expect(onFormSubmit).not.toHaveBeenCalled();
  });

  it("CTA genérica (sin field_ref): type=button y click no dispara submit", async () => {
    const user = userEvent.setup();
    const onCorrectDraft = vi.fn();
    const onFormSubmit = vi.fn((event: FormEvent) => {
      event.preventDefault();
    });

    render(
      <form onSubmit={onFormSubmit}>
        <InvoiceStampErrorPanel
          error={stampError({ fieldRef: null, hint: null })}
          onCorrectDraft={onCorrectDraft}
          onCorrectReceptor={vi.fn()}
        />
        <button type="submit">Timbrar factura</button>
      </form>,
    );

    const draftBtn = screen.getByRole("button", {
      name: copy.actionCorrectGeneric,
    });
    expect(draftBtn).toHaveAttribute("type", "button");

    await user.click(draftBtn);

    expect(onCorrectDraft).toHaveBeenCalledTimes(1);
    expect(onFormSubmit).not.toHaveBeenCalled();
  });
});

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

describe("InvoiceStampErrorPanel (HS-45 origen del error)", () => {
  const attempt = (
    satCode: string | null,
    outcome: InvoiceStampAttempt["outcome"] = "rejected",
  ): InvoiceStampAttempt => ({
    id: `${satCode}-${outcome}`,
    attemptedAt: "2026-12-28T18:00:00.000Z",
    attemptedBy: null,
    attemptedByName: null,
    outcome,
    satCode,
    pacCode: null,
    pacMessage: null,
    fieldRef: null,
  });

  function renderPanel(
    error: Partial<InvoiceLastStampError>,
    stampAttempts: InvoiceStampAttempt[] = [],
  ) {
    const invoice = {
      trips: [{ tripId: "trip-1" }],
      stampAttempts,
    } as unknown as Invoice;
    return render(
      <MemoryRouter>
        <InvoiceStampErrorPanel
          error={stampError({ pacCode: null, hint: null, fieldRef: null, ...error })}
          invoice={invoice}
        />
      </MemoryRouter>,
    ).container;
  }

  it("dato de Carta Porte: no culpa al SAT y lleva al viaje", () => {
    const container = renderPanel(
      {
        code: "CP_ROUTE_VALIDATION_FAILED",
        message: "Faltan datos de Carta Porte en el viaje",
      },
      [attempt("CP_ROUTE_VALIDATION_FAILED")],
    );
    expect(screen.getByText("Por qué no se timbró")).toBeInTheDocument();
    expect(screen.getByText("La factura no se timbró")).toBeInTheDocument();
    expect(screen.getByText("No se gastó ningún timbre.")).toBeInTheDocument();
    expect(screen.getByText("No se envió")).toBeInTheDocument();
    expect(container).not.toHaveTextContent(/rechazó|rechazado/i);
    expect(screen.queryByText(`${copy.ruleLabel}:`)).toBeNull();
    expect(screen.queryByText(copy.reviewTitle)).toBeNull();
    expect(screen.queryByText(copy.pacOriginalTitle)).toBeNull();
    expect(
      screen.getByText(copy.notSat.supportTitle).closest("details"),
    ).toHaveTextContent("CP_ROUTE_VALIDATION_FAILED");
    expect(
      screen.getByRole("link", { name: "Corregir en el viaje" }),
    ).toHaveAttribute("href", "/trips/trip-1");
  });

  it("plan (HS-47): no se envió y no ofrece corregir la factura", () => {
    const message = "No se envió a timbrar: tu empresa no tiene un plan activo.";
    const { container } = render(
      <InvoiceStampErrorPanel
        error={stampError({
          code: "SUBSCRIPTION_INACTIVE",
          message,
          pacCode: null,
          hint: null,
          fieldRef: null,
        })}
        invoice={
          { trips: [], stampAttempts: [attempt("SUBSCRIPTION_INACTIVE")] } as unknown as Invoice
        }
        onCorrectDraft={vi.fn()}
        onCorrectReceptor={vi.fn()}
      />,
    );
    expect(container).toHaveTextContent("La factura no se timbró");
    expect(container).toHaveTextContent(
      "La factura no se envió al SAT. Para timbrarla se necesita un plan activo.",
    );
    expect(container).toHaveTextContent(message);
    expect(container).toHaveTextContent("No se gastó ningún timbre.");
    expect(screen.getByText("No se envió")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("servicio: dice que no fue un rechazo y no habla del timbre", () => {
    const container = renderPanel({ code: "PAC_CONFIG_ERROR" });
    expect(container).toHaveTextContent("No fue un rechazo del SAT.");
    expect(container).not.toHaveTextContent(/no se envió|no se gastó/i);
  });

  it.each(["CODIGO_NUEVO", "PAC_UNEXPECTED_ERROR", null])(
    "sin clasificar (%s): ni SAT, ni envío, ni timbre",
    (code) => {
      const container = renderPanel(
        { code, message: "No se pudo timbrar" },
        [attempt(code)],
      );
      expect(container).toHaveTextContent("No se pudo completar el timbrado.");
      expect(screen.getByText("No se completó")).toBeInTheDocument();
      expect(container).not.toHaveTextContent(/SAT|no se envió|no se gastó/i);
    },
  );

  it("sin confirmar: sin panel", () => {
    expect(renderPanel({ code: "INVOICE_STAMP_UNCONFIRMED" })).toBeEmptyDOMElement();
  });

  it("CFDI40143 conserva el rechazo, y cada intento su propio origen", () => {
    renderPanel({ pacCode: "CFDI40143" }, [
      attempt("CFDI40143"),
      attempt("CP31_VEHICLE_INCOMPLETE"),
      attempt("PAC_TIMEOUT", "no_response"),
    ]);
    expect(screen.getByText(copy.panelTitle)).toBeInTheDocument();
    expect(screen.getByText(`${copy.ruleLabel}:`)).toBeInTheDocument();
    expect(screen.getByText(copy.pacOriginalTitle)).toBeInTheDocument();
    expect(screen.getByText("Rechazado · CFDI40143")).toBeInTheDocument();
    expect(screen.getByText("No se envió")).toBeInTheDocument();
    expect(screen.getByText("Sin respuesta · PAC_TIMEOUT")).toBeInTheDocument();
  });
});
