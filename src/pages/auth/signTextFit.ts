/**
 * Ancho de un texto del letrero sin medir el navegador: así el tamaño correcto
 * sale desde el primer cuadro, aunque la letra todavía no cargue.
 */
import { SIGN_GLYPH_WIDTHS } from "./signGlyphWidths";

/** Ancho de letra de Anybody 700, en porcentaje, o Hanken Grotesk 700. */
export type SignFace = 62 | 80 | 100 | "hanken";

const FACE_INDEX = { 62: 0, 80: 1, 100: 2, hanken: 3 } as const;

/** Separación de letras de `signage.css`, en em. */
const LETTER_SPACING = { 62: 0.01, 80: -0.02, 100: -0.02, hanken: 0 } as const;

/**
 * Lo que el navegador puede sumar por kerning y redondeo. En 62 textos reales
 * la suma queda, a lo más, 0.5 % corta.
 */
const SAFETY = 1.01;

const WIDEST = [0, 1, 2, 3].map((face) =>
  Math.max(...Object.values(SIGN_GLYPH_WIDTHS).map((widths) => widths[face])),
);

/** Ancho en em, con margen. Un carácter desconocido cuenta como el más ancho. */
export function signTextWidth(text: string, face: SignFace): number {
  const index = FACE_INDEX[face];
  let width = 0;
  // Un espacio que no se parte mide lo mismo.
  for (const char of text.normalize("NFC").replaceAll("\u00a0", " ")) {
    width +=
      (SIGN_GLYPH_WIDTHS[char]?.[index] ?? WIDEST[index]) / 1000 +
      LETTER_SPACING[face];
  }
  return width * SAFETY;
}

/** Tamaño en px, ancho de letra y, si es propio del paso, máximo de líneas. */
export type SignStep = readonly [
  size: number,
  face: SignFace,
  maxLines?: number,
];

/** Dónde puede partirse: entre palabras, tras un guion o antes de la arroba. */
export type SignBreak = "word" | "hyphen" | "at";

const PIECES: Record<SignBreak, RegExp> = {
  word: /\S+\s*/g,
  hyphen: /[^-]*-+|[^-]+/g,
  at: /@?[^@]+/g,
};

export type SignTextFit = {
  size: number;
  face: SignFace;
  lines: string[];
};

function breakLines(
  text: string,
  [size, face]: SignStep,
  width: number,
  breakAt: SignBreak,
): string[] {
  const lines: string[] = [];
  for (const piece of text.match(PIECES[breakAt]) ?? [text]) {
    const current = lines.at(-1);
    const joined = (current ?? "") + piece;
    if (
      current !== undefined &&
      signTextWidth(joined.trimEnd(), face) * size <= width
    ) {
      lines[lines.length - 1] = joined;
    } else {
      lines.push(piece);
    }
  }
  return lines.map((line) => line.trimEnd());
}

/**
 * Primer paso en el que el texto cabe en `width` px con `maxLines` líneas. Si
 * ninguno alcanza, el último con las líneas que haga falta: no se corta.
 */
export function fitSignText(
  text: string,
  {
    steps,
    width,
    breakAt,
    maxLines = 1,
  }: {
    steps: readonly [SignStep, ...SignStep[]];
    width: number;
    breakAt: SignBreak;
    maxLines?: number;
  },
): SignTextFit {
  let fit: SignTextFit | undefined;
  for (const step of steps) {
    const [size, face, stepLines = maxLines] = step;
    const lines = breakLines(text, step, width, breakAt);
    fit = { size, face, lines };
    if (
      lines.length <= stepLines &&
      lines.every((line) => signTextWidth(line, face) * size <= width)
    ) {
      break;
    }
  }
  return fit!;
}
