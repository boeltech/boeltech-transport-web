import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { LandingContact } from "./LandingContact";
import { LandingFaq } from "./LandingFaq";
import { LandingHero } from "./LandingHero";
import { LandingNav } from "./LandingNav";
import { LandingReadings } from "./LandingReadings";
import { LandingTripAccount } from "./LandingTripAccount";
import { CORTES, iniciarLanding } from "./landingScroll";

vi.mock("@shared/commercial/usePublicSelfServeRegister", () => ({
  usePublicSelfServeRegister: () => ({ open: false, resolved: true }),
}));

const css = readFileSync("src/pages/landing/landing.css", "utf8");
const formCss = readFileSync(
  "src/features/sales-contact/presentation/salesContactForm.css",
  "utf8",
);

/** Medios que cumplen; jsdom no mide, así que se eligen a mano. */
function media({ reduced = false, wide = true } = {}) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduced-motion") ? reduced : wide,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
}

function renderRoot() {
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/welcome"]}>
        <div className="landing-root">
          <LandingNav />
          <main className="landing-cont" id="contenido">
            <LandingHero />
            <LandingTripAccount />
            <LandingReadings />
            <LandingFaq />
            <LandingContact fleetUnits={10} onResize={() => {}} />
          </main>
        </div>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return container.querySelector<HTMLElement>(".landing-root")!;
}

/** El arranque marca `landing-antes` lo que está abajo de la ventana. */
function placeBelow() {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
    { top: 5000, bottom: 5100, left: 0, right: 100 } as DOMRect,
  );
}

beforeEach(() => {
  media();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { load: () => Promise.resolve([]), ready: Promise.resolve() },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("landingScroll", () => {
  it.each([
    ["escena", { wide: true }],
    ["flujo", { wide: false }],
    ["apilado", { wide: true, reduced: true }],
  ])("en modo %s, montar, destruir y montar no deja restos", (mode, query) => {
    media(query);
    const root = renderRoot();
    placeBelow();
    const original = root.outerHTML;

    const first = iniciarLanding(root);
    expect(root).toHaveClass(`landing-m-${mode}`);
    const mounted = root.outerHTML;
    first.destruir();
    expect(root.outerHTML).toBe(original);

    const second = iniciarLanding(root);
    expect(root.outerHTML).toBe(mounted);
    second.destruir();
    expect(root.outerHTML).toBe(original);
  });

  it("descubre los importes de la portada y los devuelve sin restos", () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (fn: FrameRequestCallback) =>
      frames.push(fn),
    );
    vi.stubGlobal("cancelAnimationFrame", () => {});
    const root = renderRoot();
    const amounts = [...root.querySelectorAll<HTMLElement>("[data-monto]")];
    expect(amounts).toHaveLength(8);
    const clips = () => amounts.map((el) => el.style.clipPath);
    const original = root.outerHTML;

    const moving = iniciarLanding(root);
    expect(clips().every((clip) => clip.startsWith("inset("))).toBe(true);
    moving.destruir();
    expect(root.outerHTML).toBe(original);

    media({ reduced: true });
    const still = iniciarLanding(root);
    expect(clips().every((clip) => clip === "none")).toBe(true);
    still.destruir();
    expect(root.outerHTML).toBe(original);
  });

  it("suelta los listeners de la ventana", () => {
    const active = new Map<string, number>();
    const count = (type: string, delta: number) =>
      active.set(type, (active.get(type) ?? 0) + delta);
    const root = renderRoot();
    const add = window.addEventListener.bind(window);
    const remove = window.removeEventListener.bind(window);
    vi.spyOn(window, "addEventListener").mockImplementation(
      (type: string, fn: EventListenerOrEventListenerObject) => {
        count(type, 1);
        add(type, fn);
      },
    );
    vi.spyOn(window, "removeEventListener").mockImplementation(
      (type: string, fn: EventListenerOrEventListenerObject) => {
        count(type, -1);
        remove(type, fn);
      },
    );
    const scroll = iniciarLanding(root);
    expect(active.get("scroll")).toBe(1);
    scroll.destruir();
    expect([...active.values()].every((n) => n === 0)).toBe(true);
  });

  it("si falla al arrancar, deja la página fija y lanza el error", () => {
    const root = renderRoot();
    const original = root.outerHTML;
    vi.stubGlobal(
      "IntersectionObserver",
      class {
        constructor() {
          throw new Error("sin observador");
        }
      },
    );
    expect(() => iniciarLanding(root)).toThrow("sin observador");
    expect(root.outerHTML).toBe(original);
  });

  it("oculta para la entrada solo si hay movimiento", () => {
    const root = renderRoot();
    placeBelow();
    const moving = iniciarLanding(root);
    expect(root.querySelector(".landing-antes")).not.toBeNull();
    moving.destruir();

    media({ reduced: true });
    const still = iniciarLanding(root);
    expect(root.querySelector(".landing-antes")).toBeNull();
    still.destruir();
  });
});

describe("hojas de estilo de la landing", () => {
  // Una lista por renglón: cada selector debe empezar en la raíz.
  const selectorsOf = (sheet: string) =>
    sheet
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .match(/[^{}]+(?=\{)/g)!
      .map((selector) => selector.trim().replace(/^[\s\S]*;\s*/, ""))
      .filter((rule) => !rule.startsWith("@") && !/^(from|to)$/.test(rule))
      .flatMap((rule) => rule.split(/,\s*\n/).map((line) => line.trim()));

  it.each([
    ["landing.css", css, 300],
    ["salesContactForm.css", formCss, 40],
  ])("%s no sale de .landing-root ni usa nombres sin prefijo", (_, sheet, min) => {
    const selectors = selectorsOf(sheet);
    expect(selectors.length).toBeGreaterThan(min);
    expect(
      selectors.filter(
        (rule) => !/^(:where\(\.landing-root\)|\.landing-root)/.test(rule),
      ),
    ).toEqual([]);
    expect(
      selectors.filter((rule) =>
        /\.(?!landing-|sales-contact)[a-z]/i.test(rule),
      ),
    ).toEqual([]);
    const names = [...sheet.matchAll(/^\s*(--[\w-]+):|@keyframes ([\w-]+)/gm)]
      .map(([, variable, keyframes]) => variable ?? keyframes)
      .filter((name) => !/^(--)?landing-/.test(name));
    // El isotipo compartido se pinta con --primary.
    expect(names.filter((name) => name !== "--primary")).toEqual([]);
  });

  it("los cortes son los del viaje de ejemplo", () => {
    CORTES.slice(1).forEach((cut, i) => {
      expect(css).toContain(`--landing-c${i + 1}: ${(cut * 100).toFixed(4)}%`);
    });
  });
});
