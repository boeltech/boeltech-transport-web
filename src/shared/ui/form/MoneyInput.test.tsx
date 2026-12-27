import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { describe, expect, it, vi } from "vitest";

import { stopOnUnreadMoney } from "./moneyGuard";
import { formatMoneyAmountOnly, MoneyInput, type MoneyInputProps } from "./MoneyInput";
import { RHFMoneyField } from "./RHFMoneyField";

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

describe("MoneyInput · guardado con un importe sin leer (QA-70)", () => {
  function SalaryForm({
    onSave,
    ...props
  }: { onSave: (salary: number | undefined) => void } & Pick<
    MoneyInputProps,
    "disabled" | "guardsSave"
  >) {
    const { control, handleSubmit } = useForm<{ salary?: number }>({
      defaultValues: { salary: 3000 },
    });
    return (
      <form onSubmit={handleSubmit((values) => onSave(values.salary))}>
        <RHFMoneyField control={control} name="salary" label="Sueldo" {...props} />
        <button type="submit">Guardar</button>
      </form>
    );
  }
  const write = async (text: string) => {
    const user = userEvent.setup();
    await user.clear(field());
    if (text) await user.type(field(), text);
    return user;
  };
  const save = () => screen.getByRole("button", { name: "Guardar" });

  it("no se envía, recibe el foco y conserva texto y aviso; corregido se envía una vez", async () => {
    const onSave = vi.fn();
    render(<SalaryForm onSave={onSave} />);
    const user = await write("1.500,25");
    await user.click(save());
    expect(onSave).not.toHaveBeenCalled();
    expect(field()).toHaveFocus();
    expect(field()).toHaveValue("1.500,25");
    expect(field()).toHaveAccessibleDescription(/No entendemos esta cantidad/);

    await write("1,500.25");
    await user.click(save());
    expect(onSave).toHaveBeenCalledExactlyOnceWith(1500.25);
  });

  it("Enter con un importe a medias tampoco envía y muestra el aviso", async () => {
    const onSave = vi.fn();
    render(<SalaryForm onSave={onSave} />);
    const user = await write("1,234,5");
    await user.keyboard("{Enter}");
    expect(onSave).not.toHaveBeenCalled();
    expect(field()).toHaveAccessibleDescription(/No entendemos esta cantidad/);
  });

  it("borrado se envía vacío", async () => {
    const onSave = vi.fn();
    render(<SalaryForm onSave={onSave} />);
    const user = await write("");
    await user.click(save());
    expect(onSave).toHaveBeenCalledExactlyOnceWith(undefined);
  });

  it("deshabilitado no detiene", async () => {
    const onSave = vi.fn();
    const { rerender } = render(<SalaryForm onSave={onSave} />);
    const user = await write("1.500,25");
    rerender(<SalaryForm onSave={onSave} disabled />);
    await user.click(save());
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("con guardsSave={false} avisa pero no detiene", async () => {
    const onSave = vi.fn();
    render(<SalaryForm onSave={onSave} guardsSave={false} />);
    const user = await write("1.500,25");
    await user.click(save());
    expect(field()).toBeInvalid();
    expect(onSave).toHaveBeenCalledTimes(1);
  });

  it("stopOnUnreadMoney solo mira su contenedor", async () => {
    render(
      <>
        <section aria-label="Página">
          <Field />
        </section>
        <section aria-label="Panel" />
      </>,
    );
    const user = await write("1.500,25");
    await user.tab();
    expect(stopOnUnreadMoney(screen.getByRole("region", { name: "Panel" }))).toBe(false);
    expect(stopOnUnreadMoney(null)).toBe(false);
    expect(field()).not.toHaveFocus();
    expect(stopOnUnreadMoney(screen.getByRole("region", { name: "Página" }))).toBe(true);
    expect(field()).toHaveFocus();
  });
});

describe("MoneyInput · importe borrado (QA-73)", () => {
  function RhfField() {
    const { control, setValue } = useForm<{ amount?: number }>({
      defaultValues: { amount: 3000 },
    });
    return (
      <>
        <RHFMoneyField control={control} name="amount" label="Importe" />
        <button type="button" onClick={() => setValue("amount", 80)}>
          Poner 80
        </button>
      </>
    );
  }

  it.each([
    ["el importe inicial", undefined],
    ["un importe ya cambiado", "4000"],
  ])("al borrar %s se queda vacío, también al volver a entrar", async (_case, changed) => {
    const user = userEvent.setup();
    render(<RhfField />);
    if (changed) {
      await user.clear(field());
      await user.type(field(), changed);
      await user.tab();
    }
    await user.clear(field());
    await user.tab();
    expect(field()).toHaveValue("");
    await user.click(field());
    await user.tab();
    expect(field()).toHaveValue("");

    await user.click(screen.getByRole("button", { name: "Poner 80" }));
    expect(field()).toHaveValue("80.00");
  });

  it("si al borrar la pantalla pone otro valor, se muestra ese", async () => {
    function ZeroField() {
      const [value, setValue] = useState<number | undefined>(2500);
      return <MoneyInput value={value} onValueChange={(next) => setValue(next ?? 0)} />;
    }
    const user = userEvent.setup();
    render(<ZeroField />);
    await user.clear(field());
    await user.tab();
    expect(field()).toHaveValue("0.00");
  });
});
