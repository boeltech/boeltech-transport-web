import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ScrollHintArea } from "./ScrollHintArea";

let notifyResize: () => void;
let scrollHeight: number;

beforeEach(() => {
  scrollHeight = 300;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        notifyResize = callback;
      }
      observe() {
        notifyResize();
      }
      disconnect() {}
    },
  );
  vi.spyOn(Element.prototype, "scrollHeight", "get").mockImplementation(
    () => scrollHeight,
  );
  vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(200);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const renderArea = () =>
  render(<ScrollHintArea className="area">Contenido</ScrollHintArea>).container
    .querySelector(".area")!;
const hint = () => screen.queryByTestId("scroll-hint");

describe("ScrollHintArea", () => {
  it("avisa si queda contenido y deja de avisar al llegar al final", () => {
    const area = renderArea();
    expect(hint()).toHaveAttribute("aria-hidden", "true");
    expect(hint()).toHaveClass("pointer-events-none");

    fireEvent.scroll(area, { target: { scrollTop: 50 } });
    expect(hint()).toBeInTheDocument();
    fireEvent.scroll(area, { target: { scrollTop: 100 } });
    expect(hint()).not.toBeInTheDocument();
  });

  it.each([200, 208])("no avisa si todo cabe (%i px)", (height) => {
    scrollHeight = height;
    renderArea();
    expect(hint()).not.toBeInTheDocument();
  });

  it("reacciona cuando cambia el tamaño del contenido", () => {
    scrollHeight = 200;
    renderArea();
    scrollHeight = 320;
    act(() => notifyResize());
    expect(hint()).toBeInTheDocument();
    scrollHeight = 200;
    act(() => notifyResize());
    expect(hint()).not.toBeInTheDocument();
  });
});
