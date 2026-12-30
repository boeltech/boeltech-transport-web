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

  // Alturas del letrero con 620, 700 y 900 px de ventana, en cada pantalla.
  it("al cambiar el alto de la ventana, el letrero no salta ni sube", () => {
    const screens = [
      ...css.matchAll(
        /--sign-y-620: (\d+);\s*--sign-y-700: (\d+);\s*--sign-y-900: (\d+);/g,
      ),
    ].map((match) => match.slice(1).map(Number));
    expect(screens).toHaveLength(16);
    // Las rampas son graduales: 1px repartido entre 80 y 200 px de ventana.
    expect(css).toContain(
      "--sign-air: clamp(0px, (100svh - 620px) / 80, 1px);",
    );
    expect(css).toContain(
      "--sign-tall: clamp(0px, (100svh - 700px) / 200, 1px);",
    );
    expect(css).toContain(
      "--sign-dy: clamp(0px, (100svh - 900px) * 0.5, 120px);",
    );
    for (const [at620, at700, at900] of screens) {
      expect(at700).toBeGreaterThanOrEqual(at620);
      expect(at700 - at620).toBeLessThanOrEqual(80);
      expect(at900).toBeGreaterThanOrEqual(at700);
      expect(at900 - at700).toBeLessThanOrEqual(200);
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
