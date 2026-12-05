import { describe, expect, it } from "vitest";
import {
  cfdiUseOptions,
  formatFiscalCatalogOption,
  taxRegimeOptionsForRfc,
} from "./fiscalReceiverCatalog";

const codes = (options: { code: string }[]) => options.map((o) => o.code);

describe("fiscalReceiverCatalog (consola · Q16)", () => {
  it("RFC moral (12) → solo regímenes de persona moral", () => {
    const list = codes(taxRegimeOptionsForRfc("IVD920810GU2"));
    expect(list).toContain("601");
    expect(list).toContain("626");
    expect(list).not.toContain("612");
    expect(list).not.toContain("605");
  });

  it("RFC física (13) → solo regímenes de persona física", () => {
    const list = codes(taxRegimeOptionsForRfc("GOMM800101AB1"));
    expect(list).toContain("612");
    expect(list).toContain("626");
    expect(list).not.toContain("601");
  });

  it("sin RFC válido → todos, sin duplicar 610/626", () => {
    const list = codes(taxRegimeOptionsForRfc(""));
    expect(list).toContain("601");
    expect(list).toContain("612");
    expect(list.filter((c) => c === "626")).toHaveLength(1);
  });

  it("conserva el valor guardado aunque no sea de esa persona (el API decide)", () => {
    expect(codes(taxRegimeOptionsForRfc("IVD920810GU2", "612"))).toContain("612");
  });

  it("usos: G03 presente, S01 no; valor desconocido se agrega", () => {
    const list = codes(cfdiUseOptions());
    expect(list).toContain("G03");
    expect(list).not.toContain("S01");
    expect(codes(cfdiUseOptions("cp01"))).toContain("CP01");
  });

  it("formato «601 · General de Ley Personas Morales»", () => {
    expect(formatFiscalCatalogOption({ code: "601", name: "General de Ley Personas Morales" })).toBe(
      "601 · General de Ley Personas Morales",
    );
    expect(formatFiscalCatalogOption({ code: "X", name: "X" })).toBe("X");
  });
});
