import { describe, expect, it, vi } from "vitest";
import { dispatchRunsCopy } from "../copy/dispatchRunsCopy";
import { mapDispatchWorkbenchBuckets } from "./mapDispatchWorkbenchBuckets";

const copy = dispatchRunsCopy.workbench;

describe("mapDispatchWorkbenchBuckets", () => {
  it("marca el tab activo y propaga conteos + meta needs_action", () => {
    const onTabChange = vi.fn();
    const buckets = mapDispatchWorkbenchBuckets({
      activeTab: "pending",
      onTabChange,
      pendingCount: 7,
      pendingMeta: copy.bucketMeta.pending(3, 2, 1),
      sentCount: 3,
      periodNeedsActionCount: 1,
    });

    expect(buckets).toHaveLength(3);
    expect(buckets[0]).toMatchObject({
      id: "pending",
      count: 7,
      isActive: true,
      description: "3 facturas · 2 comprobantes · 1 falló",
    });
    expect(buckets[1]).toMatchObject({ id: "sent", count: 3, isActive: false });
    expect(buckets[2]).toMatchObject({
      id: "period",
      label: copy.buckets.period,
      description: copy.bucketMeta.periodNeedsAction(1),
      count: 1,
      isActive: false,
    });
    expect(buckets[2]?.crossLink).toBeUndefined();

    buckets[1]!.onClick();
    expect(onTabChange).toHaveBeenCalledWith("sent");
    buckets[2]!.onClick();
    expect(onTabChange).toHaveBeenCalledWith("period");
  });

  it("muestra Correo del periodo con 0 por revisar", () => {
    const buckets = mapDispatchWorkbenchBuckets({
      activeTab: "sent",
      onTabChange: vi.fn(),
      pendingCount: 1,
      sentCount: 2,
      periodNeedsActionCount: 0,
    });

    const period = buckets.find((bucket) => bucket.id === "period");
    expect(period).toBeDefined();
    expect(period?.count).toBe(0);
    expect(period?.description).toBe(copy.bucketMeta.periodNeedsAction(0));
    expect(period?.crossLink).toBeUndefined();
  });
});
