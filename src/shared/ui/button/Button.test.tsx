import type { FormEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "./Button";

describe("Button (type default)", () => {
  it("defaults to type=button (no implicit form submit)", () => {
    render(<Button>Acción</Button>);
    expect(screen.getByRole("button", { name: "Acción" })).toHaveAttribute(
      "type",
      "button",
    );
  });

  it("honors explicit type=submit", () => {
    render(<Button type="submit">Enviar</Button>);
    expect(screen.getByRole("button", { name: "Enviar" })).toHaveAttribute(
      "type",
      "submit",
    );
  });

  it("click inside form with default type does not submit", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: FormEvent) => {
      event.preventDefault();
    });
    const onClick = vi.fn();

    render(
      <form onSubmit={onSubmit}>
        <Button onClick={onClick}>Corregir</Button>
        <button type="submit">Timbrar</button>
      </form>,
    );

    await user.click(screen.getByRole("button", { name: "Corregir" }));

    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("type=submit inside form triggers submit", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: FormEvent) => {
      event.preventDefault();
    });

    render(
      <form onSubmit={onSubmit}>
        <Button type="submit">Timbrar factura</Button>
      </form>,
    );

    await user.click(screen.getByRole("button", { name: "Timbrar factura" }));

    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
