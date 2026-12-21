import { describe, expect, it } from "vitest";
import {
  isStripeOverlayTarget,
  stripeOverlayEventTarget,
} from "./isStripeOverlayTarget";

describe("isStripeOverlayTarget", () => {
  it("detecta iframe js.stripe.com y frames __privateStripe", () => {
    const iframe = document.createElement("iframe");
    iframe.src = "https://js.stripe.com/v3/elements-inner-card";
    iframe.setAttribute("name", "__privateStripeFrame");
    document.body.appendChild(iframe);

    expect(isStripeOverlayTarget(iframe)).toBe(true);

    document.body.removeChild(iframe);
  });

  it("detecta overlay 3DS/Link por marcador __privateStripe", () => {
    const overlay = document.createElement("div");
    overlay.id = "__privateStripeController";
    const inner = document.createElement("button");
    overlay.appendChild(inner);
    document.body.appendChild(overlay);

    expect(isStripeOverlayTarget(inner)).toBe(true);

    document.body.removeChild(overlay);
  });

  it("no trata el backdrop ni un botón ajeno como UI Stripe", () => {
    const backdrop = document.createElement("div");
    backdrop.setAttribute("data-sheet-backdrop", "");
    const button = document.createElement("button");
    document.body.append(backdrop, button);

    expect(isStripeOverlayTarget(backdrop)).toBe(false);
    expect(isStripeOverlayTarget(button)).toBe(false);
    expect(isStripeOverlayTarget(document.body)).toBe(false);

    backdrop.remove();
    button.remove();
  });

  it("lee el target del originalEvent de Radix", () => {
    const iframe = document.createElement("iframe");
    const original = new Event("pointerdown");
    Object.defineProperty(original, "target", { value: iframe });
    const custom = new CustomEvent("dismissableLayer.pointerDownOutside", {
      detail: { originalEvent: original },
    });

    expect(stripeOverlayEventTarget(custom)).toBe(iframe);
  });
});
