import { describe, expect, it } from "vitest";
import { pairAllowances, pairDeductions } from "./pairTemplateConcepts";
import { allowance, deduction } from "./tariffVersionFixtures";

const summary = (pairs: ReturnType<typeof pairAllowances>) =>
  pairs.map((pair) => [pair.previousIndex, pair.currentIndex, pair.renamed]);

describe("pairTemplateConcepts", () => {
  it("empareja por tipo y etiqueta sin espacios, no por posición", () => {
    const active = [allowance("meals", "Alimentos", 500), allowance("lodging", "Hospedaje", 400)];
    const draft = [allowance("lodging", " Hospedaje ", 450), allowance("meals", "Alimentos", 500)];
    expect(summary(pairAllowances(active, draft))).toEqual([
      [1, 0, false],
      [0, 1, false],
    ]);
  });

  it("repetidos: primero los de igual importe y periodo, luego por orden", () => {
    const active = [allowance("other", "Bono", 150), allowance("other", "Bono", 250)];
    const draft = [allowance("other", "Bono", 250), allowance("other", "Bono", 100)];
    expect(summary(pairAllowances(active, draft))).toEqual([
      [1, 0, false],
      [0, 1, false],
    ]);
  });

  it("uno sobrante del mismo tipo por lado es un renombrado", () => {
    expect(
      summary(
        pairAllowances([allowance("per_diem", "Viáticos", 500)], [allowance("per_diem", "Comidas", 600)]),
      ),
    ).toEqual([[0, 0, true]]);
  });

  it("con dos sobrantes del mismo tipo no adivina cuál se renombró", () => {
    expect(
      summary(
        pairAllowances(
          [allowance("per_diem", "Viáticos", 500)],
          [allowance("per_diem", "A", 500), allowance("per_diem", "B", 500)],
        ),
      ),
    ).toEqual([
      [-1, 0, false],
      [-1, 1, false],
      [0, -1, false],
    ]);
  });

  it("el tipo genérico solo se renombra con igual importe", () => {
    const active = [deduction("other_deduction", "INFONAVIT", 250)];
    expect(pairDeductions(active, [deduction("other_deduction", "FONACOT", 250)])[0]?.renamed).toBe(true);
    expect(pairDeductions(active, [deduction("other_deduction", "FONACOT", 300)])).toHaveLength(2);
  });
});
