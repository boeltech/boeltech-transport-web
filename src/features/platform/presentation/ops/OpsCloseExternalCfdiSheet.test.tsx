import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { OpsCloseExternalCfdiSheet } from "./OpsCloseExternalCfdiSheet";
import "./opsTokens.css";

const { mutateAsync, toast, state } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  toast: vi.fn(),
  state: { isPending: false },
}));

vi.mock("../../application/hooks/usePlatformSaasCfdi", () => ({
  useClosePlatformSaasCfdiExternally: () => ({ mutateAsync, isPending: state.isPending }),
}));
vi.mock("@shared/hooks", () => ({ useToast: () => ({ toast }) }));

const UUID = "3F2504E0-4F89-41D3-9A0C-0305E82C3301";
const REASON = "El RFC anterior estaba equivocado";
const uuidField = () => screen.getByLabelText("Folio fiscal (UUID) de la factura hecha a mano");
const reasonField = () => screen.getByLabelText("Motivo · queda en Auditoría");
const check = () => screen.getByLabelText("Entiendo que esta factura no se podrá timbrar.");
const submit = () => screen.getByRole("button", { name: /^(Cerrar sin timbrar|Cerrando…)$/ });

function show(folio: string | null = "TLX-2611-0027") {
  const onOpenChange = vi.fn();
  render(
    <div className="platform-ops">
      <OpsCloseExternalCfdiSheet cfdiId="c-1" folio={folio} open onOpenChange={onOpenChange} />
    </div>,
  );
  return onOpenChange;
}

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(uuidField(), `  ${UUID} `);
  await user.type(reasonField(), ` ${REASON} `);
  await user.click(check());
}

describe("OpsCloseExternalCfdiSheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.isPending = false;
    mutateAsync.mockResolvedValue({ creditNotesDiscarded: 0 });
  });

  it("dice qué cambia, qué no y que no se puede deshacer", () => {
    show();
    expect(
      screen.getByRole("heading", { name: "Cerrar la factura del cobro TLX-2611-0027 sin timbrarla" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog")).not.toHaveAttribute("aria-describedby");
    for (const text of [
      "La factura detenida se cierra y no se timbra, aunque se corrija el RFC.",
      "El cobro queda como Facturado por fuera, con el folio fiscal que captures.",
      "Si después hay una devolución, la nota de crédito la hace tu contador.",
      "El cobro sigue pagado.",
      "La factura hecha a mano no se modifica ni se revisa en el SAT.",
      "No se puede deshacer",
      "Revisa el folio fiscal: no se puede cambiar después.",
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });

  it("sin folio de cobro el título no deja un hueco", () => {
    show(null);
    expect(
      screen.getByRole("heading", { name: "Cerrar la factura del cobro sin timbrarla" }),
    ).toBeInTheDocument();
  });

  it("valida antes de enviar, enlaza cada error y lleva el foco al primero", async () => {
    const user = userEvent.setup();
    show();
    await user.type(uuidField(), "3F2504E04F8941D39A0C0305E82C3301");
    await user.type(reasonField(), "   corto   ");
    await user.click(submit());
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(uuidField()).toHaveFocus();
    expect(uuidField()).toHaveAccessibleDescription(
      "Escribe el folio fiscal completo, con guiones.",
    );
    expect(uuidField()).toBeInvalid();
    expect(reasonField()).toHaveAccessibleDescription(
      "Escribe el motivo, de 10 a 500 caracteres.",
    );
    expect(check()).toBeInvalid();
    expect(check()).toHaveAccessibleDescription(/\S/);
  });

  it("cierra: manda los datos sin espacios, avisa y se cierra", async () => {
    const user = userEvent.setup();
    const onOpenChange = show();
    await fill(user);
    await user.click(submit());
    expect(mutateAsync).toHaveBeenCalledExactlyOnceWith({
      cfdiId: "c-1",
      input: { externalUuid: UUID, reason: REASON },
    });
    expect(toast).toHaveBeenCalledExactlyOnceWith({
      title: "Factura cerrada sin timbrar",
      variant: "success",
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it.each([
    [1, "Había una nota de crédito pendiente y se descartó. Pide a tu contador que la haga a mano."],
    [2, "Había 2 notas de crédito pendientes y se descartaron. Pide a tu contador que las haga a mano."],
  ])("si descartó %i nota(s), lo dice en el aviso", async (creditNotesDiscarded, description) => {
    mutateAsync.mockResolvedValue({ creditNotesDiscarded });
    const user = userEvent.setup();
    show();
    await fill(user);
    await user.click(submit());
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Factura cerrada sin timbrar",
        description,
      }),
    );
  });

  it.each([
    "El SAT todavía no muestra cancelada la factura original. Lo consultamos solo y puede tardar unas horas.",
    "Ese folio fiscal ya es de otra factura. Revísalo.",
    "Esta factura ya se cerró con otros datos.",
  ])("409: sigue abierta con lo capturado y muestra «%s»", async (message) => {
    mutateAsync.mockRejectedValue(new ApiError(message, 409, "X"));
    const user = userEvent.setup();
    const onOpenChange = show();
    await fill(user);
    await user.click(submit());
    const alert = (await screen.findByText(message)).closest('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert!.parentElement).toHaveFocus();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(uuidField()).toHaveValue(`  ${UUID} `);
    expect(reasonField()).toHaveValue(` ${REASON} `);
    // Y se puede volver a intentar.
    await user.click(submit());
    expect(mutateAsync).toHaveBeenCalledTimes(2);
  });

  it("doble clic: un solo envío", async () => {
    let finish!: (value: unknown) => void;
    mutateAsync.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const user = userEvent.setup();
    show();
    await fill(user);
    await user.dblClick(submit());
    await vi.waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    finish({ creditNotesDiscarded: 0 });
    await vi.waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(mutateAsync).toHaveBeenCalledTimes(1);
  });

  it("mientras envía, no se cierra ni se reenvía", async () => {
    state.isPending = true;
    const user = userEvent.setup();
    const onOpenChange = show();
    expect(submit()).toBeDisabled();
    expect(submit()).toHaveTextContent("Cerrando…");
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
