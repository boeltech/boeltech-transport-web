import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "../opsTokens.css";
import { OpsFilterChip } from "./OpsFilterChip";
import { OpsListFilterBar } from "./OpsListFilterBar";

describe("OpsListFilterBar", () => {
  it("renderiza controles y chips en slots", async () => {
    const onClear = vi.fn();
    render(
      <div className="platform-ops">
        <OpsListFilterBar
          role="search"
          data-testid="ops-filter-bar"
          chips={
            <OpsFilterChip label="Etapa: activa" onClear={onClear} clearAriaLabel="Quitar etapa" />
          }
        >
          <input aria-label="Buscar" />
        </OpsListFilterBar>
      </div>,
    );

    expect(screen.getByTestId("ops-filter-bar")).toHaveAttribute("role", "search");
    expect(screen.getByLabelText("Buscar")).toBeInTheDocument();
    expect(screen.getByText("Etapa: activa")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Quitar etapa" }));
    expect(onClear).toHaveBeenCalledOnce();
  });
});
