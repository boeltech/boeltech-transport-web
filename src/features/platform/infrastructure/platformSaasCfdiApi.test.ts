import { beforeEach, describe, expect, it, vi } from "vitest";
import { platformSaasCfdiApi } from "./platformSaasCfdiApi";

const { post, get } = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn() }));

vi.mock("@shared/api", () => ({ apiClient: { post, get } }));

describe("platformSaasCfdiApi · cancelación", () => {
  beforeEach(() => vi.clearAllMocks());

  it("retryCancellation usa cancel-retry y mapea la respuesta", async () => {
    post.mockResolvedValue({
      data: { id: "c-1", status: "cancel_requested", cancellation_outcome: "requested" },
      message: "Se volvió a pedir la cancelación al SAT.",
    });

    await expect(platformSaasCfdiApi.retryCancellation("c-1")).resolves.toEqual({
      id: "c-1",
      status: "cancel_requested",
      cancellationOutcome: "requested",
      message: "Se volvió a pedir la cancelación al SAT.",
    });
    expect(post).toHaveBeenCalledWith(
      "/platform/saas-cfdis/c-1/cancel-retry",
      {},
      { authScope: "platform" },
    );
  });

  it("mapea review_kind y tolera que falte", async () => {
    get.mockResolvedValue({
      data: {
        cfdis: [{ id: "a", review_kind: "cancel" }, { id: "b", review_kind: "stamp" }, { id: "c" }],
      },
    });

    const { cfdis } = await platformSaasCfdiApi.getInvoiceCfdis("t-1", "inv-1");
    expect(cfdis.map((c) => c.reviewKind)).toEqual(["cancel", "stamp", null]);
  });
});
