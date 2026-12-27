import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  computeContrastRatio,
  parseCssTokenBlocks,
} from "@shared/ui/theme/contrastCompute";

const css = readFileSync(
  new URL("./signage.css", import.meta.url),
  "utf8",
).replace(/\/\*[\s\S]*?\*\//g, "");

const landingCss = readFileSync(
  new URL("../landing/landing.css", import.meta.url),
  "utf8",
);
const erpCss = readFileSync(
  new URL("../../app/styles/index.css", import.meta.url),
  "utf8",
);

/** Variables del primer bloque de `selector`. */
function variables(source: string, selector: string): Record<string, string> {
  const start = source.indexOf(`\n${selector} {`);
  const body = source.slice(start, source.indexOf("}", start));
  return Object.fromEntries(
    [...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2]]),
  );
}

const light = variables(css, ".auth-sign");
const dark: Record<string, string> = {
  ...light,
  ...variables(css, ".dark .auth-sign"),
  "sign-danger": parseCssTokenBlocks(erpCss).darkV2.destructive,
};

describe("signage.css", () => {
  const landing = variables(landingCss, ".landing-root");

  it.each([
    ["teal", "teal"],
    ["ink", "ink"],
    ["white", "white"],
    ["danger", "danger"],
    ["amber", "signal"],
    ["ground", "canvas"],
    ["muted", "muted"],
  ])("en claro, %s es el %s de la landing", (sign, name) => {
    expect(light[`sign-${sign}`]).toMatch(/^#/);
    expect(light[`sign-${sign}`].toLowerCase()).toBe(
      landing[`landing-${name}`].toLowerCase(),
    );
  });

  // Texto, 4.5; borde del campo, 3.
  it.each([
    ["white", "teal", 4.5],
    ["text", "ground", 4.5],
    ["text", "field", 4.5],
    ["muted", "ground", 4.5],
    ["muted", "field", 4.5],
    ["danger", "ground", 4.5],
    ["danger", "field", 4.5],
    ["white", "soil", 4.5],
    ["border", "ground", 3],
  ])("%s sobre %s cumple %s en claro y oscuro", (fg, bg, min) => {
    for (const theme of [light, dark]) {
      expect(
        computeContrastRatio(theme[`sign-${fg}`], theme[`sign-${bg}`]),
      ).toBeGreaterThanOrEqual(min);
    }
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
