import { describe, expect, it } from "vitest";
import { repWaitReasonHint, resolveCobrosRepStage } from "./cobrosRepStage";

describe("pago de hoy antes de su hora (payment_time)", () => {
  it("espera su turno, no está timbrando ni falló", () => {
    expect(
      resolveCobrosRepStage({ repStatus: "pending", waitReason: "payment_time" }),
    ).toBe("queued");
  });

  it("dice la hora del pago", () => {
    expect(repWaitReasonHint("payment_time", "12:00:00")).toBe(
      "Se timbra a partir de las 12:00",
    );
    expect(repWaitReasonHint("payment_time", "09:30")).toBe(
      "Se timbra a partir de las 09:30",
    );
  });

  it("sin hora o con motivo desconocido no muestra nada", () => {
    expect(repWaitReasonHint("payment_time", null)).toBeNull();
    expect(repWaitReasonHint("payment_time", "")).toBeNull();
    expect(repWaitReasonHint("otro_motivo", "12:00:00")).toBeNull();
    expect(repWaitReasonHint(null, "12:00:00")).toBeNull();
  });
});

describe("resolveCobrosRepStage", () => {
  it("maps wait_reason and status to tray stages (no N de M facturas)", () => {
    expect(
      resolveCobrosRepStage({ repStatus: "pending", waitReason: "queued" }),
    ).toBe("queued");
    expect(
      resolveCobrosRepStage({
        repStatus: "pending",
        waitReason: "retry_scheduled",
      }),
    ).toBe("stamping");
    expect(
      resolveCobrosRepStage({
        repStatus: "pending",
        waitReason: "blocked_by_prior",
      }),
    ).toBe("stamping");
    expect(
      resolveCobrosRepStage({
        repStatus: "pending",
        waitReason: "pac_clock",
      }),
    ).toBe("stamping");
    expect(
      resolveCobrosRepStage({
        repStatus: "pending",
        waitReason: "quota",
      }),
    ).toBe("stamping");
    expect(resolveCobrosRepStage({ repStatus: "stamped" })).toBe("ready");
    expect(resolveCobrosRepStage({ repStatus: "failed" })).toBe("needs_action");
    expect(
      resolveCobrosRepStage({
        repStatus: "failed",
        waitReason: "manual_review",
      }),
    ).toBe("needs_action");
    expect(resolveCobrosRepStage({ repStatus: "pending" })).toBe("queued");
  });
});
