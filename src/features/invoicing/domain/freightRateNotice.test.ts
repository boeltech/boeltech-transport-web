import { describe, expect, it } from "vitest";
import {
  resolveFreightRateNotice,
  type FreightRateNoticeInput,
} from "./freightRateNotice";

function notice(over: Partial<FreightRateNoticeInput> = {}) {
  return resolveFreightRateNotice({
    billingScope: "primary_transport",
    tripCount: 1,
    trip: { status: "in_progress", baseRate: 20_000 },
    freightAmount: 18_000,
    ...over,
  });
}

describe("resolveFreightRateNotice (HS-18)", () => {
  it("flete con Carta Porte y un viaje: anuncia el cambio, también si está completado", () => {
    const expected = {
      kind: "will_update",
      currentRate: 20_000,
      freightAmount: 18_000,
    };
    expect(notice()).toEqual(expected);
    expect(notice({ trip: { status: "completed", baseRate: 20_000 } })).toEqual(
      expected,
    );
  });

  it("tarifa en $0: también avisa", () => {
    expect(notice({ trip: { status: "scheduled", baseRate: 0 } })).toEqual({
      kind: "will_update",
      currentRate: 0,
      freightAmount: 18_000,
    });
  });

  it("tolerancia de medio centavo, como el API", () => {
    expect(notice({ freightAmount: 20_000 })).toBeNull();
    expect(notice({ freightAmount: 20_000.004 })).toBeNull();
    expect(notice({ freightAmount: 20_000.006 })).not.toBeNull();
  });

  it.each<[string, Partial<FreightRateNoticeInput>]>([
    ["accesoria", { billingScope: "accessory" }],
    ["viaje en falso", { billingScope: "false_trip" }],
    ["viaje cancelado", { trip: { status: "cancelled", baseRate: 20_000 } }],
    ["viaje sin cargar", { trip: undefined }],
    ["varios viajes", { tripCount: 2 }],
    ["sin línea de flete", { freightAmount: undefined }],
  ])("%s: sin aviso", (_case, over) => {
    expect(notice(over)).toBeNull();
  });

  it("reparto: solo informa que difiere, y no con tarifa en $0", () => {
    expect(notice({ billingScope: "split_share" })?.kind).toBe("differs");
    expect(
      notice({
        billingScope: "split_share",
        trip: { status: "scheduled", baseRate: 0 },
      }),
    ).toBeNull();
  });
});
