/**
 * Ancla light brand Patio v2 (`--palette-brand` en index.css).
 * Fallback SSR / sin CSS var: no hue 250 azul-tinta.
 */
export const MAPBOX_CHART_PRIMARY_FALLBACK = "oklch(0.54 0.13 205)";

/** Lee --chart-1 del documento para pintar capas Mapbox (line-color, etc.). */
export function getChartPrimaryColor(): string {
  if (typeof document === "undefined") {
    return MAPBOX_CHART_PRIMARY_FALLBACK;
  }

  const value = getComputedStyle(document.documentElement)
    .getPropertyValue("--chart-1")
    .trim();

  return value || MAPBOX_CHART_PRIMARY_FALLBACK;
}

/**
 * Token de color del documento en `rgb()`. Mapbox GL no entiende `oklch()`, que es como
 * están escritos los tokens: el navegador lo convierte al pintar un pixel.
 */
export function getMapThemeColor(token: `--${string}`): string {
  const value = getComputedStyle(document.documentElement)
    .getPropertyValue(token)
    .trim();
  const context = document.createElement("canvas").getContext("2d");
  if (!context) return value;
  context.fillStyle = value;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return `rgb(${r}, ${g}, ${b})`;
}
