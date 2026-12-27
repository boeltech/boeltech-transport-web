import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import { formatMoneyAmountOnly, MoneyInput, type MoneyInputProps } from "./MoneyInput";

function Field({
  initial,
  onAmount = () => undefined,
  ...props
}: MoneyInputProps & { initial?: number; onAmount?: (value: number | undefined) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <button type="button">Antes</button>
      <MoneyInput
        aria-label="Importe"
        {...props}
        value={value}
        onValueChange={(next) => {
          setValue(next);
          onAmount(next);
        }}
      />
      <button type="button" onClick={() => setValue(80)}>
        Poner 80
      </button>
    </>
  );
}
const field = () => screen.getByRole<HTMLInputElement>("textbox");

describe("formatMoneyAmountOnly", () => {
  it("formatea sin símbolo de moneda", () => {
    expect(formatMoneyAmountOnly(28000, "es-MX", 2)).toBe("28,000.00");
  });
});

describe("MoneyInput", () => {
  it("muestra cantidad sin $ en blur cuando el badge es MXN", () => {
    render(<MoneyInput value={28000} onValueChange={() => undefined} />);

    const input = screen.getByRole("textbox");
    expect(input).toHaveValue("28,000.00");
    expect(input).not.toHaveValue("$28,000.00");
  });

  it("placeholder idle sin $ (badge ISO ya ancla MXN)", () => {
    render(<MoneyInput onValueChange={() => undefined} />);

    expect(screen.getByRole("textbox")).toHaveAttribute("placeholder", "0.00");
    expect(screen.getByText("MXN")).toBeInTheDocument();
  });

  it("entra en modo edición al enfocar y vuelve a amount-only al blur", async () => {
    const user = userEvent.setup();
    render(<MoneyInput value={25000} onValueChange={() => undefined} />);

    const input = screen.getByRole("textbox");
    await user.click(input);
    expect(input).toHaveValue("25000");

    await user.tab();
    expect(input).toHaveValue("25,000.00");
  });

  it("renders MXN badge with pl-14 when currencyCode is truthy", () => {
    const { container } = render(
      <MoneyInput value={100} onValueChange={() => undefined} currencyCode="MXN" />,
    );

    expect(screen.getByText("MXN")).toBeInTheDocument();
    const badge = container.querySelector(".pointer-events-none.absolute");
    expect(badge).not.toBeNull();

    const input = screen.getByRole("textbox");
    expect(input.className).toContain("pl-14");
  });

  it("hides badge and uses pl-3 when currencyCode is empty string", () => {
    const { container } = render(
      <MoneyInput value={100} onValueChange={() => undefined} currencyCode="" />,
    );

    const badge = container.querySelector(".pointer-events-none.absolute");
    expect(badge).toBeNull();

    const input = screen.getByRole("textbox");
    expect(input.className).toContain("pl-3");
    expect(input.className).not.toContain("pl-14");
  });

  it("al entrar con Tab reemplaza el importe anterior (H1)", async () => {
    const onAmount = vi.fn();
    const user = userEvent.setup();
    render(<Field initial={2500} onAmount={onAmount} />);
    await user.click(screen.getByRole("button", { name: "Antes" }));
    await user.tab();
    expect(field().value.slice(field().selectionStart!, field().selectionEnd!)).toBe("2500");
    await user.keyboard("1900.10");
    expect(onAmount).toHaveBeenLastCalledWith(1900.1);
    await user.tab();
    expect(field()).toHaveValue("1,900.10");
  });

  it("«1,500» es mil quinientos también mientras se teclea", async () => {
    const onAmount = vi.fn();
    const user = userEvent.setup();
    render(<Field onAmount={onAmount} />);
    await user.click(field());
    await user.keyboard("1,500");
    expect(field()).toHaveValue("1,500");
    expect(onAmount).toHaveBeenLastCalledWith(1500);
    await user.keyboard(".25");
    expect(onAmount).toHaveBeenLastCalledWith(1500.25);
  });

  it("pega «$2,345.67» completo", async () => {
    const onAmount = vi.fn();
    const user = userEvent.setup();
    render(<Field initial={9} onAmount={onAmount} />);
    await user.click(field());
    await user.paste("$2,345.67");
    expect(onAmount).toHaveBeenLastCalledWith(2345.67);
    await user.tab();
    expect(field()).toHaveValue("2,345.67");
  });

  it("un texto ambiguo se queda a la vista, avisa y no entrega otro importe", async () => {
    const onAmount = vi.fn();
    const user = userEvent.setup();
    render(<Field initial={2500} onAmount={onAmount} />);
    await user.click(field());
    await user.paste("1.500,25");
    await user.tab();
    expect(onAmount).toHaveBeenLastCalledWith(undefined);
    expect(field()).toHaveValue("1.500,25");
    expect(field()).toHaveAccessibleDescription(/No entendemos esta cantidad/);
    expect(field()).toBeInvalid();

    await user.click(screen.getByRole("button", { name: "Poner 80" }));
    expect(field()).toHaveValue("80.00");
    expect(field()).toBeValid();
  });

  it("un importe a medias avisa hasta salir del campo", async () => {
    const user = userEvent.setup();
    render(<Field />);
    await user.click(field());
    await user.keyboard("1,234,5");
    expect(field()).toBeValid();
    await user.tab();
    expect(field()).toBeInvalid();
    expect(field()).toHaveValue("1,234,5");
  });

  it("acepta negativos solo donde se permiten", async () => {
    const onAmount = vi.fn();
    const user = userEvent.setup();
    render(<Field allowNegative onAmount={onAmount} />);
    await user.click(field());
    await user.keyboard("-1,250.5");
    expect(onAmount).toHaveBeenLastCalledWith(-1250.5);
    await user.tab();
    expect(field()).toHaveValue("-1,250.50");
  });
});
