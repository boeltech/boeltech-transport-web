/**
 * Theme Types
 *
 * Tipos compartidos para el sistema de temas.
 * Ubicación: src/shared/ui/theme/types.ts
 */

import type { ColorPaletteId } from "./paletteRuntime";

/**
 * Modo de tema seleccionado por el usuario
 */
export type ThemeMode = "light" | "dark" | "system";

/**
 * Tema resuelto (el que realmente se aplica)
 */
export type ResolvedTheme = "light" | "dark";

export type { ColorPaletteId };

/**
 * Contexto del tema
 */
export interface ThemeContextValue {
  /** Modo seleccionado (light/dark/system) */
  mode: ThemeMode;
  /** Tema resuelto que se está aplicando */
  resolvedTheme: ResolvedTheme;
  /** Si está en modo oscuro */
  isDark: boolean;
  /** Si está en modo claro */
  isLight: boolean;
  /** Cambiar modo */
  setMode: (mode: ThemeMode) => void;
  /** Alternar entre light/dark */
  toggleTheme: () => void;
  /** Ciclar system → light → dark → system */
  cycleMode: () => void;
  /**
   * Modo para quien aún no elige tema, solo mientras una superficie lo pida
   * (p. ej. el acceso abre en claro). No se guarda y no altera una elección.
   */
  setUnchosenMode: (mode: ThemeMode | null) => void;
  /**
   * Modo que manda sobre cualquier elección, solo mientras una superficie lo
   * pida (la landing es clara siempre). No se guarda.
   */
  setForcedMode: (mode: ThemeMode | null) => void;
  /**
   * Paleta de color del DS (independiente de light/dark).
   * Default `v2` Patio (ink + ámbar + brand teal). `v1` = alternativa DS (azul-tinta).
   */
  colorPalette: ColorPaletteId;
  /** Cambiar paleta de color */
  setColorPalette: (palette: ColorPaletteId) => void;
  /** Alternar v1 ↔ v2 */
  cycleColorPalette: () => void;
}

/**
 * Configuración del ThemeProvider
 */
export interface ThemeProviderConfig {
  /** Tema por defecto */
  defaultMode?: ThemeMode;
  /** Key para localStorage */
  storageKey?: string;
  /** Atributo del elemento root (default: 'class') */
  attribute?: "class" | "data-theme";
  /** Paleta de color por defecto */
  defaultColorPalette?: ColorPaletteId;
  /** Key localStorage para la paleta */
  colorPaletteStorageKey?: string;
}
