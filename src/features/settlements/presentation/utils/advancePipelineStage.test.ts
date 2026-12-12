import { describe, expect, it } from "vitest";
import {
  ADVANCE_OPEN_STAGE,
  isAdvancePipelineStage,
  normalizeAdvancePipelineStage,
} from "./advancePipelineStage";

describe("advancePipelineStage (TEC-B F7)", () => {
  it("reconoce stages válidos", () => {
    expect(isAdvancePipelineStage("open")).toBe(true);
    expect(isAdvancePipelineStage("pending_approval")).toBe(true);
    expect(isAdvancePipelineStage("pending_disbursement")).toBe(true);
    expect(isAdvancePipelineStage("deducted")).toBe(true);
    expect(isAdvancePipelineStage("payable")).toBe(false);
    expect(isAdvancePipelineStage(null)).toBe(false);
  });

  it("default Abiertos sin query o inválida", () => {
    expect(normalizeAdvancePipelineStage(undefined)).toBe(ADVANCE_OPEN_STAGE);
    expect(normalizeAdvancePipelineStage("")).toBe(ADVANCE_OPEN_STAGE);
    expect(normalizeAdvancePipelineStage("nope")).toBe(ADVANCE_OPEN_STAGE);
    expect(normalizeAdvancePipelineStage("pending_approval")).toBe(
      "pending_approval",
    );
  });
});
