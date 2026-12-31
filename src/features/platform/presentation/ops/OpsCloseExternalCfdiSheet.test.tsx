import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError, type AxiosResponse } from "axios";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { UNCONFIRMED_REQUEST_COPY } from "@shared/api/sendOnce";
import type { PlatformExternalClosePreview } from "../../domain/externalClose";
import { OpsCloseExternalCfdiSheet } from "./OpsCloseExternalCfdiSheet";
import "./opsTokens.css";

const { getExternalClose, checkExternalClose, closeExternal, toast } = vi.hoisted(() => ({
  getExternalClose: vi.fn(),
  checkExternalClose: vi.fn(),
  closeExternal: vi.fn(),
  toast: vi.fn(),
}));
vi.mock("../../infrastructure/platformSaasCfdiApi", () => ({
  platformSaasCfdiApi: { getExternalClose, checkExternalClose, closeExternal },
}));
vi.mock("@shared/hooks", () => ({ useToast: () => ({ toast }) }));

const PPD = "A1A1A1A1-1111-4111-8111-000000000001";
const PUE = "B2B2B2B2-2222-4222-8222-000000000002";
const OLD_PUE = "C3C3C3C3-3333-4333-8333-000000000003";
const REP = "E5E5E5E5-5555-4555-8555-000000000005";
const RFC = "TEC000000XX1";
const ISSUER = "EEM000000XX2";
const FILES = "Facturas a mano 2026 / TLXC-2610-0131";
const REASON = "El emisor hizo la factura a mano en el Portal del SAT.";

const OPEN: PlatformExternalClosePreview = {
  charge: { status: "open", amountCents: 719200, amountDueCents: 719200, paidOn: null },
  deadline: null,
  daysLeft: null,
  originalIssuerRfc: ISSUER,
  originalIssuedOn: null,
  accountRfc: RFC,
  depositGroups: [],
  possibleSameDepositFolios: [],
};
const PAID: PlatformExternalClosePreview = {
  ...OPEN,
  charge: { status: "paid", amountCents: 719200, amountDueCents: 0, paidOn: "2026-11-05" },
  deadline: "2026-12-05",
  daysLeft: 17,
};
const GROUP = {
  receiverRfc: RFC,
  otherCreditFolios: [],
  otherCreditLatestIssuedOn: null,
  creditPaidCents: 719200,
  ours: null,
  external: null,
};
const pending = (over: Record<string, unknown> = {}) => ({
  ...GROUP,
  external: { responsibleName: "Laura Ortiz", responsibleAssumed: false, folioUuid: null, ...over },
});
const PENDING_RECORD = {
  responsibleName: "Julia Campos",
  responsibleAssumed: false,
  deadline: "2026-12-05",
  daysLeft: 17,
  currentFolio: null,
  coexistsWith: null,
};
const CLOSED = { creditNotesDiscarded: 0, externalComplement: null, cancelledComplementUuids: [] };

const L1 =
  "Esta factura a crédito se hizo después del pago del 5 nov 2026. Lo normal es que fuera de contado, y lo mejor es sustituirla antes de cerrar. Si reemplaza a una de contado que no se pagó en su mes, es correcta: indícalo abajo.";
const L1_SAME_DAY =
  "Esta factura a crédito es del mismo día del pago. Revisa cuál fue primero. Si fue el pago, lo normal es que fuera de contado, y lo mejor es sustituirla antes de cerrar. Si reemplaza a una de contado que no se pagó en su mes, es correcta: indícalo abajo.";
const K13 =
  "Este cobro ya se pagó el 5 nov 2026. Su complemento se hace a mano, a más tardar el 5 dic 2026, y debe incluir todas las facturas a crédito del mismo RFC que cubrió ese pago. La consola no lo emitirá para ninguna de ellas. Si ya se hizo uno con todas, no hagas otro: cierra y captura su folio enseguida. Si le falta alguna, no cierres y consulta a tu contador.";
const K13_OVERDUE =
  "Este cobro ya se pagó el 5 nov 2026. Su complemento se hace a mano, cuanto antes, porque el plazo venció el 5 dic 2026, y debe incluir todas las facturas a crédito del mismo RFC que cubrió ese pago. La consola no lo emitirá para ninguna de ellas. Si ya se hizo uno con todas, no hagas otro: cierra y captura su folio enseguida. Si le falta alguna, no cierres y consulta a tu contador.";
const K13H = `El complemento que la consola emitió para ese pago, ${REP}, está cancelado. Revisa en el SAT si ya se hizo otro a mano. Si no, el nuevo debe indicar que sustituye a ese (relación 04): pasa este folio a quien lo hará.`;
const K15B =
  "No se puede cerrar: la consola no pudo leer qué RFC emitió la factura original, y sin ese dato no se puede comprobar la otra factura. Inténtalo más tarde; si sigue igual, avisa a soporte técnico.";
const L7 = "Elige la fecha de emisión; no puede ser futura.";
const L8 =
  "La fecha no corresponde a este caso: el pago del 5 nov 2026 debe ser de un mes posterior al de la factura de contado. Revisa la fecha o elige otra respuesta.";
const K11 = "Escribe quién hará el complemento, de 3 a 120 caracteres.";

const OWNER_ONLY = "Solo el propietario de la plataforma puede cerrar esta factura.";
/** El 403 llega sin convertir. */
const roleForbidden = () =>
  new AxiosError("x", "ERR_BAD_REQUEST", undefined, undefined, {
    status: 403,
    data: { code: "PLATFORM_ROLE_FORBIDDEN" },
  } as AxiosResponse);

const uuid = () => screen.getByLabelText("Folio fiscal (UUID) de la otra factura");
const issuedOn = () => screen.getByLabelText("Fecha de emisión de la otra factura");
const pue = () => screen.getByRole("radio", { name: /^De contado \(PUE\)/ });
const ppd = () => screen.getByRole("radio", { name: /^A crédito \(PPD\)/ });
const receiver = () => screen.getByLabelText("RFC del cliente en la otra factura");
const form = () => screen.getByRole("combobox", { name: "Forma de pago de la otra factura" });
const responsible = () => screen.getByLabelText("Quién hará el complemento de pago");
const files = () =>
  screen.getByLabelText("Dónde guardaste el XML de la otra factura y los acuses de la anterior");
const reason = () => screen.getByLabelText("Motivo · queda en Auditoría");
const satCheck = () => screen.getByRole("checkbox", { name: /^Comprobé hoy en el SAT/ });
const check = () => screen.getByLabelText("Entiendo que esta factura no se podrá timbrar.");
const replaces = () =>
  screen.getByRole("radio", { name: "Sustituye a una de contado que no se pagó en su mes" });
const other = () => screen.getByRole("radio", { name: /^Es otro caso o no lo sé/ });
const oldUuid = () => screen.getByLabelText("Folio fiscal (UUID) de la factura de contado");
const oldDate = () => screen.getByLabelText("Fecha de emisión de la factura de contado");
const oldCheck = () => screen.getByRole("checkbox", { name: /^En los XML revisé/ });
const keep = () =>
  screen.getByLabelText("Entiendo que debió ser de contado y quiero conservarla.");
const submit = () => screen.getByRole("button", { name: /^(Cerrar sin timbrar|Cerrando…)$/ });
const put = (field: HTMLElement, value: string) =>
  fireEvent.change(field, { target: { value } });

async function show(preview: PlatformExternalClosePreview | null = OPEN, folio: string | null = "TLXC-2610-0131") {
  if (preview) getExternalClose.mockResolvedValue(preview);
  const onOpenChange = vi.fn();
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <div className="platform-ops">
        <OpsCloseExternalCfdiSheet
          cfdiId="c-1"
          folio={folio}
          accountName="Transportes Ejemplo del Centro"
          open
          onOpenChange={onOpenChange}
        />
      </div>
    </QueryClientProvider>,
  );
  if (preview?.originalIssuerRfc) await screen.findByLabelText("Folio fiscal (UUID) de la otra factura");
  return { onOpenChange, client };
}

type User = ReturnType<typeof userEvent.setup>;

async function choose(user: User, option: string) {
  await user.click(form());
  await user.click(await screen.findByRole("option", { name: option }));
}

async function common(user: User) {
  put(files(), ` ${FILES} `);
  put(reason(), ` ${REASON} `);
  await user.click(satCheck());
  await user.click(check());
}

/** A crédito, con RFC y responsable. */
async function fillPpd(user: User, date = "2026-11-12") {
  put(uuid(), ` ${PPD} `);
  put(issuedOn(), date);
  await user.click(ppd());
  put(receiver(), " tec000000xx1 ");
  if (screen.queryByLabelText("Quién hará el complemento de pago")) {
    put(responsible(), " Julia Campos ");
  }
  await common(user);
}

async function fillPue(user: User, date = "2026-11-12") {
  put(uuid(), PUE);
  put(issuedOn(), date);
  await user.click(pue());
  await choose(user, "03 · Transferencia electrónica");
  await common(user);
}

const SENT = {
  externalUuid: PPD,
  issuedOn: "2026-11-12",
  confirmedIssuerRfc: ISSUER,
  filesRef: FILES,
  reason: REASON,
  paymentMethod: "PPD",
  receiverRfc: RFC,
  responsibleName: "Julia Campos",
  ppdAfterPayment: null,
};

describe("OpsCloseExternalCfdiSheet", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-18T18:00:00.000Z") });
    HTMLElement.prototype.hasPointerCapture = () => false;
    HTMLElement.prototype.scrollIntoView = () => {};
    closeExternal.mockResolvedValue(CLOSED);
  });
  afterEach(() => vi.useRealTimers());

  describe("al abrir", () => {
    it("sin pagar: qué cambia, qué no, y todo vacío y sin marcar", async () => {
      await show();
      const dialog = screen.getByRole("dialog", {
        name: "Cerrar la factura del cobro TLXC-2610-0131 sin timbrarla",
      });
      expect(dialog).toHaveAccessibleDescription(
        /^Transportes Ejemplo del Centro · por cobrar · \$7,192\.00/,
      );
      expect(dialog).toHaveClass("ops-release-sheet");
      expect(screen.getAllByRole("listitem").map((li) => li.textContent?.slice(1))).toEqual([
        "La factura detenida se cierra y no se timbrará, aunque cambien los datos de la cuenta.",
        "El cobro queda como Facturado por fuera, con el folio fiscal que captures.",
        "Cuando se pague, la consola registra el pago, pero no emite factura ni complemento.",
        "Este cobro ya no se podrá corregir ni anular.",
        "Si después hay una devolución, la nota de crédito la hace tu contador.",
        "El cobro sigue por cobrar, con el mismo monto y vencimiento.",
        "La otra factura no se modifica ni se revisa en el SAT.",
      ]);
      expect(
        screen.getByText(
          "Revisa el folio fiscal y los demás datos de la otra factura: no se pueden cambiar después.",
        ),
      ).toBeInTheDocument();
      for (const field of screen.getAllByRole("textbox")) expect(field).toHaveValue("");
      for (const box of [...screen.getAllByRole("radio"), ...screen.getAllByRole("checkbox")]) {
        expect(box).not.toBeChecked();
      }
      expect(satCheck()).toHaveAccessibleName(
        "Comprobé hoy en el SAT que la otra factura está vigente. En su XML revisé que el emisor es EEM000000XX2, y que el cliente, el periodo y el importe son los de este cobro. Es el RFC que emitió la factura original, aunque hoy emita otro. Si la otra factura tiene otro emisor, no cierres: consulta a tu contador.",
      );
      expect(screen.queryByLabelText("RFC del cliente en la otra factura")).toBeNull();
      expect(screen.queryByRole("combobox")).toBeNull();
      await waitFor(() => expect(dialog).toHaveFocus());
    });

    it("pagado: solo las líneas que aplican", async () => {
      await show(PAID);
      expect(screen.getByRole("dialog")).toHaveAccessibleDescription(/ · pagado · /);
      expect(screen.getAllByRole("listitem").map((li) => li.textContent?.slice(1))).toEqual([
        "La factura detenida se cierra y no se timbrará, aunque cambien los datos de la cuenta.",
        "El cobro queda como Facturado por fuera, con el folio fiscal que captures.",
        "Si después hay una devolución, la nota de crédito la hace tu contador.",
        "El cobro sigue pagado.",
        "La otra factura no se modifica ni se revisa en el SAT.",
      ]);
    });

    it("sin folio de cobro el título no deja un hueco", async () => {
      await show(OPEN, null);
      expect(
        screen.getByRole("heading", { name: "Cerrar la factura del cobro sin timbrarla" }),
      ).toBeInTheDocument();
    });

    it("mientras lee, lo dice y no deja cerrar", async () => {
      getExternalClose.mockReturnValue(new Promise(() => {}));
      await show(null);
      expect(screen.getByRole("status")).toHaveTextContent("Cargando los datos del cobro…");
      expect(submit()).toBeDisabled();
      expect(screen.queryByRole("textbox")).toBeNull();
    });

    it("API anterior (404): error, sin formulario ni botón activo; reintentar vuelve a leer", async () => {
      const user = userEvent.setup();
      getExternalClose.mockRejectedValueOnce(new ApiError("Ruta no encontrada", 404, "NOT_FOUND"));
      await show(null);
      expect(await screen.findByRole("alert")).toHaveTextContent(
        /^No se pudieron cargar los datos del cobroSin ellos no se puede cerrar\. Revisa tu conexión e inténtalo de nuevo\.Reintentar$/,
      );
      expect(submit()).toBeDisabled();
      expect(screen.queryByRole("textbox")).toBeNull();
      getExternalClose.mockResolvedValue(OPEN);
      await user.click(screen.getByRole("button", { name: "Reintentar" }));
      expect(await screen.findByLabelText("Folio fiscal (UUID) de la otra factura")).toBeVisible();
    });

    it("no es el propietario: lo dice, sin reintentar", async () => {
      getExternalClose.mockRejectedValue(roleForbidden());
      await show(null);
      expect(await screen.findByRole("alert")).toHaveTextContent(OWNER_ONLY);
      expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
      expect(submit()).toBeDisabled();
    });

    it("no se pudo leer el emisor de la original: lo dice y apaga el botón", async () => {
      await show({ ...OPEN, originalIssuerRfc: null });
      expect(await screen.findByText(K15B)).toBeInTheDocument();
      expect(submit()).toBeDisabled();
    });
  });

  describe("G13-1 a G13-4", () => {
    it("G13-1, sin pagar y a crédito", async () => {
      const user = userEvent.setup();
      const { onOpenChange } = await show();
      await fillPpd(user);
      expect(screen.queryByText(/^Esta factura a crédito|^Este cobro ya se pagó/)).toBeNull();
      await user.click(submit());
      expect(closeExternal).toHaveBeenCalledExactlyOnceWith("c-1", SENT);
      expect(toast).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({
          title: "Factura cerrada sin timbrar",
          variant: "success",
          description:
            "El cobro sigue por cobrar. Cuando se pague, Julia Campos hace el complemento a mano.",
        }),
      );
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("G13-2, sin pagar y de contado: hasta cuándo sirve y que no se carga sola", async () => {
      const user = userEvent.setup();
      await show();
      await fillPue(user);
      const alert = screen
        .getByText(
          "Esta factura solo sirve si el cobro se paga completo a más tardar el 30 nov 2026 y con la forma 03 · Transferencia electrónica. Si no, habrá que sustituirla, y aquí ya no podrás cambiar el folio.",
        )
        .closest('[role="alert"]');
      expect(alert).toHaveTextContent(
        /Este cobro no se cargará solo a la tarjeta del cliente\. Pide el pago a tiempo\.$/,
      );
      await user.click(submit());
      expect(closeExternal).toHaveBeenCalledExactlyOnceWith("c-1", {
        externalUuid: PUE,
        issuedOn: "2026-11-12",
        confirmedIssuerRfc: ISSUER,
        filesRef: FILES,
        reason: REASON,
        paymentMethod: "PUE",
        paymentForm: "03",
      });
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ description: "El cobro sigue por cobrar." }),
      );
    });

    it("G13-3, de contado y mes terminado: rechazo arriba, con foco, y conserva lo capturado", async () => {
      const user = userEvent.setup();
      closeExternal.mockRejectedValue(
        new ApiError("x", 409, "SAAS_CFDI_EXTERNAL_PUE_MONTH_ENDED"),
      );
      const { onOpenChange } = await show();
      await fillPue(user, "2026-10-29");
      expect(screen.queryByText(/^Esta factura solo sirve/)).toBeNull();
      await user.click(submit());
      const text = await screen.findByText(
        "No se puede cerrar con esta factura: es de contado, su mes ya terminó y el cobro sigue sin pagar. Primero debe sustituirse por una a crédito. Usa el folio de la nueva.",
      );
      const alert = text.closest('[role="alert"]')!;
      expect(alert.parentElement).toHaveFocus();
      expect(
        alert.compareDocumentPosition(screen.getByText("Qué cambia")) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(uuid()).toHaveValue(PUE);
      expect(issuedOn()).toHaveValue("2026-10-29");
      expect(pue()).toBeChecked();
      expect(form()).toHaveTextContent("03 · Transferencia electrónica");
      expect(files()).toHaveValue(` ${FILES} `);
      expect(satCheck()).toBeChecked();
      expect(check()).toBeChecked();
      expect(uuid()).not.toBeInvalid();
      expect(onOpenChange).not.toHaveBeenCalled();
      await waitFor(() => expect(submit()).toBeEnabled());
      await user.click(submit());
      await waitFor(() => expect(closeExternal).toHaveBeenCalledTimes(2));
    });

    it("G13-4, pagada y a crédito, posterior al pago", async () => {
      const user = userEvent.setup();
      closeExternal.mockResolvedValue({ ...CLOSED, externalComplement: PENDING_RECORD });
      await show(PAID);
      await fillPpd(user);
      expect(screen.getByText(L1)).toBeInTheDocument();
      expect(screen.getByText(K13)).toBeInTheDocument();
      const group = screen.getByRole("group", {
        name: "¿Por qué es a crédito si el cobro ya estaba pagado?",
      });
      expect(group).toBeInTheDocument();
      expect(files()).toHaveAccessibleDescription("Nombre del archivo o carpeta. Aquí no se sube.");
      await user.click(replaces());
      expect(replaces()).toHaveFocus();
      expect(files()).toHaveAccessibleDescription(
        "Nombre del archivo o carpeta. Aquí no se sube. Incluye el XML de la factura de contado y el acuse de la solicitud de su cancelación.",
      );
      put(oldUuid(), OLD_PUE);
      put(oldDate(), "2026-10-29");
      await user.click(oldCheck());
      await user.click(submit());
      expect(closeExternal).toHaveBeenCalledExactlyOnceWith("c-1", {
        ...SENT,
        ppdAfterPayment: {
          case: "replaces_unpaid_pue",
          replacedPueUuid: OLD_PUE,
          replacedPueIssuedOn: "2026-10-29",
        },
      });
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          description:
            "El cobro sigue pagado. Julia Campos hace el complemento a mano, a más tardar el 5 dic 2026. Si ya se hizo, no hagas otro: captura su folio.",
        }),
      );
    });
  });

  describe("factura a crédito posterior al pago", () => {
    it("otro caso: se marca y se pide confirmarlo", async () => {
      const user = userEvent.setup();
      await show(PAID);
      await fillPpd(user);
      await user.click(other());
      expect(screen.getByText("Se cerrará con la marca «Pagada antes de facturar».")).toBeVisible();
      await user.click(submit());
      expect(keep()).toHaveAccessibleDescription(
        "Confirma que quieres conservarla, o sustitúyela antes de cerrar.",
      );
      await user.click(keep());
      await user.click(submit());
      expect(closeExternal).toHaveBeenCalledExactlyOnceWith("c-1", {
        ...SENT,
        ppdAfterPayment: { case: "other" },
      });
    });

    it("mismo día del pago: otro aviso y una respuesta más, la primera", async () => {
      const user = userEvent.setup();
      await show(PAID);
      await fillPpd(user, "2026-11-05");
      expect(screen.getByText(L1_SAME_DAY)).toBeInTheDocument();
      expect(screen.queryByText(L1)).toBeNull();
      expect(screen.getByRole("group", { name: "¿Por qué es a crédito?" })).toBeInTheDocument();
      expect(screen.getAllByRole("radio")[2]).toHaveAccessibleName("Se emitió antes del pago");
      await user.click(screen.getByRole("radio", { name: "Se emitió antes del pago" }));
      await user.click(submit());
      expect(closeExternal).toHaveBeenCalledExactlyOnceWith("c-1", {
        ...SENT,
        issuedOn: "2026-11-05",
        ppdAfterPayment: { case: "issued_before_payment" },
      });
    });

    it("anterior al pago: no se pregunta, y el plazo sí se avisa", async () => {
      const user = userEvent.setup();
      await show(PAID);
      await fillPpd(user, "2026-11-04");
      expect(screen.queryByText(/^¿Por qué es a crédito/)).toBeNull();
      expect(screen.getByText(K13)).toBeInTheDocument();
      await user.click(submit());
      expect(closeExternal).toHaveBeenCalledExactlyOnceWith("c-1", {
        ...SENT,
        issuedOn: "2026-11-04",
      });
    });

    it("cada error va bajo su campo", async () => {
      const user = userEvent.setup();
      await show(PAID);
      await fillPpd(user);
      await user.click(submit());
      expect(screen.getByText("Elige por qué la otra factura es a crédito.")).toBeVisible();
      expect(replaces()).toHaveFocus();
      await user.click(replaces());
      put(oldUuid(), PPD.toLowerCase());
      put(oldDate(), "2026-11-02");
      await user.click(submit());
      expect(oldUuid()).toHaveAccessibleDescription(
        /Ese folio es de otra factura de este cobro\. Escribe el de la factura de contado\.$/,
      );
      expect(oldDate()).toHaveAccessibleDescription(new RegExp(`${L8.replace(/[.]/g, "\\.")}$`));
      expect(oldCheck()).toHaveAccessibleDescription(
        "Confirma que revisaste los XML y que tienes el acuse.",
      );
      expect(oldUuid()).toHaveFocus();
      put(oldUuid(), "");
      put(oldDate(), "2026-11-19");
      await user.click(submit());
      expect(oldUuid()).toHaveAccessibleDescription(
        /Escribe el folio fiscal completo, con guiones\.$/,
      );
      expect(oldDate()).toHaveAccessibleDescription(new RegExp(L7));
      expect(closeExternal).not.toHaveBeenCalled();
    });

    it("al cambiar la respuesta, lo de la otra se borra y no se envía", async () => {
      const user = userEvent.setup();
      await show(PAID);
      await fillPpd(user);
      await user.click(replaces());
      put(oldUuid(), OLD_PUE);
      put(oldDate(), "2026-10-29");
      await user.click(oldCheck());
      await user.click(other());
      await user.click(keep());
      await user.click(replaces());
      expect(oldUuid()).toHaveValue("");
      expect(oldDate()).toHaveValue("");
      expect(oldCheck()).not.toBeChecked();
      await user.click(other());
      expect(keep()).not.toBeChecked();
      await user.click(keep());
      await user.click(submit());
      expect(closeExternal).toHaveBeenCalledExactlyOnceWith("c-1", {
        ...SENT,
        ppdAfterPayment: { case: "other" },
      });
    });

    it("al cambiar la fecha, la respuesta que ya no aplica se borra", async () => {
      const user = userEvent.setup();
      await show(PAID);
      await fillPpd(user, "2026-11-05");
      await user.click(screen.getByRole("radio", { name: "Se emitió antes del pago" }));
      put(issuedOn(), "2026-11-12");
      expect(replaces()).not.toBeChecked();
      await user.click(submit());
      expect(screen.getByText("Elige por qué la otra factura es a crédito.")).toBeVisible();
      put(issuedOn(), "2026-11-04");
      await user.click(submit());
      expect(closeExternal).toHaveBeenCalledExactlyOnceWith("c-1", {
        ...SENT,
        issuedOn: "2026-11-04",
      });
    });
  });

  describe("complemento de ese pago", () => {
    it.each([
      ["vence hoy", 0, K13],
      ["vencido", -1, K13_OVERDUE],
    ])("plazo: %s", async (_name, daysLeft, text) => {
      const user = userEvent.setup();
      await show({ ...PAID, daysLeft });
      await user.click(ppd());
      expect(screen.getByText(text)).toBeInTheDocument();
    });

    it.each([
      [
        "con responsable",
        {},
        "Ese pago ya tiene un complemento pendiente, a cargo de Laura Ortiz. Esta factura se suma a ese pendiente y el responsable no cambia.",
      ],
      [
        "falta confirmar quién lo hace",
        { responsibleAssumed: true },
        "Ese pago ya tiene un complemento pendiente y falta confirmar quién lo hace. Una factura hecha por fuera la cerró Laura Ortiz. Esta factura se suma a ese pendiente.",
      ],
      [
        "falta confirmar y el usuario ya no existe",
        { responsibleAssumed: true, responsibleName: null },
        "Ese pago ya tiene un complemento pendiente y falta confirmar quién lo hace. Esta factura se suma a ese pendiente.",
      ],
    ])("se suma a un pendiente, %s: no pide responsable ni lo envía", async (_name, over, text) => {
      const user = userEvent.setup();
      await show({ ...PAID, depositGroups: [pending(over)] });
      await user.click(ppd());
      put(responsible(), "Julia Campos");
      await user.type(receiver(), "TEC000000XX");
      expect(responsible()).toHaveValue("Julia Campos");
      await user.type(receiver(), "1");
      expect(screen.getByText(text)).toBeInTheDocument();
      expect(screen.queryByLabelText("Quién hará el complemento de pago")).toBeNull();
      expect(screen.getByText(K13)).toBeInTheDocument();
      put(uuid(), PPD);
      put(issuedOn(), "2026-11-04");
      await common(user);
      await user.click(submit());
      expect(closeExternal).toHaveBeenCalledExactlyOnceWith("c-1", {
        ...SENT,
        issuedOn: "2026-11-04",
        responsibleName: null,
      });
    });

    it("con otro RFC vuelve a pedir el responsable, vacío", async () => {
      const user = userEvent.setup();
      await show({ ...PAID, depositGroups: [pending()] });
      await user.click(ppd());
      await user.type(receiver(), RFC);
      expect(screen.queryByLabelText("Quién hará el complemento de pago")).toBeNull();
      await user.clear(receiver());
      await user.type(receiver(), "XEX000000XX9");
      expect(responsible()).toHaveValue("");
      expect(
        screen.getByText(
          "Este RFC no es el actual de la cuenta, TEC000000XX1. Compáralo con la factura. Puedes seguir si es el del cliente que recibió este servicio, aunque la cuenta tenga hoy otro RFC. Si es de otra persona o empresa, no cierres: consulta a tu contador.",
        ),
      ).toBeInTheDocument();
    });

    it("se suma a un pendiente y el de la consola está cancelado: segundo párrafo del aviso", async () => {
      const user = userEvent.setup();
      await show({
        ...PAID,
        depositGroups: [
          {
            ...pending(),
            ours: {
              cfdiId: "k-1",
              state: "cancelled",
              uuid: REP,
              amountCents: 719200,
              coveredFolios: [],
              canCoexist: false,
            },
          },
        ],
      });
      await user.click(ppd());
      expect(screen.queryByText(K13H)).toBeNull();
      await user.type(receiver(), RFC);
      expect(screen.getByText(K13H).closest('[role="alert"]')).toHaveTextContent(/^Este cobro ya se pagó/);
    });

    it("quizá la misma transferencia pagó otro cobro", async () => {
      const user = userEvent.setup();
      await show({ ...PAID, possibleSameDepositFolios: ["TLXC-2611-0020"] });
      await user.click(ppd());
      expect(
        screen.getByText(
          "Revisa si este pago llegó en la misma transferencia que TLXC-2611-0020. Si es así, lleva un solo complemento: no cierres todavía y consulta a tu contador.",
        ),
      ).toBeInTheDocument();
      await user.click(pue());
      expect(screen.queryByText(/^Revisa si este pago llegó/)).toBeNull();
    });

    it("el pago es de otro año que la otra factura", async () => {
      vi.setSystemTime(new Date("2027-01-04T18:00:00.000Z"));
      await show({ ...PAID, charge: { ...PAID.charge, paidOn: "2026-12-30" } });
      put(issuedOn(), "2027-01-02");
      expect(
        screen.getByText(
          "Esta factura cruza de año: el pago es de 2026 y la otra factura es de 2027. Avisa a quien presenta tus declaraciones y al cliente: puede afectar su deducción.",
        ),
      ).toBeInTheDocument();
      put(issuedOn(), "2026-12-31");
      expect(screen.queryByText(/^Esta factura cruza de año/)).toBeNull();
    });
  });

  it.each([
    ["sin pagar", OPEN],
    ["y el pago también es de otro año", { ...PAID, charge: { ...PAID.charge, paidOn: "2025-12-30" } }],
  ])("la anterior es de otro año que la otra factura, %s", async (_name, preview) => {
    vi.setSystemTime(new Date("2027-01-04T18:00:00.000Z"));
    await show({ ...preview, originalIssuedOn: "2026-12-31" });
    put(issuedOn(), "2027-01-02");
    expect(
      screen.getByText(
        "Esta factura cruza de año: la anterior es de 2026 y la otra factura es de 2027. Avisa a quien presenta tus declaraciones y al cliente: puede afectar su deducción.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/el pago es de 2025/)).toBeNull();
    put(issuedOn(), "2026-12-31");
    expect(screen.queryByText(/la anterior es de/)).toBeNull();
  });

  it("al cambiar de método, lo que ya no aplica se borra y no se envía", async () => {
    const user = userEvent.setup();
    await show();
    put(uuid(), PPD);
    put(issuedOn(), "2026-11-12");
    await user.click(ppd());
    await user.type(receiver(), RFC);
    put(responsible(), "Julia Campos");
    await user.click(pue());
    expect(pue()).toHaveFocus();
    await choose(user, "03 · Transferencia electrónica");
    await user.click(ppd());
    expect(receiver()).toHaveValue("");
    expect(responsible()).toHaveValue("");
    await user.click(pue());
    expect(form()).not.toHaveTextContent("03 · Transferencia");
    await common(user);
    await user.click(submit());
    expect(screen.getByText("Elige la forma de pago.")).toBeVisible();
    expect(form()).toHaveFocus();
    expect(closeExternal).not.toHaveBeenCalled();
  });

  it("sin llenar nada: cada error enlazado y el foco en el primero", async () => {
    const user = userEvent.setup();
    await show();
    await user.click(submit());
    expect(uuid()).toHaveFocus();
    expect(uuid()).toHaveAccessibleDescription("Escribe el folio fiscal completo, con guiones.");
    expect(issuedOn()).toHaveAccessibleDescription(new RegExp(`${L7}$`));
    expect(screen.getByText("Elige si la otra factura es de contado o a crédito.")).toBeVisible();
    expect(files()).toHaveAccessibleDescription(
      /Escribe dónde guardaste los archivos, de 5 a 200 caracteres\.$/,
    );
    expect(reason()).toHaveAccessibleDescription("Escribe el motivo, de 10 a 500 caracteres.");
    expect(satCheck()).toHaveAccessibleDescription(
      "Comprueba en el SAT la otra factura antes de cerrar.",
    );
    expect(check()).toHaveAccessibleDescription(
      "Confirma que entiendes que esta factura no se podrá timbrar.",
    );
    await user.click(ppd());
    await user.click(submit());
    expect(receiver()).toHaveAccessibleDescription(
      /Escribe el RFC completo, de 12 o 13 caracteres, como aparece en la factura\.$/,
    );
    expect(responsible()).toHaveAccessibleDescription(new RegExp(`${K11}$`));
    put(issuedOn(), "2026-11-19");
    expect(issuedOn()).toHaveAccessibleDescription(new RegExp(`${L7}$`));
  });

  describe("cierre", () => {
    it.each([
      [1, "Había una nota de crédito pendiente y se descartó. Pide a tu contador que la haga a mano."],
      [2, "Había 2 notas de crédito pendientes y se descartaron. Pide a tu contador que las haga a mano."],
    ])("si descartó %i nota(s), también lo dice", async (creditNotesDiscarded, text) => {
      closeExternal.mockResolvedValue({ ...CLOSED, creditNotesDiscarded });
      const user = userEvent.setup();
      await show();
      await fillPue(user);
      await user.click(submit());
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ description: `El cobro sigue por cobrar. ${text}` }),
      );
    });

    it.each([
      [
        "vencido",
        { daysLeft: -2 },
        "El cobro sigue pagado. Julia Campos debe hacer el complemento a mano cuanto antes: el plazo venció el 5 dic 2026. Si ya se hizo, no hagas otro: captura su folio.",
      ],
      [
        "falta confirmar quién",
        { responsibleAssumed: true },
        "El cobro sigue pagado. Del complemento, falta confirmar quién lo hace. Se hace a mano, a más tardar el 5 dic 2026. Si ya se hizo, no hagas otro: captura su folio.",
      ],
      [
        "falta confirmar quién, vencido y usuario borrado",
        { responsibleAssumed: true, responsibleName: null, daysLeft: -1 },
        "El cobro sigue pagado. Del complemento, falta confirmar quién lo hace. Se hace a mano cuanto antes: el plazo venció el 5 dic 2026. Si ya se hizo, no hagas otro: captura su folio.",
      ],
    ])("a crédito y pagado, %s", async (_name, over, text) => {
      closeExternal.mockResolvedValue({
        ...CLOSED,
        externalComplement: { ...PENDING_RECORD, ...over },
        cancelledComplementUuids: [REP],
      });
      const user = userEvent.setup();
      await show(PAID);
      await fillPpd(user, "2026-11-04");
      await user.click(submit());
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ description: `${text} ${K13H}` }),
      );
    });

    it("pagado y de contado: solo el título", async () => {
      const user = userEvent.setup();
      await show(PAID);
      await fillPue(user, "2026-11-04");
      expect(screen.queryByText(/^Esta factura solo sirve/)).toBeNull();
      await user.click(submit());
      expect(toast).toHaveBeenCalledExactlyOnceWith({
        title: "Factura cerrada sin timbrar",
        variant: "success",
      });
    });

    it("doble clic: un solo envío, y mientras tanto no se cierra", async () => {
      let finish!: (value: unknown) => void;
      closeExternal.mockReturnValue(new Promise((resolve) => (finish = resolve)));
      const user = userEvent.setup();
      const { onOpenChange } = await show();
      await fillPpd(user);
      await user.dblClick(submit());
      await waitFor(() => expect(submit()).toHaveTextContent("Cerrando…"));
      expect(submit()).toBeDisabled();
      expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
      await user.keyboard("{Escape}");
      expect(onOpenChange).not.toHaveBeenCalled();
      finish(CLOSED);
      await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
      expect(closeExternal).toHaveBeenCalledTimes(1);
    });
  });

  describe("rechazos", () => {
    const TERM = { deadline: "2026-12-05", days_left: 17 };
    const stamped = (over: Record<string, unknown> = {}, more: Record<string, unknown> = {}) => ({
      complements: [
        {
          cfdi_id: "k-1",
          uuid: REP,
          state: "stamped",
          points_to_cancelled_original: false,
          sat_status: "valid",
          ...over,
        },
      ],
      ...TERM,
      ...more,
    });
    const K13D =
      "No se puede cerrar con esta factura: la consola ya emitió un complemento de ese pago y no la incluye. No hagas otro por separado: consulta a tu contador cómo corregirlo. Mientras tanto, la factura del cobro sigue detenida aquí y no se timbrará.";
    const K13D4 = (state: string, term = "es") =>
      `El SAT muestra hoy el complemento ${REP} ${state}. Si ya pediste cancelarlo, espera a que el SAT lo muestre «Cancelado» y vuelve a intentar el cierre. El plazo del complemento no cambia por esperar: ${term} el 5 dic 2026. Si el cliente rechazó la cancelación o no puedes esperar, consulta a tu contador.`;
    const STAMPED = "SAAS_CFDI_DEPOSIT_COMPLEMENT_STAMPED";

    it.each<[string, number, string, Record<string, unknown> | undefined, RegExp | string]>([
      ["H1", 409, "SAAS_CFDI_NOT_HELD_SUBSTITUTE", undefined, "Solo se puede cerrar una factura sustituta que esté detenida. Actualiza la página y revisa su estado."],
      ["H2", 409, "SAAS_CFDI_EXTERNAL_CHARGE_INACTIVE", undefined, "Este cobro ya no está activo. Su factura no se puede cerrar así."],
      ["K13b", 409, "SAAS_CFDI_EXTERNAL_PUE_NOT_MATCHING", { reason: "month" }, "El pago no coincide con el mes o la forma de esta factura de contado. Tiene que sustituirse antes de cerrar. Consulta a tu contador."],
      ["K15e", 503, "SAAS_PAYMENT_ISSUER_UNKNOWN", undefined, "No se cerró la factura: la consola no pudo leer qué RFC emitió otra factura de ese pago. Inténtalo más tarde; si sigue igual, avisa a soporte técnico."],
      ["K13d", 409, STAMPED, stamped({ points_to_cancelled_original: true }, { exit: "single_complement" }), `${K13D}${K13D4("vigente")}`],
      ["K13d-1", 409, STAMPED, stamped({ sat_status: "in_process" }, { exit: "single_complement", days_left: -1 }), `No se puede cerrar con esta factura: la consola ya emitió un complemento de ese pago, ${REP}, y no la incluye. Si ya se hizo otro a mano, no canceles ninguno y consulta a tu contador. Si no, hace falta uno nuevo con todas las facturas a crédito del mismo RFC que cubrió ese pago y con la fecha real del pago, que sustituya al de la consola (relación 04). Después se cancela el de la consola con motivo 01 y el folio del nuevo. Consulta antes a tu contador. Cuando el SAT lo muestre «Cancelado», vuelve a esta hoja con el folio del nuevo. Mientras tanto, la factura del cobro sigue detenida aquí y no se timbrará.${K13D4("en proceso de cancelación", "venció")}`],
      ["K13d-2", 409, STAMPED, stamped({}, { exit: "replace_with_pue" }), `No se puede cerrar con esta factura: la consola ya emitió un complemento de ese pago, ${REP}, y no la incluye. No hagas otro por separado. Como esta factura se hizo después del pago, lo normal es sustituirla por una de contado con la forma real del pago (relación 04), cancelar la de crédito con motivo 01 y el folio de la nueva, y cerrar con la de contado. Así el complemento de la consola no cambia. Consulta antes a tu contador.${K13D4("vigente")}`],
      ["K13d-5", 409, STAMPED, stamped({ sat_status: "unconfirmed" }, { exit: "single_complement" }), `Todavía no se puede cerrar: la consola no pudo confirmar en el SAT si el complemento de ese pago, ${REP}, sigue vigente. No hagas otro a mano por ahora. Inténtalo más tarde; si sigue igual, avisa a soporte técnico. El plazo del complemento es el 5 dic 2026: si no puedes esperar, consulta a tu contador.`],
      ["K13e", 409, "SAAS_CFDI_DEPOSIT_COMPLEMENT_UNCONFIRMED", stamped({ uuid: null, state: "unconfirmed", sat_status: null }), "Todavía no se puede cerrar: la consola envió a timbrar un complemento de ese pago y aún no sabe si se timbró. No hagas otro a mano. Inténtalo más tarde; si sigue igual, avisa a soporte técnico."],
      ["K13f", 409, STAMPED, stamped({ state: "cancel_in_progress", sat_status: null }, { days_left: -3 }), "Todavía no se puede cerrar: el complemento que la consola emitió para ese pago está en proceso de cancelación. No hagas otro a mano por ahora. Inténtalo de nuevo cuando la consola lo muestre cancelado. El plazo del complemento venció el 5 dic 2026: si no puedes esperar, consulta a tu contador."],
      ["K13g", 409, STAMPED, stamped({ state: "cancel_rejected", sat_status: null }), "No se puede cerrar con esta factura: se rechazó la cancelación del complemento que la consola emitió para ese pago, y sigue vigente. No hagas otro por separado: consulta a tu contador."],
      ["K13j", 409, "SAAS_CFDI_DEPOSIT_EXTERNAL_COMPLEMENT_CAPTURED", { external_complement_id: "r-1", folio: REP }, new RegExp(`^Todavía no se puede cerrar: el complemento a mano de ese pago ya tiene folio, ${REP}\\. .* no hagas otro solo para ella\\. Primero se emite uno nuevo`)],
      ["K15c", 409, "SAAS_CFDI_DEPOSIT_MULTIPLE_ISSUERS", { folios: ["TLXC-1", "TLXC-2"], ...TERM }, "No se puede cerrar con esta factura: ese pago también cubrió facturas de otro emisor, TLXC-1 y TLXC-2. El complemento lo hace quien recibió el dinero. Revisa en qué cuenta entró el pago y consulta a tu contador antes de hacerlo: el plazo es el 5 dic 2026. Mientras tanto, la factura del cobro sigue detenida aquí y no se timbrará."],
      ["K15c vencido", 409, "SAAS_CFDI_DEPOSIT_MULTIPLE_ISSUERS", { folios: ["TLXC-1"], ...TERM, days_left: -1 }, /, TLXC-1\. .* antes de hacerlo: el plazo venció el 5 dic 2026\. /],
      ["K28", 409, "SAAS_CFDI_DEPOSIT_INVOICE_UNCONFIRMED", { reason: "no_response" }, "Todavía no se puede cerrar: otra factura de ese pago se envió a timbrar y la consola aún no sabe si se timbró. No hagas el complemento a mano todavía. Inténtalo más tarde; si sigue igual, avisa a soporte técnico."],
      ["K15d", 422, "SAAS_CFDI_EXTERNAL_ISSUER_MISMATCH", undefined, "No se cerró la factura: cambió el RFC del emisor que muestra esta hoja. Actualiza la página, compáralo con el XML de la otra factura y vuelve a intentarlo."],
      ["K15b", 503, "SAAS_CFDI_ORIGINAL_ISSUER_UNREADABLE", undefined, K15B],
      ["K25", 409, "SAAS_CHARGE_IN_FLIGHT", { status: "succeeded", attempt_id: "t-1", attempt_no: 1, gateway_payment_id: "pi_1" }, "Todavía no se puede cerrar: hay un cobro con tarjeta en curso. Espera a que se confirme. Después actualiza la página, revisa si el cobro ya aparece pagado y vuelve a intentarlo."],
      ["K26", 409, "SAAS_CHARGE_IN_FLIGHT", { status: "requires_action", attempt_id: "t-1", attempt_no: 1, gateway_payment_id: "pi_1" }, "Todavía no se puede cerrar: hay un cobro con tarjeta que el cliente debe autorizar con su banco. Espera a que lo autorice o a que ese intento termine, actualiza la página y vuelve a intentarlo."],
      ["otro código, texto del API", 409, "SAAS_CFDI_ALREADY_CLOSED", undefined, "Mensaje del api"],
    ])("%s", async (_id, status, code, details, text) => {
      const message = code === STAMPED ? K13D : "Mensaje del api";
      closeExternal.mockRejectedValue(new ApiError(message, status, code, details));
      const user = userEvent.setup();
      const { onOpenChange } = await show(PAID);
      await fillPpd(user, "2026-11-04");
      await user.click(submit());
      const alert = await waitFor(() => {
        const box = document.activeElement!.querySelector('[role="alert"]');
        expect(box).not.toBeNull();
        return box!;
      });
      expect(alert).toHaveTextContent(typeof text === "string" ? new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) : text);
      expect(uuid()).toHaveValue(` ${PPD} `);
      expect(onOpenChange).not.toHaveBeenCalled();
    });

    // La API también manda el que se envió a timbrar sin respuesta y el que el SAT acaba de cancelar.
    it.each([
      ["sin folio todavía", { cfdi_id: "k-0", uuid: null, state: "unconfirmed", sat_status: null }],
      ["ya cancelado en el SAT", { cfdi_id: "k-0", uuid: OLD_PUE, state: "stamped", sat_status: "cancelled" }],
    ])("con otro complemento %s: habla del que impide cerrar", async (_name, first) => {
      const details = stamped({}, { exit: "single_complement", saved: true });
      closeExternal.mockRejectedValue(
        new ApiError(K13D, 409, STAMPED, {
          ...details,
          complements: [{ points_to_cancelled_original: true, ...first }, ...details.complements],
        }),
      );
      const user = userEvent.setup();
      await show(PAID);
      await fillPpd(user, "2026-11-04");
      await user.click(submit());
      const alert = (await screen.findByText(/^No se puede cerrar con esta factura/)).closest('[role="alert"]');
      expect(alert).toHaveTextContent(`la consola ya emitió un complemento de ese pago, ${REP}, y no la incluye`);
      expect(alert).toHaveTextContent(`El SAT muestra hoy el complemento ${REP} vigente.`);
      expect(alert).not.toHaveTextContent(K13D);
    });

    it("complemento a mano con folio, si la otra se hizo después del pago", async () => {
      closeExternal.mockRejectedValue(
        new ApiError("x", 409, "SAAS_CFDI_DEPOSIT_EXTERNAL_COMPLEMENT_CAPTURED", {
          external_complement_id: "r-1",
          folio: REP,
        }),
      );
      const user = userEvent.setup();
      await show(PAID);
      await fillPpd(user);
      await user.click(other());
      await user.click(keep());
      await user.click(submit());
      expect(
        await screen.findByText(
          /ya tiene folio, E5E5.* Como se hizo después del pago, lo normal es sustituirla por una de contado/,
        ),
      ).toBeInTheDocument();
    });

    it("al enviar ya no es el propietario", async () => {
      closeExternal.mockRejectedValue(roleForbidden());
      const user = userEvent.setup();
      await show();
      await fillPpd(user);
      await user.click(submit());
      expect(await screen.findByText(OWNER_ONLY)).toBeInTheDocument();
    });

    it("sin respuesta de la red: no afirma el resultado", async () => {
      closeExternal.mockRejectedValue(new ApiError("Network", 0, "NETWORK_ERROR"));
      const user = userEvent.setup();
      await show();
      await fillPpd(user);
      await user.click(submit());
      expect(await screen.findByText(UNCONFIRMED_REQUEST_COPY.description)).toBeInTheDocument();
    });

    it("los cobros de ese pago cambiaron: lo dice, vuelve a leer y conserva lo capturado", async () => {
      closeExternal.mockRejectedValue(new ApiError("x", 409, "SAAS_CFDI_DEPOSIT_CHANGED"));
      const user = userEvent.setup();
      await show(PAID);
      await fillPpd(user, "2026-11-04");
      getExternalClose.mockResolvedValue({ ...PAID, depositGroups: [pending()] });
      await user.click(submit());
      expect(
        await screen.findByText(
          "No se cerró la factura: los cobros de ese pago cambiaron mientras la cerrabas. Actualiza la página, revisa los datos y vuelve a intentarlo.",
        ),
      ).toBeInTheDocument();
      expect(await screen.findByText(/^Ese pago ya tiene un complemento pendiente/)).toBeVisible();
      expect(getExternalClose).toHaveBeenCalledTimes(2);
      expect(uuid()).toHaveValue(` ${PPD} `);
    });

    it("el pendiente ya no existe: vuelve a leer y pide el responsable con su error", async () => {
      closeExternal.mockRejectedValue(
        new ApiError("x", 422, "SAAS_CFDI_EXTERNAL_RESPONSIBLE_REQUIRED"),
      );
      const user = userEvent.setup();
      await show({ ...PAID, depositGroups: [pending()] });
      await user.click(ppd());
      await user.type(receiver(), RFC);
      await fillRest(user);
      getExternalClose.mockResolvedValue(PAID);
      await user.click(submit());
      await waitFor(() => expect(responsible()).toHaveFocus());
      expect(responsible()).toHaveAccessibleDescription(new RegExp(`${K11}$`));
    });

    it("se pagó mientras tanto: vuelve a leer y pregunta por qué es a crédito", async () => {
      closeExternal.mockRejectedValue(
        new ApiError("x", 422, "SAAS_CFDI_EXTERNAL_PPD_CASE_REQUIRED", {
          paid_on: "2026-11-05",
          issued_on: "2026-11-12",
          same_day: false,
        }),
      );
      const user = userEvent.setup();
      await show();
      await fillPpd(user);
      getExternalClose.mockResolvedValue(PAID);
      await user.click(submit());
      await waitFor(() => expect(replaces()).toHaveFocus());
      expect(screen.getByText("Elige por qué la otra factura es a crédito.")).toBeVisible();
    });

    it("RFC inválido y datos con error: van a su campo", async () => {
      closeExternal.mockRejectedValueOnce(
        new ApiError("x", 422, "SAAS_CFDI_EXTERNAL_RECEIVER_RFC_INVALID"),
      );
      const user = userEvent.setup();
      await show();
      await fillPpd(user);
      await user.click(submit());
      await waitFor(() => expect(receiver()).toHaveFocus());
      closeExternal.mockRejectedValueOnce(
        new ApiError("Datos inválidos", 400, "VALIDATION_ERROR", {
          files_ref: ["x"],
          issued_on: ["x"],
        }),
      );
      await user.click(submit());
      await waitFor(() => expect(issuedOn()).toHaveFocus());
      expect(issuedOn()).toHaveAccessibleDescription(new RegExp(`${L7}$`));
      expect(files()).toBeInvalid();
    });

    it.each([
      ["replaced_pue_paid_in_month", oldDate, L8],
      ["replaced_pue_after_payment", oldDate, L8],
      [
        "replaced_pue_cancel_receipt_unconfirmed",
        oldCheck,
        "Confirma que revisaste los XML y que tienes el acuse.",
      ],
    ])("caso inválido, %s: el error va bajo su campo", async (invalid, field, text) => {
      closeExternal.mockRejectedValue(
        new ApiError("Mensaje del api", 422, "SAAS_CFDI_EXTERNAL_PPD_CASE_INVALID", {
          case: "replaces_unpaid_pue",
          reason: invalid,
        }),
      );
      const user = userEvent.setup();
      await show(PAID);
      await fillPpd(user);
      await user.click(replaces());
      put(oldUuid(), OLD_PUE);
      put(oldDate(), "2026-10-29");
      await user.click(oldCheck());
      await user.click(submit());
      await waitFor(() => expect(field()).toHaveFocus());
      expect(screen.getByText(text)).toBeVisible();
      expect(screen.queryByText("Mensaje del api")).toBeNull();
    });

    it.each(["not_same_day", "not_applicable"])(
      "caso inválido, %s: el pago cambió; lo dice con el texto aprobado y vuelve a leer",
      async (invalid) => {
        closeExternal.mockRejectedValue(
          new ApiError("Mensaje del api", 422, "SAAS_CFDI_EXTERNAL_PPD_CASE_INVALID", {
            reason: invalid,
          }),
        );
        const user = userEvent.setup();
        await show(PAID);
        await fillPpd(user);
        await user.click(other());
        await user.click(keep());
        await user.click(submit());
        expect(
          await screen.findByText(/^No se cerró la factura: los cobros de ese pago cambiaron/),
        ).toBeInTheDocument();
        expect(screen.queryByText("Mensaje del api")).toBeNull();
        await waitFor(() => expect(getExternalClose).toHaveBeenCalledTimes(2));
        await waitFor(() => expect(other()).not.toBeChecked());
      },
    );

    it("folio de la otra factura en uso: el mensaje va en ese campo", async () => {
      const message = "Ese folio fiscal ya es de otra factura. Revísalo.";
      closeExternal.mockRejectedValue(
        new ApiError(message, 409, "SAAS_CFDI_EXTERNAL_UUID_IN_USE", { field: "external_uuid" }),
      );
      const user = userEvent.setup();
      await show(PAID);
      await fillPpd(user, "2026-11-04");
      await user.click(submit());
      await waitFor(() => expect(uuid()).toHaveFocus());
      expect(uuid()).toBeInvalid();
      expect(uuid()).toHaveAccessibleDescription(new RegExp(`${message}$`));
      expect(screen.getAllByText(message)).toHaveLength(1);
    });

    it("folio de la de contado repetido: su error va en ese campo", async () => {
      closeExternal.mockRejectedValueOnce(
        new ApiError("Ese folio fiscal ya es de otra factura. Revísalo.", 409, "SAAS_CFDI_EXTERNAL_UUID_IN_USE", {
          field: "ppd_after_payment.replaced_pue_uuid",
          same_charge: true,
        }),
      );
      const user = userEvent.setup();
      await show(PAID);
      await fillPpd(user);
      await user.click(replaces());
      put(oldUuid(), OLD_PUE);
      put(oldDate(), "2026-10-29");
      await user.click(oldCheck());
      await user.click(submit());
      await waitFor(() => expect(oldUuid()).toHaveFocus());
      expect(oldUuid()).toHaveAccessibleDescription(
        /Ese folio es de otra factura de este cobro\. Escribe el de la factura de contado\.$/,
      );
      closeExternal.mockRejectedValueOnce(
        new ApiError("Ese folio fiscal ya es de otra factura. Revísalo.", 409, "SAAS_CFDI_EXTERNAL_UUID_IN_USE", {
          field: "ppd_after_payment.replaced_pue_uuid",
          same_charge: false,
        }),
      );
      await user.click(submit());
      await waitFor(() =>
        expect(oldUuid()).toHaveAccessibleDescription(
          /Ese folio ya está guardado en otro cobro\. Escribe el de la factura de contado de este cobro\.$/,
        ),
      );
    });

    it("la API pide una casilla que quedó sin marcar: su error va en ella", async () => {
      closeExternal.mockRejectedValue(
        new ApiError("Datos inválidos", 400, "VALIDATION_ERROR", {
          "ppd_after_payment.conserve_confirmed": ["x"],
        }),
      );
      const user = userEvent.setup();
      await show(PAID);
      await fillPpd(user);
      await user.click(other());
      await user.click(keep());
      await user.click(submit());
      await waitFor(() => expect(keep()).toHaveFocus());
      expect(keep()).toBeInvalid();
    });
  });

  it("si cambia el emisor que se muestra, hay que comprobarlo otra vez", async () => {
    const user = userEvent.setup();
    const { client } = await show();
    await user.click(satCheck());
    getExternalClose.mockResolvedValue({ ...OPEN, originalIssuerRfc: "OTR000000XX3" });
    await client.invalidateQueries();
    expect(await screen.findByText(/el emisor es OTR000000XX3/)).toBeInTheDocument();
    expect(satCheck()).not.toBeChecked();
  });

  async function fillRest(user: User) {
    put(uuid(), PPD);
    put(issuedOn(), "2026-11-04");
    await common(user);
  }
});
