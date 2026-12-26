import { describe, expect, it } from "vitest";
import { TripStatus } from "@features/trips/domain";
import { tripInvoicingFixture } from "@features/trips/test/tripInvoicingFixture";
import type { TripListItem } from "@features/trips/domain";
import { financeCopy } from "../copy";
import {
  classifyInvoiceableBucket,
  countTripsByBucket,
  countsFromInvoiceableSummary,
  mapInvoiceableWorkbenchBuckets,
} from "./mapInvoiceableWorkbenchBuckets";

function tripListItem(
  overrides: {
    operationalOutcome?: string | null;
    invoicing?: Parameters<typeof tripInvoicingFixture>[0];
  } = {},
): TripListItem {
  return {
    id: "trip-1",
    tripCode: "TRP-1",
    status: TripStatus.COMPLETED,
    operationalOutcome: overrides.operationalOutcome ?? "standard",
    invoicing: tripInvoicingFixture(overrides.invoicing),
  } as TripListItem;
}

describe("classifyInvoiceableBucket", () => {
  it("marca ready con canGenerateInvoice y sin split", () => {
    expect(
      classifyInvoiceableBucket(
        tripListItem({ invoicing: { canGenerateInvoice: true } }),
      ),
    ).toBe("ready");
  });

  it("marca ready en false_trip con CTA", () => {
    expect(
      classifyInvoiceableBucket(
        tripListItem({
          operationalOutcome: "false_trip",
          invoicing: { canGenerateFalseTripInvoice: true },
        }),
      ),
    ).toBe("ready");
  });

  it("marca proration_pending con split + canGenerateSplitShareInvoice", () => {
    expect(
      classifyInvoiceableBucket(
        tripListItem({
          invoicing: {
            hasActiveSplit: true,
            canGenerateSplitShareInvoice: true,
            splitLegsInvoiced: 0,
            splitLegsTotal: 2,
          },
        }),
      ),
    ).toBe("proration_pending");
  });

  it("marca blocked con split activo sin CTA de porción", () => {
    expect(
      classifyInvoiceableBucket(
        tripListItem({
          invoicing: {
            hasActiveSplit: true,
            canGenerateSplitShareInvoice: false,
            blockReason: "Completa la ruta",
          },
        }),
      ),
    ).toBe("blocked");
  });

  // Misma tabla que el api (classifyInvoiceableBucket.test.ts): falta un RFC de Carta Porte.
  it.each([
    ["flete", { invoicing: { canGenerateInvoice: true } }, "blocked"],
    [
      "viaje en falso",
      {
        operationalOutcome: "false_trip",
        invoicing: { canGenerateFalseTripInvoice: true },
      },
      "ready",
    ],
    [
      "prorrateo",
      {
        invoicing: {
          canGenerateInvoice: true,
          hasActiveSplit: true,
          canGenerateSplitShareInvoice: true,
        },
      },
      "proration_pending",
    ],
  ] as const)("con un RFC faltante, %s queda en su etapa", (_name, over, bucket) => {
    expect(
      classifyInvoiceableBucket(
        tripListItem({
          ...over,
          invoicing: {
            ...over.invoicing,
            cartaPorteBlockReason: "Falta el RFC de Bodega Norte",
          },
        }),
      ),
    ).toBe(bucket);
  });

  it("el total no cambia: el viaje solo se mueve de etapa", () => {
    const counts = countTripsByBucket([
      tripListItem({ invoicing: { canGenerateInvoice: true } }),
      tripListItem({
        invoicing: {
          canGenerateInvoice: true,
          cartaPorteBlockReason: "Falta el RFC de Bodega Norte",
        },
      }),
    ]);
    expect(counts).toEqual({ ready: 1, proration_pending: 0, blocked: 1 });
  });

  it("marca blocked sin CTA primaria", () => {
    expect(classifyInvoiceableBucket(tripListItem())).toBe("blocked");
  });
});

describe("countTripsByBucket", () => {
  it("cuenta por bucket", () => {
    expect(
      countTripsByBucket([
        tripListItem({ invoicing: { canGenerateInvoice: true } }),
        tripListItem({
          invoicing: {
            hasActiveSplit: true,
            canGenerateSplitShareInvoice: true,
          },
        }),
        tripListItem({
          invoicing: { hasActiveSplit: true },
        }),
      ]),
    ).toEqual({
      ready: 1,
      proration_pending: 1,
      blocked: 1,
    });
  });
});

describe("mapInvoiceableWorkbenchBuckets", () => {
  it("usa copy de escala a operación en Bloqueados cuando hay override accountant", () => {
    const buckets = mapInvoiceableWorkbenchBuckets({
      counts: { ready: 0, proration_pending: 0, blocked: 2 },
      activeBucket: "blocked",
      onBucketChange: () => undefined,
      blockedDescription:
        financeCopy.invoiceable.workbench.bucketDescriptions.blockedAccountant,
    });
    const blocked = buckets.find((bucket) => bucket.id === "blocked");
    expect(blocked?.description).toBe(
      financeCopy.invoiceable.workbench.bucketDescriptions.blockedAccountant,
    );
    expect(blocked?.description).not.toMatch(/Completa ruta/i);
  });
});

describe("countsFromInvoiceableSummary", () => {
  it("mapea camelCase del summary a ids de bucket", () => {
    expect(
      countsFromInvoiceableSummary({
        ready: 2,
        prorationPending: 3,
        blocked: 1,
      }),
    ).toEqual({
      ready: 2,
      proration_pending: 3,
      blocked: 1,
    });
  });
});

describe("mapInvoiceableWorkbenchBuckets readyAmount (W9)", () => {
  it("meta de Listas = importe en mono", () => {
    const ready = mapInvoiceableWorkbenchBuckets({
      counts: { ready: 2, proration_pending: 0, blocked: 0 },
      activeBucket: "ready",
      onBucketChange: () => undefined,
      readyAmount: 45000,
    }).find((bucket) => bucket.id === "ready");
    expect(ready?.description).toMatch(/45,000\.00/);
    expect(ready?.descriptionMono).toBe(true);
  });

  it("sin importe no hay meta", () => {
    const ready = mapInvoiceableWorkbenchBuckets({
      counts: { ready: 2, proration_pending: 0, blocked: 0 },
      activeBucket: "ready",
      onBucketChange: () => undefined,
    }).find((bucket) => bucket.id === "ready");
    expect(ready?.description).toBeUndefined();
  });
});
