import { describe, expect, it, vi } from "vitest";
import {
  mapOperatorPaymentBuckets,
  parseOperatorPaymentBucket,
} from "./mapOperatorPaymentBuckets";

const summary = { all: 41, noTemplate: 3, scheduled: 2, needsAttention: 8 };

describe("mapOperatorPaymentBuckets", () => {
  it("orden, conteo, texto y tono con casos", () => {
    const buckets = mapOperatorPaymentBuckets({
      summary,
      activeBucket: "all",
      onBucketChange: vi.fn(),
    });
    expect(
      buckets.map((b) => [b.id, b.count, b.description, b.tone, b.isActive]),
    ).toEqual([
      ["needs_attention", 8, "tarifa o CLABE por revisar", "warning", false],
      ["all", 41, "operadores y ayudantes", "default", true],
      ["no_template", 3, "falta asignarla", "destructive", false],
      ["scheduled", 2, "con fecha futura", "default", false],
    ]);
  });

  it("con 0 no hay tono y el texto lo dice; «Todos» no cambia", () => {
    const buckets = mapOperatorPaymentBuckets({
      summary: { all: 4, noTemplate: 0, scheduled: 0, needsAttention: 0 },
      activeBucket: "all",
      onBucketChange: vi.fn(),
    });
    expect(buckets.map((b) => b.tone)).toEqual(Array(4).fill("default"));
    expect(buckets.map((b) => b.description)).toEqual([
      "ninguno pendiente",
      "operadores y ayudantes",
      "ninguno pendiente",
      "ninguno pendiente",
    ]);
  });

  it("sin summary no afirma «ninguno pendiente»", () => {
    const buckets = mapOperatorPaymentBuckets({
      summary: null,
      activeBucket: "needs_attention",
      onBucketChange: vi.fn(),
    });
    expect(buckets.map((b) => b.description)).not.toContain("ninguno pendiente");
  });

  it("clic avisa el bucket", () => {
    const onBucketChange = vi.fn();
    mapOperatorPaymentBuckets({ summary, activeBucket: "all", onBucketChange })[2]!.onClick();
    expect(onBucketChange).toHaveBeenCalledWith("no_template");
  });

  it("parsea `?bucket=`; lo desconocido es null", () => {
    expect(parseOperatorPaymentBucket("all")).toBe("all");
    expect(parseOperatorPaymentBucket("ready")).toBeNull();
    expect(parseOperatorPaymentBucket(null)).toBeNull();
  });
});
