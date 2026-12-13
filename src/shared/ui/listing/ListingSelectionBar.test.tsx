import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ListingSelectionBar } from "./ListingSelectionBar";

describe("ListingSelectionBar", () => {
  it("sticks to the viewport bottom with an opaque card surface", () => {
    const { container } = render(
      <ListingSelectionBar>
        <button type="button">Enviar 1 documento</button>
      </ListingSelectionBar>,
    );

    const bar = container.firstElementChild as HTMLElement;
    expect(bar.className).toMatch(/\bsticky\b/);
    expect(bar.className).toMatch(/bottom-4/);
    expect(bar.className).toMatch(/\bbg-card\b/);
    expect(bar.className).not.toMatch(/bg-primary\/5/);
    expect(bar.className).not.toMatch(/backdrop-blur/);
    expect(
      screen.getByRole("button", { name: "Enviar 1 documento" }).closest(".sticky"),
    ).toBe(bar);
  });
});
