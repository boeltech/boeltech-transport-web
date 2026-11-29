/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  OPS_CONTRAST_PAIRS,
  OPS_CONTROL_PAIRS,
  OPS_DECORATIVE_PAIRS,
  OPS_STATE_LINE_PAIRS,
  OPS_STATE_SOFT_TEXT_PAIRS,
  OPS_STATE_TONES,
  OPS_THEME_TOKENS,
  auditOpsTheme,
  formatContrastRatio,
  parseOpsCssTokenBlocks,
} from "./opsContrastAudit";
import { computeContrastRatio } from "@shared/ui/theme/contrastCompute";

const CSS_PATH = resolve(
  process.cwd(),
  "src/features/platform/presentation/ops/opsTokens.css",
);

describe("opsContrastAudit (L3 · AUDIT-D10)", () => {
  it("defines AA pairs with min 4.5", () => {
    expect(OPS_CONTRAST_PAIRS.length).toBeGreaterThanOrEqual(6);
    for (const pair of OPS_CONTRAST_PAIRS) {
      expect(pair.min).toBeGreaterThanOrEqual(4.5);
      expect(pair.fg).toMatch(/^ops-/);
      expect(pair.bg).toMatch(/^ops-/);
    }
  });

  it("records skeleton as decorative, outside every pass/fail list", () => {
    const gated = [
      ...OPS_CONTRAST_PAIRS,
      ...OPS_CONTROL_PAIRS,
      ...OPS_STATE_SOFT_TEXT_PAIRS,
      ...OPS_STATE_LINE_PAIRS,
    ];
    expect(gated.some((pair) => pair.fg === "ops-skeleton")).toBe(false);
    expect(OPS_DECORATIVE_PAIRS).toEqual([
      expect.objectContaining({
        fg: "ops-skeleton",
        bg: "ops-surface",
        label: expect.stringContaining("decorativo"),
      }),
    ]);
    expect(OPS_DECORATIVE_PAIRS[0]).not.toHaveProperty("min");
  });

  it("hover sólido y danger: ≥0.05 de L, mismo tono y texto ≥4.5:1", () => {
    const parts = (value: string) =>
      value.slice("oklch(".length, -1).split(" ").map(Number);
    for (const theme of ["light", "dark"] as const) {
      const tokens = OPS_THEME_TOKENS[theme];
      const textToken = tokens["ops-accent-fg"].slice("var(--".length, -1);
      for (const base of ["ops-accent", "ops-danger"]) {
        const hover = tokens[`${base}-hover`];
        const [baseL, , baseHue] = parts(tokens[base]);
        const [hoverL, , hoverHue] = parts(hover);
        expect(
          Math.abs(hoverL - baseL),
          `${theme}.${base}`,
        ).toBeGreaterThanOrEqual(0.05);
        expect(hoverHue).toBe(baseHue);
        expect(
          computeContrastRatio(tokens[textToken], hover),
          `${theme}.${base}`,
        ).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("computeContrastRatio works for oklch black/white", () => {
    expect(computeContrastRatio("oklch(0 0 0)", "oklch(1 0 0)")).toBeGreaterThan(
      20,
    );
  });

  it("formatContrastRatio shows measured ratio not Pass hardcoded", () => {
    expect(formatContrastRatio(4.52)).toBe("4.52:1");
  });

  it("OPS_THEME_TOKENS mirrors opsTokens.css theme blocks", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    const parsed = parseOpsCssTokenBlocks(css);
    for (const theme of ["light", "dark"] as const) {
      for (const key of Object.keys(OPS_THEME_TOKENS[theme])) {
        expect(parsed[theme][key], `${theme}.${key}`).toBe(
          OPS_THEME_TOKENS[theme][key],
        );
      }
    }
  });

  it("light Ops tokens meet WCAG AA for documented pairs", () => {
    const results = auditOpsTheme(OPS_THEME_TOKENS.light);
    const failures = results.filter((r) => !r.pass);
    if (failures.length > 0) {
      expect.fail(
        `Light Ops AA failures:\n${failures
          .map(
            (f) =>
              `${f.pair.label ?? f.pair.fg}: ${f.ratio.toFixed(2)}:1 (need ${f.pair.min})`,
          )
          .join("\n")}`,
      );
    }
  });

  it.each([
    ["control border and focus ring ≥3:1", OPS_CONTROL_PAIRS],
    ["tone text on its -soft ≥4.5:1", OPS_STATE_SOFT_TEXT_PAIRS],
    ["-line vs its -soft ≥1.5:1", OPS_STATE_LINE_PAIRS],
  ] as const)("non-text and state pairs (POL-09): %s", (_name, pairs) => {
    for (const theme of ["light", "dark"] as const) {
      const results = auditOpsTheme(OPS_THEME_TOKENS[theme], pairs);
      expect(results).toHaveLength(pairs.length);
      const failures = results.filter((r) => !r.pass);
      if (failures.length > 0) {
        expect.fail(
          `${theme} failures:\n${failures
            .map(
              (f) =>
                `${f.pair.label}: ${f.ratio.toFixed(2)}:1 (need ${f.pair.min})`,
            )
            .join("\n")}`,
        );
      }
    }
  });

  it("covers border-control vs bg/surface/elevated and every state tone", () => {
    for (const bg of ["ops-bg", "ops-surface", "ops-bg-elevated"]) {
      expect(OPS_CONTROL_PAIRS).toContainEqual(
        expect.objectContaining({ fg: "ops-border-control", bg, min: 3 }),
      );
      expect(OPS_CONTROL_PAIRS).toContainEqual(
        expect.objectContaining({ fg: "ops-accent", bg, min: 3 }),
      );
    }
    for (const bg of ["ops-surface", "ops-bg-elevated"]) {
      expect(OPS_CONTROL_PAIRS).toContainEqual(
        expect.objectContaining({ fg: "ops-danger", bg, min: 3 }),
      );
    }
    expect(OPS_STATE_TONES).toEqual(["ok", "warn", "danger", "notice"]);
    for (const tone of OPS_STATE_TONES) {
      for (const theme of ["light", "dark"] as const) {
        expect(OPS_THEME_TOKENS[theme][`ops-${tone}-soft`]).toMatch(/^oklch\(/);
        expect(OPS_THEME_TOKENS[theme][`ops-${tone}-line`]).toMatch(/^oklch\(/);
      }
    }
  });

  it("uses solid state tokens: no color-mix over ok/warn/danger/notice and no lime", () => {
    const css = readFileSync(CSS_PATH, "utf8");
    const mixes = css.match(/color-mix\([^;]*;/g) ?? [];
    // Hover de botón con tinta (--ops-fg sobre el relleno) sí se permite (handoff F1 §3).
    const stateMixes = mixes.filter(
      (mix) =>
        /--ops-(ok|warn|danger|notice)\b(?!-)/.test(mix) &&
        !/--ops-fg\b(?!-)/.test(mix),
    );
    expect(mixes.length).toBeGreaterThan(0);
    expect(stateMixes).toEqual([]);
    expect(css).not.toMatch(/--ops-lime|ops-text-lime|quota-fill="lime"/);
  });

  it("dark Ops tokens meet WCAG AA for documented pairs", () => {
    const results = auditOpsTheme(OPS_THEME_TOKENS.dark);
    const failures = results.filter((r) => !r.pass);
    if (failures.length > 0) {
      expect.fail(
        `Dark Ops AA failures:\n${failures
          .map(
            (f) =>
              `${f.pair.label ?? f.pair.fg}: ${f.ratio.toFixed(2)}:1 (need ${f.pair.min})`,
          )
          .join("\n")}`,
      );
    }
  });
});
