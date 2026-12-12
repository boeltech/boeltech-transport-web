import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { billingSchemesCopy } from "../copy/billingSchemesCopy";

vi.mock("@shared/ui/page-shells", () => ({
  SettingsPageShell: ({
    children,
    sectionTitle,
    title,
    description,
  }: {
    children: ReactNode;
    sectionTitle?: string;
    title?: string;
    description?: ReactNode;
  }) => (
    <div
      data-testid="settings-page-shell"
      data-section={sectionTitle ?? ""}
      data-title={title ?? ""}
    >
      <div data-testid="settings-page-description">{description}</div>
      {children}
    </div>
  ),
}));

vi.mock("../components/BillingSchemesCompactCard", () => ({
  BillingSchemesCompactCard: () => <div data-testid="billing-schemes-card" />,
}));

import { BillingSchemesPage } from "./BillingSchemesPage";

const copy = billingSchemesCopy.page;

describe("BillingSchemesPage (F4)", () => {
  it("monta SettingsPageShell con título patio; el atajo vive en la card (W19)", () => {
    render(
      <MemoryRouter>
        <BillingSchemesPage />
      </MemoryRouter>,
    );

    const shell = screen.getByTestId("settings-page-shell");
    // A1-13: migas del grupo «Facturación y plan»; H1 = Frecuencias.
    expect(shell).toHaveAttribute("data-section", "Facturación y plan");
    expect(shell).toHaveAttribute("data-title", copy.title);
    expect(copy.title).toBe("Frecuencias de envío");

    expect(screen.getByTestId("settings-page-description")).toHaveTextContent(
      copy.description,
    );
    // W19: «Ir a Correo del periodo» se movió al header de la card
    // (BillingSchemesCompactCard.test cubre el link); la página no lo duplica.
    expect(
      screen.queryByRole("link", { name: copy.periodMailCta }),
    ).not.toBeInTheDocument();

    expect(screen.getByTestId("billing-schemes-card")).toBeInTheDocument();
  });
});
