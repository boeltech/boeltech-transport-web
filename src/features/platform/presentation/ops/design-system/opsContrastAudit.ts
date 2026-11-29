/**
 * Auditoría AA de tokens Ops (L3 · cierra AUDIT-D10).
 * Usa helpers `contrast*` de `@shared/ui/theme` solo aquí / tests — no ThemeCycle.
 */
import type { ContrastPair } from "@shared/ui/theme/contrastPairs";
import {
  auditContrastPairs,
  type CssTokenMap,
} from "@shared/ui/theme/contrastCompute";

export type OpsThemeId = "light" | "dark";

/** Pares documentados — texto normal WCAG AA ≥4.5:1 (PRD §E). */
export const OPS_CONTRAST_PAIRS: readonly ContrastPair[] = [
  { fg: "ops-fg", bg: "ops-bg", min: 4.5, label: "fg sobre bg" },
  { fg: "ops-fg", bg: "ops-surface", min: 4.5, label: "fg sobre surface" },
  {
    fg: "ops-fg",
    bg: "ops-bg-elevated",
    min: 4.5,
    label: "fg sobre elevated",
  },
  {
    fg: "ops-fg-muted",
    bg: "ops-bg",
    min: 4.5,
    label: "muted sobre bg",
  },
  {
    fg: "ops-fg-muted",
    bg: "ops-surface",
    min: 4.5,
    label: "muted sobre surface",
  },
  {
    fg: "ops-accent-fg",
    bg: "ops-accent",
    min: 4.5,
    label: "accent-fg sobre accent",
  },
  { fg: "ops-ok", bg: "ops-bg", min: 4.5, label: "ok sobre bg" },
  { fg: "ops-warn", bg: "ops-bg", min: 4.5, label: "warn sobre bg" },
  { fg: "ops-danger", bg: "ops-bg", min: 4.5, label: "danger sobre bg" },
  { fg: "ops-ok", bg: "ops-surface", min: 4.5, label: "ok sobre surface" },
  { fg: "ops-warn", bg: "ops-surface", min: 4.5, label: "warn sobre surface" },
  { fg: "ops-danger", bg: "ops-surface", min: 4.5, label: "danger sobre surface" },
  {
    fg: "ops-accent-fg",
    bg: "ops-danger",
    min: 4.5,
    label: "texto de botón danger",
  },
  { fg: "ops-fg", bg: "ops-rail", min: 4.5, label: "fg sobre rail" },
] as const;

/**
 * Marca de carga sobre superficie: decorativa. Se mide a título informativo,
 * sin mínimo ni pasa/falla.
 */
export const OPS_DECORATIVE_PAIRS: readonly Omit<ContrastPair, "min">[] = [
  {
    fg: "ops-skeleton",
    bg: "ops-surface",
    label: "skeleton sobre surface (decorativo)",
  },
];

/** Tonos de estado con tokens sólidos `-soft` / `-line` (POL-03 · ops-ds 0.2). */
export const OPS_STATE_TONES = ["ok", "warn", "danger", "notice"] as const;

/**
 * Pares no-texto WCAG 1.4.11 (POL-09 · D9) — mínimo 3:1.
 * Borde de control vs superficies donde vive un campo; anillo de foco (acero) vs superficies.
 */
export const OPS_CONTROL_PAIRS: readonly ContrastPair[] = [
  ...(["ops-bg", "ops-surface", "ops-bg-elevated"] as const).map((bg) => ({
    fg: "ops-border-control",
    bg,
    min: 3,
    label: `border-control vs ${bg.replace("ops-", "")}`,
  })),
  ...(["ops-bg", "ops-surface", "ops-bg-elevated", "ops-rail"] as const).map(
    (bg) => ({
      fg: "ops-accent",
      bg,
      min: 3,
      label: `foco (accent) vs ${bg.replace("ops-", "")}`,
    }),
  ),
  /* El borde de campo con error usa el tono base, no `-line`. */
  ...(["ops-surface", "ops-bg-elevated"] as const).map((bg) => ({
    fg: "ops-danger",
    bg,
    min: 3,
    label: `borde de error (danger) vs ${bg.replace("ops-", "")}`,
  })),
];

/** Texto/icono de tono sobre su fondo `-soft` — AA ≥4.5:1 (badges, sellos, alertas). */
export const OPS_STATE_SOFT_TEXT_PAIRS: readonly ContrastPair[] =
  OPS_STATE_TONES.map((tone) => ({
    fg: `ops-${tone}`,
    bg: `ops-${tone}-soft`,
    min: 4.5,
    label: `${tone} sobre ${tone}-soft`,
  }));

/** Borde `-line` perceptible sobre su `-soft` — ≥1.5:1. */
export const OPS_STATE_LINE_PAIRS: readonly ContrastPair[] = OPS_STATE_TONES.map(
  (tone) => ({
    fg: `ops-${tone}-line`,
    bg: `ops-${tone}-soft`,
    min: 1.5,
    label: `${tone}-line vs ${tone}-soft`,
  }),
);

/**
 * Valores B1 PRD §C — espejo de `opsTokens.css` (tema).
 * El test de archivo CSS falla si el CSS diverge.
 */
export const OPS_THEME_TOKENS: Record<OpsThemeId, CssTokenMap> = {
  light: {
    "ops-bg": "oklch(0.962 0.004 250)",
    "ops-rail": "oklch(0.935 0.008 250)",
    "ops-surface": "oklch(0.99 0.002 250)",
    "ops-bg-elevated": "oklch(1 0 0)",
    "ops-border-subtle": "oklch(0.915 0.008 250)",
    "ops-border": "oklch(0.83 0.012 250)",
    "ops-border-control": "oklch(0.62 0.015 250)",
    "ops-fg": "oklch(0.28 0.02 250)",
    "ops-fg-muted": "oklch(0.46 0.015 250)",
    "ops-accent": "oklch(0.45 0.07 250)",
    "ops-accent-fg": "var(--ops-bg-elevated)",
    "ops-accent-hover": "oklch(0.39 0.07 250)",
    "ops-danger-hover": "oklch(0.38 0.145 27)",
    "ops-ok": "oklch(0.42 0.11 158)",
    "ops-warn": "oklch(0.47 0.12 60)",
    "ops-danger": "oklch(0.44 0.16 27)",
    "ops-notice": "oklch(0.48 0.06 250)",
    "ops-ok-soft": "oklch(0.95 0.035 158)",
    "ops-ok-line": "oklch(0.78 0.08 158)",
    "ops-warn-soft": "oklch(0.955 0.045 80)",
    "ops-warn-line": "oklch(0.8 0.1 75)",
    "ops-danger-soft": "oklch(0.95 0.03 27)",
    "ops-danger-line": "oklch(0.78 0.09 27)",
    "ops-notice-soft": "oklch(0.955 0.015 250)",
    "ops-notice-line": "oklch(0.8 0.03 250)",
    "ops-skeleton": "oklch(0.90 0.008 250)",
  },
  dark: {
    "ops-bg": "oklch(0.185 0.01 255)",
    "ops-rail": "oklch(0.155 0.01 255)",
    "ops-surface": "oklch(0.228 0.011 255)",
    "ops-bg-elevated": "oklch(0.275 0.012 255)",
    "ops-border-subtle": "oklch(0.32 0.012 255)",
    "ops-border": "oklch(0.42 0.014 255)",
    "ops-border-control": "oklch(0.6 0.015 255)",
    "ops-fg": "oklch(0.925 0.008 255)",
    "ops-fg-muted": "oklch(0.76 0.012 255)",
    "ops-accent": "oklch(0.78 0.08 250)",
    "ops-accent-fg": "var(--ops-bg)",
    "ops-accent-hover": "oklch(0.84 0.08 250)",
    "ops-danger-hover": "oklch(0.7 0.17 22)",
    "ops-ok": "oklch(0.78 0.13 158)",
    "ops-warn": "oklch(0.85 0.14 78)",
    "ops-danger": "oklch(0.76 0.17 22)",
    "ops-notice": "oklch(0.74 0.07 250)",
    "ops-ok-soft": "oklch(0.29 0.045 158)",
    "ops-ok-line": "oklch(0.48 0.08 158)",
    "ops-warn-soft": "oklch(0.3 0.05 75)",
    "ops-warn-line": "oklch(0.52 0.09 75)",
    "ops-danger-soft": "oklch(0.29 0.06 22)",
    "ops-danger-line": "oklch(0.5 0.11 22)",
    "ops-notice-soft": "oklch(0.28 0.025 250)",
    "ops-notice-line": "oklch(0.48 0.04 250)",
    "ops-skeleton": "oklch(0.34 0.012 255)",
  },
};

function extractDecls(body: string): CssTokenMap {
  const tokens: CssTokenMap = {};
  const declRe = /--([a-z0-9-]+)\s*:\s*([^;]+);/gi;
  let decl: RegExpExecArray | null;
  while ((decl = declRe.exec(body)) !== null) {
    tokens[decl[1]] = decl[2].trim();
  }
  return tokens;
}

/**
 * Extrae bloques `.platform-ops[data-ops-theme="light"|"dark"]` de `opsTokens.css`.
 */
export function parseOpsCssTokenBlocks(css: string): {
  light: CssTokenMap;
  dark: CssTokenMap;
} {
  const out: Record<OpsThemeId, CssTokenMap> = { light: {}, dark: {} };

  for (const theme of ["light", "dark"] as const) {
    const re = new RegExp(
      `\\.platform-ops\\[data-ops-theme=["']${theme}["']\\]\\s*\\{([^}]*)\\}`,
      "g",
    );
    let match: RegExpExecArray | null;
    while ((match = re.exec(css)) !== null) {
      Object.assign(out[theme], extractDecls(match[1]));
    }
  }

  return out;
}

export function auditOpsTheme(
  tokens: CssTokenMap,
  pairs: readonly ContrastPair[] = OPS_CONTRAST_PAIRS,
) {
  return auditContrastPairs(tokens, pairs);
}

export function formatContrastRatio(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio <= 0) return "—";
  return `${ratio.toFixed(2)}:1`;
}
