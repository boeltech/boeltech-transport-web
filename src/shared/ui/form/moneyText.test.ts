import { describe, expect, it } from "vitest";
import { readMoneyText, toEditableMoney } from "./moneyText";

const amount = (text: string, options?: Parameters<typeof readMoneyText>[1]) => {
  const read = readMoneyText(text, options);
  return read.kind === "amount" ? read.value : read.kind;
};

describe("readMoneyText", () => {
  it.each([
    ["2345.67", 2345.67],
    ["2,345.67", 2345.67],
    ["$2,345.67", 2345.67],
    ["MXN 2,345.67", 2345.67],
    ["$ 1 234 567.80", 1234567.8],
    ["1,500", 1500],
    ["1,500.", 1500],
    ["1,234,567", 1234567],
    ["1500,25", 1500.25],
    ["1500,5", 1500.5],
    ["1,5", 1.5],
    [",50", 0.5],
    [".5", 0.5],
    ["0", 0],
    ["1.2345", 1.2345],
  ])("«%s» es %s", (text, expected) => {
    expect(amount(text)).toBe(expected);
  });

  it.each([
    "1,2345",
    "1234,500",
    "0,500",
    "12,34.56",
    "1.500,25",
    "1.2.3",
    "1,23,4",
    "12-3",
    "(500)",
    "500 USD",
    "1e5",
    "12 34",
    "99999999999999999.99",
  ])("«%s» se puede leer de más de una forma: no da importe", (text) => {
    expect(amount(text)).toBe("ambiguous");
  });

  it("«1,234,5» todavía está a medias", () => {
    expect(amount("1,234,5")).toBe("incomplete");
  });

  it.each(["", "-", ".", ",", "$", " "])("«%s» está vacío", (text) => {
    expect(amount(text, { allowNegative: true })).toBe("empty");
  });

  it("un negativo solo vale donde se permite; nunca pierde el signo en silencio", () => {
    for (const text of ["-1,500.25", "-$1,500.25", "$-1,500.25", "−$1,500.25", "1,500.25-"]) {
      expect(amount(text, { allowNegative: true })).toBe(-1500.25);
      expect(amount(text)).toBe("ambiguous");
    }
  });

  it("quita la unidad del campo, no otra", () => {
    expect(amount("12.5%", { unit: "%" })).toBe(12.5);
    expect(amount("12.5%")).toBe("ambiguous");
  });
});

it("toEditableMoney conserva los decimales guardados y no recorta ceros enteros", () => {
  expect(toEditableMoney(25000, 2)).toBe("25000");
  expect(toEditableMoney(1500, 0)).toBe("1500");
  expect(toEditableMoney(100.5, 2)).toBe("100.5");
  expect(toEditableMoney(2.3456, 2)).toBe("2.3456");
  expect(toEditableMoney(0.1 + 0.2, 2)).toBe("0.3");
});
