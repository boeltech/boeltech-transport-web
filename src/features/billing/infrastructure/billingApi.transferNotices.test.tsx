import { afterEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@shared/api";
import { billingApi } from "./billingApi";

const RAW = {
  id: "n-1",
  version: 2,
  status: "in_review",
  total_cents: 259028,
  items: [],
  paid_on: "2026-12-09",
  tracking_key: null,
  file: null,
  reported_by_name: "Rosa Alcántara",
  reported_at: "2026-12-10T16:00:00.000Z",
  response_message: null,
  received_amount_cents: null,
  card_will_resume: false,
};
const FILE = new File(["x"], "comprobante.pdf", { type: "application/pdf" });
const INPUT = {
  invoiceIds: ["inv-1", "inv-2"],
  paidOn: "2026-12-09",
  trackingKey: null,
  receipt: FILE,
  idempotencyKey: "llave-1",
};

function spyPost() {
  return vi
    .spyOn(apiClient.getAxiosInstance(), "post")
    .mockResolvedValue({ data: { data: RAW } });
}

describe("billingApi · avisos de transferencia", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("avisar manda el formulario con su propio límite de tiempo", async () => {
    const post = spyPost();
    const notice = await billingApi.createTransferNotice(INPUT);
    expect(notice).toMatchObject({ id: "n-1", version: 2 });
    const [url, form, config] = post.mock.calls[0]!;
    expect(url).toBe("/billing/transfer-notices");
    expect(config?.timeout).toBeGreaterThan(30_000);
    const body = form as FormData;
    expect(body.get("invoice_ids")).toBe('["inv-1","inv-2"]');
    expect(body.get("paid_on")).toBe("2026-12-09");
    expect(body.has("tracking_key")).toBe(false);
    expect(body.get("idempotency_key")).toBe("llave-1");
    expect((body.get("receipt") as File).name).toBe("comprobante.pdf");
  });

  it("corregir manda todo, la versión y qué hacer con el comprobante", async () => {
    const post = spyPost();
    await billingApi.correctTransferNotice({
      ...INPUT,
      receipt: null,
      trackingKey: "ABC123DEF456GHI789",
      noticeId: "n-1",
      expectedVersion: 2,
      receiptAction: "keep",
    });
    const [url, form] = post.mock.calls[0]!;
    expect(url).toBe("/billing/transfer-notices/n-1/corrections");
    expect(Object.fromEntries((form as FormData).entries())).toEqual({
      invoice_ids: '["inv-1","inv-2"]',
      paid_on: "2026-12-09",
      tracking_key: "ABC123DEF456GHI789",
      idempotency_key: "llave-1",
      expected_version: "2",
      receipt_action: "keep",
    });
  });

  it("retirar manda la versión", async () => {
    const post = spyPost();
    await billingApi.withdrawTransferNotice({
      noticeId: "n-1",
      expectedVersion: 2,
    });
    expect(post.mock.calls[0]?.slice(0, 2)).toEqual([
      "/billing/transfer-notices/n-1/withdraw",
      { expected_version: 2 },
    ]);
  });
});
