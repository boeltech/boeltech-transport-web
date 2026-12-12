import { describe, expect, it } from "vitest";
import { FinkokEmitterStatuses } from "../../domain";
import { formatBillingLastCheck } from "./formatBillingLastCheck";

describe("formatBillingLastCheck", () => {
  it("hoy + outcome cuando checked_at es hoy CDMX", () => {
    const now = new Date("2026-12-11T15:00:00.000Z"); // 09:00 CDMX
    expect(
      formatBillingLastCheck({
        checkedAt: "2026-12-11T15:00:00.000Z",
        status: FinkokEmitterStatuses.READY,
        now,
      }),
    ).toBe("hoy 09:00 · correcta");
  });

  it("sin checked_at → Sin comprobar", () => {
    expect(
      formatBillingLastCheck({
        checkedAt: null,
        status: FinkokEmitterStatuses.READY,
      }),
    ).toBe("Sin comprobar");
  });

  it("sessionSuccess override sin status ready", () => {
    const now = new Date("2026-12-11T15:00:00.000Z");
    expect(
      formatBillingLastCheck({
        checkedAt: "2026-12-11T15:00:00.000Z",
        status: FinkokEmitterStatuses.NOT_REGISTERED,
        sessionSuccess: false,
        now,
      }),
    ).toBe("hoy 09:00 · falló");
  });
});
