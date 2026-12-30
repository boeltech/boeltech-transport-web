import {
  FLEET_ALERT_BADGE_SVG,
  FLEET_LEGEND_PLACE_SVG,
  fleetGlyphSvg,
  fleetLegendGroupSvg,
} from "./fleetGlyphs";
import type { FleetUnitSignal } from "../utils/fleetUnits";

export interface FleetGlyphProps {
  readonly kind: FleetUnitSignal | "alert" | "group" | "place";
  readonly courseDeg?: number | null;
  /** Con nombre es imagen; sin él, decorativa. */
  readonly label?: string;
  readonly className?: string;
}

const LEGEND_GROUP_COUNT = 4;

function resolveSvg(kind: FleetGlyphProps["kind"], courseDeg: number | null) {
  if (kind === "alert") {
    return { viewBox: "-10 -10.5 20 20", html: FLEET_ALERT_BADGE_SVG };
  }
  if (kind === "group") {
    return {
      viewBox: "0 0 18 18",
      html: fleetLegendGroupSvg(LEGEND_GROUP_COUNT),
    };
  }
  if (kind === "place") {
    return { viewBox: "0 0 18 18", html: FLEET_LEGEND_PLACE_SVG };
  }
  return { viewBox: "2 2 24 24", html: fleetGlyphSvg(kind, courseDeg) };
}

/** Forma de estado para filas y leyenda (18 px). */
export function FleetGlyph({
  kind,
  courseDeg = null,
  label,
  className,
}: FleetGlyphProps) {
  const { viewBox, html } = resolveSvg(kind, courseDeg);
  return (
    <svg
      width="18"
      height="18"
      viewBox={viewBox}
      className={className}
      data-fleet-glyph={kind}
      {...(label
        ? { role: "img", "aria-label": label }
        : { "aria-hidden": true })}
      // Fragmentos constantes de fleetGlyphs.ts, sin texto de usuario.
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
