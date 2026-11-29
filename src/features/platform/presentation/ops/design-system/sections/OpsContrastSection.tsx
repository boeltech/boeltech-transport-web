import {
  OpsPanel,
  OpsPanelBody,
  OpsPanelDescription,
  OpsPanelHeader,
  OpsPanelTitle,
} from "../../ui/OpsPanel";
import { OpsBadge } from "../../ui/OpsBadge";
import {
  OPS_CONTRAST_PAIRS,
  OPS_CONTROL_PAIRS,
  OPS_DECORATIVE_PAIRS,
  OPS_STATE_LINE_PAIRS,
  OPS_STATE_SOFT_TEXT_PAIRS,
  OPS_THEME_TOKENS,
  auditOpsTheme,
  formatContrastRatio,
  type OpsThemeId,
} from "../opsContrastAudit";
import { computeContrastRatio } from "@shared/ui/theme/contrastCompute";

const THEME_LABEL: Record<OpsThemeId, string> = {
  light: "Claro",
  dark: "Oscuro",
};

const OPS_AUDIT: Record<OpsThemeId, ReturnType<typeof auditOpsTheme>> = {
  light: auditOpsTheme(OPS_THEME_TOKENS.light, OPS_CONTRAST_PAIRS),
  dark: auditOpsTheme(OPS_THEME_TOKENS.dark, OPS_CONTRAST_PAIRS),
};

const SOFT_ON_SURFACE: Record<OpsThemeId, ReturnType<typeof auditOpsTheme>> = {
  light: auditOpsTheme(OPS_THEME_TOKENS.light, OPS_STATE_SOFT_TEXT_PAIRS),
  dark: auditOpsTheme(OPS_THEME_TOKENS.dark, OPS_STATE_SOFT_TEXT_PAIRS),
};

/** Pares no-texto (POL-09 · D9): borde de control y error, foco, -line vs -soft. */
const NON_TEXT_PAIRS = [...OPS_CONTROL_PAIRS, ...OPS_STATE_LINE_PAIRS];

const NON_TEXT: Record<OpsThemeId, ReturnType<typeof auditOpsTheme>> = {
  light: auditOpsTheme(OPS_THEME_TOKENS.light, NON_TEXT_PAIRS),
  dark: auditOpsTheme(OPS_THEME_TOKENS.dark, NON_TEXT_PAIRS),
};

function ContrastThemeBlock({ theme }: { theme: OpsThemeId }) {
  const results = OPS_AUDIT[theme];

  return (
    <div
      className="platform-ops ops-rounded ops-hairline space-y-2 p-3"
      style={{ background: "var(--ops-surface)", color: "var(--ops-fg)" }}
      data-ops-theme={theme}
      data-testid={`ops-ds-contrast-${theme}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="ops-type-caption ops-text m-0">
          {THEME_LABEL[theme]}
        </p>
        <span className="ops-font-mono ops-type-caption ops-text-muted">
          data-ops-theme=&quot;{theme}&quot;
        </span>
      </div>
      {results.map((result) => {
        const label = result.pair.label ?? `${result.pair.fg}/${result.pair.bg}`;
        const ratioText = formatContrastRatio(result.ratio);
        return (
          <div
            key={`${theme}-${result.pair.fg}-${result.pair.bg}`}
            className="ops-rounded ops-hairline flex flex-wrap items-center gap-3 p-3"
            data-testid={`ops-ds-contrast-pair-${theme}-${result.pair.fg}-${result.pair.bg}`}
            data-ops-contrast-pass={result.pass ? "true" : "false"}
            data-ops-contrast-ratio={result.ratio.toFixed(2)}
          >
            <div
              className="ops-rounded flex h-10 min-w-[8rem] flex-1 items-center justify-center px-3 ops-type-caption"
              style={{
                background: `var(--${result.pair.bg})`,
                color: `var(--${result.pair.fg})`,
              }}
            >
              Aa · {label}
            </div>
            <div className="min-w-[9rem] space-y-0.5">
              <p className="ops-type-caption ops-text m-0">
                --{result.pair.fg} / --{result.pair.bg}
              </p>
              <p className="ops-font-mono ops-type-caption ops-text-muted m-0">
                {ratioText} · min {result.pair.min}:1
              </p>
            </div>
            <OpsBadge tone={result.pass ? "ok" : "danger"}>
              {result.pass ? `AA ${ratioText}` : `Fail ${ratioText}`}
            </OpsBadge>
          </div>
        );
      })}
      {SOFT_ON_SURFACE[theme].map((result) => {
        const ratioText = formatContrastRatio(result.ratio);
        return (
          <div
            key={`${theme}-soft-${result.pair.fg}`}
            className="ops-rounded ops-hairline flex flex-wrap items-center gap-3 p-3"
            data-testid={`ops-ds-contrast-soft-${theme}-${result.pair.fg}`}
            data-ops-contrast-pass={result.pass ? "true" : "false"}
            data-ops-contrast-ratio={result.ratio.toFixed(2)}
          >
            <div className="ops-bg-surface ops-rounded flex h-10 min-w-[8rem] flex-1 items-center justify-center px-3">
              <span
                className="ops-badge"
                style={{
                  background: `var(--${result.pair.bg})`,
                  borderColor: `var(--${result.pair.fg}-line)`,
                  color: `var(--${result.pair.fg})`,
                }}
              >
                Aa · {result.pair.label}
              </span>
            </div>
            <div className="min-w-[9rem] space-y-0.5">
              <p className="ops-type-caption ops-text m-0">
                badge {result.pair.fg.replace("ops-", "")} suave
              </p>
              <p className="ops-font-mono ops-type-caption ops-text-muted m-0">
                {ratioText} · min {result.pair.min}:1
              </p>
            </div>
            <OpsBadge tone={result.pass ? "ok" : "danger"}>
              {result.pass ? `AA ${ratioText}` : `Fail ${ratioText}`}
            </OpsBadge>
          </div>
        );
      })}
      <p className="ops-type-label ops-text m-0 pt-1">No-texto (≥3:1 · -line ≥1.5:1)</p>
      {NON_TEXT[theme].map((result) => {
        const ratioText = formatContrastRatio(result.ratio);
        return (
          <div
            key={`${theme}-nt-${result.pair.fg}-${result.pair.bg}`}
            className="ops-rounded ops-hairline flex flex-wrap items-center gap-3 p-3"
            data-testid={`ops-ds-contrast-nontext-${theme}-${result.pair.fg}-${result.pair.bg}`}
            data-ops-contrast-pass={result.pass ? "true" : "false"}
            data-ops-contrast-ratio={result.ratio.toFixed(2)}
          >
            <div
              className="ops-rounded flex h-10 min-w-[8rem] flex-1 items-center justify-center px-3"
              style={{ background: `var(--${result.pair.bg})` }}
            >
              <span
                className="ops-rounded inline-block h-6 w-16"
                style={{ border: `2px solid var(--${result.pair.fg})` }}
                aria-hidden
              />
            </div>
            <div className="min-w-[9rem] space-y-0.5">
              <p className="ops-type-caption ops-text m-0">
                {result.pair.label}
              </p>
              <p className="ops-font-mono ops-type-caption ops-text-muted m-0">
                {ratioText} · min {result.pair.min}:1
              </p>
            </div>
            <OpsBadge tone={result.pass ? "ok" : "danger"}>
              {result.pass ? `Pasa ${ratioText}` : `Falla ${ratioText}`}
            </OpsBadge>
          </div>
        );
      })}
      {OPS_DECORATIVE_PAIRS.map((pair) => (
        <div
          key={`${theme}-deco-${pair.fg}`}
          className="ops-rounded ops-hairline flex flex-wrap items-center gap-3 p-3"
          data-testid={`ops-ds-contrast-decorative-${theme}-${pair.fg}`}
        >
          <div
            className="ops-rounded flex h-10 min-w-[8rem] flex-1 items-center px-3"
            style={{ background: `var(--${pair.bg})` }}
          >
            <span
              className="ops-rounded block h-3 w-full"
              style={{ background: `var(--${pair.fg})` }}
              aria-hidden
            />
          </div>
          <div className="min-w-[9rem] space-y-0.5">
            <p className="ops-type-caption ops-text m-0">{pair.label}</p>
            <p className="ops-font-mono ops-type-caption ops-text-muted m-0">
              {formatContrastRatio(
                computeContrastRatio(
                  OPS_THEME_TOKENS[theme][pair.fg],
                  OPS_THEME_TOKENS[theme][pair.bg],
                ),
              )}{" "}
              · informativo
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * Contraste AA medido (AUDIT-D10) — ratios vía `contrast*` shared; ambos temas.
 */
export function OpsContrastSection() {
  return (
    <div className="space-y-4" data-testid="ops-ds-contrast">
      <OpsPanel>
        <OpsPanelHeader>
          <OpsPanelTitle>Contraste AA (light + dark)</OpsPanelTitle>
          <OpsPanelDescription>
            Ratios calculados con helpers shared (`computeContrastRatio` /
            `auditContrastPairs`) sobre tokens Ops. Sin Pass hardcoded. Texto
            ≥4.5:1 (también tono sobre su -soft). No-texto ≥3:1: borde de
            control y foco; -line ≥1.5:1 vs su -soft. Focus: ring accent 2px +
            offset 2px.
          </OpsPanelDescription>
        </OpsPanelHeader>
        <OpsPanelBody className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <ContrastThemeBlock theme="light" />
            <ContrastThemeBlock theme="dark" />
          </div>
          <p className="ops-type-caption ops-text-muted m-0">
            Focus ring demo:{" "}
            <button type="button" className="ops-chip ops-ring-accent">
              Tab aquí
            </button>
          </p>
        </OpsPanelBody>
      </OpsPanel>
    </div>
  );
}
