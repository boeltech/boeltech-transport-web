import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetStripePromise = vi.fn();
const mockConfigured = vi.fn(() => true);

vi.mock("../../infrastructure/stripeClient", () => ({
  isStripePublishableConfigured: () => mockConfigured(),
  getStripePromise: () => mockGetStripePromise(),
}));

import { confirmCardPayment } from "./confirmCardPayment";

describe("confirmCardPayment", () => {
  beforeEach(() => {
    mockConfigured.mockReturnValue(true);
    mockGetStripePromise.mockReset();
  });

  it("W-07: si Stripe.js no carga, devuelve ok false y no lanza", async () => {
    mockGetStripePromise.mockRejectedValue(new Error("Failed to load Stripe.js"));
    await expect(confirmCardPayment("pi_secret")).resolves.toEqual({ ok: false });
  });

  it("W-07: si confirmCardPayment lanza, devuelve ok false", async () => {
    mockGetStripePromise.mockResolvedValue({
      confirmCardPayment: vi.fn().mockRejectedValue(new Error("network")),
    });
    await expect(confirmCardPayment("pi_secret")).resolves.toEqual({ ok: false });
  });
});
