import type { ResolvedTheme } from "@shared/ui/theme/types";

export const MAPBOX_STYLE_LIGHT = "mapbox://styles/mapbox/streets-v12";
export const MAPBOX_STYLE_DARK = "mapbox://styles/mapbox/dark-v11";

/** Prefijo Mapbox GL Style Spec → segmento username/style_id de Static Images API. */
const MAPBOX_STYLE_SPEC_PREFIX = "mapbox://styles/";

export function resolveMapboxStyle(resolvedTheme: ResolvedTheme): string {
  return resolvedTheme === "dark" ? MAPBOX_STYLE_DARK : MAPBOX_STYLE_LIGHT;
}

/**
 * Segmento `username/style_id` para Mapbox Static Images API
 * (`…/styles/v1/{segment}/static/…`), alineado a `resolveMapboxStyle`.
 *
 * light → `mapbox/streets-v12` · dark → `mapbox/dark-v11`
 */
export function resolveMapboxStaticStyleId(
  resolvedTheme: ResolvedTheme,
): string {
  const styleUrl = resolveMapboxStyle(resolvedTheme);
  if (!styleUrl.startsWith(MAPBOX_STYLE_SPEC_PREFIX)) {
    throw new Error(
      `resolveMapboxStaticStyleId: unexpected Mapbox style URL "${styleUrl}"`,
    );
  }
  return styleUrl.slice(MAPBOX_STYLE_SPEC_PREFIX.length);
}
