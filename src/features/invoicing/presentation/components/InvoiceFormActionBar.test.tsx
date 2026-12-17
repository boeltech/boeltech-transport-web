import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  InvoiceFormActionBar,
  type InvoiceFormActionBarProps,
} from "./InvoiceFormActionBar";

const REASON = "Timbrar inactivo: falta completar la Carta Porte del viaje";

function buildProps(
  overrides: Partial<InvoiceFormActionBarProps> = {},
): InvoiceFormActionBarProps {
  return {
    isEditMode: false,
    total: 1160,
    submitHint: "Serie A · el folio se asigna al guardar.",
    isBusy: false,
    draftLabel: "Guardar borrador",
    stampLabel: "Timbrar factura",
    canExecuteStamp: true,
    stampingBlocked: false,
    stampBlockedReason: null,
    formIsDirty: false,
    canDeleteDraft: false,
    draftSavedLabel: null,
    onDeleteDraft: vi.fn(),
    onDiscardChanges: vi.fn(),
    onCancel: vi.fn(),
    onDraft: vi.fn(),
    onStamp: vi.fn(),
    onStampBlocked: vi.fn(),
    ...overrides,
  };
}

function renderBar(overrides: Partial<InvoiceFormActionBarProps> = {}) {
  const props = buildProps(overrides);
  render(<InvoiceFormActionBar {...props} />);
  return props;
}

describe("InvoiceFormActionBar", () => {
  it("con razón: Timbrar usa aria-disabled, apunta a la razón y sigue enfocable", async () => {
    const user = userEvent.setup();
    renderBar({ stampBlockedReason: REASON });

    const stamp = screen.getByRole("button", { name: "Timbrar factura" });
    expect(stamp).toHaveAttribute("aria-disabled", "true");
    expect(stamp).not.toBeDisabled();

    const describedBy = stamp.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy as string)).toHaveTextContent(
      REASON,
    );

    await user.tab();
    await user.tab();
    await user.tab();
    expect(stamp).toHaveFocus();
  });

  it("sin razón: sin aria-disabled ni aria-describedby y live region vacío", () => {
    renderBar();

    const stamp = screen.getByRole("button", { name: "Timbrar factura" });
    expect(stamp).not.toHaveAttribute("aria-disabled");
    expect(stamp).not.toHaveAttribute("aria-describedby");

    const status = screen.getByRole("status");
    expect(status).toBeEmptyDOMElement();
    expect(status).toHaveAttribute("aria-live", "polite");
    expect(status).toHaveAttribute("aria-atomic", "true");
  });

  it("la razón se anuncia dentro del live region y el hint de serie no", () => {
    renderBar({ stampBlockedReason: REASON });

    expect(screen.getByRole("status")).toHaveTextContent(REASON);
    expect(screen.queryByText(/el folio se asigna al guardar/i)).toBeNull();
  });

  it("sin razón en alta muestra el hint de serie fuera del live region", () => {
    renderBar();

    const hint = screen.getByText(/el folio se asigna al guardar/i);
    expect(hint).toBeInTheDocument();
    expect(screen.getByRole("status")).not.toContainElement(hint);
  });

  it("isBusy: Timbrar usa disabled nativo y no aria-disabled", () => {
    renderBar({ isBusy: true, stampBlockedReason: REASON });

    const stamp = screen.getByRole("button", { name: "Timbrar factura" });
    expect(stamp).toBeDisabled();
    expect(stamp).not.toHaveAttribute("aria-disabled");
  });

  it("stampingBlocked: Timbrar usa disabled nativo (sin razón inline)", () => {
    renderBar({ stampingBlocked: true });

    expect(
      screen.getByRole("button", { name: "Timbrar factura" }),
    ).toBeDisabled();
  });

  it("clic en Timbrar con aria-disabled no llama onStamp y llama onStampBlocked", async () => {
    const user = userEvent.setup();
    const props = renderBar({ stampBlockedReason: REASON });

    await user.click(screen.getByRole("button", { name: "Timbrar factura" }));

    expect(props.onStamp).not.toHaveBeenCalled();
    expect(props.onStampBlocked).toHaveBeenCalledTimes(1);
  });

  it("clic en Timbrar sin bloqueo llama onStamp", async () => {
    const user = userEvent.setup();
    const props = renderBar();

    await user.click(screen.getByRole("button", { name: "Timbrar factura" }));

    expect(props.onStamp).toHaveBeenCalledTimes(1);
    expect(props.onStampBlocked).not.toHaveBeenCalled();
  });

  it("alta: orden Cancelar / Guardar borrador / Timbrar", () => {
    renderBar();

    expect(
      screen.getAllByRole("button").map((button) => button.textContent),
    ).toEqual(["Cancelar", "Guardar borrador", "Timbrar factura"]);
  });

  it("edición sin cambios: sin Descartar, orden Eliminar / Guardar / Timbrar", () => {
    renderBar({
      isEditMode: true,
      canDeleteDraft: true,
      draftLabel: "Guardar cambios",
    });

    expect(
      screen.getAllByRole("button").map((button) => button.textContent),
    ).toEqual(["Eliminar borrador", "Guardar cambios", "Timbrar factura"]);
  });

  it("edición con cambios: Descartar cambios ocupa el lugar de Cancelar", async () => {
    const user = userEvent.setup();
    const props = renderBar({
      isEditMode: true,
      formIsDirty: true,
      canDeleteDraft: true,
      draftLabel: "Guardar cambios",
    });

    expect(
      screen.getAllByRole("button").map((button) => button.textContent),
    ).toEqual([
      "Eliminar borrador",
      "Descartar cambios",
      "Guardar cambios",
      "Timbrar factura",
    ]);

    await user.click(screen.getByRole("button", { name: "Descartar cambios" }));
    expect(props.onDiscardChanges).toHaveBeenCalledTimes(1);
  });

  it("sin permiso de timbrar no renderiza Timbrar", () => {
    renderBar({ canExecuteStamp: false });

    expect(screen.queryByRole("button", { name: /Timbrar/i })).toBeNull();
  });

  it("alta muestra el total y edición muestra el guardado", () => {
    const { unmount } = render(<InvoiceFormActionBar {...buildProps()} />);
    expect(screen.getByText(/Total a facturar/i)).toHaveTextContent("1,160");
    unmount();

    render(
      <InvoiceFormActionBar
        {...buildProps({
          isEditMode: true,
          draftSavedLabel: "Guardado hace un momento",
        })}
      />,
    );
    expect(screen.getByText("Guardado hace un momento")).toBeInTheDocument();
    expect(screen.queryByText(/Total a facturar/i)).toBeNull();
  });
});
