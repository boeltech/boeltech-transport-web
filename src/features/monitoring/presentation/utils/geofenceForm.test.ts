import { describe, expect, it } from "vitest";
import {
  geofenceFormSchema,
  parseCoordinates,
  parseRadius,
  stepRadius,
  toGeofenceName,
} from "./geofenceForm";

describe("geofenceForm", () => {
  it.each([
    ["25.54000, -100.95000", { latitude: 25.54, longitude: -100.95 }],
    [" 25.54,-100.95 ", { latitude: 25.54, longitude: -100.95 }],
    ["25.54 -100.95", { latitude: 25.54, longitude: -100.95 }],
    ["(25.54, -100.95)", { latitude: 25.54, longitude: -100.95 }],
    ["25.54", null],
    ["25.54, -100.95, 3", null],
    ["91, -100", null],
    ["25, -181", null],
    ["0, 0", null],
    ["25,54 -100,95", null],
    ["norte", null],
  ])("coordenadas «%s»", (text, expected) => {
    expect(parseCoordinates(text)).toEqual(expected);
  });

  it.each([
    ["100", 100],
    ["1000", 1000],
    ["1,000", 1000],
    ["99", null],
    ["1001", null],
    ["250.5", null],
    ["", null],
  ])("radio «%s»", (text, expected) => {
    expect(parseRadius(text)).toBe(expected);
  });

  it("sube y baja 50 m sin salirse del rango", () => {
    expect(stepRadius("200", 1)).toBe("250");
    expect(stepRadius("120", -1)).toBe("100");
    expect(stepRadius("5000", 1)).toBe("1000");
    expect(stepRadius("", 1)).toBe("250");
  });

  it("el nombre tomado de un domicilio cabe en 40 caracteres", () => {
    expect([...toGeofenceName("é".repeat(60))]).toHaveLength(40);
  });

  it("junta todos los errores con sus textos", () => {
    const result = geofenceFormSchema.safeParse({
      coordinates: "x",
      name: " ",
      type: null,
      radius: "20",
      point: { latitude: 1, longitude: 1 },
      source: null,
    });
    const messages = result.error?.issues.map((i) => [i.path[0], i.message]);
    expect(messages).toEqual([
      ["coordinates", "Revisa las coordenadas. Ejemplo: 25.54000, -100.95000"],
      ["name", "Escribe un nombre."],
      ["type", "Elige un tipo."],
      ["radius", "El radio debe estar entre 100 y 1,000 m."],
    ]);
  });
});
