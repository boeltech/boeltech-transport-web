/** Casos de la orden de diseño §6, con los pasos de la crítica r1 (P1-3). */
import { describe, expect, it } from "vitest";
import { fitSignText, signTextWidth, type SignStep } from "./signTextFit";

const NAME = "Autotransportes Especializados del Bajío Norte";
const COMPANY = "autotransportes-unidos-del-bajio-norte";
const EMAIL = "maria.guadalupe.hernandez@transportes-ejemplo.com";

const nameSteps: [SignStep, ...SignStep[]] = [
  [96, 100],
  [88, 100],
  [96, 80],
  [88, 80],
  [88, 62],
  [72, 62],
  [56, 62],
];
const companySteps: [SignStep, ...SignStep[]] = [
  [140, 62],
  [112, 62],
  [80, 62],
  [68, 62],
];
const emailSteps: [SignStep, ...SignStep[]] = [
  [56, 100],
  [56, 80],
  [56, 62],
  [44, 62],
];

describe("signTextWidth", () => {
  // Anchos reales en Chromium con estos archivos (visual/propuesta/medidas.json).
  it.each([
    ["Entra a tu empresa", 100, 10.24],
    ["Especializados del Bajío", 80, 9.41],
    [COMPANY, 62, 13.4],
    [EMAIL, 62, 18.34],
    ["transportes-alcantara", "hanken", 9.97],
  ] as const)("no se queda corto con «%s» a %s", (text, face, real) => {
    const width = signTextWidth(text, face);
    expect(width).toBeGreaterThanOrEqual(real);
    expect(width).toBeLessThan(real * 1.04);
  });

  it("cuenta un carácter desconocido como el más ancho", () => {
    expect(signTextWidth("漢", 100)).toBeGreaterThanOrEqual(
      signTextWidth("W", 100),
    );
  });

  it("da lo mismo con el acento junto o separado", () => {
    expect(signTextWidth("Baji\u0301o", 100)).toBe(signTextWidth("Bajío", 100));
  });
});

describe("fitSignText", () => {
  it("reparte el nombre largo en tres líneas a 88/80", () => {
    expect(
      fitSignText(NAME, {
        steps: nameSteps,
        width: 672,
        breakAt: "word",
        maxLines: 3,
      }),
    ).toEqual({
      size: 88,
      face: 80,
      lines: ["Autotransportes", "Especializados del", "Bajío Norte"],
    });
  });

  it("deja el nombre corto en el primer paso", () => {
    const fit = fitSignText("Transportes Alcántara", {
      steps: nameSteps,
      width: 672,
      breakAt: "word",
      maxLines: 3,
    });
    expect(fit).toEqual({
      size: 96,
      face: 100,
      lines: ["Transportes", "Alcántara"],
    });
  });

  it("deja en una línea el identificador de 38 letras y el correo largo", () => {
    expect(
      fitSignText(COMPANY, {
        steps: companySteps,
        width: 1104,
        breakAt: "hyphen",
      }),
    ).toEqual({ size: 80, face: 62, lines: [COMPANY] });
    expect(
      fitSignText(EMAIL, { steps: emailSteps, width: 1064, breakAt: "at" }),
    ).toEqual({ size: 56, face: 62, lines: [EMAIL] });
  });

  it("si ningún paso alcanza agrega líneas, sin perder letras ni inventar guiones", () => {
    const fit = fitSignText(COMPANY, {
      steps: companySteps,
      width: 500,
      breakAt: "hyphen",
    });
    expect(fit.size).toBe(68);
    expect(fit.lines.length).toBeGreaterThan(1);
    expect(fit.lines.join("")).toBe(COMPANY);

    const mail = fitSignText(EMAIL, {
      steps: [[28, 80]],
      width: 400,
      breakAt: "at",
    });
    expect(mail.lines).toEqual([
      "maria.guadalupe.hernandez",
      "@transportes-ejemplo.com",
    ]);
  });
});
