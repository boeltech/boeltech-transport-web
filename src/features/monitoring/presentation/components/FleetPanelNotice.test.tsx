import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FleetPanelNotice } from "./FleetPanelNotice";

describe("FleetPanelNotice", () => {
  it("«Reintentar» va en el renglón del título, antes del texto", async () => {
    const onRetry = vi.fn();
    render(<FleetPanelNotice title="Título" body="Texto" onRetry={onRetry} />);

    const retry = screen.getByRole("button", { name: "Reintentar" });
    expect(retry.parentElement).toContainElement(screen.getByText("Título"));
    expect(retry.parentElement).not.toContainElement(screen.getByText("Texto"));

    await userEvent.click(retry);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("sin acción ni texto: solo el título", () => {
    render(<FleetPanelNotice title="Título" />);
    expect(screen.getByRole("alert")).toHaveTextContent(/^Título$/);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
