import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import axios, { AxiosError } from "axios";
import { ApiError, setupErrorInterceptor } from "@shared/api/interceptors/error-handler";
import { UNCONFIRMED_REQUEST_COPY } from "@shared/api/sendOnce";
import { platformCopy } from "../copy/platformCopy";
import { OpsReleaseCfdiSheet, type OpsReleaseCfdiSheetProps } from "./OpsReleaseCfdiSheet";
import "./opsTokens.css";

const { mutateAsync, toast, state } = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  toast: vi.fn(),
  state: { isPending: false },
}));

vi.mock("../../application/hooks/usePlatformSaasCfdi", () => ({
  useReleasePlatformSaasCfdi: () => ({ mutateAsync, isPending: state.isPending }),
}));
vi.mock("@shared/hooks", () => ({ useToast: () => ({ toast }) }));

const held = platformCopy.ar.heldCfdi;

const R01 = "01 · con errores, sustituida por otra factura";
const R02 = "02 · con errores, sin otra factura que la sustituya";
const R03 = "03 · no se llevó a cabo la operación";
const R04 = "04 · factura global";
const UNKNOWN = "No lo sé";
const NO_OTHER = "No hay otra factura de este cobro, ni vigente ni cancelada";
const OTHER_ACTIVE = "Hay otra, y está vigente";
const OTHER_CANCELLED = "Hay otra, y está cancelada";
const CHECKS = [
  "Nadie está por hacer otra factura a mano. Lo confirmé con el emisor y su contador.",
  "El servicio se dio y el cobro sigue activo.",
  "Los datos del cliente, el importe y la forma de pago son correctos hoy.",
];
const CHECK_03 = "Ya avisé al contador que se usó el motivo 03 aunque el servicio sí se dio.";
const PROOF = "Qué comprueba que el servicio sí se dio";
const E6 = "Confirma este punto para liberar la factura.";

const ack = () => screen.getByLabelText("Dónde guardaste el acuse");
const searchRef = () => screen.getByLabelText("Dónde guardaste la captura de la búsqueda");
const submit = () => screen.getByRole("button", { name: /^(Liberar para timbrar|Liberando…)$/ });
const radio = (name: string) => screen.getByLabelText(name);
const choices = () => [...screen.getAllByRole("radio"), ...screen.getAllByRole("checkbox")];

/** El error como lo recibe la hoja: el interceptor real deja 401, 402 y 403 sin convertir. */
async function apiFailure(status: number, code: string, message = "Mensaje del api"): Promise<unknown> {
  const client = axios.create({
    adapter: async (config) => {
      const response = { status, statusText: "", headers: {}, config, data: { error: message, code } };
      throw new AxiosError(`Request failed with status code ${status}`, undefined, config, null, response);
    },
  });
  setupErrorInterceptor(client);
  return client.post("/release").then(
    () => {
      throw new Error("debía fallar");
    },
    (error: unknown) => error,
  );
}

const PROPS: OpsReleaseCfdiSheetProps = {
  cfdiId: "c-1",
  open: true,
  onOpenChange: vi.fn(),
  folio: "TLXC-2610-0131",
  accountName: "Transportes Ejemplo",
  totalCents: 719200,
  preview: {
    legalName: "TRANSPORTES EJEMPLO DEL CENTRO",
    rfc: "TEC000000XX1",
    totalCents: 719200,
    paymentMethod: "PPD",
    yearCrossing: null,
  },
  blockedCode: null,
};

function show(over: Partial<OpsReleaseCfdiSheetProps> = {}) {
  const onOpenChange = vi.fn();
  const ui = (more: Partial<OpsReleaseCfdiSheetProps> = {}) => (
    <div className="platform-ops">
      <OpsReleaseCfdiSheet {...PROPS} onOpenChange={onOpenChange} {...over} {...more} />
    </div>
  );
  const { rerender } = render(ui());
  return { onOpenChange, update: (more: Partial<OpsReleaseCfdiSheetProps>) => rerender(ui(more)) };
}

type User = ReturnType<typeof userEvent.setup>;

async function fill(user: User, reason = R02) {
  await user.click(radio(reason));
  await user.type(ack(), " Acuse.pdf ");
  await user.click(radio(NO_OTHER));
  await user.type(searchRef(), "SAT.png");
  for (const label of CHECKS) await user.click(screen.getByLabelText(label));
}

const INPUT_02 = {
  cancelReason: "02",
  cancelAckRef: "Acuse.pdf",
  searchResult: "none",
  searchRef: "SAT.png",
  searchDate: "2026-11-18",
  confirmations: { noOtherInProgress: true, serviceGiven: true, dataCorrect: true },
};

describe("OpsReleaseCfdiSheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Solo la fecha: los temporizadores siguen reales para los clics.
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-18T18:00:00.000Z") });
    state.isPending = false;
    mutateAsync.mockResolvedValue(undefined);
  });
  afterEach(() => vi.useRealTimers());

  it("explica qué cambia, con qué datos saldría y que no se deshace; empieza en blanco", () => {
    show();
    const dialog = screen.getByRole("dialog", {
      name: "Liberar la factura del cobro TLXC-2610-0131",
    });
    expect(dialog).toHaveAccessibleDescription(/^Transportes Ejemplo · \$7,192\.00/);
    expect(dialog).toHaveClass("ops-release-sheet");
    for (const text of [
      "Libérala solo si confirmaste que no hay otra factura de este cobro, ni vigente ni cancelada. Si ya hay una vigente, quedarían dos.",
      "La factura vuelve a la cola de timbrado y saldrá ligada a la anterior, ya cancelada.",
      "La liberación vale solo hoy, hasta las 23:59 del centro de México. Si hoy no se timbra, tendrás que confirmarlo de nuevo.",
      "El cobro, su monto y sus pagos.",
      "Una vez timbrada, no se puede deshacer aquí",
      "Una factura timbrada solo se quita cancelándola ante el SAT.",
      "Está en el acuse de la solicitud de cancelación.",
      "Nombre del archivo o carpeta. Aquí no se sube.",
      "Debe mostrar la fecha de hoy.",
    ]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    expect(screen.getByText("Con qué datos saldría").parentElement).toHaveTextContent(
      "TRANSPORTES EJEMPLO DEL CENTRO · TEC000000XX1 · $7,192.00 · a crédito",
    );
    expect(screen.queryByText(/cruza de año/)).toBeNull();
    const labels = screen
      .getAllByRole<HTMLInputElement>("radio")
      .map((input) => input.labels?.[0].textContent);
    expect(labels).toEqual([
      R01,
      R02,
      R03,
      R04,
      UNKNOWN,
      NO_OTHER,
      OTHER_ACTIVE,
      OTHER_CANCELLED,
    ]);
    for (const option of choices()) expect(option).not.toBeChecked();
    expect(screen.queryByLabelText(PROOF)).toBeNull();
    expect(screen.queryByLabelText(CHECK_03)).toBeNull();
    expect(submit()).toBeEnabled();
  });

  it("al abrir, el foco queda en la hoja y no salta los avisos", async () => {
    show();
    await vi.waitFor(() => expect(screen.getByRole("dialog")).toHaveFocus());
  });

  it("la ayuda de la búsqueda va antes de sus opciones", () => {
    show();
    const group = screen.getByRole("group", {
      name: "¿Qué salió hoy en la búsqueda del Portal del SAT?",
    });
    const help = within(group).getByText(
      "El emisor busca las facturas emitidas al cliente desde la fecha de la anterior hasta hoy. Incluye las canceladas; no cuentes la anterior. Si cambió el RFC, busca con los dos.",
    );
    expect(help.compareDocumentPosition(radio(NO_OTHER))).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(group).toHaveAccessibleDescription(help.textContent ?? "");
    expect(
      screen.getByRole("group", { name: "¿Con qué motivo se canceló la anterior?" }),
    ).toContainElement(radio(R02));
  });

  it("sin folio de cobro el título no deja un hueco", () => {
    show({ folio: null });
    expect(
      screen.getByRole("heading", { name: "Liberar la factura del cobro" }),
    ).toBeInTheDocument();
  });

  it.each([
    ["contado pagado", "PUE", "de contado"],
    ["crédito por cobrar", "PPD", "a crédito"],
  ] as const)("sola, con un cobro de %s: libera igual", async (_name, paymentMethod, text) => {
    const user = userEvent.setup();
    show({ preview: { ...PROPS.preview!, paymentMethod } });
    expect(screen.getByText("Con qué datos saldría").parentElement).toHaveTextContent(
      new RegExp(`${text}$`),
    );
    await fill(user);
    await user.click(submit());
    expect(mutateAsync).toHaveBeenCalledExactlyOnceWith({ cfdiId: "c-1", input: INPUT_02 });
  });

  it.each([
    ["original", "la anterior"],
    ["payment", "el pago"],
  ] as const)("cambio de año por %s: avisa y no bloquea", (source, subject) => {
    show({
      preview: { ...PROPS.preview!, yearCrossing: { source, year: 2026, issueYear: 2027 } },
    });
    expect(
      screen.getByText(
        `Esta factura cruza de año: ${subject} es de 2026 y esta saldría con fecha de 2027. Avisa a quien presenta tus declaraciones y al cliente: puede afectar su deducción.`,
      ),
    ).toBeInTheDocument();
    expect(submit()).toBeEnabled();
  });

  describe("el cobro ya se devolvió completo", () => {
    const TEXT = {
      queued:
        "Este cobro se devolvió completo; la devolución se registró el 03 dic 2026. Libera solo si el servicio se dio y la devolución fue un descuento: saldrá la factura por el total y después la nota de crédito por lo devuelto. Si el servicio no se dio o el cliente aún debe el cobro, no la liberes: consulta a tu contador.",
      missing:
        "Este cobro se devolvió completo; la devolución se registró el 03 dic 2026. Libera solo si el servicio se dio y la devolución fue un descuento: saldrá la factura por el total, pero la consola no hará la nota de crédito de todo o parte de lo devuelto. En cuanto se timbre, pide a tu contador que haga a mano la que falte, ese mismo día. Si el servicio no se dio o el cliente aún debe el cobro, no la liberes: consulta a tu contador.",
    };
    const preview = (creditNotes: "queued" | "missing") => ({
      ...PROPS.preview!,
      fullRefund: { registeredOn: "2026-12-03", creditNotes },
    });

    it.each([
      ["queued", "missing"],
      ["missing", "queued"],
    ] as const)("notas %s: su texto con la fecha, y libera igual", async (creditNotes, other) => {
      const user = userEvent.setup();
      show({ preview: preview(creditNotes) });
      expect(screen.getByText(TEXT[creditNotes])).toBeInTheDocument();
      expect(screen.queryByText(TEXT[other])).toBeNull();
      expect(submit()).toBeEnabled();
      await fill(user);
      await user.click(submit());
      expect(mutateAsync).toHaveBeenCalledExactlyOnceWith({ cfdiId: "c-1", input: INPUT_02 });
    });

    it("con cambio de año salen los dos, y este primero", () => {
      show({
        preview: {
          ...preview("missing"),
          yearCrossing: { source: "original", year: 2026, issueYear: 2027 },
        },
      });
      const refund = screen.getByText(TEXT.missing);
      const crossing = screen.getByText(/^Esta factura cruza de año/);
      expect(screen.getByText("Con qué datos saldría")).toAppearBefore(refund);
      expect(refund).toAppearBefore(crossing);
    });

    it.each([
      ["sin devolución completa", { ...PROPS.preview!, fullRefund: null }],
      ["con un API anterior", PROPS.preview],
      ["sin datos de salida", null],
    ])("%s: sin aviso", (_case, value) => {
      show({ preview: value });
      expect(screen.queryByText(/se devolvió completo/)).toBeNull();
      expect(submit()).toBeEnabled();
    });
  });

  it("vacía: un error por campo, sin enviar, con el foco en el primero", async () => {
    const user = userEvent.setup();
    show();
    await user.click(submit());
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(radio(R01)).toHaveFocus();
    expect(radio(R01)).toHaveAccessibleDescription("Elige el motivo que dice el acuse.");
    expect(ack()).toBeInvalid();
    expect(ack()).toHaveAccessibleDescription(
      "Nombre del archivo o carpeta. Aquí no se sube. Escribe dónde guardaste el acuse, de 5 a 200 caracteres.",
    );
    expect(radio(NO_OTHER)).toHaveAccessibleDescription("Elige qué salió en la búsqueda.");
    expect(searchRef()).toBeInvalid();
    expect(searchRef()).toHaveAccessibleDescription(
      "Debe mostrar la fecha de hoy. Escribe dónde guardaste la captura, de 5 a 200 caracteres.",
    );
    expect(screen.getByLabelText(CHECKS[0])).toHaveAccessibleDescription(E6);
    expect(screen.getByLabelText(CHECKS[1])).toHaveAccessibleDescription(
      "Confírmalo para liberar. Si el servicio no se dio, no la liberes: anula el cobro con el motivo de servicio no dado. Si ya está pagado, consulta a tu contador.",
    );
    expect(screen.getByLabelText(CHECKS[2])).toHaveAccessibleDescription(E6);
  });

  it("motivo 03: pide la prueba y el aviso al contador, y los envía", async () => {
    const user = userEvent.setup();
    show();
    await fill(user, R03);
    await user.type(screen.getByLabelText(PROOF), "corto");
    await user.click(submit());
    expect(mutateAsync).not.toHaveBeenCalled();
    expect(screen.getByLabelText(PROOF)).toHaveFocus();
    expect(screen.getByLabelText(PROOF)).toHaveAccessibleDescription(
      "Por ejemplo, el uso de la cuenta en ese mes. Escribe qué comprueba el servicio, de 10 a 500 caracteres.",
    );
    expect(screen.getByLabelText(CHECK_03)).toHaveAccessibleDescription(E6);

    await user.type(screen.getByLabelText(PROOF), ": 214 viajes");
    await user.click(screen.getByLabelText(CHECK_03));
    await user.click(submit());
    expect(mutateAsync).toHaveBeenCalledExactlyOnceWith({
      cfdiId: "c-1",
      input: {
        ...INPUT_02,
        cancelReason: "03",
        serviceProof: "corto: 214 viajes",
        confirmations: { ...INPUT_02.confirmations, accountantNotified: true },
      },
    });
  });

  it("solo con el motivo 03 elegido, también marca la prueba y el aviso al contador", async () => {
    const user = userEvent.setup();
    show();
    await user.click(radio(R03));
    await user.click(submit());
    expect(ack()).toHaveFocus();
    expect(screen.getByLabelText(PROOF)).toBeInvalid();
    expect(screen.getByLabelText(CHECK_03)).toHaveAccessibleDescription(E6);
  });

  it("al quitar el motivo 03 se borran su prueba y su casilla, y no se envían", async () => {
    const user = userEvent.setup();
    show();
    await fill(user, R03);
    await user.type(screen.getByLabelText(PROOF), "Reporte de uso");
    await user.click(screen.getByLabelText(CHECK_03));
    await user.click(radio(R02));
    expect(screen.queryByLabelText(PROOF)).toBeNull();
    expect(screen.queryByLabelText(CHECK_03)).toBeNull();
    await user.click(radio(R03));
    expect(screen.getByLabelText(PROOF)).toHaveValue("");
    expect(screen.getByLabelText(CHECK_03)).not.toBeChecked();
    await user.click(radio(R02));
    await user.click(submit());
    expect(mutateAsync).toHaveBeenCalledExactlyOnceWith({ cfdiId: "c-1", input: INPUT_02 });
    // Una clave con `undefined` pasaría la comparación anterior.
    const { input } = mutateAsync.mock.calls[0][0];
    expect(input).not.toHaveProperty("serviceProof");
    expect(input.confirmations).not.toHaveProperty("accountantNotified");
  });

  it.each([
    [R01, held.substitutedReason],
    [
      R04,
      "No se puede liberar: el motivo 04 es para facturas globales y no debería aparecer aquí. Consulta a tu contador.",
    ],
    [
      UNKNOWN,
      "Sin el motivo no se puede liberar. Pide al emisor el acuse de la solicitud de cancelación.",
    ],
    [OTHER_ACTIVE, held.otherActive],
    [
      OTHER_CANCELLED,
      "No se puede liberar: la nueva tendría que indicar que sustituye a esa otra factura, y esta indica la anterior. Consulta a tu contador.",
    ],
  ])("«%s» bloquea junto a su campo, sin otros errores, hasta cambiarla", async (option, text) => {
    const user = userEvent.setup();
    show();
    await user.click(submit());
    await user.click(radio(option));
    const group = radio(option).closest("fieldset")!;
    expect(group.parentElement).toContainElement(screen.getByText(text));
    expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(0);
    expect(submit()).toBeDisabled();
    // Enter en un campo tampoco la envía.
    await user.type(ack(), "Acuse.pdf{Enter}");
    expect(mutateAsync).not.toHaveBeenCalled();

    await user.click(radio(group.contains(radio(R02)) ? R02 : NO_OTHER));
    expect(screen.queryByText(text)).toBeNull();
    expect(submit()).toBeEnabled();
  });

  const F2 =
    "El SAT todavía no muestra cancelada la factura anterior, así que esta no se puede liberar.";
  const F3 = "Falta confirmar si esta factura se timbró. No se puede liberar hasta saberlo.";
  const F5 = "Este cobro ya no está activo. Su factura no se puede liberar.";
  const F11 =
    "La emisión no está activa para esta cuenta, así que la factura no saldría hoy. Actívala antes de liberarla.";

  it.each([
    ["SAAS_CFDI_RELEASE_ORIGINAL_NOT_CANCELLED", F2],
    ["SAAS_CFDI_STAMP_UNCONFIRMED", F3],
    ["SAAS_CFDI_RELEASE_RFC_CHANGED", held.rfcChanged],
    ["SAAS_CFDI_RELEASE_CHARGE_INACTIVE", F5],
    ["SAAS_CFDI_ACCOUNT_NOT_ENABLED", F11],
  ])("%s al abrir: lo dice y el botón está apagado", (blockedCode, text) => {
    show({ blockedCode });
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(submit()).toBeDisabled();
  });

  it.each([
    [
      "SAAS_CFDI_NOT_RELEASABLE",
      409,
      "Esta factura ya no está detenida por este motivo. Actualiza la página y revisa su estado.",
    ],
    ["SAAS_CFDI_RELEASE_ORIGINAL_NOT_CANCELLED", 409, F2],
    ["SAAS_CFDI_STAMP_UNCONFIRMED", 409, F3],
    ["SAAS_CFDI_RELEASE_RFC_CHANGED", 409, held.rfcChanged],
    ["SAAS_CFDI_RELEASE_CHARGE_INACTIVE", 409, F5],
    [
      "SAAS_CFDI_RELEASE_REASON_NOT_ALLOWED",
      422,
      "Solo se puede liberar si la anterior se canceló con motivo 02 o 03.",
    ],
    ["VALIDATION_ERROR", 400, "Faltan datos para liberar la factura. Revisa los campos."],
    [
      "SAAS_CFDI_ALREADY_RELEASED",
      409,
      "Esta factura ya se liberó hoy y está en cola de timbrado.",
    ],
    [
      "PLATFORM_ROLE_FORBIDDEN",
      403,
      "Solo el propietario de la plataforma puede liberar esta factura.",
    ],
    ["PLATFORM_MFA_ENROLLMENT_REQUIRED", 403, "Mensaje del api"],
    ["UNAUTHORIZED", 401, "Mensaje del api"],
    ["SAAS_CFDI_ACCOUNT_NOT_ENABLED", 422, F11],
    ["SAAS_CFDI_NOT_FOUND", 404, "Mensaje del api"],
  ])("%s (%i): su texto con el foco, y conserva lo capturado", async (code, status, text) => {
    mutateAsync.mockRejectedValue(await apiFailure(status, code));
    const user = userEvent.setup();
    const { onOpenChange } = show();
    await fill(user);
    await user.click(submit());
    const alert = (await screen.findByText(text)).closest('[role="alert"]');
    expect(alert!.parentElement).toHaveFocus();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(toast).not.toHaveBeenCalled();
    expect(radio(R02)).toBeChecked();
    expect(ack()).toHaveValue(" Acuse.pdf ");
    expect(screen.getByLabelText(CHECKS[2])).toBeChecked();
  });

  it("sin respuesta de red no afirma el resultado", async () => {
    mutateAsync.mockRejectedValue(new ApiError("Network Error", 0));
    const user = userEvent.setup();
    show();
    await fill(user);
    await user.click(submit());
    expect(await screen.findByText(UNCONFIRMED_REQUEST_COPY.description)).toBeInTheDocument();
  });

  it("al liberar avisa y se cierra", async () => {
    const user = userEvent.setup();
    const { onOpenChange } = show();
    await fill(user);
    await user.click(submit());
    expect(toast).toHaveBeenCalledExactlyOnceWith({
      title: "Factura liberada por hoy",
      description:
        "Quedó en cola de timbrado. Si hoy no se timbra, tendrás que confirmarlo de nuevo.",
      variant: "success",
    });
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("manda el día en que se abrió, en México, aunque se envíe al día siguiente", async () => {
    vi.setSystemTime(new Date("2026-11-19T05:58:00.000Z"));
    const user = userEvent.setup();
    const { update } = show();
    await fill(user);
    vi.setSystemTime(new Date("2026-11-19T06:01:00.000Z"));
    await user.click(submit());
    expect(mutateAsync.mock.calls[0][0].input.searchDate).toBe("2026-11-18");

    update({ open: false });
    update({ open: true });
    await fill(user);
    await user.click(submit());
    expect(mutateAsync.mock.calls[1][0].input.searchDate).toBe("2026-11-19");
  });

  describe("cambió el día con la hoja abierta", () => {
    const F9 = "Ya es otro día. Repite la búsqueda en el Portal del SAT y confirma de nuevo.";
    const dayChanged = () => new ApiError("x", 409, "SAAS_CFDI_RELEASE_DAY_CHANGED");

    /** Llena la hoja con motivo 03 el 31 de diciembre y la envía ya el 1 de enero. */
    async function sendNextDay(user: User) {
      vi.setSystemTime(new Date("2027-01-01T05:58:00.000Z"));
      const sheet = show();
      await fill(user, R03);
      await user.type(screen.getByLabelText(PROOF), "214 viajes en diciembre");
      await user.click(screen.getByLabelText(CHECK_03));
      vi.setSystemTime(new Date("2027-01-01T06:01:00.000Z"));
      mutateAsync.mockRejectedValueOnce(dayChanged());
      await user.click(submit());
      await screen.findByText(F9);
      return sheet;
    }

    it("vacía la búsqueda y las casillas, conserva lo demás y enfoca el aviso", async () => {
      const user = userEvent.setup();
      const { onOpenChange } = await sendNextDay(user);
      expect(onOpenChange).not.toHaveBeenCalled();
      expect(screen.getByText(F9).closest('[role="alert"]')!.parentElement).toHaveFocus();
      expect(radio(R03)).toBeChecked();
      expect(ack()).toHaveValue(" Acuse.pdf ");
      expect(screen.getByLabelText(PROOF)).toHaveValue("214 viajes en diciembre");
      expect(radio(NO_OTHER)).not.toBeChecked();
      expect(searchRef()).toHaveValue("");
      for (const box of screen.getAllByRole("checkbox")) expect(box).not.toBeChecked();
      expect(document.querySelectorAll('[aria-invalid="true"]')).toHaveLength(0);
      expect(submit()).toBeEnabled();
    });

    it("sin repetirla no envía y marca lo que falta; al llenarla manda el día nuevo", async () => {
      const user = userEvent.setup();
      await sendNextDay(user);
      await user.click(submit());
      expect(mutateAsync).toHaveBeenCalledTimes(1);
      expect(radio(NO_OTHER)).toHaveFocus();
      expect(radio(NO_OTHER)).toHaveAccessibleDescription("Elige qué salió en la búsqueda.");
      expect(searchRef()).toBeInvalid();
      for (const label of [...CHECKS, CHECK_03]) {
        expect(screen.getByLabelText(label)).toHaveAccessibleDescription(/^Conf[ií]rma/);
      }
      expect(ack()).toBeValid();
      expect(screen.getByText(F9)).toBeInTheDocument();

      await user.click(radio(NO_OTHER));
      await user.type(searchRef(), "SAT 1 ene.png");
      for (const label of [...CHECKS, CHECK_03]) await user.click(screen.getByLabelText(label));
      expect(screen.getByText(F9)).toBeInTheDocument();
      await user.click(submit());
      expect(mutateAsync.mock.calls.map(([call]) => call.input.searchDate)).toEqual([
        "2026-12-31",
        "2027-01-01",
      ]);
      expect(mutateAsync.mock.calls[1][0].input).toMatchObject({
        cancelReason: "03",
        cancelAckRef: "Acuse.pdf",
        searchRef: "SAT 1 ene.png",
        serviceProof: "214 viajes en diciembre",
      });
      expect(screen.queryByText(F9)).toBeNull();
    });

    it("con los datos nuevos aparecen el cambio de año y lo que hoy la impida", async () => {
      const user = userEvent.setup();
      const { update } = await sendNextDay(user);
      update({
        preview: {
          ...PROPS.preview!,
          legalName: "NOMBRE NUEVO",
          yearCrossing: { source: "original", year: 2026, issueYear: 2027 },
        },
        blockedCode: "SAAS_CFDI_ACCOUNT_NOT_ENABLED",
      });
      expect(screen.getByText("NOMBRE NUEVO")).toBeInTheDocument();
      expect(screen.getByText(/^Esta factura cruza de año/)).toBeInTheDocument();
      expect(screen.getByText(F9)).toBeInTheDocument();
      expect(screen.getByText(F11)).toBeInTheDocument();
      expect(submit()).toBeDisabled();
      expect(radio(R03)).toBeChecked();
    });

    it("con otro error, el día no cambia", async () => {
      vi.setSystemTime(new Date("2026-11-19T05:58:00.000Z"));
      const user = userEvent.setup();
      show();
      await fill(user);
      vi.setSystemTime(new Date("2026-11-19T06:01:00.000Z"));
      mutateAsync.mockRejectedValueOnce(new ApiError("Mensaje del api", 500, "X"));
      await user.click(submit());
      await screen.findByText("Mensaje del api");
      await user.click(submit());
      expect(mutateAsync.mock.calls[1][0].input.searchDate).toBe("2026-11-18");
    });
  });

  it("al reabrir vuelve en blanco y sin el error anterior", async () => {
    mutateAsync.mockRejectedValue(new ApiError("x", 409, "SAAS_CFDI_ALREADY_RELEASED"));
    const user = userEvent.setup();
    const { update } = show();
    await fill(user);
    await user.click(submit());
    await screen.findByText(/ya se liberó hoy/);
    update({ open: false });
    update({ open: true });
    expect(screen.queryByText(/ya se liberó hoy/)).toBeNull();
    expect(ack()).toHaveValue("");
    expect(searchRef()).toHaveValue("");
    for (const option of choices()) expect(option).not.toBeChecked();
  });

  it("doble clic: un solo envío", async () => {
    let finish!: (value?: unknown) => void;
    mutateAsync.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const user = userEvent.setup();
    show();
    await fill(user);
    await user.dblClick(submit());
    await vi.waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1));
    finish();
    await vi.waitFor(() => expect(toast).toHaveBeenCalledTimes(1));
    expect(mutateAsync).toHaveBeenCalledTimes(1);
  });

  it("mientras envía, no se cierra ni se reenvía", async () => {
    state.isPending = true;
    const user = userEvent.setup();
    const { onOpenChange } = show();
    expect(submit()).toBeDisabled();
    expect(submit()).toHaveTextContent("Liberando…");
    expect(screen.getByRole("button", { name: "Cancelar" })).toBeDisabled();
    await user.keyboard("{Escape}");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it.each([
    ["escritorio", false, ["Cancelar", "Liberar para timbrar"]],
    ["móvil", true, ["Liberar para timbrar", "Cancelar"]],
  ])("pie en %s: el orden del código es el que se ve", (_name, matches, names) => {
    const original = window.matchMedia;
    window.matchMedia = (query) => ({ ...original(query), matches });
    try {
      show();
      const buttons = within(submit().parentElement!).getAllByRole("button");
      expect(buttons.map((button) => button.textContent)).toEqual(names);
    } finally {
      window.matchMedia = original;
    }
  });
});
