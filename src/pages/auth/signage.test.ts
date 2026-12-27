import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  new URL("./signage.css", import.meta.url),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

describe("signage.css", () => {
  // F4: comparar contra landing.css, cuando la landing nueva esté en develop.
  it.each([
    ["teal", "#008292"],
    ["ink", "#10161f"],
    ["amber", "#d58a17"],
    ["danger", "#ba1a1a"],
  ])("usa el %s de la landing", (name, value) => {
    expect(css.match(new RegExp(`--sign-${name}: ([^;]+);`))?.[1]).toBe(value);
  });

  it("no alcanza nada fuera del acceso", () => {
    const selectors = [...css.matchAll(/([^{};]+)\{/g)]
      .map((match) => match[1].trim())
      .filter((selector) => !selector.startsWith("@"))
      .flatMap((selector) => selector.split(/,(?![^(]*\))/))
      .map((selector) => selector.trim());
    expect(selectors.length).toBeGreaterThan(50);
    for (const selector of selectors) {
      expect(selector).toMatch(/^(\.dark )?\.auth-sign(?![\w-])/);
      for (const [name] of selector.matchAll(/\.[a-z][\w-]*/g)) {
        expect(name).toMatch(/^\.(dark$|auth-sign)/);
      }
    }
  });
});
