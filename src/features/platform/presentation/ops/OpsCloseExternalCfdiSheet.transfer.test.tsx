import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type {
  PlatformExternalClosePreview,
  PlatformExternalTransferNotice,
} from "../../domain/externalClose";
import { OpsCloseExternalCfdiSheet } from "./OpsCloseExternalCfdiSheet";

const { getExternalClose, checkExternalClose, closeExternal, toast } =
  vi.hoisted(() => ({
    getExternalClose: vi.fn(),
    checkExternalClose: vi.fn(),
    closeExternal: vi.fn(),
    toast: vi.fn(),
  }));
vi.mock("../../infrastructure/platformSaasCfdiApi", () => ({
  platformSaasCfdiApi: { getExternalClose, checkExternalClose, closeExternal },
}));
vi.mock("@shared/hooks", () => ({ useToast: () => ({ toast }) }));

type User = ReturnType<typeof userEvent.setup>;

const field = (name: string) => screen.getByLabelText(name);
const put = (name: string, value: string) =>
  fireEvent.change(field(name), { target: { value } });
const radio = (name: string | RegExp) => screen.getByRole("radio", { name });
const submit = () =>
  screen.getByRole("button", { name: /^(Cerrar sin timbrar|Cerrando…)$/ });

async function show(preview: PlatformExternalClosePreview) {
  getExternalClose.mockResolvedValue(preview);
  const onOpenChange = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OpsCloseExternalCfdiSheet
        cfdiId="c-1"
        folio="TLXC-2610-0131"
        accountName="Transportes Ejemplo del Centro"
        open
        onOpenChange={onOpenChange}
      />
    </QueryClientProvider>,
  );
  await screen.findByLabelText(UUID);
  return { onOpenChange };
}

const UUID = "Folio fiscal (UUID) de la otra factura";
const DATE = "Fecha de emisión de la otra factura";
const FORM = "Forma de pago de la otra factura";

const NOTICE: PlatformExternalTransferNotice = {
  id: "n-1",
  version: 2,
  status: "in_review",
  paidOn: "2026-10-30",
  amountCents: 719200,
  paymentForm: "03",
};
const OPEN: PlatformExternalClosePreview = {
  charge: { status: "open", amountCents: 800000, amountDueCents: 719200, paidOn: null },
  deadline: null,
  daysLeft: null,
  originalIssuerRfc: "EEM000000XX2",
  originalIssuedOn: null,
  accountRfc: "TEC000000XX1",
  depositGroups: [],
  possibleSameDepositFolios: [],
  transferNotice: NOTICE,
};
const withNotice = (over: Partial<PlatformExternalTransferNotice>) => ({
  ...OPEN,
  transferNotice: { ...NOTICE, ...over },
});

const T1 =
  "El cliente avisó una transferencia de este cobro, del 30 oct 2026 por $7,192.00, y falta confirmarla. Puedes cerrar, pero si es posible confírmala antes, para comparar la factura con el pago real. No pidas otro pago mientras se revisa.";
const T2 =
  "La transferencia avisada no tiene la forma de esta factura, 04 · Tarjeta de crédito. Si se confirma, habrá que sustituirla por otra de contado con la forma real.";
const T3 =
  "El mes de esta factura ya terminó, pero la transferencia se avisó con fecha del 30 oct 2026. Comprueba en el banco que entró completa a más tardar el 31 oct 2026: si es así, la factura sirve. Si no, no cierres con ella: primero debe sustituirse por una a crédito.";
const T4 = (when: string) =>
  `Esta factura a crédito es ${when} transferencia avisada, del 30 oct 2026. Si el pago entró antes de emitirla, lo normal es que fuera de contado. Confirma primero la transferencia; si no puedes, consulta a tu contador antes de cerrar.`;
const T5 =
  "No se cerró la factura: cambió la transferencia que avisó el cliente. Ya ves los datos nuevos; lo que escribiste sigue aquí. Revisa los avisos antes de intentar cerrar otra vez.";
const K12B =
  "No se puede cerrar con esta factura: es de contado, su mes ya terminó y el cobro sigue sin pagar. Primero debe sustituirse por una a crédito. Usa el folio de la nueva.";
const NO_CHARGE = "Este cobro no se cargará solo a la tarjeta del cliente.";
const TRANSFER = "03 · Transferencia electrónica";
const CARD = "04 · Tarjeta de crédito";

async function fillPue(user: User, date: string, form = TRANSFER) {
  put(UUID, "B2B2B2B2-2222-4222-8222-000000000002");
  put(DATE, date);
  await user.click(radio(/^De contado/));
  await user.click(screen.getByRole("combobox", { name: FORM }));
  await user.click(await screen.findByRole("option", { name: form }));
  put(
    "Dónde guardaste el XML de la otra factura y los acuses de la anterior",
    "Carpeta 2026",
  );
  put("Motivo · queda en Auditoría", "El emisor hizo la factura a mano.");
  await user.click(
    screen.getByRole("checkbox", { name: /^Comprobé hoy en el SAT/ }),
  );
  await user.click(field("Entiendo que esta factura no se podrá timbrar."));
}

describe("OpsCloseExternalCfdiSheet · transferencia avisada", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2026-11-18T18:00:00.000Z"),
    });
    HTMLElement.prototype.hasPointerCapture = () => false;
    HTMLElement.prototype.scrollIntoView = () => {};
    closeExternal.mockResolvedValue({
      creditNotesDiscarded: 0,
      externalComplement: null,
      cancelledComplementUuids: [],
    });
  });
  afterEach(() => vi.useRealTimers());

  it("en revisión: lo avisa debajo de «No se puede deshacer» y manda lo que se vio", async () => {
    const user = userEvent.setup();
    await show(OPEN);
    const notice = screen.getByText(T1);
    expect(notice.closest('[data-tone="warn"]')).not.toBeNull();
    expect(
      screen.getByText("No se puede deshacer").compareDocumentPosition(notice) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      notice.compareDocumentPosition(field(UUID)) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    await fillPue(user, "2026-11-12");
    expect(
      screen.getByText(/^Esta factura solo sirve/).closest('[role="alert"]'),
    ).toHaveTextContent(new RegExp(`folio\\.${NO_CHARGE}$`));
    expect(
      screen.queryByText(
        /^La transferencia avisada no tiene|^El mes de esta factura/,
      ),
    ).toBeNull();
    await user.click(submit());
    expect(closeExternal).toHaveBeenCalledExactlyOnceWith(
      "c-1",
      expect.objectContaining({
        transferNotice: { id: "n-1", version: 2, status: "in_review" },
      }),
    );
  });

  it("de contado, del mes y con otra forma: también avisa la forma", async () => {
    const user = userEvent.setup();
    await show(OPEN);
    await fillPue(user, "2026-11-12", CARD);
    const other = screen.getByText(T2);
    expect(
      screen
        .getByText(/^Esta factura solo sirve/)
        .compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("de contado y con su mes terminado, avisada a tiempo: comprobar en el banco, y deja cerrar", async () => {
    const user = userEvent.setup();
    await show(OPEN);
    await fillPue(user, "2026-10-29");
    expect(screen.getByText(T3).closest('[role="alert"]')).toHaveTextContent(
      new RegExp(`a crédito\\.${NO_CHARGE}$`),
    );
    expect(screen.queryByText(/^Esta factura solo sirve/)).toBeNull();
    put(DATE, "2026-11-12");
    expect(screen.queryByText(T3)).toBeNull();
    put(DATE, "2026-10-29");
    await user.click(submit());
    expect(closeExternal).toHaveBeenCalledTimes(1);
  });

  it.each([
    [
      "avisada después de ese mes",
      withNotice({ paidOn: "2026-11-01" }),
      TRANSFER,
    ],
    [
      "por menos de lo que se debe",
      withNotice({ amountCents: 719199 }),
      TRANSFER,
    ],
    ["con otra forma", OPEN, CARD],
    ["por otro monto", withNotice({ status: "other_amount" }), TRANSFER],
  ])("mes terminado, %s: sin ese aviso", async (_name, preview, form) => {
    const user = userEvent.setup();
    await show(preview);
    await fillPue(user, "2026-10-29", form);
    expect(
      screen.queryByText(
        /^El mes de esta factura|^La transferencia avisada no tiene/,
      ),
    ).toBeNull();
  });

  it("al rechazar por mes terminado, ya no dice «Puedes cerrar»", async () => {
    const user = userEvent.setup();
    closeExternal.mockRejectedValue(
      new ApiError("x", 409, "SAAS_CFDI_EXTERNAL_PUE_MONTH_ENDED"),
    );
    await show(OPEN);
    await fillPue(user, "2026-10-29", CARD);
    expect(screen.getByText(T1)).toBeInTheDocument();
    await user.click(submit());
    expect(await screen.findByText(K12B)).toBeInTheDocument();
    expect(screen.queryByText(T1)).toBeNull();
  });

  it("a crédito: avisa si es del mismo día o posterior a la transferencia", async () => {
    const user = userEvent.setup();
    await show(OPEN);
    await user.click(radio(/^A crédito/));
    put(DATE, "2026-10-30");
    expect(screen.getByText(T4("del mismo día que la"))).toBeInTheDocument();
    put(DATE, "2026-10-31");
    expect(screen.getByText(T4("posterior a la"))).toBeInTheDocument();
    put(DATE, "2026-10-29");
    expect(screen.queryByText(/^Esta factura a crédito es/)).toBeNull();
    expect(screen.getByText(T1)).toBeInTheDocument();
  });

  it("quedó en otro monto: solo cambia lo del cargo a la tarjeta", async () => {
    const user = userEvent.setup();
    await show(withNotice({ status: "other_amount" }));
    expect(screen.queryByText(/^El cliente avisó/)).toBeNull();
    await fillPue(user, "2026-11-12", CARD);
    expect(
      screen.getByText(
        `${NO_CHARGE} Llegó una transferencia por otro monto: resuélvela antes de pedir otro pago.`,
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^La transferencia avisada/)).toBeNull();
    await user.click(radio(/^A crédito/));
    expect(screen.queryByText(/^Esta factura a crédito es/)).toBeNull();
  });

  it("sin aviso: el texto de siempre, y lo dice al enviar", async () => {
    const user = userEvent.setup();
    await show({ ...OPEN, transferNotice: null });
    await fillPue(user, "2026-11-12");
    expect(
      screen.getByText(`${NO_CHARGE} Pide el pago a tiempo.`),
    ).toBeInTheDocument();
    await user.click(submit());
    expect(closeExternal.mock.calls[0]![1]).toHaveProperty(
      "transferNotice",
      null,
    );
  });

  it("con un API sin ese dato, no lo manda", async () => {
    const user = userEvent.setup();
    await show({ ...OPEN, transferNotice: undefined });
    await fillPue(user, "2026-11-12");
    await user.click(submit());
    expect(closeExternal.mock.calls[0]![1]).not.toHaveProperty(
      "transferNotice",
    );
  });

  it("cambió con la hoja abierta: vuelve a leer, conserva lo escrito y no reenvía", async () => {
    const user = userEvent.setup();
    closeExternal.mockRejectedValue(
      new ApiError("x", 409, "SAAS_CFDI_EXTERNAL_TRANSFER_CHANGED"),
    );
    await show(OPEN);
    await fillPue(user, "2026-11-12");
    getExternalClose.mockResolvedValue(
      withNotice({ version: 3, paidOn: "2026-11-02" }),
    );
    await user.click(submit());
    const alert = await screen.findByText(T5);
    expect(alert.closest('[role="alert"]')!.parentElement).toHaveFocus();
    expect(
      await screen.findByText(
        /^El cliente avisó una transferencia de este cobro, del 2 nov/,
      ),
    ).toBeVisible();
    expect(field(DATE)).toHaveValue("2026-11-12");
    expect(closeExternal).toHaveBeenCalledTimes(1);
    closeExternal.mockResolvedValue({
      creditNotesDiscarded: 0,
      externalComplement: null,
      cancelledComplementUuids: [],
    });
    await user.click(submit());
    expect(closeExternal.mock.calls[1]![1]).toHaveProperty(
      "transferNotice.version",
      3,
    );
  });
});
