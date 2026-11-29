import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "../opsTokens.css";
import { opsCopy } from "../opsCopy";
import { OpsHint } from "./OpsHint";
import { OpsPortalHost } from "./opsPortal";

const DEFINITION = "Cobros SaaS que pasaron su fecha de vencimiento sin pagarse.";

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="platform-ops" data-ops-shell="true" data-ops-theme="light">
      <OpsPortalHost>
        {children}
        <button type="button">Siguiente</button>
      </OpsPortalHost>
    </div>
  );
}

function renderHint() {
  render(
    <Shell>
      <OpsHint term="Saldo vencido">{DEFINITION}</OpsHint>
    </Shell>,
  );
  return screen.getByRole("button", {
    name: opsCopy.glossary.hintAria("Saldo vencido"),
  });
}

describe("OpsHint (ops-ds 0.2 · POL-07)", () => {
  it("es un botón con aria-label y la definición como descripción accesible", () => {
    const trigger = renderHint();
    expect(trigger).toHaveAttribute("type", "button");
    expect(trigger).toHaveAccessibleDescription(DEFINITION);
    expect(screen.queryByTestId("ops-hint-content")).not.toBeInTheDocument();
  });

  it("abre como tooltip al enfocar con teclado y Escape lo cierra sin perder el foco", async () => {
    const user = userEvent.setup();
    const trigger = renderHint();

    await user.tab();
    expect(trigger).toHaveFocus();
    const content = await screen.findByTestId("ops-hint-content");
    expect(content).toHaveAttribute("role", "tooltip");
    expect(content).toHaveTextContent(DEFINITION);

    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("ops-hint-content")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("Enter fija el popover y un segundo Enter lo cierra", async () => {
    const user = userEvent.setup();
    const trigger = renderHint();

    await user.tab();
    await user.keyboard("{Enter}");
    expect(trigger).toHaveAttribute("data-ops-hint-state", "pinned");
    expect(screen.getByTestId("ops-hint-content")).toBeInTheDocument();

    await user.keyboard("{Enter}");
    expect(trigger).toHaveAttribute("data-ops-hint-state", "closed");
    expect(screen.queryByTestId("ops-hint-content")).not.toBeInTheDocument();
  });

  it("hover abre y salir cierra; clic lo deja fijo aunque salga el mouse", async () => {
    const user = userEvent.setup();
    const trigger = renderHint();

    await user.hover(trigger);
    expect(screen.getByTestId("ops-hint-content")).toBeInTheDocument();
    await user.unhover(trigger);
    expect(screen.queryByTestId("ops-hint-content")).not.toBeInTheDocument();

    await user.click(trigger);
    await user.unhover(trigger);
    expect(trigger).toHaveAttribute("data-ops-hint-state", "pinned");
    expect(screen.getByTestId("ops-hint-content")).toBeInTheDocument();
  });

  it("se monta dentro del portal Ops (hereda tema)", async () => {
    const user = userEvent.setup();
    renderHint();
    await user.tab();
    const content = await screen.findByTestId("ops-hint-content");
    expect(screen.getByTestId("ops-portal-root")).toContainElement(content);
  });
});
