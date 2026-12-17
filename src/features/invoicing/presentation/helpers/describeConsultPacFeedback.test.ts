import { describe, expect, it } from "vitest";
import type { ConsultPacFeedback } from "@features/invoicing/domain";
import {
  describeConsultPacFeedback,
  describeStampUnconfirmed,
} from "./describeConsultPacFeedback";

const feedback = (
  overrides: Partial<ConsultPacFeedback> & Pick<ConsultPacFeedback, "kind">,
): ConsultPacFeedback => ({
  retryAfterMinutes: null,
  showSupportHint: false,
  ...overrides,
});

describe("describeConsultPacFeedback", () => {
  it("stamped", () => {
    expect(describeConsultPacFeedback(feedback({ kind: "stamped" }))).toEqual({
      title: "La factura ya estaba timbrada. Se recuperó el timbre.",
      description: undefined,
      variant: "success",
    });
  });

  it("released_to_draft", () => {
    expect(
      describeConsultPacFeedback(feedback({ kind: "released_to_draft" })),
    ).toEqual({
      title: "El PAC confirmó que no se timbró. La factura volvió a borrador.",
      description: undefined,
      variant: "info",
    });
  });

  it("unresponsive con plazo", () => {
    expect(
      describeConsultPacFeedback(
        feedback({ kind: "unresponsive", retryAfterMinutes: 5 }),
      ),
    ).toEqual({
      title: "El PAC todavía no confirma esta factura.",
      description: "Vuelve a consultar en 5 minutos.",
      variant: "warning",
    });
  });

  it("unresponsive con un solo minuto usa el singular", () => {
    expect(
      describeConsultPacFeedback(
        feedback({ kind: "unresponsive", retryAfterMinutes: 1 }),
      )?.description,
    ).toBe("Vuelve a consultar en 1 minuto.");
  });

  it("unresponsive sin plazo no trae la frase de minutos", () => {
    const message = describeConsultPacFeedback(
      feedback({ kind: "unresponsive", showSupportHint: true }),
    );
    expect(message?.title).toBe("El PAC todavía no confirma esta factura.");
    expect(message?.description).not.toMatch(/Vuelve a consultar/);
    expect(message?.description).toMatch(/soporte o a administración/);
  });

  it("unresponsive sin plazo con reintento disponible no agrega descripción", () => {
    expect(
      describeConsultPacFeedback(feedback({ kind: "unresponsive" }))
        ?.description,
    ).toBeUndefined();
  });

  it("legacy devuelve null para conservar el aviso previo", () => {
    expect(describeConsultPacFeedback(feedback({ kind: "legacy" }))).toBeNull();
  });

  it("ningún texto expone el estado interno ni códigos técnicos", () => {
    const kinds = ["stamped", "released_to_draft", "unresponsive"] as const;
    for (const kind of kinds) {
      const message = describeConsultPacFeedback(
        feedback({ kind, retryAfterMinutes: 3, showSupportHint: true }),
      );
      expect(JSON.stringify(message)).not.toMatch(
        /stamping|released_to_draft|unresponsive|INVOICE_STAMP/,
      );
    }
  });
});

describe("describeStampUnconfirmed", () => {
  it("con plazo redondea hacia arriba a minutos", () => {
    expect(describeStampUnconfirmed({ retryAfterSeconds: 61 })).toEqual({
      title: "El PAC todavía no confirma esta factura.",
      description: "Vuelve a consultar en 2 minutos.",
      variant: "warning",
    });
  });

  it("sin plazo remite a soporte", () => {
    const message = describeStampUnconfirmed({ retryAfterSeconds: null });
    expect(message.description).not.toMatch(/Vuelve a consultar/);
    expect(message.description).toMatch(/soporte o a administración/);
  });
});
