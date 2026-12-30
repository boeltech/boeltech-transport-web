import type { GeofenceTypeCode } from "../../domain";
import {
  GEOFENCE_LEGEND_GROUP_SVG,
  GEOFENCE_PIN_SVG,
  geofenceGlyphSvg,
} from "./geofenceGlyphs";

const VIEW_BOX = { group: "0 0 32 32", pin: "0 0 32 40" };
const CONTENT = { group: GEOFENCE_LEGEND_GROUP_SVG, pin: GEOFENCE_PIN_SVG };

/** Forma del lugar para filas y leyenda (18 px). Decorativa: el tipo va escrito al lado. */
export function GeofenceGlyph({
  kind,
  className,
}: {
  readonly kind: GeofenceTypeCode | "group" | "pin";
  readonly className?: string;
}) {
  const isPlace = kind === "yard" || kind === "client";
  return (
    <svg
      width="18"
      height="18"
      viewBox={isPlace ? "2 2 24 24" : VIEW_BOX[kind]}
      className={className}
      data-geofence-glyph={kind}
      aria-hidden
      // Fragmentos constantes de geofenceGlyphs.ts, sin texto de usuario.
      dangerouslySetInnerHTML={{
        __html: isPlace ? geofenceGlyphSvg(kind) : CONTENT[kind],
      }}
    />
  );
}
