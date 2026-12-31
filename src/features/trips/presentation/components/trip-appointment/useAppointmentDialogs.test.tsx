import { useState } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";

import { tripChangeCopy } from "../../copy/tripChangeCopy";
import { useAppointmentDialogs } from "./useAppointmentDialogs";

/** Como la hoja de la parada: el botón se deshabilita mientras espera la respuesta. */
function Sheet() {
  const [saving, setSaving] = useState(false);
  const { askReason, dialogs } = useAppointmentDialogs();
  const save = async () => {
    setSaving(true);
    await askReason({ place: "Bodega", before: "11:00", after: "12:00" });
    setSaving(false);
  };
  return (
    <div role="dialog" aria-label="Hoja">
      <button type="button" data-stop-submit="" disabled={saving} onClick={save}>
        Guardar
      </button>
      {dialogs}
    </div>
  );
}

it("al cancelar, el foco vuelve al botón de guardar", async () => {
  const user = userEvent.setup();
  render(<Sheet />);
  await user.click(screen.getByRole("button", { name: "Guardar" }));
  await screen.findByRole("alertdialog");
  await user.keyboard("{Escape}");
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Guardar" })).toHaveFocus(),
  );
  expect(screen.queryByText(tripChangeCopy.dialog.reasonLabel)).not.toBeInTheDocument();
});
