import { describe, expect, it, vi } from "vitest";
import { mapInvoicesWorkbenchBuckets } from "./mapInvoicesWorkbenchBuckets";

describe("mapInvoicesWorkbenchBuckets", () => {
  it("maps six task buckets and toggles active back to all", () => {
    const onBucketChange = vi.fn();
    const counts = {
      requires_attention: 3,
      drafts: 2,
      unsent: 3,
      vigentes: 48,
      cancellation_pending: 1,
      cancelled: 6,
    };

    const buckets = mapInvoicesWorkbenchBuckets({
      counts,
      activeBucket: "requires_attention",
      onBucketChange,
    });

    expect(buckets).toHaveLength(6);
    expect(buckets[0]?.id).toBe("requires_attention");
    expect(buckets[0]?.label).toBe("Requieren atención");
    expect(buckets[0]?.isActive).toBe(true);
    expect(buckets[3]?.id).toBe("vigentes");
    expect(buckets[3]?.tone).toBe("success");

    buckets[0]?.onClick();
    expect(onBucketChange).toHaveBeenCalledWith("all");

    buckets[3]?.onClick();
    expect(onBucketChange).toHaveBeenCalledWith("vigentes");
  });

  it("marks no status active when viewing the full registry", () => {
    const buckets = mapInvoicesWorkbenchBuckets({
      counts: {
        requires_attention: 0,
        drafts: 0,
        unsent: 0,
        vigentes: 0,
        cancellation_pending: 0,
        cancelled: 0,
      },
      activeBucket: "all",
      onBucketChange: vi.fn(),
    });

    expect(buckets.every((bucket) => bucket.isActive === false)).toBe(true);
  });

  it("consultation variant omits Requieren atención y Sin enviar (F6 RL5)", () => {
    const buckets = mapInvoicesWorkbenchBuckets({
      counts: {
        requires_attention: 3,
        drafts: 2,
        unsent: 3,
        vigentes: 48,
        cancellation_pending: 1,
        cancelled: 6,
      },
      activeBucket: "vigentes",
      onBucketChange: vi.fn(),
      variant: "consultation",
    });

    expect(buckets.map((b) => b.id)).toEqual([
      "drafts",
      "vigentes",
      "cancellation_pending",
      "cancelled",
    ]);
  });

  it("usa meta viva mono solo cuando count > 0", () => {
    const buckets = mapInvoicesWorkbenchBuckets({
      counts: {
        requires_attention: 0,
        drafts: 2,
        unsent: 0,
        vigentes: 0,
        cancellation_pending: 0,
        cancelled: 0,
      },
      activeBucket: "drafts",
      onBucketChange: vi.fn(),
      metaByBucket: {
        drafts: { text: "$1,160.00", mono: true },
        requires_attention: { text: "no se timbró" },
      },
    });

    const drafts = buckets.find((b) => b.id === "drafts");
    expect(drafts?.description).toBe("$1,160.00");
    expect(drafts?.descriptionMono).toBe(true);

    const attention = buckets.find((b) => b.id === "requires_attention");
    expect(attention?.description).toBe(
      "no se timbró · sin respuesta · original sin cancelar",
    );
    expect(attention?.descriptionMono).toBe(false);
  });
});
