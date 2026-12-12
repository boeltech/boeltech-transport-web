import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ConfirmOperateAlertDialog } from "./ConfirmOperateAlertDialog";

describe("ConfirmOperateAlertDialog", () => {
  it("muestra copy y confirma sin mutar al descartar", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <ConfirmOperateAlertDialog
        open
        onOpenChange={onOpenChange}
        title="¿Cancelar esta carga?"
        description="«Harina» quedará cancelada."
        confirmLabel="Cancelar carga"
        discardLabel="Conservar estado"
        destructive
        onConfirm={onConfirm}
      />,
    );

    expect(
      screen.getByRole("alertdialog", { name: /¿Cancelar esta carga\?/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/«Harina» quedará cancelada/i)).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Conservar estado/i }),
    );
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("onConfirm al pulsar la acción", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <ConfirmOperateAlertDialog
        open
        onOpenChange={vi.fn()}
        title="¿Registrar la entrega de esta carga?"
        description="«Zapatos» se marcará como entregada."
        confirmLabel="Entregar"
        discardLabel="Conservar estado"
        onConfirm={onConfirm}
      />,
    );

    await user.click(screen.getByRole("button", { name: /^Entregar$/i }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
