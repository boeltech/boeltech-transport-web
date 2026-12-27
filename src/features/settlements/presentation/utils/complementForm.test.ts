import { describe, expect, it } from "vitest";
import {
  complementFormSchema,
  complementTotal,
  createIdempotencyKeys,
  EMPTY_COMPLEMENT_ITEM,
  toComplementPayload,
  type ComplementFormValues,
} from "./complementForm";

const extra = {
  periodStart: "2026-12-14",
  periodEnd: "2026-12-20",
  motive: null,
  submitForApproval: true,
};
const values = (patch: Partial<ComplementFormValues> = {}): ComplementFormValues => ({
  employeeId: "emp-1",
  items: [{ description: " Bono de diciembre ", tripId: null, amount: 1500 }],
  notes: "",
  ...patch,
});
const messagesOf = (input: ComplementFormValues) =>
  complementFormSchema.safeParse(input).error?.issues.map((issue) => issue.message) ?? [];

describe("complementFormSchema", () => {
  it("pide operador, concepto e importe", () => {
    expect(messagesOf(values({ employeeId: "", items: [EMPTY_COMPLEMENT_ITEM] }))).toEqual([
      "Elige al operador",
      "Escribe el concepto",
      "Escribe un importe mayor a 0",
    ]);
  });

  it("rechaza un importe que redondea a cero", () => {
    expect(
      messagesOf(values({ items: [{ description: "Bono", tripId: null, amount: 0.004 }] })),
    ).toEqual(["Escribe un importe mayor a 0"]);
  });

  it("ignora los renglones sin tocar si hay otro escrito", () => {
    const input = values({ items: [EMPTY_COMPLEMENT_ITEM, ...values().items] });
    expect(messagesOf(input)).toEqual([]);
    expect(toComplementPayload(input, extra).items).toEqual([
      { description: "Bono de diciembre", amount: 1500, tripId: null },
    ]);
  });
});

it("complementTotal suma en centavos", () => {
  expect(
    complementTotal([
      { description: "a", tripId: null, amount: 0.1 },
      { description: "b", tripId: null, amount: 0.2 },
      EMPTY_COMPLEMENT_ITEM,
    ]),
  ).toBe(0.3);
});

describe("createIdempotencyKeys", () => {
  it("conserva la llave del mismo contenido, aunque en medio se envíe otro", () => {
    let count = 0;
    const keyFor = createIdempotencyKeys(() => `key-${++count}`);
    const first = toComplementPayload(values(), extra);
    const draft = toComplementPayload(values(), { ...extra, submitForApproval: false });

    expect(keyFor(first)).toBe("key-1");
    expect(keyFor(draft)).toBe("key-2");
    expect(keyFor(toComplementPayload(values(), extra))).toBe("key-1");
  });
});
