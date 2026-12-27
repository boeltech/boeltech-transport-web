import { describe, expect, it } from "vitest";
import { signDataStyle, signNameStyle, signTitleStyle } from "./signNameStyle";

const style = (name: string) =>
  signNameStyle(name) as unknown as Record<string, string | number>;

describe("signNameStyle", () => {
  it("nombre corto: el primer paso", () => {
    expect(style("Transportes Alcántara")).toMatchObject({
      "--sign-name-size": 96,
      "--sign-name-face": "100%",
      "--sign-title-small": 40,
      "--sign-name-face-small": "100%",
    });
  });

  it("nombre largo: 88/80 en escritorio y 36/80 en celular", () => {
    expect(
      style("Autotransportes Especializados del Bajío Norte"),
    ).toMatchObject({
      "--sign-name-size": 88,
      "--sign-name-face": "80%",
      "--sign-title-small": 36,
      "--sign-name-face-small": "80%",
    });
  });

  it("una palabra que no cabe se parte: no baja del último paso", () => {
    const long = style("Transportesespecializadosdelbajionorteycentro");
    expect(long["--sign-name-size"]).toBe(56);
    expect(672 / Number(long["--sign-title-em"])).toBeCloseTo(56, 0);
    expect(282 / Number(long["--sign-title-em-small"])).toBeCloseTo(28, 0);
  });
});

describe("signDataStyle", () => {
  const data = (...args: Parameters<typeof signDataStyle>) =>
    signDataStyle(...args) as unknown as Record<string, string | number>;

  it.each([
    ["transportes-alcantara", 140, 56],
    ["autotransportes-unidos-del-bajio-norte", 80, 44],
  ])("identificador %s: %s en escritorio, %s en celular", (id, wide, small) => {
    expect(data(id, "company")).toMatchObject({
      "--sign-data-size": wide,
      "--sign-data-face": "62%",
      "--sign-data-size-small": small,
    });
  });

  it.each([
    ["rosa@ejemplo.com", 56, "100%", 28],
    ["maria.guadalupe.hernandez@transportes-ejemplo.com", 56, "62%", 24],
  ])("correo %s: %s a %s, %s en celular", (email, size, face, small) => {
    expect(data(email, "email")).toMatchObject({
      "--sign-data-size": size,
      "--sign-data-face": face,
      "--sign-data-size-small": small,
    });
  });

  it("un dato que no cabe se parte: no baja del último paso", () => {
    const long = data("a".repeat(120), "company");
    expect(1104 / Number(long["--sign-data-em"])).toBeCloseTo(68, 0);
  });
});

describe("signTitleStyle", () => {
  it("en celular mide el corte más parejo", () => {
    const em = (title: string, lines?: 1 | 2) =>
      Number(
        (signTitleStyle(title, lines) as Record<string, string>)[
          "--sign-title-em-small"
        ],
      );
    expect(em("Este enlace ya no sirve")).toBeCloseTo(6.02 * 1.01, 1);
    expect(em("Revisa tu correo", 1)).toBeCloseTo(8.86 * 1.01, 1);
    expect(em("Listo")).toBe(em("Listo", 1));
  });
});
