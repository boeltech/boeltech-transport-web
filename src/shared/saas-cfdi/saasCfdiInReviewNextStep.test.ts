import { describe, expect, it } from "vitest";
import {
  isPacFechaOutOfRangeMessage,
  saasCfdiInReviewNextStep,
} from "./saasCfdiInReviewNextStep";

describe("saasCfdiInReviewNextStep", () => {
  it("maps kind to Operate next-step", () => {
    expect(saasCfdiInReviewNextStep("transport")).toBe("retry");
    expect(saasCfdiInReviewNextStep("unknown")).toBe("retry");
    expect(saasCfdiInReviewNextStep(null)).toBe("retry");
    expect(saasCfdiInReviewNextStep("config")).toBe("requeue_ops");
    expect(saasCfdiInReviewNextStep("AUTH")).toBe("requeue_ops");
    expect(saasCfdiInReviewNextStep("validation")).toBe("fix_receiver");
    expect(saasCfdiInReviewNextStep("funding")).toBe("none");
  });

  it("A1: CFDI40141 validation → fix_emitter", () => {
    expect(saasCfdiInReviewNextStep("validation", "CFDI40141")).toBe("fix_emitter");
    expect(saasCfdiInReviewNextStep("validation", "cfdi40141")).toBe("fix_emitter");
    expect(saasCfdiInReviewNextStep("validation", "CFDI40158")).toBe("fix_receiver");
  });

  it.each([
    ["transport", "CANCEL_RETRY_EXHAUSTED"],
    ["validation", "CANCEL_REJECTED_BY_RECEIVER"],
    ["validation", "CANCEL_PENDING_TIMEOUT"],
  ])("sin review_kind: %s + %s → retry_cancel", (kind, code) => {
    expect(saasCfdiInReviewNextStep(kind, code)).toBe("retry_cancel");
    expect(saasCfdiInReviewNextStep(kind, code, null, null)).toBe("retry_cancel");
  });

  it("review_kind manda sobre el tipo y el código de error", () => {
    for (const kind of ["transport", "validation", "config", "auth", "funding", null]) {
      expect(saasCfdiInReviewNextStep(kind, "401", null, "cancel")).toBe("retry_cancel");
    }
    expect(saasCfdiInReviewNextStep("validation", "CFDI40158", null, "stamp")).toBe(
      "fix_receiver",
    );
  });

  it("P0: PAC 401 Fecha → retry, not fix_receiver", () => {
    expect(saasCfdiInReviewNextStep("validation", "401")).toBe("retry");
    expect(
      saasCfdiInReviewNextStep(
        "validation",
        "401",
        "Stamp error [401]: Fecha y hora de generación fuera de rango",
      ),
    ).toBe("retry");
    expect(
      saasCfdiInReviewNextStep(
        "validation",
        null,
        "Fecha y hora de generación fuera de rango",
      ),
    ).toBe("retry");
    // A1 must stay distinct from bare PAC 401
    expect(saasCfdiInReviewNextStep("validation", "CFDI40141")).toBe("fix_emitter");
    expect(saasCfdiInReviewNextStep("validation", "CFDI40144")).toBe("fix_receiver");
  });
});

describe("isPacFechaOutOfRangeMessage", () => {
  it("detects Finkok Fecha wording", () => {
    expect(
      isPacFechaOutOfRangeMessage("Stamp error [401]: Fecha y hora de generación fuera de rango"),
    ).toBe(true);
    expect(isPacFechaOutOfRangeMessage("Nombre del receptor no coincide")).toBe(false);
    expect(isPacFechaOutOfRangeMessage(null)).toBe(false);
  });
});
