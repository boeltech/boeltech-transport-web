/**
 * PLT-0001 · X8 — productos de la consola y alcance por operador.
 * Contrato: handoff-tec §D.1 / §D.2 (GET /platform/products, GET|PUT /platform/me/preferences).
 */

export interface PlatformProduct {
  code: string;
  name: string;
  /** Monograma neutro del ProductChip (MP4: los productos no tienen color). */
  monogram: string;
  usageUnits: string[];
}

export interface PlatformOperatorPreferences {
  /** null = todos los productos. */
  productScope: string | null;
}

export const platformProductScopeQueryKeys = {
  products: () => ["platform", "products"] as const,
  preferences: () => ["platform", "me", "preferences"] as const,
};
