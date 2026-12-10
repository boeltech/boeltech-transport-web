import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ChoiceCardGroup } from "./ChoiceCardGroup";

const OPTIONS = [
  { value: "shipping", title: "Entrega", hint: "Sale en paradas" },
  { value: "billing", title: "Facturación", hint: "Domicilio fiscal" },
  { value: "office", title: "Oficina", hint: "No sale en viajes" },
] as const;

describe("ChoiceCardGroup", () => {
  it("renders radios in a fieldset with legend", () => {
    render(
      <ChoiceCardGroup
        name="addressType"
        legend="Tipo"
        required
        value="shipping"
        onChange={vi.fn()}
        options={OPTIONS}
      />,
    );

    expect(screen.getByRole("group", { name: /Tipo/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /Entrega/i })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Facturación/i })).not.toBeChecked();
  });

  it("changes selection with click and keyboard", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <ChoiceCardGroup
        name="addressType"
        legend="Tipo"
        value="shipping"
        onChange={onChange}
        options={OPTIONS}
      />,
    );

    await user.click(screen.getByRole("radio", { name: /Oficina/i }));
    expect(onChange).toHaveBeenCalledWith("office");

    const billing = screen.getByRole("radio", { name: /Facturación/i });
    billing.focus();
    await user.keyboard(" ");
    expect(onChange).toHaveBeenCalledWith("billing");
  });
});
