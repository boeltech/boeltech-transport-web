import { describe, expect, it } from "vitest";
import { signNameStyle } from "./signNameStyle";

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
