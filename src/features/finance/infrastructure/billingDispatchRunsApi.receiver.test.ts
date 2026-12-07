import { describe, expect, it } from "vitest";
import { mapBillingDispatchRun } from "./billingDispatchRunsApi";

type RunRaw = Parameters<typeof mapBillingDispatchRun>[0];

function runWithItems(items: Record<string, unknown>[]): RunRaw {
  return {
    id: "run-1",
    tenantId: "t1",
    billingSchemeId: "s1",
    periodStart: "2026-04-18T06:00:00.000Z",
    periodEnd: "2026-04-25T06:00:00.000Z",
    anchorKind: "trip_completed",
    origin: "manual",
    status: "previewed",
    previewedAt: null,
    sendConfirmedAt: null,
    sendConfirmedBy: null,
    completedAt: null,
    failedAt: null,
    errorSummary: null,
    createdBy: "u1",
    createdAt: "2026-04-25T12:00:00.000Z",
    updatedAt: "2026-04-25T12:00:00.000Z",
    items: items.map((extra) => ({
      id: "item-1",
      itemKind: "ready_to_send",
      documentKind: "invoice",
      tripId: null,
      invoiceId: "inv-1",
      paymentId: null,
      billingScope: "primary_transport",
      clientId: "c1",
      clientName: "INMOBILIARIA CVA",
      clientRfc: "ICV010101AB1",
      status: "listed",
      emailMessageId: null,
      errorMessage: null,
      sentAt: null,
      createdAt: "2026-04-25T12:00:00.000Z",
      updatedAt: "2026-04-25T12:00:00.000Z",
      ...extra,
    })),
  } as unknown as RunRaw;
}

describe("mapBillingDispatchRun · receptor del ítem (P9, contrato C.1)", () => {
  it("mapea receiver_rfc / receiver_name recortados", () => {
    const run = mapBillingDispatchRun(
      runWithItems([
        {
          receiverRfc: " L&O950913MSA ",
          receiverName: "LUCES & OBRAS SA DE CV",
        },
      ]),
    );
    expect(run.items?.[0]?.receiverRfc).toBe("L&O950913MSA");
    expect(run.items?.[0]?.receiverName).toBe("LUCES & OBRAS SA DE CV");
  });

  it("API previa (campos ausentes) → undefined; null o vacío → null", () => {
    const run = mapBillingDispatchRun(
      runWithItems([{}, { receiverRfc: null, receiverName: "  " }]),
    );
    expect(run.items?.[0]?.receiverRfc).toBeUndefined();
    expect(run.items?.[0]?.receiverName).toBeUndefined();
    expect(run.items?.[1]?.receiverRfc).toBeNull();
    expect(run.items?.[1]?.receiverName).toBeNull();
  });
});
