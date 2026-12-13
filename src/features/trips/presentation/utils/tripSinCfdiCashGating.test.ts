import { describe, expect, it } from "vitest";

import { TripStatus } from "@features/trips/domain";

import { canShowSinCfdiRegisterCashCta } from "./tripSinCfdiCashGating";

describe("canShowSinCfdiRegisterCashCta", () => {
  it("muestra CTA en Sin factura operativo", () => {
    for (const status of [
      TripStatus.SCHEDULED,
      TripStatus.IN_PROGRESS,
      TripStatus.COMPLETED,
    ] as const) {
      expect(
        canShowSinCfdiRegisterCashCta({
          cfdiEmissionIntent: "sin_cfdi_efectivo",
          status,
        }),
      ).toBe(true);
    }
  });

  it("oculta CTA en cancelled + Sin factura (D1)", () => {
    expect(
      canShowSinCfdiRegisterCashCta({
        cfdiEmissionIntent: "sin_cfdi_efectivo",
        status: TripStatus.CANCELLED,
      }),
    ).toBe(false);
  });

  it("L-4: oculta CTA en draft + Sin factura", () => {
    expect(
      canShowSinCfdiRegisterCashCta({
        cfdiEmissionIntent: "sin_cfdi_efectivo",
        status: TripStatus.DRAFT,
      }),
    ).toBe(false);
  });

  it("no muestra CTA en Con factura (cualquier status)", () => {
    expect(
      canShowSinCfdiRegisterCashCta({
        cfdiEmissionIntent: "emitir_cfdi",
        status: TripStatus.SCHEDULED,
      }),
    ).toBe(false);
    expect(
      canShowSinCfdiRegisterCashCta({
        cfdiEmissionIntent: "emitir_cfdi",
        status: TripStatus.CANCELLED,
      }),
    ).toBe(false);
  });
});
