/**
 * Tamaño de los textos variables del letrero: el nombre de la empresa en la
 * invitación y al activar, el identificador, el correo y los títulos. Los pasos son los de la
 * orden de diseño §6, para un tablero de 1440 y otro de 390 px; en otros anchos
 * `signage.css` reduce la letra para que quepa la línea más larga.
 */
import type { CSSProperties } from "react";
import {
  fitSignText,
  signTextWidth,
  type SignBreak,
  type SignFace,
  type SignStep,
} from "./signTextFit";

type Steps = readonly [SignStep, ...SignStep[]];

const spacing = (face: SignFace) => (face === 62 ? "0.01em" : "-0.02em");

const WIDE = {
  width: 672,
  steps: [
    [96, 100],
    [88, 100],
    [96, 80],
    [88, 80],
    [88, 62],
    [72, 62],
    [56, 62],
  ] satisfies Steps,
};

/** Activar: el tablero va de poste a poste. */
const GANTRY = {
  width: 1104,
  steps: [
    [136, 100, 2],
    [120, 100, 2],
    [104, 100],
    [96, 80],
    [80, 80],
    [80, 62],
    [72, 62],
  ] satisfies Steps,
};

const SMALL = {
  width: 282,
  steps: [
    [40, 100],
    [36, 80],
    [36, 62],
    [28, 62],
  ] satisfies Steps,
};

function fitName(
  name: string,
  { width, steps }: { width: number; steps: Steps },
) {
  const { size, face } = fitSignText(name, {
    steps,
    width,
    breakAt: "word",
    maxLines: 3,
  });
  const longestWord = Math.max(
    ...name.split(/\s+/).map((word) => signTextWidth(word, face)),
  );
  return {
    size,
    face: `${face}%`,
    spacing: spacing(face),
    // Una palabra que no cabe ni en el último paso se parte: no se achica más.
    em: Math.min(longestWord, width / size).toFixed(2),
  };
}

export function signNameStyle(
  name: string,
  board: "post" | "gantry" = "post",
): CSSProperties {
  const wide = fitName(name, board === "gantry" ? GANTRY : WIDE);
  const small = fitName(name, SMALL);
  return {
    "--sign-name-size": wide.size,
    "--sign-name-face": wide.face,
    "--sign-name-spacing": wide.spacing,
    "--sign-title-em": wide.em,
    "--sign-title-small": small.size,
    "--sign-name-face-small": small.face,
    "--sign-name-spacing-small": small.spacing,
    "--sign-title-em-small": small.em,
  } as CSSProperties;
}

type DataFit = {
  width: number;
  steps: Steps;
  breakAt: SignBreak;
  maxLines?: number;
};

/** Dato destacado de un letrero sin campos. */
const DATA = {
  company: {
    wide: {
      width: 1104,
      steps: [
        [140, 62],
        [112, 62],
        [80, 62],
        [68, 62],
      ],
      breakAt: "hyphen",
    },
    small: {
      width: 282,
      steps: [
        [56, 62],
        [44, 62],
      ],
      breakAt: "hyphen",
      maxLines: 2,
    },
  },
  // 40 px menos: el «Si» que va en su renglón.
  email: {
    wide: {
      width: 1064,
      steps: [
        [56, 100],
        [56, 80],
        [56, 62],
        [44, 62],
      ],
      breakAt: "at",
    },
    small: {
      // 2 px más: el margen de `signTextWidth` no baja de paso al que sí cabe.
      width: 284,
      steps: [
        [28, 100],
        [28, 80],
        [24, 62],
      ],
      breakAt: "at",
    },
  },
  // El correo solo en su renglón. El ancho suma el margen de `signTextWidth`.
  "new-email": {
    wide: {
      width: 1116,
      steps: [
        [140, 100],
        [128, 100],
        [112, 100],
        [104, 100],
        [104, 80],
        [104, 62],
        [88, 62],
        [80, 62],
        [72, 62],
        [60, 62],
      ],
      breakAt: "at",
    },
    small: {
      width: 284,
      steps: [
        [40, 100],
        [40, 80],
        [44, 62],
        [36, 62],
        [36, 62, 2],
        [32, 62, 2],
        [28, 62, 2],
      ],
      breakAt: "at",
    },
  },
} satisfies Record<string, { wide: DataFit; small: DataFit }>;

function fitData(text: string, options: DataFit) {
  const { size, face, lines } = fitSignText(text, options);
  const longest = Math.max(...lines.map((line) => signTextWidth(line, face)));
  return {
    size,
    face: `${face}%`,
    spacing: spacing(face),
    em: Math.min(longest, options.width / size).toFixed(2),
  };
}

export function signDataStyle(
  text: string,
  kind: keyof typeof DATA,
): CSSProperties {
  const wide = fitData(text, DATA[kind].wide);
  const small = fitData(text, DATA[kind].small);
  return {
    "--sign-data-size": wide.size,
    "--sign-data-face": wide.face,
    "--sign-data-spacing": wide.spacing,
    "--sign-data-em": wide.em,
    "--sign-data-size-small": small.size,
    "--sign-data-face-small": small.face,
    "--sign-data-spacing-small": small.spacing,
    "--sign-data-em-small": small.em,
  } as CSSProperties;
}

/**
 * Título de un letrero sin campos: un renglón y, en celular, hasta `lines`. Con
 * dos renglones fijos, el más largo en cualquier ancho.
 */
export function signTitleStyle(
  title: string | readonly [string, string],
  lines: 1 | 2 = 2,
): CSSProperties {
  const width = (text: string) => signTextWidth(text, 100);
  if (typeof title !== "string") {
    const longest = Math.max(...title.map(width)).toFixed(2);
    return {
      "--sign-title-em": longest,
      "--sign-title-em-small": longest,
    } as CSSProperties;
  }
  const words = title.split(" ");
  // El corte más parejo, que es el que elige `text-wrap: balance`.
  const small =
    lines === 1 || words.length === 1
      ? width(title)
      : Math.min(
          ...words
            .slice(1)
            .map((_, index) =>
              Math.max(
                width(words.slice(0, index + 1).join(" ")),
                width(words.slice(index + 1).join(" ")),
              ),
            ),
        );
  return {
    "--sign-title-em": width(title).toFixed(2),
    "--sign-title-em-small": small.toFixed(2),
  } as CSSProperties;
}
