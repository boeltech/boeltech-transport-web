import type { GeofenceTypeCode } from "../../domain";
import { GEOFENCE_LEGEND_GROUP_SVG, geofenceGlyphSvg } from "./geofenceGlyphs";

/** Forma del lugar para filas y leyenda (18 px). Decorativa: el tipo va escrito al lado. */
export function GeofenceGlyph({
  kind,
  className,
}: {
  readonly kind: GeofenceTypeCode | "group";
  readonly className?: string;
}) {
  const isGroup = kind === "group";
  return (
    <svg
      width="18"
      height="18"
      viewBox={isGroup ? "0 0 32 32" : "2 2 24 24"}
      className={className}
      data-geofence-glyph={kind}
      aria-hidden
      // Fragmentos constantes de geofenceGlyphs.ts, sin texto de usuario.
      dangerouslySetInnerHTML={{
        __html: isGroup ? GEOFENCE_LEGEND_GROUP_SVG : geofenceGlyphSvg(kind),
      }}
    />
  );
}
