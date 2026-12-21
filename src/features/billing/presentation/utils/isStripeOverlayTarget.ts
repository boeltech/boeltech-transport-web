/**
 * Detecta UI Stripe portaleada a document.body (iframe js.stripe.com,
 * frames `__privateStripe*`, overlay 3DS / Link). El Sheet no-modal de
 * tarjetas la trata como fuera; la guarda de dismiss vive en PaymentMethodsCard.
 */

const STRIPE_HOST_SUFFIXES = ["stripe.com", "stripe.network"] as const;

function isStripeHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return STRIPE_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`),
  );
}

function isStripeIframeSrc(src: string): boolean {
  const trimmed = src.trim();
  if (!trimmed) return false;
  try {
    const url = trimmed.startsWith("//")
      ? new URL(`https:${trimmed}`)
      : new URL(trimmed);
    return isStripeHost(url.hostname);
  } catch {
    return false;
  }
}

function hasPrivateStripeMarker(value: string | null): boolean {
  return Boolean(value?.includes("__privateStripe"));
}

function elementLooksLikeStripeUi(element: Element): boolean {
  if (
    hasPrivateStripeMarker(element.id) ||
    hasPrivateStripeMarker(element.getAttribute("name")) ||
    hasPrivateStripeMarker(
      typeof element.className === "string" ? element.className : null,
    )
  ) {
    return true;
  }

  if (element instanceof HTMLIFrameElement) {
    const src = element.getAttribute("src") ?? element.src ?? "";
    if (isStripeIframeSrc(src)) return true;
    if (hasPrivateStripeMarker(element.title)) return true;
  }

  return false;
}

export function isStripeOverlayTarget(target: EventTarget | null): boolean {
  let node: Node | null =
    target instanceof Element
      ? target
      : target instanceof Node
        ? target.parentElement
        : null;

  while (node) {
    if (node instanceof Element && elementLooksLikeStripeUi(node)) {
      return true;
    }
    node = node.parentNode;
  }

  return false;
}

export function stripeOverlayEventTarget(event: Event): EventTarget | null {
  const detail = "detail" in event ? event.detail : undefined;
  if (
    detail &&
    typeof detail === "object" &&
    "originalEvent" in detail &&
    detail.originalEvent instanceof Event
  ) {
    return detail.originalEvent.target;
  }
  return event.target;
}
