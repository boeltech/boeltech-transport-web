import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { compensationCopy } from "../copy/compensationCopy";
import {
  COMPENSATION_CORRIDORS_HREF,
  TariffListTabs,
} from "./TariffListTabs";
import { COMPENSATION_TEMPLATES_PATH } from "../../application/compensationRoutes";

const copy = compensationCopy.templates;

function renderTabs(
  active: "tariffs" | "routes",
  counts: { tariffsCount?: number; routesCount?: number } = {
    tariffsCount: 4,
    routesCount: 3,
  },
) {
  const path =
    active === "routes" ? COMPENSATION_CORRIDORS_HREF : COMPENSATION_TEMPLATES_PATH;
  return render(
    <MemoryRouter initialEntries={[path]}>
      <TariffListTabs active={active} {...counts} />
    </MemoryRouter>,
  );
}

describe("TariffListTabs", () => {
  it("marca activo Tarifas sin query y no Rutas", () => {
    renderTabs("tariffs");

    const tabs = screen.getByTestId("tariff-list-tabs");
    const tariffs = within(tabs).getByRole("link", { name: new RegExp(`^${copy.listTabTariffs}`) });
    const routes = within(tabs).getByRole("link", {
      name: new RegExp(`^${copy.listTabRoutes}`),
    });

    expect(tariffs).toHaveAttribute("aria-current", "page");
    expect(routes).not.toHaveAttribute("aria-current");
    expect(routes).toHaveAttribute("href", COMPENSATION_CORRIDORS_HREF);
  });

  it("marca activo Rutas con active=routes aunque el pathname sea el de Tarifas", () => {
    renderTabs("routes");

    const tabs = screen.getByTestId("tariff-list-tabs");
    const tariffs = within(tabs).getByRole("link", { name: new RegExp(`^${copy.listTabTariffs}`) });
    const routes = within(tabs).getByRole("link", {
      name: new RegExp(`^${copy.listTabRoutes}`),
    });

    expect(routes).toHaveAttribute("aria-current", "page");
    expect(tariffs).not.toHaveAttribute("aria-current");
  });

  it("mantiene ambos badges al cambiar active (D5)", () => {
    const { rerender } = render(
      <MemoryRouter initialEntries={[COMPENSATION_CORRIDORS_HREF]}>
        <TariffListTabs active="routes" tariffsCount={4} routesCount={3} />
      </MemoryRouter>,
    );

    let tabs = screen.getByTestId("tariff-list-tabs");
    expect(
      within(tabs).getByRole("link", { name: new RegExp(`${copy.listTabRoutes}.*3`) }),
    ).toBeInTheDocument();
    expect(
      within(tabs).getByRole("link", { name: new RegExp(`${copy.listTabTariffs}.*4`) }),
    ).toBeInTheDocument();

    rerender(
      <MemoryRouter initialEntries={[COMPENSATION_TEMPLATES_PATH]}>
        <TariffListTabs active="tariffs" tariffsCount={4} routesCount={3} />
      </MemoryRouter>,
    );

    tabs = screen.getByTestId("tariff-list-tabs");
    expect(
      within(tabs).getByRole("link", { name: new RegExp(`${copy.listTabRoutes}.*3`) }),
    ).toBeInTheDocument();
    expect(
      within(tabs).getByRole("link", { name: new RegExp(`${copy.listTabTariffs}.*4`) }),
    ).toBeInTheDocument();
    expect(
      within(tabs).getByRole("link", { name: new RegExp(`^${copy.listTabTariffs}`) }),
    ).toHaveAttribute("aria-current", "page");
  });

  it("no pinta pastilla NL6 con total 0 ni mientras falta el total", () => {
    renderTabs("tariffs", { tariffsCount: 0, routesCount: undefined });

    const tabs = screen.getByTestId("tariff-list-tabs");
    expect(
      within(tabs).getByRole("link", { name: copy.listTabTariffs }),
    ).toBeInTheDocument();
    expect(
      within(tabs).getByRole("link", { name: copy.listTabRoutes }),
    ).toBeInTheDocument();
    expect(within(tabs).queryByText("0")).not.toBeInTheDocument();
  });
});
