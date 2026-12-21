import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { OptionalFolds } from "./OptionalFolds";

const FOLDS = [
  {
    id: "party",
    title: "Quién recibe aquí",
    summary: "Sin capturar",
    content: <p>Campos de quien recibe</p>,
    tag: <span>Falta al timbrar</span>,
  },
  {
    id: "contact",
    title: "Contacto y horario",
    summary: "Marta Ruiz",
    content: <p>Campos de contacto</p>,
  },
] as const;

function ControlledFolds() {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <OptionalFolds
      variant="card"
      groupLabel="Opcional"
      openId={openId}
      onOpenChange={setOpenId}
      folds={[...FOLDS]}
    />
  );
}

describe("OptionalFolds", () => {
  it("sin modo controlado cada plegable guarda su propio abierto", async () => {
    const user = userEvent.setup();
    render(<OptionalFolds folds={[...FOLDS]} groupLabel="Opcional" />);

    expect(screen.queryByText("Campos de quien recibe")).not.toBeInTheDocument();
    expect(screen.queryByText("Campos de contacto")).not.toBeInTheDocument();
    expect(screen.getByText("Falta al timbrar")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Quién recibe aquí/ }));
    await user.click(screen.getByRole("button", { name: /Contacto y horario/ }));

    expect(screen.getByText("Campos de quien recibe")).toBeInTheDocument();
    expect(screen.getByText("Campos de contacto")).toBeInTheDocument();
  });

  it("en modo controlado abre uno y cierra el anterior", async () => {
    const user = userEvent.setup();
    render(<ControlledFolds />);

    await user.click(screen.getByRole("button", { name: /Quién recibe aquí/ }));
    expect(screen.getByText("Campos de quien recibe")).toBeInTheDocument();
    expect(screen.queryByText("Campos de contacto")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Contacto y horario/ }));
    expect(screen.queryByText("Campos de quien recibe")).not.toBeInTheDocument();
    expect(screen.getByText("Campos de contacto")).toBeInTheDocument();
  });

  it("en modo controlado el segundo clic cierra el plegable", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <OptionalFolds
        openId="contact"
        onOpenChange={onOpenChange}
        folds={[...FOLDS]}
      />,
    );

    expect(screen.getByText("Campos de contacto")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /Contacto y horario/ }));
    expect(onOpenChange).toHaveBeenCalledWith(null);
  });
});
