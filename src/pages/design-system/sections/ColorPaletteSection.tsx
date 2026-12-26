/**
 * ColorPaletteSection
 *
 * Muestra:
 *   - Switch paleta v1 ↔ v2
 *   - Anclas Patio (solo v2)
 *   - Escala primary 50→950
 *   - Tokens semánticos (solid + soft)
 *   - Surfaces y neutrals
 *   - Sidebar tokens
 *
 * Cada swatch lee directamente el token CSS para que cualquier cambio
 * futuro en index.css se vea reflejado sin re-build de este código.
 */

import { Card, CardContent, CardHeader, CardTitle } from "@shared/ui/card";
import { useTheme } from "@/shared/hooks/useTheme";
import {
  COLOR_PALETTE_META,
  PaletteSegmented,
} from "@shared/ui/theme";

interface SwatchProps {
  label: string;
  /** CSS custom property name sin var(), ej. "primary-600" */
  token: string;
  /** Variable para el texto sobre el swatch */
  textToken?: string;
  /** Notas opcionales (ej. "Primary base") */
  note?: string;
}

function Swatch({ label, token, textToken = "foreground", note }: SwatchProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <div
        className="flex h-16 items-end rounded-lg border px-3 py-2 shadow-sm"
        style={{
          backgroundColor: `var(--${token})`,
          color: `var(--${textToken})`,
        }}
      >
        <span className="font-mono text-xs font-semibold">{label}</span>
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <code className="font-mono text-[11px] text-muted-foreground">
          --{token}
        </code>
        {note ? (
          <span className="text-[11px] text-muted-foreground">{note}</span>
        ) : null}
      </div>
    </div>
  );
}

const PRIMARY_STEPS = [
  "50",
  "100",
  "200",
  "300",
  "400",
  "500",
  "600",
  "700",
  "800",
  "900",
  "950",
] as const;

const SEMANTIC_TOKENS = [
  {
    name: "success",
    label: "Success",
    note: "Operación completada, viaje finalizado",
  },
  { name: "warning", label: "Warning", note: "Licencia por vencer, pendiente" },
  { name: "info", label: "Info", note: "Notas, hints, neutral activo" },
  {
    name: "destructive",
    label: "Destructive",
    note: "Eliminar, cancelar, error",
  },
  { name: "neutral", label: "Neutral", note: "Borrador, inactivo, archivado" },
] as const;

const PATIO_ANCHORS = [
  {
    token: "palette-ink",
    label: "ink",
    note: "Estructura / chrome",
    textToken: "palette-on-dark",
  },
  {
    token: "palette-amber",
    label: "ámbar",
    note: "Señal",
    textToken: "palette-on-amber",
  },
  {
    token: "palette-brand",
    label: "brand",
    note: "Teal Operate ≈ #008292",
    textToken: "primary-foreground",
  },
  {
    token: "palette-concrete",
    label: "concrete",
    note: "Superficie",
    textToken: "foreground",
  },
  {
    token: "palette-elevated",
    label: "elevated",
    note: "Canvas",
    textToken: "foreground",
  },
  {
    token: "palette-muted",
    label: "muted",
    note: "Texto secundario",
    textToken: "foreground",
  },
  {
    token: "palette-amber-soft",
    label: "ámbar soft",
    note: "Señal soft / warning",
    textToken: "palette-amber-soft-foreground",
  },
  {
    token: "palette-ink-raised",
    label: "ink raised",
    note: "Hover sidebar",
    textToken: "palette-on-dark",
  },
  {
    token: "palette-hairline",
    label: "hairline",
    note: "Bordes",
    textToken: "foreground",
  },
] as const;

export function ColorPaletteSection() {
  const { isDark, colorPalette } = useTheme();
  /** Semantic `--primary` target step (light → 600, dark → 500). */
  const primarySemanticStep = isDark ? "500" : "600";
  const paletteMeta = COLOR_PALETTE_META[colorPalette];
  const isV2 = colorPalette === "v2";

  return (
    <div className="space-y-8">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
          <div className="space-y-1">
            <CardTitle>Paleta activa</CardTitle>
            <p className="text-sm text-muted-foreground">
              {paletteMeta.description} Persistido en{" "}
              <code className="font-mono text-xs">boeltech-palette</code>.
              Default de producto: v2 Patio (triad ink / ámbar / brand).
            </p>
          </div>
          <PaletteSegmented />
        </CardHeader>
      </Card>

      {isV2 ? (
        <Card>
          <CardHeader>
            <CardTitle>Anclas Patio</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-5">
              {PATIO_ANCHORS.map((a) => (
                <Swatch
                  key={a.token}
                  label={a.label}
                  token={a.token}
                  textToken={a.textToken}
                  note={a.note}
                />
              ))}
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              Triad Operate:{" "}
              <code className="font-mono text-xs">--primary</code> → brand Teal
              Operate (hue 205, ≈ #008292),{" "}
              <code className="font-mono text-xs">--warning</code> / riel → ámbar
              (señal, no CTA),{" "}
              <code className="font-mono text-xs">--sidebar</code> → ink.
              Neutros en hue 256. Ámbar ERP es un poco más claro que el landing
              (#d58a17 vs #c98512) para señal en UI densa.
            </p>
          </CardContent>
        </Card>
      ) : null}

      {/* Primary scale */}
      <Card>
        <CardHeader>
          <CardTitle>
            Primary scale —{" "}
            {isV2 ? "Teal Operate / brand (hue 205)" : "azul-tinta (hue 250)"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-11">
            {PRIMARY_STEPS.map((step) => {
              const isSemanticBase = step === primarySemanticStep;
              return (
                <Swatch
                  key={step}
                  label={step}
                  token={`primary-${step}`}
                  textToken={
                    Number(step) >= 500 ? "primary-foreground" : "foreground"
                  }
                  note={
                    isSemanticBase
                      ? isDark
                        ? "BASE dark (--primary)"
                        : "BASE light (--primary)"
                      : undefined
                  }
                />
              );
            })}
          </div>
          <p className="mt-4 text-sm text-muted-foreground">
            El token semántico{" "}
            <code className="font-mono text-xs">--primary</code> apunta a{" "}
            <code className="font-mono text-xs">--primary-600</code> en light y a{" "}
            <code className="font-mono text-xs">--primary-500</code> en dark.{" "}
            <code className="font-mono text-xs">--ring</code> usa{" "}
            <code className="font-mono text-xs">primary-500</code> (light) /{" "}
            <code className="font-mono text-xs">primary-400</code> (dark). La
            escala completa está disponible como utilidades Tailwind:{" "}
            <code className="font-mono text-xs">bg-primary-50</code>,{" "}
            <code className="font-mono text-xs">text-primary-700</code>, etc.
          </p>
        </CardContent>
      </Card>

      {/* Surfaces */}
      <Card>
        <CardHeader>
          <CardTitle>Surfaces & neutrals</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <Swatch label="background" token="background" />
            <Swatch label="card" token="card" textToken="card-foreground" />
            <Swatch
              label="popover"
              token="popover"
              textToken="popover-foreground"
            />
            <Swatch
              label="secondary"
              token="secondary"
              textToken="secondary-foreground"
            />
            <Swatch label="muted" token="muted" textToken="muted-foreground" />
            <Swatch label="accent" token="accent" textToken="accent-foreground" />
          </div>
        </CardContent>
      </Card>

      {/* Semantic */}
      <Card>
        <CardHeader>
          <CardTitle>Semantic tokens — solid + soft</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            {SEMANTIC_TOKENS.map((t) => (
              <div
                key={t.name}
                className="grid grid-cols-1 gap-4 sm:grid-cols-[180px_1fr_1fr]"
              >
                <div className="space-y-1">
                  <h4 className="text-sm font-semibold">{t.label}</h4>
                  <p className="text-xs text-muted-foreground">{t.note}</p>
                </div>
                <Swatch
                  label="solid"
                  token={t.name}
                  textToken={`${t.name}-foreground`}
                />
                <Swatch
                  label="soft"
                  token={`${t.name}-soft`}
                  textToken={`${t.name}-soft-foreground`}
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Sidebar tokens */}
      <Card>
        <CardHeader>
          <CardTitle>
            Sidebar palette{isV2 ? " — ink + teal + ámbar" : ""}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            <Swatch
              label="sidebar"
              token="sidebar"
              textToken="sidebar-foreground"
            />
            <Swatch
              label="sidebar-primary"
              token="sidebar-primary"
              textToken="sidebar-primary-foreground"
            />
            <Swatch
              label="sidebar-accent"
              token="sidebar-accent"
              textToken="sidebar-accent-foreground"
            />
            <Swatch
              label="sidebar-active"
              token="sidebar-active"
              textToken="sidebar-active-foreground"
            />
            <Swatch label="sidebar-border" token="sidebar-border" />
          </div>
          {isV2 ? (
            <p className="mt-4 text-sm text-muted-foreground">
              En v2 el marco es ink; el ítem activo usa teal oscuro (
              <code className="font-mono text-xs">--sidebar-active</code>) y su
              riel, ámbar (
              <code className="font-mono text-xs">--sidebar-primary</code>
              ). CTAs y{" "}
              <code className="font-mono text-xs">bg-primary</code> son brand
              Teal Operate — el ámbar no sustituye al primary.
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
