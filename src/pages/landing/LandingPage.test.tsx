import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { OPERATIONAL_PLAN_CATALOG } from "@shared/commercial/operationalPlanCatalog";
import { salesContactApi } from "@/features/sales-contact/infrastructure/salesContactApi";
import LandingPage from "./LandingPage";
import { landingCopy } from "./landingCopy";
import { iniciarLanding } from "./landingScroll";

const { nav, hero, pricing, contact, account, faq } = landingCopy;
const registration = { open: false, resolved: true };
const remeasure = vi.hoisted(() => vi.fn());

vi.mock("@shared/commercial/usePublicSelfServeRegister", () => ({
  usePublicSelfServeRegister: () => registration,
}));

vi.mock("@shared/commercial/usePublicOperationalPlans", () => ({
  usePublicOperationalPlans: () => ({
    plans: OPERATIONAL_PLAN_CATALOG,
    isFromApi: false,
  }),
}));

vi.mock("@/features/sales-contact/infrastructure/salesContactApi", () => ({
  salesContactApi: { send: vi.fn() },
}));

/** El controlador real, con `remedir` observado. */
vi.mock("./landingScroll", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./landingScroll")>();
  return {
    ...actual,
    iniciarLanding: vi.fn((...args: Parameters<typeof iniciarLanding>) => ({
      ...actual.iniciarLanding(...args),
      remedir: remeasure,
    })),
  };
});

const send = vi.mocked(salesContactApi.send);

function renderLanding(
  entry: string | { pathname: string; hash?: string; state?: unknown } = "/welcome",
) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[entry]}>
        <LandingPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const section = (id: string) => within(document.getElementById(id)!);
const fleetField = () => screen.getByLabelText(pricing.fleetLabel);
const formFleetField = () => screen.getByLabelText("Motrices");
const total = () =>
  document.querySelector(`#${pricing.id} .landing-t-n`)!.textContent;

async function typeFleet(units: string) {
  await userEvent.clear(fleetField());
  await userEvent.type(fleetField(), units);
}

async function sendForm() {
  await userEvent.type(screen.getByLabelText("Tu nombre"), "Rosa Alcántara");
  await userEvent.type(screen.getByLabelText("Empresa"), "Fletes Alcántara");
  await userEvent.type(screen.getByLabelText("Teléfono"), "5512345678");
  await userEvent.click(screen.getByRole("button", { name: "Pedir llamada" }));
  await screen.findByRole("heading", { name: "Recibimos tus datos" });
}

beforeEach(() => {
  registration.open = false;
  registration.resolved = true;
  remeasure.mockClear();
  send.mockReset().mockResolvedValue({ message: "ok" });
  // Celular con movimiento reducido: el menú funciona y nada queda animándose.
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduced-motion"),
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("scrollTo", vi.fn());
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { load: () => Promise.resolve([]), ready: Promise.resolve() },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("LandingPage", () => {
  it("ordena las secciones, con un solo h1 e ids únicos", () => {
    const { container } = renderLanding();
    expect(
      [
        ...container.querySelectorAll("#inicio, #cuenta, main section[id]"),
      ].map((el) => el.id),
    ).toEqual([hero.id, account.id, pricing.id, faq.id, contact.id]);
    expect(
      screen.getByRole("link", { name: landingCopy.skipLink }),
    ).toHaveAttribute("href", "#contenido");
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    const ids = [...container.querySelectorAll("[id]")].map((el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("dice en la portada lo que restó cada gasto, y solo ahí en la barra", () => {
    const { container } = renderLanding();
    const text = (selector: string) =>
      [...container.querySelectorAll(selector)].map((el) => el.textContent);
    expect(text(".landing-hero .landing-band .landing-seg")).toEqual([
      "Diésel$8,580.00",
      "Casetas$4,180.00",
      "Comida $380.00",
      "Operador$3,240.00",
    ]);
    expect(text(".landing-hero .landing-partes > div")).toEqual([
      "Diésel$8,580.00",
      "Casetas$4,180.00",
      "Comida$380.00",
      "Operador$3,240.00",
    ]);
    const food = container.querySelector(".landing-rot")!;
    expect(food).toHaveTextContent("Comida $380.00");
    expect(food).toHaveAttribute("aria-hidden", "true");
    expect(text(".landing-cuadros .landing-band").join()).not.toContain("$");
  });

  it("explica lo que se le debe a Julián antes del total a pagar", () => {
    const { container } = renderLanding();
    const text = container
      .querySelector(".landing-deu-j")!
      .textContent!.replace(/\u00a0/g, " ");
    const steps = [
      "Le debes a Julián",
      "El corte semanal suma sus viajes y reembolsos",
      "Pago por kilómetro$3,240.00",
      "Reembolso de comida+$380.00",
      "Anticipo en efectivo del 8 dic−$1,500.00",
      "A pagar por este viaje$2,120.00",
    ].map((step) => text.indexOf(step));
    expect(steps).not.toContain(-1);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
  });

  it("muestra el total y el pago de la factura antes de su saldo", () => {
    const { container } = renderLanding();
    const text = container.querySelector(".landing-deu-m")!.textContent!;
    const steps = [
      "Total de la factura$33,040.00",
      "Pago del 14 dic−$15,000.00",
      "Saldo de la factura$18,040.00",
    ].map((step) => text.indexOf(step));
    expect(steps).not.toContain(-1);
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
    expect(container).not.toHaveTextContent(/\$13,040\.00|\$20,000\.00/);
  });

  it("lleva «Pedir una llamada» al formulario, sin mailto de ventas", () => {
    const { container } = renderLanding();
    const links = screen.getAllByRole("link", { name: nav.contactSales });
    expect(links.length).toBeGreaterThan(1);
    for (const link of links) {
      expect(link).toHaveAttribute("href", `#${contact.id}`);
    }
    expect(container.querySelector('a[href^="mailto:ventas"]')).toBeNull();
    expect(container.querySelector('a[href="/register"]')).toBeNull();
  });

  it("con el registro abierto ofrece crear la cuenta y conserva el formulario", () => {
    registration.open = true;
    renderLanding();
    expect(
      section(faq.id).getByRole("link", { name: nav.register }),
    ).toHaveAttribute("href", "/register");
    expect(
      section(pricing.id).getByRole("link", { name: nav.contactSales }),
    ).toHaveAttribute("href", `#${contact.id}`);
    expect(screen.getByLabelText("Empresa")).toBeInTheDocument();
  });

  it("mientras no se confirma el registro, no lo ofrece", () => {
    registration.open = true;
    registration.resolved = false;
    const { container } = renderLanding();
    expect(container.querySelector('a[href="/register"]')).toBeNull();
  });

  it.each([
    ["5", "$1,945"],
    ["6", "$1,914"],
    ["10", "$3,190"],
    ["30", "$9,570"],
    ["31", "$9,269"],
    ["100", "$29,900"],
    ["101", "Lo armamos contigo"],
  ])("%s motrices: %s, y pasan al formulario", async (units, amount) => {
    renderLanding();
    await typeFleet(units);
    expect(total()).toBe(amount);
    expect(formFleetField()).toHaveValue(units);
  });

  it("marca el rango vigente y usa «A la medida» sin precio publicado", async () => {
    renderLanding();
    const current = () =>
      document.querySelector<HTMLElement>(".landing-ract.landing-on")!.dataset
        .planCode;
    expect(current()).toBe("operacion_pequena");
    expect(screen.getByText("10 × $319")).toBeInTheDocument();
    await typeFleet("5");
    expect(current()).toBe("operacion_micro");
    await userEvent.click(
      screen.getByRole("button", { name: pricing.increase }),
    );
    expect(current()).toBe("operacion_pequena");
    expect(formFleetField()).toHaveValue("6");
    await typeFleet("101");
    expect(current()).toBe("operacion_grande");
    expect(
      screen.getByRole("slider", { name: pricing.slider }),
    ).toHaveAttribute("aria-valuetext", "101 motrices, a la medida");
  });

  it("el deslizador mueve el precio y el formulario", () => {
    renderLanding();
    fireEvent.change(screen.getByRole("slider", { name: pricing.slider }), {
      target: { value: "31" },
    });
    expect(total()).toBe("$9,269");
    expect(fleetField()).toHaveValue("31");
    expect(formFleetField()).toHaveValue("31");
  });

  it("el precio no pisa las motrices escritas en el formulario", async () => {
    renderLanding();
    await userEvent.clear(formFleetField());
    await userEvent.type(formFleetField(), "8");
    await typeFleet("40");
    expect(formFleetField()).toHaveValue("8");
  });

  it("el contador vacío vuelve al último valor y no baja de uno", async () => {
    renderLanding();
    await userEvent.clear(fleetField());
    expect(fleetField()).toHaveValue("");
    await userEvent.tab();
    expect(fleetField()).toHaveValue("10");

    await typeFleet("1");
    await userEvent.click(
      screen.getByRole("button", { name: pricing.decrease }),
    );
    expect(fleetField()).toHaveValue("1");
  });

  it("abre y cierra el menú de secciones", async () => {
    renderLanding();
    await userEvent.click(screen.getByRole("button", { name: nav.menuOpen }));
    const close = screen.getByRole("button", { name: nav.menuClose });
    const menu = document.getElementById(close.getAttribute("aria-controls")!)!;
    await userEvent.click(
      within(menu).getByRole("link", { name: nav.pricing }),
    );
    expect(screen.getByRole("button", { name: nav.menuOpen })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("al llegar con #contacto baja al formulario después de arrancar el movimiento", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderLanding(`/welcome#${contact.id}`);
    expect(scrollIntoView).toHaveBeenCalledOnce();
    expect(scrollIntoView.mock.contexts[0]).toBe(
      document.getElementById(contact.id),
    );
    const start = vi.mocked(iniciarLanding).mock;
    expect(start.lastCall?.[1]).toEqual({ animarPortada: false });
    expect(start.invocationCallOrder.at(-1)).toBeLessThan(
      scrollIntoView.mock.invocationCallOrder[0],
    );
  });

  it("desde el registro cerrado, el envío lleva su origen y el aviso cubre la sección", async () => {
    renderLanding({
      pathname: "/welcome",
      state: { salesContactSource: "register_closed" },
    });
    const call = document.getElementById(contact.id)!;
    expect(call).not.toHaveAttribute("data-exitosa");
    remeasure.mockClear();
    await sendForm();
    expect(send.mock.lastCall?.[0]).toMatchObject({
      source: "register_closed",
      fleetUnits: 10,
    });
    expect(call).toHaveAttribute("data-exitosa");
    expect(remeasure).toHaveBeenCalled();
  });

  it("si el movimiento falla, la página se queda completa", () => {
    vi.mocked(iniciarLanding).mockImplementationOnce(() => {
      throw new Error("falla");
    });
    const { container } = renderLanding();
    expect(container.querySelector(".landing-antes")).toBeNull();
    expect(container.querySelectorAll(".landing-faq[open]")).toHaveLength(5);
    expect(total()).toBe("$3,190");
  });
});
