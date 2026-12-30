import { describe, expect, it } from "vitest";
import {
  canSubmitVobo,
  isSettlementAwaitingDisbursement,
  isSettlementMaker,
  isVoboRequiredForPreview,
  resolveCreateSettlementFeedback,
  resolveCreateCta,
} from "./settlementCta";

describe("settlementCta", () => {
  it("requiere VoBo si el neto alcanza el umbral (default 0)", () => {
    expect(
      isVoboRequiredForPreview({ netAmount: 0, hasManualAdjustments: false }),
    ).toBe(true);
    expect(
      isVoboRequiredForPreview({
        netAmount: 4999.99,
        hasManualAdjustments: false,
        thresholdMxn: 5000,
      }),
    ).toBe(false);
  });

  it("requiere VoBo con ajustes manuales aunque el neto esté bajo el umbral", () => {
    expect(
      isVoboRequiredForPreview({
        netAmount: 100,
        hasManualAdjustments: true,
        thresholdMxn: 5000,
      }),
    ).toBe(true);
  });

  it("rev. 0.2: umbral null no pide autorización por monto; solo los ajustes manuales la piden", () => {
    expect(
      isVoboRequiredForPreview({
        netAmount: 1_000_000,
        hasManualAdjustments: false,
        thresholdMxn: null,
      }),
    ).toBe(false);
    expect(
      isVoboRequiredForPreview({
        netAmount: 100,
        hasManualAdjustments: true,
        thresholdMxn: null,
      }),
    ).toBe(true);
    expect(
      resolveCreateCta({ netAmount: 50_000, hasManualAdjustments: false, thresholdMxn: null }),
    ).toBe("guardar_borrador");
  });

  it("elige Pedir VoBo vs Guardar borrador según umbral", () => {
    expect(
      resolveCreateCta({ netAmount: 8000, hasManualAdjustments: false }),
    ).toBe("pedir_vobo");
    expect(
      resolveCreateCta({
        netAmount: 100,
        hasManualAdjustments: false,
        thresholdMxn: 5000,
      }),
    ).toBe("guardar_borrador");
  });

  it("trata createdBy y submittedBy como maker", () => {
    expect(isSettlementMaker({ createdBy: "u1", submittedBy: null }, "u1")).toBe(
      true,
    );
    expect(isSettlementMaker({ createdBy: "u2", submittedBy: "u1" }, "u1")).toBe(
      true,
    );
    expect(isSettlementMaker({ createdBy: "u2", submittedBy: "u3" }, "u1")).toBe(
      false,
    );
  });

  it("espera pago: autorizado o borrador que no pide autorización", () => {
    expect(isSettlementAwaitingDisbursement({ status: "draft", voboRequired: false })).toBe(true);
    expect(isSettlementAwaitingDisbursement({ status: "approved", voboRequired: true })).toBe(true);
    expect(isSettlementAwaitingDisbursement({ status: "draft", voboRequired: true })).toBe(false);
  });

  it("Pedir VoBo solo en borrador que lo requiere", () => {
    expect(
      canSubmitVobo({
        settlement: { status: "draft", voboRequired: true },
        canUpdate: true,
      }),
    ).toBe(true);
    expect(
      canSubmitVobo({
        settlement: { status: "draft", voboRequired: false },
        canUpdate: true,
      }),
    ).toBe(false);
    expect(
      canSubmitVobo({
        settlement: { status: "pending_approval", voboRequired: true },
        canUpdate: true,
      }),
    ).toBe(false);
  });

  describe("H6: el aviso post-creación sale del estado devuelto por el API", () => {
    it("avisa degradación cuando se pidió VoBo y volvió un borrador", () => {
      expect(
        resolveCreateSettlementFeedback({
          submitForApproval: true,
          resultStatus: "draft",
        }),
      ).toBe("degraded_to_draft");
    });

    it("confirma envío solo si el API dejó la liquidación por autorizar", () => {
      expect(
        resolveCreateSettlementFeedback({
          submitForApproval: true,
          resultStatus: "pending_approval",
        }),
      ).toBe("submitted_for_approval");
    });

    it("guardar borrador explícito no se anuncia como degradación", () => {
      expect(
        resolveCreateSettlementFeedback({
          submitForApproval: false,
          resultStatus: "draft",
        }),
      ).toBe("saved_as_draft");
    });
  });
});
