import { describe, expect, it } from "vitest";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type { SettlementPreview } from "../../domain/entities";
import { mapPeriodNotice, mapSettlementKind } from "../../infrastructure/mappers";
import { resolvePeriodNotice } from "./periodNotice";

const preview = (patch: object) => patch as SettlementPreview;
const block = (status: string, settlementStatus = "disbursed") => ({
  status,
  settlement: {
    settlementId: "stl-1",
    settlementNumber: "LIQ-1",
    status: settlementStatus,
    periodStart: "2026-12-14",
    periodEnd: "2026-12-20",
  },
});

describe("mapPeriodNotice", () => {
  it("lee el aviso del API", () => {
    expect(
      mapPeriodNotice({
        code: "in_process",
        settlement: { id: "s", settlement_number: "LIQ-9", status: "draft" },
      }),
    ).toEqual({
      code: "in_process",
      settlement: { id: "s", settlementNumber: "LIQ-9", status: "draft" },
    });
  });

  it.each([undefined, null, {}, { code: "nuevo" }, "clear"])("%j no es un aviso", (raw) => {
    expect(mapPeriodNotice(raw)).toBeUndefined();
  });
});

describe("mapSettlementKind", () => {
  it.each([
    [undefined, "regular"],
    ["regular", "regular"],
    ["complement", "complement"],
    ["adjustment", "adjustment"],
    ["tipo_futuro", "other"],
  ])("%s → %s", (raw, expected) => {
    expect(mapSettlementKind(raw)).toBe(expected);
  });
});

describe("resolvePeriodNotice", () => {
  it("usa el del API y no el bloque", () => {
    const notice = { code: "clear" as const, settlement: null };
    expect(
      resolvePeriodNotice(
        preview({ periodNotice: notice, periodicBlock: block("excluded_contained") }),
        null,
        true,
      ),
    ).toEqual(notice);
  });

  it("sin tarifa lo toma del 422", () => {
    const error = new ApiError("Sin tarifa", 422, "MISSING_COMPENSATION_SCHEME", {
      period_notice: { code: "paid_outside", settlement: null },
    });
    expect(resolvePeriodNotice(undefined, error, false).code).toBe("paid_outside");
  });

  it.each([
    ["pagada", block("excluded_contained"), true, "already_paid"],
    ["en proceso", block("excluded_contained", "draft"), true, "in_process"],
    ["pagada fuera", { status: "excluded_external" }, true, "paid_outside"],
    ["sin tarifa", undefined, false, "no_template"],
    ["libre", { status: "included" }, true, "clear"],
  ])("API anterior: %s", (_case, periodicBlock, ready, expected) => {
    expect(resolvePeriodNotice(preview({ periodicBlock }), null, ready).code).toBe(expected);
  });
});
