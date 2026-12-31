import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { tripChangeCopy } from "../../copy/tripChangeCopy";
import { AppointmentConfirmDialog } from "./AppointmentConfirmDialog";

const copy = tripChangeCopy.dialog;
const scrollIntoView = vi.fn();
const original = HTMLElement.prototype.scrollIntoView;

beforeEach(() => {
  scrollIntoView.mockReset();
  HTMLElement.prototype.scrollIntoView = scrollIntoView;
});
afterEach(() => {
  HTMLElement.prototype.scrollIntoView = original;
});

it("un motivo corto no se confirma y su error se trae a la vista", async () => {
  const user = userEvent.setup();
  const onConfirm = vi.fn();
  render(
    <AppointmentConfirmDialog
      change={{ place: "Bodega", before: "11:00", after: "12:00" }}
      onCancel={vi.fn()}
      onConfirm={onConfirm}
    />,
  );
  await user.type(screen.getByLabelText(copy.reasonLabel), "ok");
  scrollIntoView.mockClear();
  await user.click(screen.getByRole("button", { name: copy.confirm }));

  expect(screen.getByText(copy.reasonTooShort)).toBeInTheDocument();
  expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest" });
  // Se mueve el bloque completo: el campo con su error.
  expect(scrollIntoView.mock.contexts[0]).toContainElement(
    screen.getByText(copy.reasonTooShort),
  );
  expect(onConfirm).not.toHaveBeenCalled();
});
