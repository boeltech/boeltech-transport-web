import { describe, expect, it } from "vitest";
import { makeCompensationTemplate } from "./makeCompensationTemplate";
import type { CompensationTemplate } from "../../domain/entities";
import { templateDeleteBlockedText } from "./templateDeleteBlocked";

const tpl = (o: Partial<CompensationTemplate>) => makeCompensationTemplate({ id: "tpl-1", name: "Foránea", ...o });

describe("templateDeleteBlockedText (ADR-0085 F8 · CA-10)", () => {
  it("borrable o sin el dato: sin motivo", () => {
    expect(templateDeleteBlockedText(tpl({ deletable: true }))).toBeNull();
    expect(templateDeleteBlockedText(tpl({}))).toBeNull();
  });

  it("usada en pagos: dice en cuántos", () => {
    expect(
      templateDeleteBlockedText(
        tpl({ deletable: false, deleteBlockedReason: "used_in_settlements", settlementsCount: 14 }),
      ),
    ).toBe("Se usó en 14 pagos");
  });

  it("con asignaciones: dice cuántas", () => {
    expect(
      templateDeleteBlockedText(
        tpl({ deletable: false, deleteBlockedReason: "has_assignments", assignmentsCount: 1 }),
      ),
    ).toBe("Tiene 1 asignación, aunque ya no esté vigente");
  });

  it("sin motivo conocido: no se puede eliminar", () => {
    expect(templateDeleteBlockedText(tpl({ deletable: false }))).toBe("No se puede eliminar");
  });
});
