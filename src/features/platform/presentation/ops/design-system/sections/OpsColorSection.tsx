import {
  OpsPanel,
  OpsPanelBody,
  OpsPanelDescription,
  OpsPanelHeader,
  OpsPanelTitle,
} from "../../ui/OpsPanel";

interface ColorRole {
  role: string;
  token: string;
  swatch: string;
  use: string;
  avoid: string;
}

const ROLES: readonly ColorRole[] = [
  {
    role: "bg",
    token: "--ops-bg",
    swatch: "var(--ops-bg)",
    use: "Canvas de página / shell",
    avoid: "Fondos white/cream ERP",
  },
  {
    role: "rail",
    token: "--ops-rail",
    swatch: "var(--ops-rail)",
    use: "Chrome lateral más oscuro",
    avoid: "Mezclar con surface de contenido",
  },
  {
    role: "surface",
    token: "--ops-surface",
    swatch: "var(--ops-surface)",
    use: "Paneles, thead, chips idle (entre canvas y elevated)",
    avoid: "Card blanca / soft teal",
  },
  {
    role: "elevated",
    token: "--ops-bg-elevated",
    swatch: "var(--ops-bg-elevated)",
    use: "Topbar, popovers, sheets, inputs, outline btn — ladder más clara",
    avoid: "Canvas full-page sin sheet",
  },
  {
    role: "border-subtle",
    token: "--ops-border-subtle",
    swatch: "var(--ops-border-subtle)",
    use: "Divisor: filas de tabla, separadores internos de panel",
    avoid: "Contorno de paneles o de controles",
  },
  {
    role: "border",
    token: "--ops-border",
    swatch: "var(--ops-border)",
    use: "Contorno 1px de paneles, tablas, KPI y overlays",
    avoid: "Borde de inputs y checks (usa border-control); purple / #0969DA",
  },
  {
    role: "border-control",
    token: "--ops-border-control",
    swatch: "var(--ops-border-control)",
    use: "Input, select, textarea, checkbox, radio, botón outline (≥3:1)",
    avoid: "Divisores o contorno de paneles",
  },
  {
    role: "fg",
    token: "--ops-fg",
    swatch: "var(--ops-fg)",
    use: "Texto primario",
    avoid: "Negro puro / teal wordmark ERP",
  },
  {
    role: "muted",
    token: "--ops-fg-muted",
    swatch: "var(--ops-fg-muted)",
    use: "Meta, texto secundario, encabezados de tabla",
    avoid: "Texto muted bajo AA",
  },
  {
    role: "accent",
    token: "--ops-accent",
    swatch: "var(--ops-accent)",
    use: "Azul acero Mando · CTA primary, focus ring, nav/cola activa, chip active",
    avoid: "#0969DA GH; tinta=acción; teal Patio; lavanda; sustituir danger",
  },
  {
    role: "notice",
    token: "--ops-notice",
    swatch: "var(--ops-notice)",
    use: "Señal banner info (Alert notice); acero tintado",
    avoid: "Usar como CTA/accent; azul Primer de marca",
  },
  {
    role: "ok",
    token: "--ops-ok",
    swatch: "var(--ops-ok)",
    use: "Lifecycle healthy / pago al corriente",
    avoid: "Success marketing genérico",
  },
  {
    role: "warn",
    token: "--ops-warn",
    swatch: "var(--ops-warn)",
    use: "Cobro pendiente (past_due), atención, vista previa de impacto",
    avoid: "Confundir con accent o con suspensión",
  },
  {
    role: "danger",
    token: "--ops-danger",
    swatch: "var(--ops-danger)",
    use: "Suspendido, cobro fallido, destructive, errores form",
    avoid: "Usar en mora operable (eso es warn)",
  },
  ...(["ok", "warn", "danger", "notice"] as const).flatMap((tone) => [
    {
      role: `${tone}-soft`,
      token: `--ops-${tone}-soft`,
      swatch: `var(--ops-${tone}-soft)`,
      use: `Fondo sólido de badge, sello y alerta ${tone}`,
      avoid: "color-mix con surface (vuelve lavanda el estado)",
    },
    {
      role: `${tone}-line`,
      token: `--ops-${tone}-line`,
      swatch: `var(--ops-${tone}-line)`,
      use: `Borde de badge, sello y alerta ${tone} (≥1.5:1 vs su -soft)`,
      avoid: "Texto o icono (usa el tono base)",
    },
  ]),
  {
    role: "accent-fg",
    token: "--ops-accent-fg",
    swatch: "var(--ops-accent-fg)",
    use: "Texto sobre primary y sobre botón danger",
    avoid: "Texto de párrafo",
  },
  {
    role: "scrim",
    token: "--ops-scrim",
    swatch: "var(--ops-scrim)",
    use: "Backdrop de sheet y dialog",
    avoid: "Tinta de texto",
  },
  {
    role: "skeleton",
    token: "--ops-skeleton",
    swatch: "var(--ops-skeleton)",
    use: "Marca de carga. No es texto y no anima.",
    avoid: "Texto de interfaz o shimmer",
  },
] as const;

export function OpsColorSection() {
  return (
    <div className="space-y-4" data-testid="ops-ds-color">
      <OpsPanel>
        <OpsPanelHeader>
          <OpsPanelTitle>Roles de color</OpsPanelTitle>
          <OpsPanelDescription>
            ops-ds 0.2 · pares light/dark «Mando acero» (neutros fríos hue ~250,
            acento acero). Tres bordes: divisor, contorno y control. Estado
            sólido con -soft (fondo) y -line (borde), sin color-mix. Sin
            ops-lime. Sin Conform ERP · sin #0969DA.
          </OpsPanelDescription>
        </OpsPanelHeader>
        <OpsPanelBody className="space-y-2">
          {ROLES.map((row) => (
            <div
              key={row.token}
              className="ops-rounded ops-hairline grid gap-3 p-3 sm:grid-cols-[auto_1fr]"
            >
              <div
                className="ops-rounded h-12 w-12 shrink-0 ops-hairline"
                style={{ background: row.swatch }}
                aria-hidden
              />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="ops-type-title">{row.role}</span>
                  <code className="ops-type-caption ops-text-muted">
                    {row.token}
                  </code>
                </div>
                <p className="ops-type-caption">
                  <span className="ops-text-ok">Usar:</span>{" "}
                  <span className="ops-text">{row.use}</span>
                </p>
                <p className="ops-type-caption">
                  <span className="ops-text-danger">No usar:</span>{" "}
                  <span className="ops-text-muted">{row.avoid}</span>
                </p>
              </div>
            </div>
          ))}
        </OpsPanelBody>
      </OpsPanel>
    </div>
  );
}
