import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import "../opsTokens.css";
import { OpsFilterChip } from "./OpsFilterChip";

describe("OpsFilterChip", () => {
  it("muestra label y clear con aria-label", async () => {
    const onClear = vi.fn();
    render(
      <div className="platform-ops">
        <OpsFilterChip label="Mes: Octubre 2026" onClear={onClear} clearAriaLabel="Quitar mes" />
      </div>,
    );

    expect(screen.getByText("Mes: Octubre 2026")).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole("button", { name: "Quitar mes" }));
    expect(onClear).toHaveBeenCalledOnce();
  });
});
