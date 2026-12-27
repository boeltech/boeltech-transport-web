import { createRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render } from "@testing-library/react";
import {
  failTurnstileScript,
  loadTurnstileScript,
  removeFakeTurnstile,
  turnstileScript,
} from "@/test/fakeTurnstile";
import { TurnstileWidget, type TurnstileWidgetHandle } from "./TurnstileWidget";

vi.mock("@shared/config/env", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/config/env")>();
  return {
    ...actual,
    default: { ...actual.default, turnstile: { siteKey: "site-key" } },
  };
});

function renderWidget() {
  const ref = createRef<TurnstileWidgetHandle>();
  const onToken = vi.fn();
  const onStatus = vi.fn();
  const view = render(
    <TurnstileWidget ref={ref} onToken={onToken} onStatus={onStatus} />,
  );
  return { ...view, ref, onToken, onStatus };
}

describe("TurnstileWidget", () => {
  beforeEach(removeFakeTurnstile);

  it("si el script falla avisa, y retry() lo vuelve a cargar", () => {
    const { ref, onToken, onStatus } = renderWidget();
    const first = turnstileScript();
    failTurnstileScript();
    expect(onStatus).toHaveBeenLastCalledWith("failed");
    expect(turnstileScript()).toBeNull();

    act(() => ref.current!.retry());
    expect(turnstileScript()).not.toBeNull();
    expect(turnstileScript()).not.toBe(first);
    expect(onStatus).toHaveBeenLastCalledWith("loading");

    loadTurnstileScript().giveToken("t-1");
    expect(onStatus).toHaveBeenLastCalledWith("ready");
    expect(onToken).toHaveBeenLastCalledWith("t-1");
  });

  it("un script vacío cuenta como falla", () => {
    const { onStatus } = renderWidget();
    act(() => {
      turnstileScript()!.dispatchEvent(new Event("load"));
    });
    expect(onStatus).toHaveBeenLastCalledWith("failed");
  });

  it("avisa cuando pide una acción y cuando Cloudflare da error", () => {
    const { ref, onStatus } = renderWidget();
    const cloudflare = loadTurnstileScript();
    cloudflare.askPerson();
    expect(onStatus).toHaveBeenLastCalledWith("interactive");
    cloudflare.fail();
    expect(onStatus).toHaveBeenLastCalledWith("failed");

    // Con el recuadro puesto, reintentar pide un token: no recarga el script.
    act(() => ref.current!.retry());
    expect(cloudflare.reset).toHaveBeenCalledExactlyOnceWith("widget-1");
  });

  it("al desmontar deja de esperar el script", () => {
    const { unmount, onStatus } = renderWidget();
    unmount();
    onStatus.mockClear();
    loadTurnstileScript();
    expect(onStatus).not.toHaveBeenCalled();
  });
});
