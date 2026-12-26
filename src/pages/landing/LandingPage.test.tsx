import { beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { OPERATIONAL_PLAN_CATALOG } from "@shared/commercial/operationalPlanCatalog";
import LandingPage from "./LandingPage";
import { landingCopy } from "./landingCopy";

const { nav, pricing, contact, journey, faq } = landingCopy;
const registrationState = { open: false };

vi.mock("@shared/commercial/usePublicSelfServeRegister", () => ({
  usePublicSelfServeRegister: () => ({ open: registrationState.open }),
}));

vi.mock("@shared/commercial/usePublicOperationalPlans", () => ({
  usePublicOperationalPlans: () => ({ plans: OPERATIONAL_PLAN_CATALOG }),
}));

type Observed = { callback: IntersectionObserverCallback; target: Element };
const observed: Observed[] = [];

function setInView(selector: string, isIntersecting: boolean) {
  const target = document.querySelector(selector);
  act(() => {
    for (const entry of observed) {
      if (entry.target !== target) continue;
      entry.callback(
        [{ isIntersecting, target } as IntersectionObserverEntry],
        {} as IntersectionObserver,
      );
    }
  });
}

function renderLanding(initialEntry = "/welcome") {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <LandingPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const plan = (code: string) =>
  document.querySelector<HTMLElement>(`[data-plan-code="${code}"]`)!;

const stickyBar = () =>
  document.querySelector<HTMLElement>("[data-landing-sticky-cta]")!;

beforeEach(() => {
  registrationState.open = false;
  observed.length = 0;
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      callback: IntersectionObserverCallback;
      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
      }
      observe(target: Element) {
        observed.push({ callback: this.callback, target });
      }
      disconnect() {}
    },
  );
});

describe("LandingPage", () => {
  it("ordena las secciones: recorrido, precios, preguntas y contacto", () => {
    const { container } = renderLanding();
    expect(
      [...container.querySelectorAll("main section[id]")].map((s) => s.id),
    ).toEqual([journey.id, pricing.id, faq.id, contact.id]);
    expect(
      screen.getByRole("link", { name: landingCopy.skipLink }),
    ).toHaveAttribute("href", "#contenido");
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("lleva todos los «Contactar ventas» al formulario, sin mailto de ventas", () => {
    const { container } = renderLanding();
    const links = screen.getAllByRole("link", { name: nav.contactSales });
    expect(links.length).toBeGreaterThan(1);
    for (const link of links) {
      expect(link).toHaveAttribute("href", `#${contact.id}`);
    }
    expect(container.querySelector('a[href^="mailto:ventas"]')).toBeNull();
    expect(screen.queryByRole("link", { name: nav.register })).toBeNull();
  });

  it("con el registro abierto ofrece la prueba y conserva el formulario", async () => {
    registrationState.open = true;
    renderLanding();
    const register = screen.getAllByRole("link", { name: nav.register });
    expect(register.length).toBeGreaterThan(1);
    for (const link of register) {
      expect(link).toHaveAttribute("href", "/register");
    }
    expect(screen.getByLabelText("Empresa")).toBeInTheDocument();

    // Grande no tiene precio publicado: ahí se habla con ventas.
    const fleet = screen.getByLabelText(
      new RegExp(pricing.fleetLabel.slice(1)),
    );
    await userEvent.clear(fleet);
    await userEvent.type(fleet, "150");
    const section = document.getElementById(pricing.id)!;
    expect(
      within(section).getByRole("link", { name: nav.contactSales }),
    ).toBeInTheDocument();
  });

  it("calcula el mes, marca el plan y pasa las motrices al formulario", async () => {
    renderLanding();
    expect(screen.getByText(/10 × \$319 · plan Pequeña/)).toBeInTheDocument();
    expect(screen.getByText("$3,190")).toBeInTheDocument();
    expect(plan("operacion_pequena")).toHaveAttribute("data-match");

    const fleet = screen.getByLabelText(
      new RegExp(pricing.fleetLabel.slice(1)),
    );
    await userEvent.clear(fleet);
    await userEvent.type(fleet, "5");
    expect(screen.getByText("$1,945")).toBeInTheDocument();
    expect(plan("operacion_micro")).toHaveAttribute("data-match");
    expect(plan("operacion_pequena")).not.toHaveAttribute("data-match");
    expect(screen.getByLabelText("Motrices")).toHaveValue("5");

    await userEvent.click(
      screen.getByRole("button", { name: pricing.increase }),
    );
    expect(plan("operacion_pequena")).toHaveAttribute("data-match");
    expect(screen.getByLabelText("Motrices")).toHaveValue("6");
  });

  it("el contador vacío vuelve al último valor y no baja de uno", async () => {
    renderLanding();
    const fleet = screen.getByLabelText(
      new RegExp(pricing.fleetLabel.slice(1)),
    );
    await userEvent.clear(fleet);
    expect(fleet).toHaveValue("");
    await userEvent.tab();
    expect(fleet).toHaveValue("10");

    await userEvent.clear(fleet);
    await userEvent.type(fleet, "1");
    expect(
      screen.getByRole("button", { name: pricing.decrease }),
    ).toBeDisabled();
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

  it("la barra fija sale al pasar la portada y se quita en el formulario", () => {
    renderLanding();
    expect(stickyBar()).not.toHaveClass("is-visible");
    setInView("[data-landing-hero]", false);
    expect(stickyBar()).toHaveClass("is-visible");
    setInView(`#${contact.id}`, true);
    expect(stickyBar()).not.toHaveClass("is-visible");
  });

  it("las preguntas son un acordeón de una abierta a la vez", async () => {
    renderLanding();
    const [first, second] = faq.items;
    expect(screen.getByText(first.answer)).toBeVisible();
    await userEvent.click(
      screen.getByRole("button", { name: second.question }),
    );
    expect(screen.getByText(second.answer)).toBeVisible();
    expect(screen.getByText(first.answer)).not.toBeVisible();
  });

  it("al llegar con #contacto baja al formulario", () => {
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    renderLanding(`/welcome#${contact.id}`);
    expect(scrollIntoView).toHaveBeenCalledOnce();
    expect(scrollIntoView.mock.contexts[0]).toBe(
      document.getElementById(contact.id),
    );
  });
});
