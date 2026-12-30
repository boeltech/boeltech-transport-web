import { describe, expect, it } from "vitest";
import { signDataStyle, signNameStyle, signTitleStyle } from "./signNameStyle";
import { signTextWidth } from "./signTextFit";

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

  it.each([
    ["Transportes Alcántara", 136, "100%", 40],
    ["Autotransportes Especializados del Bajío Norte", 104, "100%", 36],
  ])("al activar, %s: %s a %s", (name, size, face, small) => {
    expect(signNameStyle(name, "gantry")).toMatchObject({
      "--sign-name-size": size,
      "--sign-name-face": face,
      "--sign-title-small": small,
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

  it.each([
    ["rosa@ejemplo.com", 104, "100%", 44],
    ["maria.guadalupe.hernandez@transportes-ejemplo.com", 60, "62%", 28],
  ])("correo nuevo %s: %s a %s, %s en celular", (email, size, face, small) => {
    const fit = data(email, "new-email");
    expect(fit).toMatchObject({
      "--sign-data-size": size,
      "--sign-data-face": face,
      "--sign-data-size-small": small,
      "--sign-data-face-small": "62%",
    });
    // En un renglón: el ancho es el del correo entero.
    expect(Number(fit["--sign-data-em"])).toBeCloseTo(
      signTextWidth(email, face === "62%" ? 62 : 100),
      1,
    );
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

  it("con dos renglones fijos mide el más largo, y un espacio fijo no parte", () => {
    const longest = signTextWidth("ya está en uso", 100).toFixed(2);
    expect(signTitleStyle(["Ese correo", "ya está en uso"])).toEqual({
      "--sign-title-em": longest,
      "--sign-title-em-small": longest,
    });
    expect(signTitleStyle("Ese correo ya\u00a0está en\u00a0uso")).toMatchObject(
      {
        "--sign-title-em-small": longest,
      },
    );
  });
});
