/** Quitar la pausa de la tarjeta. Hook y API reales; solo se simula la respuesta HTTP. Riesgo: QR-T08. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { OpsReleaseCardPauseSheet } from "./OpsReleaseCardPauseSheet";

const mocks = vi.hoisted(() => ({ post: vi.fn(), toast: vi.fn() }));
vi.mock("@shared/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/api")>()),
  apiClient: { post: mocks.post },
}));
vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast: mocks.toast }),
}));

function setup() {
  const onOpenChange = vi.fn();
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  render(
    <QueryClientProvider client={client}>
      <div className="platform-ops">
        <OpsReleaseCardPauseSheet
          open
          onOpenChange={onOpenChange}
          tenantId="t-1"
          invoiceId="inv-1"
          folio="TLXC-2611-0018"
          accountName="Logística Altiplano"
          totalCents={174000}
          productCode="tlamx"
        />
      </div>
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), onOpenChange, invalidate };
}
const reason = () => screen.getByLabelText("¿Por qué la quitas?");
const confirm = () => screen.getByRole("checkbox", { name: "Revisé el banco: el depósito se devolvió o nunca llegó." });
const submit = () => screen.getByRole("button", { name: "Quitar la pausa" });

describe("Quitar la pausa de la tarjeta", () => {
  beforeEach(() => vi.clearAllMocks());

  it("dice qué pasa, el riesgo y de qué cobro se trata; la casilla sale sin marcar", () => {
    setup();
    const sheet = screen.getByTestId("ops-release-pause-sheet");
    for (const text of [
      "Quitar la pausa de la tarjeta",
      "Logística Altiplano · TLXC-2611-0018 · $1,740.00",
      "Este cobro se puede volver a cobrar a la tarjeta, también en automático. No cambian el monto ni el vencimiento.",
      "Si el depósito llegó y no se devolvió, el cliente pagaría dos veces",
      "Revisa el banco antes de quitarla.",
      "Queda en Auditoría con tu nombre. El cliente no lo ve.",
    ]) {
      expect(sheet).toHaveTextContent(text);
    }
    expect(confirm()).not.toBeChecked();
  });

  it("sin motivo ni casilla no se envía; un motivo en blanco tampoco vale", async () => {
    const { user } = setup();
    await user.type(reason(), "   ");
    await user.click(submit());
    expect(await screen.findByText("Escribe por qué la quitas.")).toBeInTheDocument();
    expect(screen.getByText("Confirma que revisaste el banco.")).toBeInTheDocument();
    expect(reason()).toHaveFocus();
    expect(mocks.post).not.toHaveBeenCalled();
  });

  it("con teclado: manda motivo y confirmación de ese cobro, avisa y refresca", async () => {
    mocks.post.mockResolvedValue({ data: {} });
    const { user, onOpenChange, invalidate } = setup();
    await user.click(reason());
    await user.keyboard("El banco lo devolvió");
    await user.tab();
    expect(confirm()).toHaveFocus();
    await user.keyboard(" ");
    await user.click(submit());
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(mocks.post).toHaveBeenCalledExactlyOnceWith(
      "/platform/tenants/t-1/saas-invoices/inv-1/card-pause/release",
      { reason: "El banco lo devolvió", confirmed: true },
      { authScope: "platform" },
    );
    expect(mocks.toast).toHaveBeenCalledWith({
      title: "Pausa quitada",
      description: "La tarjeta ya puede cobrar TLXC-2611-0018.",
      variant: "success",
    });
    const keys = invalidate.mock.calls.map(([filters]) => JSON.stringify(filters?.queryKey));
    expect(keys).toEqual(expect.arrayContaining(['["platform","ar"]', '["platform","today"]', '["platform","accounts"]']));
  });

  it.each([
    ["sin red", new ApiError("Error de conexión.", 0, "NETWORK_ERROR"), "No se guardó. Intenta de nuevo."],
    ["rechazo de la API", new ApiError("Este cobro no está en pausa.", 409, "CONFLICT"), "Este cobro no está en pausa."],
  ])("%s: lo dice con foco y conserva lo escrito", async (_name, error, text) => {
    mocks.post.mockRejectedValue(error);
    const { user, onOpenChange } = setup();
    await user.type(reason(), "Lo devolvió");
    await user.click(confirm());
    await user.click(submit());
    const alert = await screen.findByText(text);
    await waitFor(() => expect(alert.closest('[tabindex="-1"]')).toHaveFocus());
    expect(reason()).toHaveValue("Lo devolvió");
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("si el cliente avisó una transferencia, dice que sigue en pausa", async () => {
    mocks.post.mockResolvedValue({
      data: { invoice_id: "inv-1", card_pause: { origin: "transfer_notice", paused_on: null, transfer_notice_open: true } },
    });
    const { user } = setup();
    await user.type(reason(), "El banco lo devolvió");
    await user.click(confirm());
    await user.click(submit());
    await waitFor(() =>
      expect(JSON.stringify(mocks.toast.mock.calls)).toContain(
        "La tarjeta sigue en pausa por la transferencia que avisó el cliente.",
      ),
    );
  });
});
