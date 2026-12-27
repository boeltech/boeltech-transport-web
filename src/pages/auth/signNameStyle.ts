/**
 * Tamaño del nombre de la empresa en el letrero de la invitación. Los pasos son
 * los de la orden de diseño §6, para un tablero de 1440 y otro de 390 px; en
 * otros anchos `signage.css` reduce la letra para que quepa la palabra más larga.
 */
import type { CSSProperties } from "react";
import { fitSignText, signTextWidth, type SignStep } from "./signTextFit";

type Steps = readonly [SignStep, ...SignStep[]];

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
    spacing: face === 62 ? "0.01em" : "-0.02em",
    // Una palabra que no cabe ni en el último paso se parte: no se achica más.
    em: Math.min(longestWord, width / size).toFixed(2),
  };
}

export function signNameStyle(name: string): CSSProperties {
  const wide = fitName(name, WIDE);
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
