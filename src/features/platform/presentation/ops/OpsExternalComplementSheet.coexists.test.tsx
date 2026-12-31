/** Complemento hecho por fuera que se conserva junto con el del sistema. Solo se simula la red. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { CAPTURED, checkedOf, COEXISTS, coexistingOf, FOLIO_UUID, LATE, notCheckedOf, voidedFolio } from "./externalComplement.fixtures";
import { OpsExternalComplementSheet } from "./OpsExternalComplementSheet";

const net = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), toast: vi.fn() }));
vi.mock("@shared/api", async (original) => ({
  ...(await original<typeof import("@shared/api")>()),
  apiClient: { get: net.get, post: net.post },
}));
vi.mock("@shared/hooks", async (original) => ({
  ...(await original<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast: net.toast }),
}));

const PATH = "/platform/external-complements/ec-1";
const OURS = COEXISTS.uuid;
const MISSING = `Falta el folio del complemento hecho a mano. Las demás facturas de ese pago ya están en el del sistema, ${OURS}. Si el hecho a mano está bien, `;
const S1 =
  "Las demás facturas de ese pago están en el complemento del sistema. No hagas otro ni canceles ninguno todavía: avisa a soporte técnico para que lo revise un contador.";
const S3 =
  "No se guardó el folio. Los dos suman $5,180.55, pero de estas facturas se pagó $5,180.56. Revisa el monto en el XML.";
const S3B =
  "Si el hecho a mano incluye todas las facturas y sustituye al del sistema (relación 04), vuelve cuando el SAT muestre «Cancelado» el del sistema. En otro caso, o si el cliente rechazó la cancelación, no canceles ninguno: avisa a soporte técnico para que lo revise un contador.";
const S4 = `El complemento del sistema, ${OURS}, ya está cancelado y cubría las demás facturas de ese pago. Captura este folio solo si el hecho a mano las incluye todas: la factura hecha por fuera y TLXC-2611-0012. Si le falta alguna, no lo captures ni lo canceles: avisa a soporte técnico para que lo revise un contador.`;
/** El de la API para «cancelado»: más corto que el aprobado. */
const SHORT = `El complemento del sistema, ${OURS}, ya está cancelado y cubría las demás facturas de ese pago. Captura este folio solo si el hecho a mano las incluye todas.`;
const S5 = `Todavía no se puede capturar el folio: el SAT muestra en proceso de cancelación el complemento del sistema, ${OURS}. Inténtalo más tarde. El plazo vence el 5 ene 2027: si no puedes esperar, avisa a soporte técnico para que lo revise un contador.`;
const S5B = `Todavía no se puede capturar el folio: el SAT no confirmó el complemento del sistema, ${OURS}. Inténtalo más tarde. El plazo vence el 5 ene 2027: si no puedes esperar, avisa a soporte técnico.`;
const S6 = `El sistema ya emitió un complemento de ese pago: ${OURS}, por $2,590.28. Cubre TLXC-2611-0012 y no incluye la factura hecha por fuera.`;
const S7 =
  "Revisé hoy en el SAT que el complemento hecho a mano está vigente. En su XML revisé que el emisor y el cliente son los de la factura hecha por fuera; que la incluye, con su importe, la fecha y la forma reales del pago, y que no incluye las que ya cubre el del sistema.";
const S8 =
  "Revisé hoy en el SAT que el complemento está vigente. En su XML revisé que el emisor y el cliente son los de la factura hecha por fuera, y que la incluye junto con las facturas a crédito de TLXC-2611-0012, con sus importes, la fecha y la forma reales del pago.";

async function setup(detail: unknown = coexistingOf(), canMutate = true) {
  const user = userEvent.setup();
  net.get.mockResolvedValue(detail);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OpsExternalComplementSheet complementId="ec-1" onClose={vi.fn()} canMutate={canMutate} />
    </QueryClientProvider>,
  );
  const sheet = await screen.findByTestId("ops-external-complement-sheet");
  await waitFor(() => expect(sheet).not.toHaveTextContent("Cargando el complemento"));
  return { user, sheet };
}

type User = ReturnType<typeof userEvent.setup>;
const button = (name: string) => screen.getByRole("button", { name });
const uuid = () => screen.getByLabelText("Folio fiscal del complemento");
const amount = () => screen.getByLabelText("Monto del pago en el complemento");
const put = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
const folioBody = () => net.post.mock.calls.filter(([path]) => path === `${PATH}/folios`).map(([, body]) => body);

/** Responde la consulta al SAT con cada resultado, en orden; lo demás lo decide `save`. */
function api(checks: string[], save: () => Promise<unknown> = async () => coexistingOf(CAPTURED)) {
  net.post.mockImplementation(async (path: string) => {
    if (path !== `${PATH}/check-sat`) return save();
    const result = checks.shift() ?? "unconfirmed";
    if (result === "falla") throw new ApiError("Demasiados intentos", 429, "RATE_LIMITED");
    const data = checkedOf(result);
    net.get.mockResolvedValue(data);
    return data;
  });
}

async function capture(user: User) {
  await user.click(button("Capturar folio"));
}
function fill(money: string | null = "2590.28") {
  put(uuid(), FOLIO_UUID);
  put(screen.getByLabelText("Fecha de emisión"), "2026-12-10");
  put(screen.getByLabelText("Dónde están el XML y el PDF"), "Carpeta diciembre");
  if (money !== null) put(amount(), money);
}

describe("Complemento hecho por fuera junto con el del sistema", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-14T18:00:00.000Z") });
    return () => vi.useRealTimers();
  });

  describe("pendiente", () => {
    it("vigente: manda al contador y deja a la vista solo lo que sirve para revisar", async () => {
      const { sheet } = await setup(coexistingOf({ replaces_uuid: FOLIO_UUID, responsible_assumed: true }));
      expect(sheet).toHaveTextContent(
        `${MISSING}captura otra vez su folio y su monto. Si se canceló o está mal, no hagas otro ni canceles el del sistema: avisa a soporte técnico para que lo revise un contador. El plazo vence el 5 ene 2027.`,
      );
      expect(sheet).not.toHaveTextContent(/hace a mano|Falta confirmar|sustituye al anterior/);
      const data = screen.getByTestId("ops-external-complement-review");
      expect([...data.querySelectorAll("dt")].map((dt) => `${dt.textContent}: ${dt.nextElementSibling!.textContent}`)).toEqual([
        "Folio fiscal: 8F3A61D2-4B7C-4E19-9A05-C21D7E6B9F40",
        "Importe pagado: $2,590.28",
        "Fecha y hora: 9 dic 2026, 16:20",
        "Forma: 03 · Transferencia electrónica",
      ]);
      expect(data).toHaveTextContent("TLXC-2610-0011 · hecha por fuera");
      expect(screen.queryByTestId("ops-external-complement-data")).toBeNull();
      expect(screen.queryByRole("button", { name: "Copiar datos" })).toBeNull();
    });

    it("soporte: le pide avisar al propietario y no consulta ni captura", async () => {
      const { sheet } = await setup(coexistingOf(), false);
      expect(sheet).toHaveTextContent(
        `${MISSING}el propietario debe capturar otra vez su folio y su monto. Si se canceló o está mal, no hagas otro ni canceles el del sistema: avisa al propietario para que lo revise un contador. El plazo vence el 5 ene 2027.`,
      );
      expect(screen.queryByRole("button", { name: /Copiar datos|Capturar folio/ })).toBeNull();
      expect(net.post).not.toHaveBeenCalled();
    });

    it("fuera de plazo: no pide hacer otro hoy", async () => {
      const { sheet } = await setup(coexistingOf(LATE));
      expect(sheet).toHaveTextContent("Venció el 5 ene 2027");
      expect(sheet).toHaveTextContent("El plazo venció el 5 ene 2027.");
      expect(sheet).not.toHaveTextContent("Hay que hacerlo hoy");
    });

    const REST = "con todas las facturas a crédito del mismo RFC que cubrió ese pago. El sistema no lo emite.";
    const END = "Si ya se hizo, no hagas otro: captura su folio.";
    const CANCELLED = `El complemento que el sistema emitió para ese pago, ${OURS}, está cancelado. Revisa en el SAT si ya se hizo otro a mano. Si no, el nuevo debe indicar que sustituye a ese (relación 04): pasa este folio a quien lo hará.`;
    const UNCONFIRMED = "Complemento de pago pendiente: falta confirmar quién lo hace. Se hace a mano";
    it.each([
      ["a tiempo", {}, `Complemento de pago pendiente: lo hace Laura Ortiz a mano, a más tardar el 5 ene 2027, ${REST} ${END}`],
      ["vencido", LATE, `Complemento de pago pendiente: lo hace Laura Ortiz a mano, cuanto antes, porque el plazo venció el 5 ene 2027, ${REST} ${END}`],
      [
        "falta confirmar quién",
        { responsible_assumed: true },
        `${UNCONFIRMED}, a más tardar el 5 ene 2027, ${REST} Una factura hecha por fuera la cerró Laura Ortiz. ${END}`,
      ],
      [
        "vencido, falta confirmar y usuario borrado",
        { ...LATE, responsible_assumed: true, responsible_name: null },
        `${UNCONFIRMED}, cuanto antes, porque el plazo venció el 5 ene 2027, ${REST} ${END}`,
      ],
    ])("cancelado, %s: con todas las facturas, y debajo a cuál sustituye", async (_name, over, text) => {
      const { sheet } = await setup(coexistingOf(over, { status: "cancelled" }));
      const pending = screen.getByText(text);
      expect(pending.nextElementSibling).toHaveTextContent(CANCELLED);
      expect(sheet).not.toHaveTextContent(/complemento de esta factura|la consola|Cuando (lo tenga|esté listo)/);
    });

    const OLDER = "AAAAAAAA-1111-4111-8111-000000000001";
    const S9 = (uuid: string) =>
      `El complemento del sistema, ${OURS}, ya está cancelado. Revisa en el SAT si ya se hizo otro a mano con todas las facturas. Si no, el nuevo debe sustituir a los dos anteriores, con relación 04 a cada folio: el del sistema y el hecho a mano que se quitó, ${uuid}. Pasa los dos folios a quien lo hará. Si el hecho a mano que se quitó sigue vigente, se cancela después, con motivo 01 y el folio del nuevo.`;
    const S10 = `El complemento del sistema, ${OURS}, ya está cancelado. Busca el folio correcto del hecho a mano y revisa su XML. Si incluye todas las facturas, captura ese folio y no hagas otro. Si le falta alguna, no lo captures ni lo canceles: avisa a soporte técnico para que lo revise un contador.`;
    const invalid = voidedFolio("f-1", FOLIO_UUID, "complement_invalid");
    const mistyped = voidedFolio("f-1", FOLIO_UUID, "capture_error");
    it.each([
      ["está mal", [invalid], FOLIO_UUID, S9(FOLIO_UUID)],
      ["mal capturado", [mistyped], null, S10],
      ["mal capturado, y antes otro que estaba mal", [mistyped, voidedFolio("f-0", OLDER, "complement_invalid")], OLDER, S10],
      ["está mal, y antes otro mal capturado", [invalid, voidedFolio("f-0", OLDER, "capture_error")], FOLIO_UUID, S9(FOLIO_UUID)],
      // `replaces_uuid` puede venir de uno anterior: manda el quitado más reciente.
      ["los dos estaban mal", [invalid, voidedFolio("f-0", OLDER, "complement_invalid")], OLDER, S9(FOLIO_UUID)],
    ])("cancelado, y se quitó el folio (%s): un solo aviso debajo de K20", async (_name, folios, replaces_uuid, text) => {
      const { sheet } = await setup(coexistingOf({ folios, replaces_uuid }, { status: "cancelled" }));
      const pending = screen.getByText(/^Complemento de pago pendiente: lo hace Laura Ortiz a mano/);
      expect(pending.nextElementSibling).toHaveTextContent(text);
      expect(pending.nextElementSibling?.nextElementSibling).toBe(screen.getByTestId("ops-external-complement-review"));
      expect(sheet).not.toHaveTextContent(/sustituye al anterior|que el sistema emitió/);
    });

    it("conviven: ignora la lista de cancelados", async () => {
      const { sheet } = await setup(
        coexistingOf({ cancelled_complements: [{ cfdi_id: "k-9", uuid: OLDER }] }, { status: "cancelled" }),
      );
      expect(sheet).toHaveTextContent(OURS);
      expect(sheet).not.toHaveTextContent(OLDER);
    });

    it("vigente, y se quitó el folio: sigue el texto de vigente, sin esos avisos", async () => {
      const { sheet } = await setup(coexistingOf({ folios: [invalid], replaces_uuid: FOLIO_UUID }));
      expect(sheet).toHaveTextContent(MISSING);
      expect(sheet).not.toHaveTextContent("ya está cancelado");
    });

    it("cancelado: con todas las facturas a la vista y sin copiar", async () => {
      const { sheet } = await setup(
        coexistingOf(LATE, { status: "cancelled" }),
      );
      expect(sheet).toHaveTextContent("Hay que hacerlo hoy, con la fecha real del pago: 9 dic 2026.");
      expect(sheet).not.toHaveTextContent("Falta el folio");
      const data = screen.getByTestId("ops-external-complement-review");
      expect(data).toHaveTextContent("TLXC-2610-0011 · hecha por fuera");
      expect(data).toHaveTextContent("TLXC-2611-0012 · del sistemaFolio fiscalB27E90C4-15AF-4D63-8E7B-60F9A3D1C852Importe pagado$2,590.28");
      expect(screen.queryByRole("button", { name: "Copiar datos" })).toBeNull();
    });
  });

  describe("al quitar el folio", () => {
    const remove = async (user: User, cause: string) => {
      await user.click(button("Quitar folio"));
      await user.click(screen.getByRole("radio", { name: cause }));
      put(screen.getByLabelText("¿Por qué lo quitas?"), "Se canceló");
    };

    it("se canceló o está mal: no pide otro y avisa a soporte técnico", async () => {
      const { user, sheet } = await setup(coexistingOf(CAPTURED));
      await remove(user, "El complemento se canceló o está mal");
      expect(sheet).toHaveTextContent(S1);
      expect(sheet).not.toHaveTextContent("Hay que hacer otro");
      const after = coexistingOf({ version: 3, replaces_uuid: FOLIO_UUID });
      net.post.mockResolvedValue(after);
      net.get.mockResolvedValue(after);
      await user.click(button("Quitar folio"));
      await waitFor(() => expect(sheet).toHaveTextContent("Falta el folio del complemento hecho a mano."));
      expect(sheet).not.toHaveTextContent("sustituye al anterior");
      expect(net.toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: "Folio quitado",
          description: "Avisa a soporte técnico para que lo revise un contador antes de hacer otro o cancelar.",
        }),
      );
    });

    it("con el del sistema cancelado, los textos de siempre", async () => {
      const { user, sheet } = await setup(coexistingOf(CAPTURED, { status: "cancelled" }));
      await remove(user, "El complemento se canceló o está mal");
      expect(sheet).toHaveTextContent("Hay que hacer otro que sustituya al anterior (relación 04)");
    });

    it("lo capturé mal: abre la captura y también consulta al SAT", async () => {
      const { user, sheet } = await setup(coexistingOf(CAPTURED));
      api(["valid"], async () => {
        net.get.mockResolvedValue(coexistingOf({ version: 3 }));
        return coexistingOf({ version: 3 });
      });
      await remove(user, "Lo capturé mal");
      await user.click(button("Quitar folio"));
      await waitFor(() => expect(sheet).toHaveTextContent(S6));
      expect(net.post).toHaveBeenLastCalledWith(`${PATH}/check-sat`, expect.anything(), expect.anything());
    });
  });

  describe("capturar", () => {
    it("consulta al SAT antes de mostrar los campos, y el foco pasa de la hoja al aviso", async () => {
      const { user, sheet } = await setup();
      let answer!: (value: unknown) => void;
      net.post.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
      await capture(user);
      expect(sheet).toHaveTextContent("Comprobando en el SAT el complemento del sistema…");
      expect(sheet).toContainElement(document.activeElement as HTMLElement);
      expect(document.activeElement).not.toBe(sheet);
      expect(screen.queryByLabelText("Folio fiscal del complemento")).toBeNull();
      expect(screen.queryByRole("button", { name: "Guardar folio" })).toBeNull();
      answer(checkedOf("valid"));
      await waitFor(() => expect(document.activeElement).toHaveTextContent(S6));
      expect(sheet).not.toHaveTextContent("Comprobando");
      expect(screen.getByRole("checkbox", { name: S7 })).not.toBeChecked();
      expect(screen.getByTestId("ops-external-complement-review")).toHaveTextContent("8F3A61D2");
      expect(screen.getByTestId("ops-external-complement-review")).not.toHaveTextContent("B27E90C4");
    });

    it("vigente: suma al salir del monto y lo manda en centavos", async () => {
      const { user, sheet } = await setup();
      api(["valid"]);
      await capture(user);
      await waitFor(() => expect(uuid()).toBeInTheDocument());
      const sum = screen.getByTestId("ops-external-folio-sum");
      expect(sum).toHaveAttribute("aria-live", "polite");
      expect(amount()).toHaveAttribute("inputmode", "decimal");
      expect(amount()).toHaveAccessibleDescription(
        "Cópialo del XML o del PDF; no lo calcules. Si el complemento incluye otros pagos, escribe solo el monto de este.",
      );
      fill(null);
      await user.type(amount(), "$2,590.28");
      expect(sum).toBeEmptyDOMElement();
      await user.tab();
      expect(sum).toHaveTextContent("Con el del sistema suma $5,180.56: cuadra con lo pagado de estas facturas.");
      await user.click(screen.getByRole("checkbox"));
      net.get.mockResolvedValue(coexistingOf(CAPTURED));
      await user.click(button("Guardar folio"));
      await waitFor(() => expect(sheet).toHaveTextContent("Folio capturado"));
      expect(folioBody()).toEqual([
        {
          expected_version: 1,
          uuid: FOLIO_UUID,
          issued_on: "2026-12-10",
          issued_by_name: "Laura Ortiz",
          files_location: "Carpeta diciembre",
          amount_cents: 259028,
          confirmed: true,
        },
      ]);
    });

    it.each(["", "0", "abc"])("vigente: el monto «%s» no sirve", async (money) => {
      const { user, sheet } = await setup();
      api(["valid"]);
      await capture(user);
      await waitFor(() => expect(uuid()).toBeInTheDocument());
      fill(money);
      await user.click(screen.getByRole("checkbox"));
      await user.click(button("Guardar folio"));
      await waitFor(() =>
        expect(sheet).toHaveTextContent("Escribe el monto que dice el complemento, mayor que $0.00."),
      );
      expect(amount()).toHaveFocus();
      expect(folioBody()).toEqual([]);
    });

    it("no cuadra: solo lo dice la API; error y aviso salen y se quitan juntos", async () => {
      const { user, sheet } = await setup();
      api(["valid"], async () => {
        throw new ApiError("x", 422, "SAAS_CFDI_COMPLEMENTS_SUM_MISMATCH", { sum_cents: 518055, paid_cents: 518056 });
      });
      await capture(user);
      await waitFor(() => expect(uuid()).toBeInTheDocument());
      fill("2590.27");
      await user.click(screen.getByRole("checkbox"));
      expect(sheet).not.toHaveTextContent("Los dos suman");
      await user.click(button("Guardar folio"));
      await waitFor(() => expect(sheet).toHaveTextContent(S3B));
      expect(amount()).toHaveAccessibleDescription(expect.stringContaining(S3));
      expect(amount()).toHaveFocus();
      expect(screen.getByTestId("ops-external-folio-sum")).toBeEmptyDOMElement();
      put(amount(), "2590.28");
      await waitFor(() => expect(sheet).not.toHaveTextContent(S3B));
      expect(sheet).not.toHaveTextContent("Los dos suman");
    });

    it("la API pide el monto: su error va en ese campo", async () => {
      const { user } = await setup();
      const message = "Escribe el monto que dice el complemento, mayor que $0.00.";
      api(["valid"], async () => {
        throw new ApiError(message, 422, "SAAS_EXTERNAL_COMPLEMENT_INVALID", { field: "amount_cents" });
      });
      await capture(user);
      await waitFor(() => expect(uuid()).toBeInTheDocument());
      fill();
      await user.click(screen.getByRole("checkbox"));
      await user.click(button("Guardar folio"));
      await waitFor(() => expect(amount()).toHaveAccessibleDescription(expect.stringContaining(message)));
    });

    it("cancelado en el SAT: exige que las incluya todas, sin monto", async () => {
      const { user, sheet } = await setup();
      api(["cancelled"]);
      await capture(user);
      await waitFor(() => expect(sheet).toHaveTextContent(S4));
      expect(screen.queryByLabelText("Monto del pago en el complemento")).toBeNull();
      const data = screen.getByTestId("ops-external-complement-review");
      expect(data).toHaveTextContent("8F3A61D2");
      expect(data).toHaveTextContent("B27E90C4");
      fill(null);
      await user.click(screen.getByRole("checkbox", { name: S8 }));
      await user.click(button("Guardar folio"));
      await waitFor(() => expect(folioBody()).toHaveLength(1));
      expect(folioBody()[0]).not.toHaveProperty("amount_cents");
    });

    it("ya guardado como cancelado: abre directo, sin consultar otra vez", async () => {
      const { user, sheet } = await setup(coexistingOf({}, { status: "cancelled" }));
      await capture(user);
      expect(sheet).toHaveTextContent(S4);
      expect(net.post).not.toHaveBeenCalled();
    });

    it("una factura sin folio fiscal conocido se muestra, sin ese dato", async () => {
      await setup(
        coexistingOf({}, {
          status: "cancelled",
          covered_invoices: [{ charge_folio: "TLXC-2611-0012", uuid: null, paid_cents: 259028 }],
        }),
      );
      expect(screen.getByTestId("ops-external-complement-review")).toHaveTextContent(
        "TLXC-2611-0012 · del sistemaImporte pagado$2,590.28",
      );
    });

    it.each([
      ["in_process", S5],
      ["unconfirmed", S5B],
      ["falla", S5B],
    ])("%s: no deja capturar y «Reintentar» consulta otra vez", async (result, text) => {
      const { user, sheet } = await setup();
      api([result, "valid"]);
      await capture(user);
      await waitFor(() => expect(sheet).toHaveTextContent(text));
      expect(document.activeElement).toHaveTextContent(text);
      expect(screen.queryByLabelText("Folio fiscal del complemento")).toBeNull();
      expect(screen.queryByRole("button", { name: "Guardar folio" })).toBeNull();
      expect(button("Volver")).toBeInTheDocument();
      await user.click(button("Reintentar"));
      await waitFor(() => expect(sheet).toHaveTextContent(S6));
      expect(net.post).toHaveBeenCalledTimes(2);
    });

    it.each([
      ["cancel_requested", S5],
      ["cancel_pending", S5],
      ["in_review", S5B],
    ])("guardado como %s, la API no consulta al SAT: tampoco deja capturar", async (status, text) => {
      const { user, sheet } = await setup(coexistingOf({}, { status }));
      net.post.mockResolvedValue(notCheckedOf(status));
      await capture(user);
      await waitFor(() => expect(sheet).toHaveTextContent(text));
      expect(screen.queryByRole("button", { name: "Guardar folio" })).toBeNull();
    });

    it("fuera de plazo, el aviso lo dice", async () => {
      const { user, sheet } = await setup(coexistingOf(LATE));
      net.post.mockResolvedValue(checkedOf("in_process", LATE));
      await capture(user);
      await waitFor(() => expect(sheet).toHaveTextContent("El plazo venció el 5 ene 2027: si no puedes esperar"));
    });

    it.each([
      ["cancelled", S4],
      ["in_process", S5],
      ["unconfirmed", S5B],
    ])("cambió a %s con la captura abierta: conserva lo escrito y pide revisar otra vez", async (sat_status, text) => {
      const { user, sheet } = await setup();
      api(["valid", "valid"], async () => {
        if (sat_status === "cancelled") net.get.mockResolvedValue(coexistingOf({}, { status: "cancelled" }));
        throw new ApiError(SHORT, 409, "SAAS_CFDI_COEXISTING_COMPLEMENT_NOT_VALID", {
          uuid: OURS,
          sat_status,
          deadline: "2027-01-05",
          days_left: 22,
          ...(sat_status === "cancelled" ? { saved: true } : {}),
        });
      });
      await capture(user);
      await waitFor(() => expect(uuid()).toBeInTheDocument());
      fill();
      await user.click(screen.getByRole("checkbox"));
      await user.click(button("Guardar folio"));
      await waitFor(() => expect(sheet).toHaveTextContent(text));
      await waitFor(() => expect(document.activeElement).toHaveTextContent(text));
      expect(sheet).not.toHaveTextContent(SHORT);
      if (sat_status !== "cancelled") {
        expect(screen.queryByRole("button", { name: "Guardar folio" })).toBeNull();
        await user.click(button("Reintentar"));
        await waitFor(() => expect(uuid()).toBeInTheDocument());
        expect(amount()).toHaveValue("2590.28");
      } else {
        expect(screen.queryByLabelText("Monto del pago en el complemento")).toBeNull();
        await user.click(screen.getByRole("checkbox", { name: S8 }));
        await user.click(button("Guardar folio"));
        await waitFor(() => expect(folioBody()).toHaveLength(2));
        expect(folioBody()[1]).not.toHaveProperty("amount_cents");
        expect(folioBody()[1]).toMatchObject({ expected_version: 1 });
        return;
      }
      expect(uuid()).toHaveValue(FOLIO_UUID);
      expect(screen.getByRole("checkbox")).not.toBeChecked();
    });

    it("«Volver» a media consulta no regresa solo a la captura; al volver a abrir, la casilla sale sin marcar", async () => {
      const { user, sheet } = await setup();
      let answer!: (value: unknown) => void;
      net.post.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
      await capture(user);
      await user.click(button("Volver"));
      answer(checkedOf("valid"));
      await waitFor(() => expect(button("Capturar folio")).toBeInTheDocument());
      expect(sheet).not.toHaveTextContent(S6);
      api(["valid", "valid"]);
      await capture(user);
      await waitFor(() => expect(uuid()).toBeInTheDocument());
      fill();
      await user.click(screen.getByRole("checkbox"));
      await user.click(button("Volver"));
      await capture(user);
      await waitFor(() => expect(uuid()).toHaveValue(FOLIO_UUID));
      expect(screen.getByRole("checkbox")).not.toBeChecked();
    });
  });
});
