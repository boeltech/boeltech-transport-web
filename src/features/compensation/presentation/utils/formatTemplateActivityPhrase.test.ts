import { describe, expect, it } from "vitest";
import type { CompensationTemplateEvent } from "../../domain/entities";
import { formatTemplateActivityPhrase } from "./formatTemplateActivityPhrase";

function event(
  partial: Partial<CompensationTemplateEvent> &
    Pick<CompensationTemplateEvent, "action" | "createdAt">,
): CompensationTemplateEvent {
  return {
    id: "ev-1",
    templateId: "tpl-1",
    familyId: "fam-1",
    actorFirstName: "Sofía",
    actorLastName: "Ruiz",
    payload: {},
    ...partial,
  };
}

describe("formatTemplateActivityPhrase (TB5-P3-2)", () => {
  it("activó con versión previa reemplazada", () => {
    expect(
      formatTemplateActivityPhrase(
        event({
          action: "activated",
          createdAt: "2026-08-15T15:00:00.000Z",
          payload: { version: 2 },
        }),
      ).phrase,
    ).toBe("Sofía Ruiz activó la v2; la v1 quedó reemplazada");
  });

  it("creó borrador", () => {
    expect(
      formatTemplateActivityPhrase(
        event({
          action: "version_created",
          createdAt: "2026-12-07T15:00:00.000Z",
          payload: { version: 3 },
        }),
      ).phrase,
    ).toBe("Sofía Ruiz creó la v3 (borrador)");
  });

  it("sin actor cae a etiqueta", () => {
    expect(
      formatTemplateActivityPhrase(
        event({
          action: "activated",
          createdAt: "2026-08-15T15:00:00.000Z",
          actorFirstName: null,
          actorLastName: null,
          actorEmail: null,
          payload: { version: 2 },
        }),
      ).phrase,
    ).toBe("Tarifa activada");
  });
});
