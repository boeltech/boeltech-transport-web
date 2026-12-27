import { StrictMode, type MouseEvent } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { AuthFunnelSignpost } from "./AuthFunnelSignpost";
import { AuthFunnelStatusBlock } from "./AuthFunnelStatusBlock";
import { growSign, markLandingClick } from "./signMotion";

const click = (init: Partial<MouseEvent> = {}) =>
  markLandingClick({ button: 0, ...init } as MouseEvent);
const layers = () => document.querySelectorAll(".auth-sign-layer").length;
const cover = () => document.querySelector<HTMLElement>("[data-sign-grow]");

let finishAll: () => void;
const animate = vi.fn();
const realMatchMedia = window.matchMedia;

/** El marco se queda montado, como en `AuthFunnelShell`. */
function Page({ screenName }: { screenName: string | null }) {
  return (
    <section className="auth-sign-page">
      {screenName === "enter" ? (
        <AuthFunnelSignpost key="enter" screen="enter" title={["Entra", "ya"]}>
          <input aria-label="Correo" />
        </AuthFunnelSignpost>
      ) : null}
      {screenName === "request" ? (
        <AuthFunnelSignpost key="request" screen="request" title="Recuperar">
          <input aria-label="Correo" />
        </AuthFunnelSignpost>
      ) : null}
      {screenName === "dead" || screenName === "done" ? (
        <AuthFunnelStatusBlock variant={screenName} title={screenName} />
      ) : null}
    </section>
  );
}

function reduceMotion() {
  window.matchMedia = (query) => ({
    ...realMatchMedia(query),
    matches: query.includes("reduced-motion"),
  });
}

describe("signMotion", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "performance"],
    });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(10, 10, 100, 50),
    );
    const pending: (() => void)[] = [];
    finishAll = () => pending.forEach((finish) => finish());
    animate.mockReset().mockImplementation(() => ({
      cancel: vi.fn(),
      finished: new Promise<void>((resolve) => pending.push(resolve)),
    }));
    Object.assign(Element.prototype, { animate });
    Object.defineProperty(document, "timeline", {
      configurable: true,
      value: { currentTime: 0 },
    });
  });

  afterEach(() => {
    // Lo que quede en memoria vence.
    vi.advanceTimersByTime(5000);
    vi.useRealTimers();
    vi.restoreAllMocks();
    window.matchMedia = realMatchMedia;
    Reflect.deleteProperty(Element.prototype, "animate");
    Reflect.deleteProperty(document, "timeline");
    localStorage.clear();
  });

  it("sin venir de otra pantalla no anima", () => {
    render(<Page screenName="enter" />);
    expect(layers()).toBe(0);
    expect(animate).not.toHaveBeenCalled();
  });

  it("desde la landing anima una vez, y la capa se va al terminar", async () => {
    click();
    const { unmount } = render(<Page screenName="enter" />);
    expect(layers()).toBe(1);
    await act(async () => finishAll());
    expect(layers()).toBe(0);
    expect(document.querySelector("[data-moving]")).toBeNull();
    unmount();
    vi.advanceTimersByTime(1000);
    render(<Page screenName="enter" />);
    expect(layers()).toBe(0);
  });

  it.each([
    ["Ctrl", { ctrlKey: true }],
    ["Cmd", { metaKey: true }],
    ["Mayús", { shiftKey: true }],
    ["botón central", { button: 1 }],
  ])("un clic con %s no deja marca", (_name, init) => {
    click(init);
    render(<Page screenName="enter" />);
    expect(layers()).toBe(0);
  });

  it("la marca vence a los 2 s", () => {
    click();
    vi.advanceTimersByTime(2001);
    render(<Page screenName="enter" />);
    expect(layers()).toBe(0);
  });

  it("en desarrollo, StrictMode monta dos veces y la entrada sigue", () => {
    click();
    render(
      <StrictMode>
        <Page screenName="enter" />
      </StrictMode>,
    );
    expect(layers()).toBe(1);
  });

  it("con oscuro elegido no entra desde la landing", () => {
    localStorage.setItem("boeltech-theme", "dark");
    click();
    render(<Page screenName="enter" />);
    expect(layers()).toBe(0);
  });

  it("con movimiento reducido no crea ninguna capa", () => {
    reduceMotion();
    click();
    const { rerender } = render(<Page screenName="enter" />);
    rerender(<Page screenName="request" />);
    growSign();
    expect(layers()).toBe(0);
    expect(cover()).toBeNull();
    expect(animate).not.toHaveBeenCalled();
  });

  it("entre letreros anima; escribir la termina sin perder la tecla", () => {
    const { rerender } = render(<Page screenName="enter" />);
    rerender(<Page screenName="request" />);
    expect(layers()).toBe(1);
    expect(screen.getAllByRole("heading")).toHaveLength(1);
    expect(
      fireEvent.keyDown(screen.getByLabelText("Correo"), { key: "a" }),
    ).toBe(true);
    expect(layers()).toBe(0);
  });

  it("dos idas y vueltas no dejan capas", () => {
    const { rerender } = render(<Page screenName="enter" />);
    for (const name of ["request", "enter", "request", "enter"]) {
      rerender(<Page screenName={name} />);
      expect(layers()).toBe(1);
    }
    rerender(<Page screenName={null} />);
    expect(layers()).toBe(0);
  });

  it("«no sirve» llega sin entrada, y de ahí a otra pantalla sí anima", () => {
    const { rerender } = render(<Page screenName="enter" />);
    rerender(<Page screenName="dead" />);
    expect(layers()).toBe(0);
    rerender(<Page screenName="done" />);
    expect(layers()).toBe(1);
  });

  it("si la animación falla, la pantalla queda completa y sin capa", () => {
    animate.mockImplementation(() => {
      throw new Error("x");
    });
    click();
    render(<Page screenName="enter" />);
    expect(layers()).toBe(0);
    expect(screen.getByRole("heading")).toBeVisible();
    expect(() => growSign()).not.toThrow();
    expect(cover()).toBeNull();
  });

  it("al entrar, la capa sobrevive al acceso, no recibe clics y dura 400 ms", () => {
    const { unmount } = render(<Page screenName="enter" />);
    growSign();
    unmount();
    expect(cover()).toHaveStyle({ pointerEvents: "none" });
    vi.advanceTimersByTime(399);
    expect(cover()).not.toBeNull();
    vi.advanceTimersByTime(1);
    expect(cover()).toBeNull();
  });
});
