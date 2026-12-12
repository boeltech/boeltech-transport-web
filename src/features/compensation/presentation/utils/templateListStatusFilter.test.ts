import { describe, expect, it } from "vitest";
import {
  parseTemplateListStatusFilter,
  TEMPLATE_LIST_STATUS_OPTIONS,
  TEMPLATE_LIST_STATUS_SEGMENTS,
  templateListStatusFilterLabel,
  templateListStatusFilterToQuery,
  templateListStatusFilterToUrl,
} from "./templateListStatusFilter";

describe("templateListStatusFilter (TEC-B F5 · Tar-Lista)", () => {
  it.each([
    [null, "current"],
    ["", "current"],
    ["desconocido", "current"],
    ["current", "current"],
    ["active", "active"],
    ["draft", "draft"],
    ["without_operators", "without_operators"],
    ["superseded", "superseded"],
    ["deactivated", "deactivated"],
    ["all", "all"],
    ["inactive", "inactive"],
  ] as const)("?status=%s → %s", (raw, expected) => {
    expect(parseTemplateListStatusFilter(raw)).toBe(expected);
  });

  it("«En uso» no va en la URL; «Todas» sí, como `all`", () => {
    expect(templateListStatusFilterToUrl("current")).toBe("");
    expect(templateListStatusFilterToUrl("all")).toBe("all");
    expect(templateListStatusFilterToUrl("without_operators")).toBe("without_operators");
    expect(parseTemplateListStatusFilter(templateListStatusFilterToUrl("all"))).toBe("all");
  });

  it.each([
    ["current", { scope: "current" }],
    ["active", { status: "active" }],
    ["draft", { status: "draft" }],
    ["without_operators", { scope: "without_operators" }],
    ["superseded", { status: "inactive", inactiveReason: "superseded" }],
    ["deactivated", { status: "inactive", inactiveReason: "manual" }],
    ["inactive", { status: "inactive" }],
    ["all", {}],
  ] as const)("%s → parámetros del API (plano, sin group_by)", (filter, expected) => {
    expect(templateListStatusFilterToQuery(filter)).toEqual(expected);
  });

  it("segmentos Tar-Lista en orden artboard", () => {
    expect(TEMPLATE_LIST_STATUS_SEGMENTS.map(templateListStatusFilterLabel)).toEqual([
      "En uso",
      "Borradores",
      "Sin operadores",
      "Desactivadas",
      "Todas",
    ]);
  });

  it("opciones completas incluyen legacy Activas/Reemplazadas", () => {
    expect(TEMPLATE_LIST_STATUS_OPTIONS.map(templateListStatusFilterLabel)).toEqual([
      "En uso",
      "Activas",
      "Borradores",
      "Sin operadores",
      "Reemplazadas",
      "Desactivadas",
      "Todas",
    ]);
    expect(templateListStatusFilterLabel("inactive")).toBe("Reemplazadas o desactivadas");
  });
});
