import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FleetMapLegend } from "./FleetMapLegend";

describe("FleetMapLegend", () => {
  it("explica «Lugar real» solo cuando hay un trazo", () => {
    const { rerender } = render(<FleetMapLegend compact={false} showPlace={false} />);
    expect(screen.queryByText("Lugar real")).toBeNull();
    rerender(<FleetMapLegend compact={false} showPlace />);
    expect(screen.getByText("Lugar real")).toBeInTheDocument();
  });

  it("el número de grupo mide 12 px reales", () => {
    render(<FleetMapLegend compact={false} showPlace={false} />);
    const glyph = document.querySelector('[data-fleet-glyph="group"]');
    expect(glyph).toHaveAttribute("viewBox", "0 0 18 18");
    expect(glyph?.querySelector("text")).toHaveAttribute("font-size", "12");
  });
});
