import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type {
  PendingStamp,
  PendingStampConsultResult,
} from "../../domain/pendingStamps";
import { BillingPendingStampsCard } from "./BillingPendingStampsCard";

const api = vi.hoisted(() => ({
  listPendingStamps: vi.fn(),
  consultPendingStamp: vi.fn(),
  downloadPendingStamp: vi.fn(),
}));

vi.mock("../../infrastructure/billingApi", () => ({ billingApi: api }));

const TEXT = {
  pending: "Todavía no sabemos si se timbró. Consulta para saberlo.",
  consulting: "Estamos preguntando al PAC. Puede tardar unos segundos.",
  stamped: "El PAC confirmó que se timbró. Ya puedes descargarla.",
  draft:
    "No se timbró y volvió a borrador. Para timbrarla se necesita un plan activo.",
  waiting:
    "El PAC todavía no confirma esta factura. Vuelve a consultar en 4 minutos.",
  unanswered:
    "El PAC todavía no confirma esta factura. Si sigue así, escribe a Boeltech para que la revise.",
  original:
    "Falta terminar de cancelar la original A-1031. Vuelve a consultar en unos minutos.",
  failed: "No pudimos hacer la consulta. La factura sigue igual. Intenta otra vez.",
};

const ITEM: PendingStamp = {
  id: "a",
  serie: "A",
  folio: 1042,
  receiverName: "Comercializadora Valle Alto SA de CV",
  sentAt: "2026-12-08T15:14:00.000Z",
  state: "unconfirmed",
  lastCheckedAt: null,
  retryAfterSeconds: null,
  originalInvoice: null,
};
const OTHER: PendingStamp = { ...ITEM, id: "b", folio: 1043 };
const ORIGINAL = { serie: "A", folio: 1031 };
const RESULT: PendingStampConsultResult = {
  outcome: "stamped",
  retryAfterSeconds: null,
  originalInvoice: null,
};

function apiError(status: number) {
  return new ApiError("falló", status);
}

function setup() {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(<BillingPendingStampsCard />, { wrapper });
}

const row = (folio: string) =>
  screen.getByText(folio).closest("tr") as HTMLElement;
const consultButton = (folio = "A-1042") =>
  screen.queryByRole("button", {
    name: `Consultar en el PAC, factura ${folio}`,
  });
const downloads = () =>
  screen
    .queryAllByRole("button", { name: /^Descargar/ })
    .map((button) => button.textContent);

function expectRow(
  badge: string,
  text: string,
  consult: "enabled" | "disabled" | "none",
  files: boolean,
) {
  const status = within(row("A-1042")).getByRole("status");
  expect(status).toHaveTextContent(`${badge}${text}`);
  const button = consultButton();
  if (consult === "none") expect(button).toBeNull();
  else if (consult === "enabled") expect(button).toBeEnabled();
  else expect(button).toBeDisabled();
  expect(downloads()).toEqual(files ? ["PDF", "XML"] : []);
  expect(screen.queryByRole("button", { name: /timbrar/i })).toBeNull();
  expect(screen.queryByRole("link")).toBeNull();
}

describe("BillingPendingStampsCard (HS-47)", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.listPendingStamps.mockResolvedValue([ITEM]);
  });

  it.each<[string, Partial<PendingStamp>, Parameters<typeof expectRow>]>([
    ["por consultar", {}, ["Sin respuesta", TEXT.pending, "enabled", false]],
    [
      "con espera",
      { lastCheckedAt: "2026-12-08T15:15:00.000Z", retryAfterSeconds: 200 },
      ["Sin respuesta", TEXT.waiting, "disabled", false],
    ],
    [
      "sin hora",
      { lastCheckedAt: "2026-12-08T15:15:00.000Z" },
      ["Sin respuesta", TEXT.unanswered, "enabled", false],
    ],
    ["timbrada", { state: "stamped" }, ["Timbrada", TEXT.stamped, "none", true]],
    [
      "original sin cancelar",
      { state: "stamped", originalInvoice: ORIGINAL },
      ["Timbrada", TEXT.original, "enabled", true],
    ],
  ])("al volver a entrar: %s", async (_name, over, expected) => {
    api.listPendingStamps.mockResolvedValue([{ ...ITEM, ...over }]);
    setup();
    await screen.findByText("A-1042");
    expectRow(...expected);
  });

  it.each<
    [string, Partial<PendingStampConsultResult>, Parameters<typeof expectRow>]
  >([
    ["timbrada", {}, ["Timbrada", TEXT.stamped, "none", true]],
    [
      "original sin cancelar",
      { originalInvoice: ORIGINAL },
      ["Timbrada", TEXT.original, "enabled", true],
    ],
    [
      "borrador",
      { outcome: "released_to_draft" },
      ["Borrador", TEXT.draft, "none", false],
    ],
    [
      "con espera",
      { outcome: "unresponsive", retryAfterSeconds: 240 },
      ["Sin respuesta", TEXT.waiting, "disabled", false],
    ],
    [
      "sin hora",
      { outcome: "unresponsive" },
      ["Sin respuesta", TEXT.unanswered, "enabled", false],
    ],
  ])("al consultar: %s", async (_name, over, expected) => {
    api.consultPendingStamp.mockResolvedValue({ ...RESULT, ...over });
    setup();
    await screen.findByText("A-1042");
    await userEvent.click(consultButton()!);
    await waitFor(() => expectRow(...expected));
    expect(api.consultPendingStamp).toHaveBeenCalledTimes(1);
    expect(api.listPendingStamps).toHaveBeenCalledTimes(1);
  });

  it("mientras consulta avisa, se deshabilita y envía una sola vez", async () => {
    let finish!: (value: PendingStampConsultResult) => void;
    api.consultPendingStamp.mockReturnValue(
      new Promise((resolve) => (finish = resolve)),
    );
    setup();
    await screen.findByText("A-1042");
    const button = consultButton()!;
    act(() => {
      button.click();
      button.click();
    });
    expect(
      await screen.findByRole("button", { name: "Consultando…, factura A-1042" }),
    ).toBeDisabled();
    expect(screen.getByText(TEXT.consulting)).toBeInTheDocument();
    await act(async () => finish(RESULT));
    expect(api.consultPendingStamp).toHaveBeenCalledTimes(1);
  });

  it("sin red envía al pedirlo y no repite al reconectar", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    window.dispatchEvent(new Event("offline"));
    api.consultPendingStamp.mockRejectedValue(apiError(0));
    setup();
    await screen.findByText("A-1042");
    await userEvent.click(consultButton()!);
    await screen.findByText(TEXT.failed);
    online.mockReturnValue(true);
    await act(async () => void window.dispatchEvent(new Event("online")));
    expect(api.consultPendingStamp).toHaveBeenCalledTimes(1);
    online.mockRestore();
  });

  describe("si la consulta da error, relee la lista antes de afirmar algo", () => {
    beforeEach(() => {
      api.consultPendingStamp.mockRejectedValue(apiError(500));
    });
    const consultWith = async (list: PendingStamp[] | Error) => {
      api.listPendingStamps.mockResolvedValueOnce([ITEM, OTHER]);
      if (list instanceof Error) api.listPendingStamps.mockRejectedValueOnce(list);
      else api.listPendingStamps.mockResolvedValueOnce(list);
      setup();
      await screen.findByText("A-1042");
      await userEvent.click(consultButton()!);
    };

    it("sigue sin respuesta: falla la consulta, y se puede repetir", async () => {
      await consultWith([
        { ...ITEM, lastCheckedAt: ITEM.sentAt, retryAfterSeconds: 240 },
        OTHER,
      ]);
      await waitFor(() =>
        expectRow("Sin respuesta", TEXT.failed, "enabled", false),
      );
    });

    it("ya está timbrada: se muestra timbrada", async () => {
      await consultWith([{ ...ITEM, state: "stamped" }, OTHER]);
      await waitFor(() => expectRow("Timbrada", TEXT.stamped, "none", true));
      expect(screen.queryByText(TEXT.failed)).toBeNull();
    });

    it("ya no viene: se quita el renglón", async () => {
      await consultWith([OTHER]);
      await waitFor(() => expect(screen.queryByText("A-1042")).toBeNull());
      expect(screen.getByText("A-1043")).toBeInTheDocument();
    });

    it("también falla la lista: aviso con Reintentar", async () => {
      await consultWith(apiError(500));
      expect(
        await screen.findByText("No pudimos revisar tus facturas enviadas"),
      ).toBeInTheDocument();
      expect(screen.queryByText("A-1042")).toBeNull();
      await userEvent.click(screen.getByRole("button", { name: "Reintentar" }));
      expect(await screen.findByText(TEXT.pending)).toBeInTheDocument();
    });
  });

  it("la que volvió a borrador se queda en su lugar aunque la lista se vuelva a pedir", async () => {
    api.listPendingStamps
      .mockResolvedValueOnce([ITEM, OTHER])
      .mockResolvedValueOnce([OTHER]);
    api.consultPendingStamp
      .mockResolvedValueOnce({ ...RESULT, outcome: "released_to_draft" })
      .mockRejectedValueOnce(apiError(500));
    setup();
    await screen.findByText("A-1042");
    await userEvent.click(consultButton()!);
    await screen.findByText(TEXT.draft);
    await userEvent.click(consultButton("A-1043")!);
    await screen.findByText(TEXT.failed);
    expect(
      screen.getAllByText(/^A-104/).map((element) => element.textContent),
    ).toEqual(["A-1042", "A-1043"]);
    expect(screen.getByText(TEXT.draft)).toBeInTheDocument();
  });

  it("al terminar la espera se habilita la consulta", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      api.listPendingStamps.mockResolvedValue([
        { ...ITEM, lastCheckedAt: ITEM.sentAt, retryAfterSeconds: 60 },
      ]);
      setup();
      expect(
        await screen.findByText(/Vuelve a consultar en 1 minuto\.$/),
      ).toBeInTheDocument();
      expect(consultButton()).toBeDisabled();
      await act(() => vi.advanceTimersByTimeAsync(66_000));
      expectRow("Sin respuesta", TEXT.unanswered, "enabled", false);
    } finally {
      vi.useRealTimers();
    }
  });

  it("sin facturas, o con una API anterior, no aparece nada", async () => {
    api.listPendingStamps.mockResolvedValueOnce([]);
    const empty = setup();
    await waitFor(() => expect(api.listPendingStamps).toHaveBeenCalledTimes(1));
    expect(empty.container).toBeEmptyDOMElement();
    empty.unmount();

    for (const status of [402, 404]) {
      api.listPendingStamps.mockClear();
      api.listPendingStamps.mockRejectedValueOnce(apiError(status));
      const old = setup();
      await waitFor(() =>
        expect(api.listPendingStamps).toHaveBeenCalledTimes(1),
      );
      await act(async () => {});
      expect(old.container).toBeEmptyDOMElement();
      old.unmount();
    }
  });

  it("si falla la primera carga ofrece Reintentar", async () => {
    api.listPendingStamps.mockRejectedValueOnce(apiError(500));
    setup();
    await userEvent.click(
      await screen.findByRole("button", { name: "Reintentar" }),
    );
    expect(await screen.findByText("A-1042")).toBeInTheDocument();
  });

  it("fecha y hora de México, «Sin fecha» y descarga del archivo", async () => {
    api.listPendingStamps.mockResolvedValue([
      { ...ITEM, state: "stamped" },
      { ...OTHER, sentAt: null },
    ]);
    setup();
    expect(await screen.findByText("8 dic 2026, 09:14")).toBeInTheDocument();
    expect(screen.getByText("Sin fecha")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Descargar XML de A-1042" }),
    );
    expect(api.downloadPendingStamp).toHaveBeenCalledWith("a", "xml");
  });
});
