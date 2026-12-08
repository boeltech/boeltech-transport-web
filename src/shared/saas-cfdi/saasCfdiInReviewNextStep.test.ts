import { describe, expect, it } from "vitest";
import { saasCfdiInReviewNextStep } from "./saasCfdiInReviewNextStep";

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
});
