import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type {
  PlatformExternalCloseDepositGroup,
  PlatformExternalClosePreview,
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
const RFC_FIELD = "RFC del cliente en la otra factura";
const WHO = "Quién hará el complemento de pago";
const C_UUID = "Folio fiscal (UUID) del complemento";
const C_DATE = "Fecha de emisión del complemento";
const C_AMOUNT = "Monto del pago en el complemento";
const C_WHO = "Quién hizo el complemento";
const C_FILES = "Dónde están el XML y el PDF del complemento";

const OTHER = "D4D4D4D4-4444-4444-8444-000000000004";
const OURS = "E5E5E5E5-5555-4555-8555-000000000005";
const MANUAL = "F6F6F6F6-6666-4666-8666-000000000006";
const RFC = "TEC000000XX1";

type Ours = NonNullable<PlatformExternalCloseDepositGroup["ours"]>;
const group = (
  ours: Partial<Ours> = {},
  over: Partial<PlatformExternalCloseDepositGroup> = {},
): PlatformExternalCloseDepositGroup => ({
  receiverRfc: RFC,
  otherCreditFolios: ["TLXC-2611-0018"],
  otherCreditLatestIssuedOn: "2026-11-13",
  creditPaidCents: 1438400,
  ours: {
    cfdiId: "k-1",
    state: "stamped",
    uuid: OURS,
    amountCents: 719200,
    coveredFolios: ["TLXC-2611-0018"],
    canCoexist: true,
    ...ours,
  },
  external: null,
  ...over,
});
const paid = (
  ...depositGroups: PlatformExternalCloseDepositGroup[]
): PlatformExternalClosePreview => ({
  charge: { status: "paid", amountCents: 719200, amountDueCents: 0, paidOn: "2026-11-05" },
  deadline: "2026-12-05",
  daysLeft: 17,
  originalIssuerRfc: "EEM000000XX2",
  originalIssuedOn: null,
  accountRfc: RFC,
  depositGroups,
  possibleSameDepositFolios: [],
});
const CANCELLED = group({ state: "cancelled", canCoexist: false });
const A = paid(CANCELLED);
const A_ALONE = paid({
  ...CANCELLED,
  otherCreditFolios: [],
  otherCreditLatestIssuedOn: null,
});
const B = paid(group());

const QUESTION =
  "¿Ya hay un complemento hecho a mano que incluye la otra factura?";
const question = () => screen.findByRole("group", { name: QUESTION });
const yes = () => radio("Sí, ya se hizo");
const no = () => radio("No, todavía no se hace");
const M2E = "Elige si ya hay un complemento que incluye la otra factura.";
const K13A =
  "Este cobro ya se pagó el 5 nov 2026. Su complemento se hace a mano, a más tardar el 5 dic 2026, y debe incluir todas las facturas a crédito del mismo RFC que cubrió ese pago. La consola no lo emitirá para ninguna de ellas. Si ya se hizo uno con todas, no hagas otro: elige «Sí, ya se hizo». Si le falta alguna, no cierres y consulta a tu contador.";
const M10B =
  "Revisé hoy en el SAT que el complemento hecho a mano está vigente. En su XML revisé que el emisor y el cliente son los de la otra factura; que incluye esa factura, con su importe, la fecha y la forma reales del pago, y que no incluye las que ya cubre el de la consola.";
const M10A =
  "Revisé hoy en el SAT que el complemento está vigente. En su XML revisé que el emisor y el cliente son los de la otra factura, y que incluye esa factura y las demás a crédito del mismo RFC que cubrió ese pago, con sus importes, la fecha y la forma reales del pago.";
const M10A1 =
  "Revisé hoy en el SAT que el complemento está vigente. En su XML revisé que el emisor y el cliente son los de la otra factura, y que incluye esa factura, con su importe, la fecha y la forma reales del pago.";
const M12S =
  "Con el de la consola suma $14,384.00: cuadra con lo pagado de estas facturas.";
const M12D =
  "Los dos suman $14,383.99, pero de estas facturas se pagó $14,384.00. Revisa el monto en el XML.";
const M12D2 =
  "Si el hecho a mano incluye todas las facturas y sustituye al de la consola (relación 04), vuelve cuando el SAT muestre «Cancelado» el de la consola. En otro caso, o si el cliente rechazó la cancelación, no cierres ni canceles ninguno: consulta a tu contador.";
const M13C = `No se cerró la factura: el complemento de la consola, ${OURS}, ya está cancelado en el SAT. No canceles el hecho a mano. Revisa que incluya todas las facturas de ese pago y vuelve a responder la pregunta, más abajo. Si le falta alguna, no cierres y consulta a tu contador.`;
const M13P = `No se cerró la factura: el SAT muestra en proceso de cancelación el complemento de la consola, ${OURS}. Para conservar los dos, ambos deben estar vigentes. No canceles el hecho a mano y consulta a tu contador antes de seguir.`;
const K13DP = `No se cerró la factura: la consola ya emitió un complemento de ese pago, ${OURS}, y no incluye la otra factura. No canceles ninguno. Responde más abajo si ya hay otro hecho a mano.`;
const N4 = `No se pudo comprobar en el SAT si el complemento de la consola, ${OURS}, sigue vigente. Si sabes que ya se canceló, no sigas: reintenta más tarde. Si no, puedes seguir; al cerrar se comprueba otra vez.`;
const DONE = {
  creditNotesDiscarded: 0,
  externalComplement: null,
  cancelledComplementUuids: [],
};

const alertBox = async () =>
  waitFor(() => {
    const box = document.activeElement!.querySelector('[role="alert"]');
    expect(box).not.toBeNull();
    return box!;
  });

/** A crédito y anterior al pago: sin «¿Por qué es a crédito?». */
async function start(user: User, date = "2026-11-04") {
  put(UUID, OTHER);
  put(DATE, date);
  await user.click(radio(/^A crédito/));
  put(RFC_FIELD, RFC);
}
async function finish(user: User) {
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
async function fillDone(user: User, check: string, amount?: string) {
  await user.click(yes());
  put(C_UUID, ` ${MANUAL} `);
  put(C_DATE, "2026-11-13");
  if (amount) put(C_AMOUNT, amount);
  put(C_WHO, " Julia Campos ");
  put(C_FILES, " Carpeta de complementos ");
  await user.click(field(check));
}

describe("OpsCloseExternalCfdiSheet · el complemento ya se hizo", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2026-11-18T18:00:00.000Z"),
    });
    closeExternal.mockResolvedValue(DONE);
    checkExternalClose.mockImplementation(async () => ({
      preview: await getExternalClose(),
      result: "valid",
      uuid: OURS,
    }));
  });
  afterEach(() => vi.useRealTimers());

  describe("comprobación en el SAT", () => {
    it("consulta antes de preguntar, una vez por RFC, y mientras tanto no deja cerrar", async () => {
      let answer!: (value: unknown) => void;
      checkExternalClose.mockReturnValueOnce(
        new Promise((resolve) => (answer = resolve)),
      );
      const user = userEvent.setup();
      await show(B);
      expect(checkExternalClose).not.toHaveBeenCalled();
      await start(user);
      expect(
        await screen.findByText(
          "Comprobando en el SAT el complemento de la consola…",
        ),
      ).toBeVisible();
      expect(checkExternalClose).toHaveBeenCalledExactlyOnceWith("c-1", RFC);
      expect(screen.queryByRole("group", { name: QUESTION })).toBeNull();
      expect(screen.queryByLabelText(WHO)).toBeNull();
      expect(submit()).toBeDisabled();
      answer({ preview: B, result: "valid", uuid: OURS });
      expect(await question()).toBeInTheDocument();
      expect(screen.queryByText(/^Comprobando en el SAT/)).toBeNull();
      expect(submit()).toBeEnabled();
      put(RFC_FIELD, "XEX000000XX9");
      put(RFC_FIELD, RFC);
      expect(await question()).toBeInTheDocument();
      expect(checkExternalClose).toHaveBeenCalledTimes(1);
    });

    it("si el RFC cambió, ignora la respuesta y al volver comprueba otra vez", async () => {
      let answer!: (value: unknown) => void;
      checkExternalClose.mockReturnValueOnce(
        new Promise((resolve) => (answer = resolve)),
      );
      const user = userEvent.setup();
      await show(B);
      await start(user);
      await waitFor(() => expect(checkExternalClose).toHaveBeenCalledTimes(1));
      put(RFC_FIELD, "XEX000000XX9");
      answer({ preview: A, result: "cancelled", uuid: OURS });
      await waitFor(() => expect(submit()).toBeEnabled());
      put(RFC_FIELD, RFC);
      await question();
      expect(checkExternalClose).toHaveBeenCalledTimes(2);
      expect(
        screen.getByText(/^La consola ya emitió un complemento/),
      ).toBeInTheDocument();
    });

    it("ya está cancelado: abre en el otro caso", async () => {
      checkExternalClose.mockResolvedValue({
        preview: A,
        result: "cancelled",
        uuid: OURS,
      });
      const user = userEvent.setup();
      await show(B);
      await start(user);
      await question();
      expect(
        screen.getByText(
          /^El complemento que la consola emitió para ese pago, .* está cancelado/,
        ),
      ).toBeVisible();
    });

    it.each([
      [17, "es"],
      [-2, "venció"],
    ])(
      "en proceso de cancelación: no pregunta ni deja cerrar (%i días)",
      async (daysLeft, term) => {
        checkExternalClose.mockResolvedValue({
          preview: { ...B, daysLeft },
          result: "in_process",
          uuid: OURS,
        });
        const user = userEvent.setup();
        await show({ ...B, daysLeft });
        await start(user);
        const text = `Todavía no se puede cerrar: el SAT muestra en proceso de cancelación el complemento de la consola, ${OURS}. No hagas otro a mano por ahora. Vuelve cuando aparezca «Cancelado». El plazo del complemento ${term} el 5 dic 2026: si el cliente la rechazó o no puedes esperar, consulta a tu contador.`;
        expect(
          (await screen.findByText(text)).closest('[data-tone="danger"]'),
        ).not.toBeNull();
        expect(screen.queryByRole("group", { name: QUESTION })).toBeNull();
        expect(screen.queryByLabelText(WHO)).toBeNull();
        expect(submit()).toBeDisabled();
        expect(submit()).toHaveAccessibleDescription(text);
        await user.click(radio(/^De contado/));
        expect(screen.queryByText(text)).toBeNull();
        expect(submit()).toBeEnabled();
      },
    );

    it("el SAT no responde o la consulta falla: lo dice, deja seguir y permite reintentar", async () => {
      checkExternalClose.mockRejectedValueOnce(
        new ApiError("x", 429, "RATE_LIMIT"),
      );
      const user = userEvent.setup();
      await show(B);
      await start(user);
      expect(await screen.findByText(N4)).toBeInTheDocument();
      expect(await question()).toBeInTheDocument();
      await user.click(yes());
      put(C_WHO, "Julia Campos");
      await user.click(screen.getByRole("button", { name: "Reintentar" }));
      await waitFor(() => expect(screen.queryByText(N4)).toBeNull());
      expect(checkExternalClose).toHaveBeenCalledTimes(2);
      await question();
      expect(yes()).toBeChecked();
      expect(field(C_WHO)).toHaveValue("Julia Campos");
      expect(closeExternal).not.toHaveBeenCalled();
    });

    it("con el de la consola cancelado, sin pagar o de contado, no consulta", async () => {
      const user = userEvent.setup();
      await show(A);
      await start(user);
      await question();
      await user.click(radio(/^De contado/));
      expect(checkExternalClose).not.toHaveBeenCalled();
    });

    it("vigente, pero no puede convivir: consulta y no pregunta", async () => {
      const user = userEvent.setup();
      await show(paid(group({ canCoexist: false })));
      await start(user);
      await waitFor(() => expect(checkExternalClose).toHaveBeenCalledTimes(1));
      expect(await screen.findByLabelText(WHO)).toBeInTheDocument();
      expect(screen.queryByRole("group", { name: QUESTION })).toBeNull();
    });
  });

  describe("caso A, el de la consola está cancelado", () => {
    it("pregunta, sin nada marcado, antes de pedir quién lo hará", async () => {
      const user = userEvent.setup();
      await show(A);
      await start(user);
      const box = await question();
      expect(box).toHaveAccessibleDescription(
        "Debe incluir también las demás facturas a crédito del mismo RFC que cubrió ese pago: TLXC-2611-0018. Si no lo sabes, o si le falta alguna, no cierres todavía y consulta a quien lo hizo o a tu contador.",
      );
      expect(
        screen
          .getByText(
            /^El complemento que la consola emitió para ese pago, .* está cancelado/,
          )
          .compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(yes()).not.toBeChecked();
      expect(no()).not.toBeChecked();
      expect(screen.queryByLabelText(WHO)).toBeNull();
      expect(screen.queryByText(/^Este cobro ya se pagó/)).toBeNull();
      await finish(user);
      await user.click(submit());
      expect(screen.getByText(M2E)).toBeVisible();
      expect(yes()).toHaveFocus();
      expect(closeExternal).not.toHaveBeenCalled();
    });

    it("«No»: pide quién lo hará, dice el plazo y cierra con el pendiente", async () => {
      const user = userEvent.setup();
      await show(A);
      await start(user);
      await question();
      await user.click(no());
      expect(no()).toHaveFocus();
      expect(screen.getByText(K13A)).toBeInTheDocument();
      expect(
        screen.getAllByText(/está cancelado\. Revisa en el SAT/),
      ).toHaveLength(1);
      put(WHO, "Laura Ortiz");
      await finish(user);
      await user.click(submit());
      expect(closeExternal).toHaveBeenCalledExactlyOnceWith(
        "c-1",
        expect.objectContaining({
          responsibleName: "Laura Ortiz",
          existingComplement: { answer: "not_done", oursCfdiId: "k-1" },
        }),
      );
    });

    it("«Sí»: captura el complemento, sin monto, y cierra sin pendiente", async () => {
      const user = userEvent.setup();
      closeExternal.mockResolvedValue({
        ...DONE,
        externalComplement: {
          responsibleName: "Julia Campos",
          responsibleAssumed: false,
          deadline: "2026-12-05",
          daysLeft: 17,
          currentFolio: { uuid: MANUAL, issuedOn: null },
          coexistsWith: null,
        },
      });
      await show(A);
      await start(user);
      await question();
      await user.click(yes());
      expect(yes()).toHaveFocus();
      expect(screen.queryByLabelText(WHO)).toBeNull();
      expect(screen.queryByText(/^Este cobro ya se pagó/)).toBeNull();
      expect(screen.queryByLabelText(C_AMOUNT)).toBeNull();
      expect(field(C_UUID)).toHaveAccessibleDescription(
        "Viene en el PDF y en el XML. Son 36 caracteres, con guiones.",
      );
      expect(field(C_DATE)).toHaveAccessibleDescription(
        "La que dice el complemento.",
      );
      expect(field(C_WHO)).toHaveValue("");
      expect(field(C_WHO)).toHaveAccessibleDescription("Nombre de la persona.");
      expect(field(C_FILES)).toHaveAccessibleDescription(
        "Nombre del archivo o carpeta. Aquí no se suben.",
      );
      expect(
        screen.getByText(
          "No quedará pendiente hacer el complemento, y la consola no emitirá otro de este pago para estas facturas.",
        ),
      ).toBeInTheDocument();
      await fillDone(user, M10A);
      await finish(user);
      await user.click(submit());
      expect(closeExternal).toHaveBeenCalledExactlyOnceWith(
        "c-1",
        expect.objectContaining({
          responsibleName: null,
          existingComplement: {
            answer: "done",
            oursCfdiId: "k-1",
            uuid: MANUAL,
            issuedOn: "2026-11-13",
            issuedByName: "Julia Campos",
            filesLocation: "Carpeta de complementos",
          },
        }),
      );
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          description:
            "El cobro sigue pagado y el folio de su complemento quedó guardado.",
        }),
      );
    });

    it("si ese pago solo cubrió esta factura, cambian la ayuda y la casilla", async () => {
      const user = userEvent.setup();
      await show(A_ALONE);
      await start(user);
      expect(await question()).toHaveAccessibleDescription(
        "Si no lo sabes, no cierres todavía y consulta a quien lo haría.",
      );
      await user.click(yes());
      expect(field(M10A1)).not.toBeChecked();
    });

    it("la fecha del complemento: ni antes de las demás facturas ni futura", async () => {
      const user = userEvent.setup();
      await show(A);
      await start(user);
      await question();
      await fillDone(user, M10A);
      await finish(user);
      const text =
        "Elige una fecha entre el 13 nov 2026 y hoy. El complemento no puede ser anterior al pago ni a las facturas que incluye.";
      for (const day of ["2026-11-12", "2026-11-19", ""]) {
        put(C_DATE, day);
        await user.click(submit());
        expect(field(C_DATE)).toHaveAccessibleDescription(
          `La que dice el complemento. ${text}`,
        );
      }
      expect(closeExternal).not.toHaveBeenCalled();
    });

    it("al pasar de «Sí» a «No» se oculta lo escrito, se conserva y no se envía", async () => {
      const user = userEvent.setup();
      await show(A);
      await start(user);
      await question();
      await fillDone(user, M10A);
      await user.click(no());
      expect(screen.queryByLabelText(C_UUID)).toBeNull();
      await user.click(yes());
      expect(field(C_UUID)).toHaveValue(` ${MANUAL} `);
      await user.click(no());
      put(WHO, "Laura Ortiz");
      await finish(user);
      await user.click(submit());
      expect(closeExternal.mock.calls[0]![1].existingComplement).toEqual({
        answer: "not_done",
        oursCfdiId: "k-1",
      });
    });

    it("con un complemento a mano pendiente no se pregunta", async () => {
      const user = userEvent.setup();
      await show(
        paid({
          ...CANCELLED,
          external: {
            responsibleName: "Laura Ortiz",
            responsibleAssumed: false,
            folioUuid: null,
          },
        }),
      );
      await start(user);
      expect(
        screen.getByText(/^Ese pago ya tiene un complemento pendiente/),
      ).toBeInTheDocument();
      expect(screen.queryByRole("group", { name: QUESTION })).toBeNull();
      await finish(user);
      await user.click(submit());
      expect(closeExternal.mock.calls[0]![1]).not.toHaveProperty(
        "existingComplement",
      );
    });
  });

  describe("caso B, el de la consola está vigente", () => {
    it("avisa qué cubre, y con «Sí» pide el monto y dice si cuadra al salir del campo", async () => {
      const user = userEvent.setup();
      closeExternal.mockResolvedValue({
        ...DONE,
        externalComplement: {
          responsibleName: "Julia Campos",
          responsibleAssumed: false,
          deadline: "2026-12-05",
          daysLeft: 17,
          currentFolio: { uuid: MANUAL, issuedOn: null },
          coexistsWith: { uuid: OURS, status: "stamped" },
        },
      });
      await show(B);
      await start(user);
      expect(await question()).toHaveAccessibleDescription(
        "Se conservan los dos solo si están bien y juntos suman lo que se pagó. Si no lo sabes, no cierres todavía y consulta a tu contador.",
      );
      expect(
        screen.getByText(
          (_text, node) =>
            (node?.tagName === "SPAN") === false &&
            node?.getAttribute("data-tone") === "notice" &&
            node.textContent ===
              `La consola ya emitió un complemento de ese pago: ${OURS}, por $7,192.00. Cubre TLXC-2611-0018 y no incluye la otra factura.`,
        ),
      ).toBeInTheDocument();
      await user.click(yes());
      const amount = field(C_AMOUNT);
      expect(amount).toHaveAttribute("inputmode", "decimal");
      expect(amount).toHaveAccessibleDescription(
        "Cópialo del XML o del PDF; no lo calcules. Si el complemento incluye otros pagos, escribe solo el monto de este.",
      );
      const live = screen.getByTestId("ops-external-sum");
      expect(live).toHaveAttribute("aria-live", "polite");
      expect(live).toBeEmptyDOMElement();
      put(C_AMOUNT, "$7,192.00");
      expect(live).toBeEmptyDOMElement();
      fireEvent.blur(amount);
      expect(live).toHaveTextContent(M12S);
      put(C_AMOUNT, "7191.99");
      expect(live).toBeEmptyDOMElement();
      fireEvent.blur(amount);
      expect(live).toBeEmptyDOMElement();
      expect(
        screen.getByText(
          "No quedará pendiente hacer el complemento, y la consola no emitirá otro de este pago para estas facturas. Los dos se conservan: no canceles ninguno.",
        ),
      ).toBeInTheDocument();
      await fillDone(user, M10B, "7,192");
      await finish(user);
      await user.click(submit());
      expect(closeExternal.mock.calls[0]![1].existingComplement).toMatchObject({
        answer: "done",
        amountCents: 719200,
      });
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({
          description:
            "El cobro sigue pagado y el folio de su complemento hecho a mano quedó guardado. El de la consola no cambia. No canceles ninguno.",
        }),
      );
    });

    it.each([
      [
        "en plazo",
        17,
        "Se hace a mano uno nuevo, a más tardar el 5 dic 2026, con la otra factura y TLXC-2611-0018, la fecha real del pago y relación 04 al de la consola.",
      ],
      [
        "vencido",
        -1,
        "Se hace a mano uno nuevo, cuanto antes, porque el plazo venció el 5 dic 2026, con la otra factura y TLXC-2611-0018, la fecha real del pago y relación 04 al de la consola.",
      ],
    ])(
      "«No», %s: no deja cerrar y dice los pasos",
      async (_name, daysLeft, first) => {
        const user = userEvent.setup();
        await show({ ...B, daysLeft });
        await start(user);
        await question();
        await user.click(no());
        expect(no()).toHaveFocus();
        const alert = screen
          .getByText(
            "Todavía no se puede cerrar. No hagas un complemento solo para la otra factura ni canceles todavía el de la consola. Consulta antes a tu contador:",
          )
          .closest('[role="alert"]')!;
        expect(alert).toHaveAttribute("data-tone", "danger");
        expect(
          [...alert.querySelectorAll("ol > li")].map((li) => li.textContent),
        ).toEqual([
          first,
          "Se cancela el de la consola con motivo 01 y el folio del nuevo.",
          "Cuando el SAT lo muestre «Cancelado», vuelve a esta hoja, elige «Sí, ya se hizo» y captura el folio del nuevo.",
        ]);
        expect(submit()).toBeDisabled();
        expect(submit()).toHaveAccessibleDescription(
          /^Todavía no se puede cerrar\./,
        );
        expect(screen.queryByLabelText(WHO)).toBeNull();
        expect(screen.queryByText(/^Este cobro ya se pagó/)).toBeNull();
        expect(field("Motivo · queda en Auditoría")).toBeInTheDocument();
        fireEvent.submit(document.getElementById("ops-close-external-form")!);
        await user.click(yes());
        expect(submit()).toBeEnabled();
        expect(submit()).not.toHaveAccessibleDescription();
        expect(closeExternal).not.toHaveBeenCalled();
      },
    );

    it("«No», y la factura debió ser de contado: otros pasos", async () => {
      const user = userEvent.setup();
      await show(B);
      await start(user, "2026-11-12");
      await user.click(radio(/^Es otro caso o no lo sé/));
      await question();
      await user.click(no());
      const alert = screen
        .getByText(
          "Todavía no se puede cerrar. No hagas otro complemento ni canceles el de la consola. Como la otra factura se hizo después del pago, lo normal es cambiarla por una de contado. Consulta antes a tu contador:",
        )
        .closest('[role="alert"]')!;
      expect(
        [...alert.querySelectorAll("ol > li")].map((li) => li.textContent),
      ).toEqual([
        "Se emite la de contado, con la forma real del pago y relación 04 a la de crédito.",
        "Se cancela la de crédito con motivo 01 y el folio de la nueva.",
        "Cierra aquí con la de contado.",
      ]);
    });

    it("cada error va bajo su campo", async () => {
      const user = userEvent.setup();
      await show(B);
      await start(user, "2026-11-04");
      await question();
      await user.click(yes());
      await finish(user);
      await user.click(submit());
      const end = (text: string) =>
        new RegExp(`${text.replace(/[.$()]/g, "\\$&")}$`);
      expect(field(C_UUID)).toHaveFocus();
      expect(field(C_UUID)).toHaveAccessibleDescription(
        end("Revisa el folio: debe tener 36 caracteres, con guiones."),
      );
      // Sin las demás facturas: basta la fecha del pago.
      expect(field(C_DATE)).toHaveAccessibleDescription(
        /Elige una fecha entre el 5 nov 2026 y hoy\./,
      );
      expect(field(C_AMOUNT)).toHaveAccessibleDescription(
        end("Escribe el monto que dice el complemento, mayor que $0.00."),
      );
      expect(field(C_WHO)).toHaveAccessibleDescription(
        end("Escribe quién lo hizo, de 3 a 120 caracteres."),
      );
      expect(field(C_FILES)).toHaveAccessibleDescription(
        end("Escribe dónde están, de 5 a 200 caracteres."),
      );
      expect(field(M10B)).toHaveAccessibleDescription(
        "Confirma que revisaste el complemento.",
      );
      for (const repeated of [OTHER.toLowerCase(), OURS]) {
        put(C_UUID, repeated);
        await user.click(submit());
        expect(field(C_UUID)).toHaveAccessibleDescription(
          end(
            "Ese folio ya está en otra parte de esta hoja. Escribe el del complemento hecho a mano.",
          ),
        );
      }
      put(C_AMOUNT, "0");
      expect(field(C_AMOUNT)).toHaveAccessibleDescription(
        /mayor que \$0\.00\.$/,
      );
      expect(closeExternal).not.toHaveBeenCalled();
    });

    it("la suma no cuadra: error bajo el monto y aviso debajo; salen y se quitan juntos", async () => {
      closeExternal.mockRejectedValue(
        new ApiError("x", 422, "SAAS_CFDI_COMPLEMENTS_SUM_MISMATCH", {
          sum_cents: 1438399,
          paid_cents: 1438400,
        }),
      );
      const user = userEvent.setup();
      await show(B);
      await start(user);
      await question();
      await fillDone(user, M10B, "7191.99");
      await finish(user);
      await user.click(submit());
      await waitFor(() => expect(field(C_AMOUNT)).toHaveFocus());
      expect(field(C_AMOUNT)).toHaveAccessibleDescription(
        new RegExp(`${M12D.replace(/[.$]/g, "\\$&")}$`),
      );
      const guide = screen.getByText(M12D2);
      expect(guide.closest('[data-tone="warn"]')).not.toBeNull();
      expect(
        guide.compareDocumentPosition(field(C_WHO)) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(screen.getByTestId("ops-external-sum")).toBeEmptyDOMElement();
      put(C_AMOUNT, "7192");
      await waitFor(() => expect(screen.queryByText(M12D)).toBeNull());
      expect(screen.queryByText(M12D2)).toBeNull();
    });

    it("al cerrar, el SAT ya lo muestra cancelado: pasa al otro caso, sin respuesta", async () => {
      closeExternal.mockRejectedValue(
        new ApiError("x", 409, "SAAS_CFDI_COEXISTING_COMPLEMENT_NOT_VALID", {
          uuid: OURS,
          sat_status: "cancelled",
          deadline: "2026-12-05",
          days_left: 17,
          saved: true,
        }),
      );
      const user = userEvent.setup();
      await show(B);
      await start(user);
      await question();
      await fillDone(user, M10B, "7192");
      await finish(user);
      getExternalClose.mockResolvedValue(A);
      await user.click(submit());
      expect(await alertBox()).toHaveTextContent(M13C);
      await waitFor(() => expect(yes()).not.toBeChecked());
      expect(
        screen.getByText(/está cancelado\. Revisa en el SAT/),
      ).toBeInTheDocument();
      expect(field(UUID)).toHaveValue(OTHER);
      await user.click(yes());
      expect(field(C_UUID)).toHaveValue(` ${MANUAL} `);
      expect(field(C_WHO)).toHaveValue(" Julia Campos ");
      expect(field(M10A)).not.toBeChecked();
      expect(screen.queryByLabelText(C_AMOUNT)).toBeNull();
    });

    it("al cerrar, el SAT lo muestra en proceso: arriba, y conserva lo capturado", async () => {
      closeExternal.mockRejectedValue(
        new ApiError("x", 409, "SAAS_CFDI_COEXISTING_COMPLEMENT_NOT_VALID", {
          uuid: OURS,
          sat_status: "in_process",
          deadline: "2026-12-05",
          days_left: 17,
        }),
      );
      const user = userEvent.setup();
      await show(B);
      await start(user);
      await question();
      await fillDone(user, M10B, "7192");
      await finish(user);
      await user.click(submit());
      expect(await alertBox()).toHaveTextContent(M13P);
      expect(yes()).toBeChecked();
      expect(field(C_AMOUNT)).toHaveValue("7192");
    });

    it.each([
      [
        "SAAS_CFDI_EXTERNAL_UUID_IN_USE",
        "existing_complement.uuid",
        C_UUID,
        "Ese folio ya está guardado en otra factura o complemento. Revisa que sea el de este pago.",
      ],
      [
        "SAAS_EXTERNAL_COMPLEMENT_FOLIO_IN_USE",
        undefined,
        C_UUID,
        "Ese folio ya está guardado en otra factura o complemento. Revisa que sea el de este pago.",
      ],
      [
        "SAAS_EXTERNAL_COMPLEMENT_INVALID",
        "existing_complement.issued_on",
        C_DATE,
        "Elige una fecha entre el 9 nov 2026 y hoy. El complemento no puede ser anterior al pago ni a las facturas que incluye.",
      ],
      [
        "SAAS_EXTERNAL_COMPLEMENT_INVALID",
        "existing_complement.issued_by_name",
        C_WHO,
        "Escribe quién lo hizo, de 3 a 120 caracteres.",
      ],
    ])("%s, %s: el error va bajo su campo", async (code, name, label, text) => {
      closeExternal.mockRejectedValue(
        new ApiError("Mensaje del api", 422, code, {
          field: name,
          issued_on_min: "2026-11-09",
        }),
      );
      const user = userEvent.setup();
      await show(B);
      await start(user);
      await question();
      await fillDone(user, M10B, "7192");
      await finish(user);
      await user.click(submit());
      await waitFor(() => expect(field(label)).toHaveFocus());
      expect(screen.getByText(text)).toBeVisible();
    });
  });

  // El grupo trae el vigente; el cancelado solo aparece al cerrar.
  it("uno de la consola cancelado y otro vigente: manda el vigente", async () => {
    const user = userEvent.setup();
    closeExternal.mockResolvedValue({
      ...DONE,
      externalComplement: {
        responsibleName: "Julia Campos",
        responsibleAssumed: false,
        deadline: "2026-12-05",
        daysLeft: 17,
        currentFolio: { uuid: MANUAL, issuedOn: null },
        coexistsWith: { uuid: OURS, status: "stamped" },
      },
      cancelledComplementUuids: ["C1C1C1C1-1111-4111-8111-000000000009"],
    });
    await show(B);
    await start(user);
    await question();
    await user.click(no());
    expect(screen.queryByText(/está cancelado\. Revisa en el SAT/)).toBeNull();
    expect(screen.getByText(/^La consola ya emitió un complemento/)).toHaveTextContent(OURS);
    expect(submit()).toBeDisabled();
    await fillDone(user, M10B, "7192");
    await finish(user);
    await user.click(submit());
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(toast.mock.calls[0]![0].description).not.toMatch(/está cancelado/);
  });

  it("falta la respuesta: vuelve a leer y la pide", async () => {
    closeExternal.mockRejectedValue(
      new ApiError("x", 422, "SAAS_CFDI_EXISTING_COMPLEMENT_ANSWER_REQUIRED"),
    );
    const user = userEvent.setup();
    await show(paid());
    await start(user);
    put(WHO, "Laura Ortiz");
    await finish(user);
    getExternalClose.mockResolvedValue(A);
    await user.click(submit());
    expect(await screen.findByText(M2E)).toBeVisible();
    await waitFor(() => expect(yes()).toHaveFocus());
  });

  describe("el de la consola incluye este cobro y salió con otro RFC", () => {
    const NEW_RFC = "XEX000000XX9";
    const anyRfc = (ours: Partial<Ours>) =>
      group({ canCoexist: false, blocksClose: false, ...ours }, {
        receiverRfc: null,
        otherCreditFolios: [],
        otherCreditLatestIssuedOn: null,
        creditPaidCents: 719200,
      });
    const K13D =
      "No se puede cerrar con esta factura: la consola ya emitió un complemento de ese pago y no la incluye. No hagas otro por separado: consulta a tu contador cómo corregirlo. Mientras tanto, la factura del cobro sigue detenida aquí y no se timbrará.";
    const atSat = (status: string) =>
      `El SAT muestra hoy el complemento ${OURS} ${status}. Si ya pediste cancelarlo, espera a que el SAT lo muestre «Cancelado» y vuelve a intentar el cierre. El plazo del complemento no cambia por esperar: es el 5 dic 2026. Si el cliente rechazó la cancelación o no puedes esperar, consulta a tu contador.`;
    const K13D5 = `Todavía no se puede cerrar: la consola no pudo confirmar en el SAT si el complemento de ese pago, ${OURS}, sigue vigente. No hagas otro a mano por ahora. Inténtalo más tarde; si sigue igual, avisa a soporte técnico. El plazo del complemento es el 5 dic 2026: si no puedes esperar, consulta a tu contador.`;
    const K13E =
      "Todavía no se puede cerrar: la consola envió a timbrar un complemento de ese pago y aún no sabe si se timbró. No hagas otro a mano. Inténtalo más tarde; si sigue igual, avisa a soporte técnico.";
    const K13F =
      "Todavía no se puede cerrar: el complemento que la consola emitió para ese pago está en proceso de cancelación. No hagas otro a mano por ahora. Inténtalo de nuevo cuando la consola lo muestre cancelado. El plazo del complemento es el 5 dic 2026: si no puedes esperar, consulta a tu contador.";
    const K13G =
      "No se puede cerrar con esta factura: se rechazó la cancelación del complemento que la consola emitió para ese pago, y sigue vigente. No hagas otro por separado: consulta a tu contador.";
    const rejected = (state: string, sat_status: string | null) =>
      new ApiError("x", 409, `SAAS_CFDI_DEPOSIT_COMPLEMENT_${state === "unconfirmed" ? "UNCONFIRMED" : "STAMPED"}`, {
        complements: [
          { cfdi_id: "k-1", uuid: OURS, state, sat_status, points_to_cancelled_original: true },
        ],
        exit: "single_complement",
        deadline: "2026-12-05",
        days_left: 17,
      });
    const nothingAsked = () => {
      expect(screen.queryByRole("group", { name: QUESTION })).toBeNull();
      expect(screen.queryByLabelText(WHO)).toBeNull();
      expect(screen.queryByText(/^Este cobro ya se pagó el/)).toBeNull();
      expect(screen.queryByText(/está cancelado\. Revisa en el SAT/)).toBeNull();
      expect(submit()).toBeEnabled();
    };
    async function withNewRfc(user: User) {
      await start(user);
      put(RFC_FIELD, NEW_RFC);
    }

    it("a medio escribir el RFC no se busca ni se comprueba; completo, una sola vez", async () => {
      const user = userEvent.setup();
      await show(paid(anyRfc({})));
      await start(user);
      await waitFor(() => expect(checkExternalClose).toHaveBeenCalledExactlyOnceWith("c-1", RFC));
      put(RFC_FIELD, "XEX0000");
      put(RFC_FIELD, NEW_RFC);
      await waitFor(() => expect(checkExternalClose).toHaveBeenCalledTimes(2));
      expect(checkExternalClose).toHaveBeenLastCalledWith("c-1", NEW_RFC);
      put(RFC_FIELD, "XEX0000");
      put(RFC_FIELD, NEW_RFC);
      await waitFor(() => expect(submit()).toBeEnabled());
      expect(checkExternalClose).toHaveBeenCalledTimes(2);
    });

    it("con grupo de su RFC manda ese, no el general", async () => {
      const user = userEvent.setup();
      await show(paid(CANCELLED, anyRfc({ state: "cancelled", blocksClose: true })));
      await start(user);
      await question();
      put(RFC_FIELD, NEW_RFC);
      nothingAsked();
    });

    it("cancelado y solo de esta factura: la pregunta y K13h, como siempre", async () => {
      const user = userEvent.setup();
      await show(paid(anyRfc({ state: "cancelled" })));
      await withNewRfc(user);
      await question();
      expect(screen.getByText(/está cancelado\. Revisa en el SAT/)).toHaveTextContent(OURS);
      await user.click(no());
      put(WHO, "Laura Ortiz");
      await finish(user);
      await user.click(submit());
      await waitFor(() => expect(closeExternal).toHaveBeenCalledTimes(1));
      expect(closeExternal.mock.calls[0]![1]).toMatchObject({
        existingComplement: { answer: "not_done", oursCfdiId: "k-1" },
        responsibleName: "Laura Ortiz",
      });
    });

    it.each<[string, Partial<Ours>, [string, string | null], string[]]>([
      ["cancelado y cubría otras", { state: "cancelled", blocksClose: true }, ["cancelled", "cancelled"], [K13D]],
      ["cancelado apenas, según el SAT", {}, ["stamped", "cancelled"], [K13D]],
      ["vigente", {}, ["stamped", "valid"], [K13D, atSat("vigente")]],
      ["en proceso en el SAT", {}, ["stamped", "in_process"], [K13D, atSat("en proceso de cancelación")]],
      ["cancelación pedida", { state: "cancel_in_progress" }, ["cancel_in_progress", null], [K13F]],
      ["cancelación rechazada", { state: "cancel_rejected" }, ["cancel_rejected", null], [K13G]],
      ["el SAT no responde", {}, ["stamped", "unconfirmed"], [K13D5]],
      ["enviado y el PAC no respondió", { state: "unconfirmed", uuid: null }, ["unconfirmed", null], [K13E]],
    ])("%s: no pregunta nada, deja cerrar y sale el rechazo", async (_name, ours, answer, text) => {
      closeExternal.mockRejectedValue(rejected(...answer));
      const user = userEvent.setup();
      await show(paid(anyRfc(ours)));
      await withNewRfc(user);
      await waitFor(() => expect(submit()).toBeEnabled());
      nothingAsked();
      await finish(user);
      await user.click(submit());
      const box = await alertBox();
      expect([...box.querySelectorAll("p")].map((p) => p.textContent)).toEqual(text);
      const sent = closeExternal.mock.calls[0]![1];
      expect([sent.responsibleName, sent.existingComplement ?? null]).toEqual([null, null]);
      nothingAsked();
    });

    it("vigente del mismo RFC que no puede convivir: lo mismo", async () => {
      const user = userEvent.setup();
      await show(paid(group({ canCoexist: false, blocksClose: false })));
      await start(user);
      await waitFor(() => expect(submit()).toBeEnabled());
      nothingAsked();
    });

    it.each([
      ["cancelado y cubría otras", { state: "cancelled", blocksClose: true }],
      ["vigente", { blocksClose: false }],
    ])("con un complemento a mano pendiente (%s): no promete sumar la factura", async (_name, ours) => {
      const user = userEvent.setup();
      await show(
        paid(
          group({ canCoexist: false, ...ours }, {
            external: { responsibleName: "Laura Ortiz", responsibleAssumed: false, folioUuid: null },
          }),
        ),
      );
      await start(user);
      await waitFor(() => expect(submit()).toBeEnabled());
      nothingAsked();
      expect(screen.queryByText(/se suma a ese pendiente/)).toBeNull();
    });

    it("en cola: se descarta al cerrar, así que pide quién lo hará", async () => {
      const user = userEvent.setup();
      await show(paid(anyRfc({ state: "queued", uuid: null })));
      await withNewRfc(user);
      expect(field(WHO)).toBeInTheDocument();
      expect(screen.getByText(/^Este cobro ya se pagó el/)).toBeInTheDocument();
    });
  });

  describe("al cerrar aparece uno de la consola", () => {
    const stamped = (over: Record<string, unknown> = {}) =>
      new ApiError("x", 409, "SAAS_CFDI_DEPOSIT_COMPLEMENT_STAMPED", {
        complements: [
          {
            cfdi_id: "k-1",
            uuid: OURS,
            state: "stamped",
            sat_status: "valid",
            points_to_cancelled_original: false,
            ...over,
          },
        ],
        exit: "single_complement",
        deadline: "2026-12-05",
        days_left: 17,
      });

    it("si ahora sale la pregunta, manda a responderla", async () => {
      closeExternal.mockRejectedValue(stamped());
      const user = userEvent.setup();
      await show(paid());
      await start(user);
      put(WHO, "Laura Ortiz");
      await finish(user);
      getExternalClose.mockResolvedValue(B);
      await user.click(submit());
      expect(await alertBox()).toHaveTextContent(new RegExp(`^${K13DP}$`));
      expect(await question()).toBeInTheDocument();
    });

    it("si no sale, dice los pasos", async () => {
      closeExternal.mockRejectedValue(stamped());
      const user = userEvent.setup();
      await show(paid());
      await start(user);
      put(WHO, "Laura Ortiz");
      await finish(user);
      getExternalClose.mockResolvedValue(paid(group({ canCoexist: false })));
      await user.click(submit());
      expect(await alertBox()).toHaveTextContent(
        /Cuando el SAT lo muestre «Cancelado», vuelve a esta hoja con el folio del nuevo\. Mientras tanto/,
      );
    });

    it("sin respuesta del SAT: el texto de siempre", async () => {
      closeExternal.mockRejectedValue(stamped({ sat_status: "unconfirmed" }));
      const user = userEvent.setup();
      await show(B);
      await start(user);
      await question();
      await fillDone(user, M10B, "7192");
      await finish(user);
      await user.click(submit());
      expect(await alertBox()).toHaveTextContent(
        /^Todavía no se puede cerrar: la consola no pudo confirmar en el SAT/,
      );
      expect(yes()).toBeChecked();
    });
  });
});
