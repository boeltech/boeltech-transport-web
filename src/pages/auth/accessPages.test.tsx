/** Páginas del acceso: ya bajadas se abren sin pasar por la carga. */
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Suspense, type ComponentType } from "react";
import { describe, expect, it, vi } from "vitest";
import { accessPage } from "./accessPages";

const Form = () => <input aria-label="Correo" />;
const page = { default: Form as ComponentType };

function open(Page: ComponentType) {
  return render(
    <Suspense fallback={<p>Cargando...</p>}>
      <Page />
    </Suspense>,
  );
}

describe("accessPage", () => {
  it("ya bajada, no aparece la carga", async () => {
    const Page = accessPage(() => Promise.resolve(page));
    await Page.preload();
    open(Page);
    expect(screen.getByLabelText("Correo")).toBeInTheDocument();
    expect(screen.queryByText("Cargando...")).not.toBeInTheDocument();
  });

  it("sin bajar, aparece la carga y después la página", async () => {
    const Page = accessPage(() => Promise.resolve(page));
    open(Page);
    expect(screen.getByText("Cargando...")).toBeInTheDocument();
    expect(await screen.findByLabelText("Correo")).toBeInTheDocument();
  });

  it("si la precarga falla no rechaza, y al abrir se pide otra vez", async () => {
    const importFn = vi
      .fn<() => Promise<{ default: ComponentType }>>()
      .mockRejectedValueOnce(new Error("sin red"))
      .mockResolvedValue(page);
    const Page = accessPage(importFn);
    await expect(Page.preload()).resolves.toBeUndefined();
    open(Page);
    expect(await screen.findByLabelText("Correo")).toBeInTheDocument();
    expect(importFn).toHaveBeenCalledTimes(2);
  });

  it("bajarla después de abrir no borra lo escrito", async () => {
    const Page = accessPage(() => Promise.resolve(page));
    const tree = (
      <Suspense fallback={<p>Cargando...</p>}>
        <Page />
      </Suspense>
    );
    const { rerender } = render(tree);
    const field = await screen.findByLabelText("Correo");
    await userEvent.type(field, "rosa@ejemplo.com");
    await act(() => Page.preload());
    rerender(
      <Suspense fallback={<p>Cargando...</p>}>
        <Page />
      </Suspense>,
    );
    expect(screen.getByLabelText("Correo")).toBe(field);
    expect(field).toHaveValue("rosa@ejemplo.com");
  });
});
