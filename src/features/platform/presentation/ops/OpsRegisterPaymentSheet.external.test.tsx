/**
 * Registrar pago con una factura hecha por fuera, rechazo con la tarjeta en pausa y mismo depósito en
 * partes. Hooks, consulta y mapeo reales; solo se simula la respuesta HTTP. Riesgos: QR-T08 y QR-T19.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { AxiosError, type AxiosResponse } from "axios";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { OpsRegisterPaymentSheet } from "./OpsRegisterPaymentSheet";
import {
  byHand,
  CENTS,
  complementOf,
  joinOf,
  LATE,
  leftByHand,
  NOT_STAMPED,
  OURS,
  OUTSIDE,
  pauseOf,
  previewOf,
  registeredOf,
  RFC_A,
  RFC_B,
  row,
  SPEI_KEY,
  SPLIT_CODE,
  SPLIT_MESSAGE,
} from "./externalComplement.fixtures";

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), toast: vi.fn(), today: "2026-12-10" }));

vi.mock("@shared/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/api")>()),
  apiClient: { get: mocks.get, post: mocks.post },
}));
vi.mock("../../application/hooks/usePlatformAccounts", () => ({
  usePlatformAccount: () => ({
    data: { id: "acc-1", displayName: "Transportes del Bajío", rfc: "TBA0903128K1", subscriptions: [] },
  }),
}));
vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast: mocks.toast }),
}));
vi.mock("./registerPaymentForm", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./registerPaymentForm")>()),
  todayMexicoCity: () => mocks.today,
}));

const TOGETHER =
  "Los 2 cobros pasan a Pagado. Como una factura se hizo por fuera, el sistema no emite complemento para ninguna de las 2: se hace uno solo a mano, con las 2. Queda pendiente en Hoy hasta que captures su folio.";
const NAMED =
  "Lo hace Laura Ortiz, a más tardar el 5 ene 2027. El sistema no lo emite ni le avisa: envíale los datos.";
const ASKING =
  "Se hace a más tardar el 5 ene 2027. El sistema no lo emite ni avisa a nadie: escribe quién lo hará y envíale los datos.";
const NAME_ERROR = "Escribe quién hará el complemento, de 3 a 120 caracteres.";
const FIRST = (n: number) =>
  `${n === 1 ? "El cobro pasa" : `Los ${n} cobros pasan`} a Pagado y queda en Auditoría con tu nombre.`;

const isPreview = (url: unknown) => String(url).endsWith("/payments/preview");
const previews = () => mocks.post.mock.calls.filter(([url]) => isPreview(url));
const registers = () => mocks.post.mock.calls.filter(([url]) => !isPreview(url));
const sent = (n = 0) => registers()[n]![1] as Record<string, unknown>;

/** Del JSON de la API al ApiError que recibe la hoja. */
function apiError(status: number, code: string, error: string, details?: Record<string, unknown>) {
  const response = { status, data: { error, code, details } } as unknown as AxiosResponse;
  return ApiError.fromAxiosError(
    new AxiosError("fallo", undefined, undefined, undefined, response) as Parameters<typeof ApiError.fromAxiosError>[0],
  );
}

type Answer = unknown | Error;
function setup(rows: unknown[], preview: Answer, registerAnswers: Answer[] = [registeredOf(["a", "b"])]) {
  mocks.get.mockImplementation(async (url: string) =>
    url.includes("/external-complements/")
      ? complementOf()
      : { data: rows, pagination: { page: 1, page_size: 100, total: rows.length } },
  );
  let n = 0;
  mocks.post.mockImplementation(async (url: string) => {
    const answer = isPreview(url) ? preview : registerAnswers[Math.min(n++, registerAnswers.length - 1)];
    if (answer instanceof Error) throw answer;
    return answer;
  });
  const onOpenChange = vi.fn();
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient()}>
        <div className="platform-ops">
          <OpsRegisterPaymentSheet accountId="acc-1" open onOpenChange={onOpenChange} />
        </div>
      </QueryClientProvider>
    </MemoryRouter>,
  );
  return { user: userEvent.setup(), onOpenChange };
}

const textOf = (el: HTMLElement) => (el.textContent ?? "").replace(/\s+/g, " ").trim();
const consequence = async () =>
  textOf(await screen.findByTestId("ops-pay-consequence")).replace("Qué pasa al registrar", "").trim();
const notice = () => screen.findByTestId("ops-pay-external-complement");
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
const typeKey = () =>
  fireEvent.change(screen.getByLabelText("Clave de rastreo SPEI"), { target: { value: SPEI_KEY } });
const submit = () => screen.getByTestId("ops-pay-submit");
const BOTH = previewOf({ external_complements: [byHand(["a", "b"])] });

beforeEach(() => {
  vi.clearAllMocks();
  mocks.today = "2026-12-10";
});

describe("Registrar pago · factura hecha por fuera", () => {
  it("una por fuera y otra nuestra: dice quién, para cuándo y que se hace uno solo a mano", async () => {
    setup([OUTSIDE, OURS], BOTH);
    const box = await notice();
    expect(textOf(box)).toContain("Falta un complemento hecho a mano");
    expect(textOf(box)).toContain(NAMED);
    expect(await consequence()).toBe(TOGETHER);
    expect(
      box.compareDocumentPosition(screen.getByTestId("ops-pay-consequence")) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.queryByTestId("ops-pay-two-rfc")).toBeNull();
  });

  it("una sola factura por fuera y a crédito también se consulta", async () => {
    setup([OUTSIDE], previewOf({ external_complements: [byHand(["a"])] }));
    await notice();
    expect(previews()).toHaveLength(1);
    expect(await consequence()).toBe(
      "El cobro pasa a Pagado. Su factura se hizo por fuera, así que su complemento de pago se hace a mano. Queda pendiente en Hoy hasta que captures su folio.",
    );
  });

  it("con otro cobro de contado: el reparto suma el depósito y dice qué monto no usar", async () => {
    const { user } = setup(
      [OUTSIDE, OURS, NOT_STAMPED],
      previewOf({
        external_complements: [byHand(["a", "b"])],
        pue: [{ invoice_id: "c", amount_cents: CENTS, already_stamped: false }],
      }),
    );
    await notice();
    expect(await consequence()).toBe(
      `${TOGETHER.replace("Los 2 cobros", "Los 3 cobros")} El depósito de $7,770.84 se reparte: complemento a mano por $5,180.56 (TLXC-2610-0011 y TLXC-2611-0012) y factura de contado por $2,590.28 (TLXC-2612-0004).`,
    );
    await user.click(screen.getByRole("button", { name: "Ver datos del complemento" }));
    expect(textOf(screen.getByTestId("ops-external-complement-data"))).toContain(
      "Depósito completo: $7,770.84. No uses este monto en el complemento.",
    );
  });

  it("la de fuera es de otro RFC: uno por RFC y la alerta de quién transfirió", async () => {
    setup(
      [OURS, OUTSIDE],
      previewOf({
        complements: [{ receiver_rfc: RFC_A, invoice_ids: ["b"], amount_cents: CENTS }],
        external_complements: [byHand(["a"], { receiver_rfc: RFC_B })],
      }),
    );
    await notice();
    expect(await consequence()).toBe(
      "Se hacen 2 complementos, uno por RFC: el sistema emite el de TBA0903128K1 por $2,590.28 y Laura Ortiz hace a mano el de TBN1106154H2 por $2,590.28.",
    );
    expect(textOf(screen.getByTestId("ops-pay-two-rfc"))).toBe(
      "Revisa quién transfirióSi una sola empresa pagó las facturas de las dos, pídele que la próxima vez cada una haga su transferencia.",
    );
  });

  it("por fuera y de contado: sin aviso ámbar", async () => {
    setup([OUTSIDE], previewOf({ pue: [{ invoice_id: "a", amount_cents: CENTS, already_stamped: true }] }));
    await waitFor(async () =>
      expect(await consequence()).toBe(
        "El cobro pasa a Pagado. Su factura se hizo por fuera y es de contado: no lleva complemento.",
      ),
    );
    expect(screen.queryByTestId("ops-pay-external-complement")).toBeNull();
  });

  it("de contado con una advertencia que la hoja no conoce: no afirma que quede así", async () => {
    setup(
      [OUTSIDE],
      previewOf({ pue: [{ invoice_id: "a", amount_cents: CENTS, already_stamped: true }], warnings: ["otra"] }),
    );
    await waitFor(() => expect(previews()).toHaveLength(1));
    await settle();
    expect(await consequence()).toBe(FIRST(1));
  });

  it.each([
    [
      "llegó después de su mes",
      "external_pue_month",
      { deadline: "2027-01-05", days_left: 27 },
      "El pago llegó después del mes de la factura hecha por fueraQuien la hizo debe sustituirla por una a crédito y hacer su complemento a más tardar el 5 ene 2027.",
    ],
    [
      "llegó después de su mes, plazo vencido",
      "external_pue_month",
      { deadline: "2027-01-05", days_left: -2 },
      "El pago llegó después del mes de la factura hecha por fueraQuien la hizo debe sustituirla por una a crédito y hacer su complemento hoy: el plazo venció el 5 ene 2027.",
    ],
    [
      "otra forma de pago",
      "external_pue_form",
      { deadline: null, days_left: null },
      "El pago no tiene la misma forma que la factura hecha por fueraQuien la hizo debe sustituirla por otra de contado con la forma correcta.",
    ],
  ])("por fuera y de contado, %s: lo dice y deja registrar", async (_name, warning, due, text) => {
    setup(
      [OUTSIDE],
      previewOf({
        pue: [{ invoice_id: "a", amount_cents: CENTS, already_stamped: true, external: true, ...due }],
        warnings: [warning],
      }),
    );
    const alert = await screen.findByRole("alert");
    expect(textOf(alert)).toBe(text);
    expect(await consequence()).toBe("El cobro pasa a Pagado.");
    expect(submit()).toBeEnabled();
  });

  it("con la fecha límite vencida y sin responsable pide el nombre y hacerlo hoy", async () => {
    setup([OUTSIDE, OURS], previewOf({ external_complements: [byHand(["a", "b"], { ...LATE, responsible_name: null })] }));
    expect(textOf(await notice())).toContain(
      "Debió hacerse a más tardar el 5 ene 2027. El sistema no lo emite ni avisa a nadie: escribe quién lo hará y pídeselo hoy.",
    );
  });

  it("dice qué hacer con los datos que no tenemos", async () => {
    const { user } = setup(
      [OUTSIDE],
      previewOf({
        external_complements: [
          byHand(["a"], {
            issuer: { name: null, rfc: "SEC180423PQ7" },
            receiver: { name: null, rfc: RFC_A, postal_code: null, tax_regime: null, cfdi_use: "CP01" },
          }),
        ],
      }),
    );
    await notice();
    await user.click(screen.getByRole("button", { name: "Ver datos del complemento" }));
    const data = textOf(screen.getByTestId("ops-external-complement-data"));
    expect(data).toContain("Quién emiteNombreNo lo tenemos. Tómalo del XML de la factura.RFCSEC180423PQ7");
    const ask = "No lo tenemos. Pídele al cliente su constancia vigente.";
    expect(data).toContain(`Quién recibeNombre${ask}RFCTBA0903128K1Código postal${ask}Régimen${ask}UsoCP01 · Pagos`);
  });

  it("con la fecha límite vencida pide hacerlo hoy", async () => {
    setup([OUTSIDE, OURS], previewOf({ external_complements: [byHand(["a", "b"], LATE)] }));
    expect(textOf(await notice())).toContain(
      "Lo hace Laura Ortiz. Debió hacerse a más tardar el 5 ene 2027: pídeselo hoy. El sistema no lo emite ni le avisa: envíale los datos.",
    );
  });

  it("un cierre anterior sin ese dato: la casilla lleva su propia ayuda", async () => {
    setup(
      [OURS, OUTSIDE],
      previewOf({
        complements: [{ receiver_rfc: RFC_A, invoice_ids: ["b"], amount_cents: CENTS }],
        needs_external_confirmation: [
          { invoice_id: "a", folio: "TLXC-2610-0011", amount_cents: CENTS, reason: "external_without_method" },
        ],
      }),
    );
    expect(
      await screen.findByRole("checkbox", { name: "TLXC-2610-0011 no tiene factura a crédito por fuera" }),
    ).toHaveAccessibleDescription(
      "Su factura se hizo por fuera y no guardamos si es de contado o a crédito. Si es a crédito, no marques esta casilla ni registres el pago.",
    );
  });

  it("los datos del complemento: receptor, pago, saldos e IVA; el de la de fuera está en su XML", async () => {
    const { user } = setup([OUTSIDE, OURS], BOTH);
    await notice();
    typeKey();
    const toggle = screen.getByRole("button", { name: "Ver datos del complemento" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const data = textOf(screen.getByTestId("ops-external-complement-data"));
    for (const text of [
      "Monto del complemento$5,180.56",
      "Quién emiteNombreSERVICIOS EJEMPLO DEL CENTRORFCSEC180423PQ7",
      "Código postal37545Régimen601 · General de Ley Personas MoralesUsoCP01 · Pagos",
      "Fecha y hora10 dic 2026, 12:00 · no se capturó la horaForma03 · Transferencia electrónicaMonedaMXN",
      `Clave${SPEI_KEY}`,
      "TLXC-2610-0011 · hecha por fueraFolio fiscal8F3A61D2-4B7C-4E19-9A05-C21D7E6B9F40Parcialidad1Saldo anterior$2,590.28Importe pagado$2,590.28Saldo que queda$0.00IVATómalo del XML de esa factura.",
      "TLXC-2611-0012 · del sistema",
      "Base del IVA$2,233.00Tasa16 %Importe del IVA$357.28",
    ]) {
      expect(data).toContain(text);
    }
    expect(data).not.toContain("Depósito completo");
  });

  it("sin responsable no se envía; al escribirlo se manda uno por RFC", async () => {
    const { user } = setup([OUTSIDE, OURS], previewOf({ external_complements: [byHand(["a", "b"], { responsible_name: null })] }));
    const box = await notice();
    expect(textOf(box)).toContain(ASKING);
    expect(within(box).queryByRole("button", { name: "Cambiar" })).toBeNull();
    typeKey();
    await user.click(submit());
    expect(registers()).toHaveLength(0);
    const field = screen.getByLabelText("Quién hará el complemento");
    expect(field).toHaveFocus();
    expect(field).toBeInvalid();
    expect(field).toHaveAccessibleDescription(`Nombre de la persona. ${NAME_ERROR}`);
    await user.type(field, "  Laura Ortiz ");
    expect(screen.queryByText(NAME_ERROR)).toBeNull();
    await user.click(submit());
    await waitFor(() => expect(registers()).toHaveLength(1));
    expect(sent().external_complements).toEqual([{ receiver_rfc: RFC_A, responsible_name: "Laura Ortiz" }]);
  });

  it("«Cambiar» abre el campo con el nombre guardado; al terminar dice quién lo hace y no se cierra sola", async () => {
    const { user, onOpenChange } = setup([OUTSIDE, OURS], BOTH, [
      registeredOf(["a", "b"], [leftByHand({ responsible_name: "Daniel Vega" })]),
    ]);
    await user.click(within(await notice()).getByRole("button", { name: "Cambiar" }));
    const field = screen.getByLabelText("Quién hará el complemento");
    expect(field).toHaveValue("Laura Ortiz");
    expect(field).toHaveFocus();
    await user.clear(field);
    await user.type(field, "Daniel Vega");
    typeKey();
    await user.click(submit());
    const done = await screen.findByTestId("ops-pay-registered");
    expect(done).toHaveFocus();
    expect(textOf(done)).toBe(
      "Pago registrado: 2 cobros pagadosFalta el complemento: lo hace Daniel Vega a mano, a más tardar el 5 ene 2027.Ver complemento",
    );
    expect(sent().external_complements).toEqual([{ receiver_rfc: RFC_A, responsible_name: "Daniel Vega" }]);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(screen.queryByTestId("ops-pay-submit")).toBeNull();
    await user.click(screen.getAllByRole("button", { name: "Cerrar" }).at(-1)!);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it.each([
    ["vencido", LATE, "Falta el complemento: lo hace Laura Ortiz a mano. El plazo venció el 5 ene 2027: pídeselo hoy."],
    [
      "responsable supuesto",
      { responsible_name: "Daniel Vega", responsible_assumed: true },
      "Del complemento, falta confirmar quién lo hace. Se hace a mano, a más tardar el 5 ene 2027.",
    ],
    [
      "responsable supuesto y vencido",
      { responsible_name: "Daniel Vega", responsible_assumed: true, ...LATE },
      "Del complemento, falta confirmar quién lo hace. El plazo venció el 5 ene 2027: hay que hacerlo hoy.",
    ],
  ])("registrado, %s: su texto", async (_name, over, text) => {
    const { user } = setup([OUTSIDE, OURS], BOTH, [registeredOf(["a", "b"], [leftByHand(over)])]);
    await notice();
    typeKey();
    await user.click(submit());
    expect(textOf(await screen.findByTestId("ops-pay-registered"))).toBe(
      `Pago registrado: 2 cobros pagados${text}Ver complemento`,
    );
  });

  it("«Ver complemento» abre su hoja y al cerrarla termina", async () => {
    const { user, onOpenChange } = setup([OUTSIDE, OURS], BOTH, [registeredOf(["a", "b"], [leftByHand()])]);
    await notice();
    typeKey();
    await user.click(submit());
    await screen.findByTestId("ops-pay-registered");
    await user.click(screen.getByRole("button", { name: "Ver complemento" }));
    const sheet = await screen.findByTestId("ops-external-complement-sheet");
    expect(await within(sheet).findByRole("button", { name: "Copiar datos" })).toBeInTheDocument();
    expect(screen.queryByTestId("ops-register-payment-sheet")).toBeNull();
    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("si la API pide al responsable y la hoja no lo sabía: consulta otra vez, no pausa ni pierde lo capturado", async () => {
    const { user } = setup([OUTSIDE, OURS], apiError(500, "INTERNAL_ERROR", "Error interno"), [
      apiError(422, "SAAS_PAYMENT_EXTERNAL_RESPONSIBLE_REQUIRED", NAME_ERROR),
    ]);
    await waitFor(() => expect(previews()).toHaveLength(1));
    typeKey();
    await user.click(submit());
    await waitFor(() => expect(previews()).toHaveLength(2));
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ description: NAME_ERROR }));
    expect(screen.queryByTestId("ops-pay-rejection")).toBeNull();
    expect(screen.getByLabelText("Clave de rastreo SPEI")).toHaveValue(SPEI_KEY);
  });

  it("API anterior: sin campos nuevos la hoja queda como antes", async () => {
    const { user, onOpenChange } = setup([OUTSIDE], {
      data: { complements: [], pue: [], needs_external_confirmation: [], warnings: [], blocked: null },
    });
    await waitFor(() => expect(previews()).toHaveLength(1));
    await settle();
    expect(await consequence()).toBe(FIRST(1));
    expect(screen.queryByTestId("ops-pay-external-complement")).toBeNull();
    typeKey();
    await user.click(submit());
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(sent()).not.toHaveProperty("external_complements");
    expect(sent()).not.toHaveProperty("join_external_complement");
  });
});

const X = row("x", "TLXC-2610-0017", "cash");
const Y = row("y", "TLXC-2611-0018", "credit", "2026-11");
const PUE_MESSAGE =
  "No se registró el pago. La factura de TLXC-2610-0017 es de contado y el abono llegó en otro mes. Sustituye esa factura antes de registrar.";
const DEADLINE = "Si el depósito ya llegó, resuélvelo a más tardar el 5 ene 2027: ese día vence el complemento.";
const DUE = { deadline: "2027-01-05", days_left: 27 };
const reject = (code: string, message: string, details: Record<string, unknown>) =>
  apiError(409, code, message, details);
const panel = () => screen.findByTestId("ops-pay-rejection");

describe("Registrar pago · rechazo y tarjeta en pausa", () => {
  const PUE = "SAAS_PAYMENT_PUE_NOT_MATCHING";
  const FLIGHT = "SAAS_CHARGE_IN_FLIGHT";
  const FLIGHT_MESSAGE =
    "No se registró el pago. Hay un cobro con tarjeta en curso de TLXC-2611-0018. Espera el resultado: si no pasa, vuelve a registrar; si pasa, el cobro queda pagado y hay que devolver el depósito.";
  const RED = `No se registró el pago${PUE_MESSAGE.replace("No se registró el pago. ", "")}`;

  it.each([
    [
      "en pausa, dos cobros y factura a crédito",
      [X, Y],
      reject(PUE, PUE_MESSAGE, { pause: pauseOf(["x", "y"]), ...DUE }),
      `${RED}${DEADLINE}La tarjeta quedó en pausaTLXC-2610-0017 y TLXC-2611-0018 no se cobrarán a la tarjeta, para que el cliente no pague dos veces. Siguen por cobrar.`,
    ],
    [
      "plazo vencido",
      [X, Y],
      reject(PUE, PUE_MESSAGE, { pause: pauseOf(["x", "y"]), deadline: "2027-01-05", days_left: -2 }),
      `${RED}Si el depósito ya llegó, resuélvelo hoy: el plazo del complemento ya venció. Al registrarlo, usa la fecha real del pago.La tarjeta quedó en pausaTLXC-2610-0017 y TLXC-2611-0018 no se cobrarán a la tarjeta, para que el cliente no pague dos veces. Siguen por cobrar.`,
    ],
    [
      "sin factura a crédito no habla de plazos",
      [X],
      reject(PUE, PUE_MESSAGE, { pause: pauseOf(["x"]), deadline: null, days_left: null }),
      `${RED}La tarjeta quedó en pausaTLXC-2610-0017 no se cobrará a la tarjeta, para que el cliente no pague dos veces. Sigue por cobrar.`,
    ],
    [
      "no se pudo leer una factura (503): también pausa",
      [X],
      apiError(503, "SAAS_PAYMENT_ISSUER_UNKNOWN", "No se registró el pago. No pudimos leer una de las facturas. Intenta de nuevo.", {
        invoice_ids: ["x"],
        pause: pauseOf(["x"]),
        ...DUE,
      }),
      `No se registró el pagoNo pudimos leer una de las facturas. Intenta de nuevo.${DEADLINE}La tarjeta quedó en pausaTLXC-2610-0017 no se cobrará a la tarjeta, para que el cliente no pague dos veces. Sigue por cobrar.`,
    ],
    [
      "en pausa, un cobro",
      [X],
      reject(PUE, PUE_MESSAGE, { pause: pauseOf(["x"]) }),
      `${RED}La tarjeta quedó en pausaTLXC-2610-0017 no se cobrará a la tarjeta, para que el cliente no pague dos veces. Sigue por cobrar.`,
    ],
    [
      "uno ya tenía la tarjeta en curso",
      [X, Y],
      reject(PUE, PUE_MESSAGE, { pause: pauseOf(["x"], ["y"]) }),
      `${RED}TLXC-2611-0018 tiene un cobro con tarjeta en cursoEse intento sigue, pero no habrá otro. Si pasa, queda registrado como pago con tarjeta y lo que se devuelve es el depósito. TLXC-2611-0018 y TLXC-2610-0017 quedaron en pausa.Ver cobro`
        .replace("TLXC-2611-0018 y TLXC-2610-0017", "TLXC-2610-0017 y TLXC-2611-0018"),
    ],
    [
      "uno no se pudo pausar",
      [X, Y],
      reject(PUE, PUE_MESSAGE, { pause: pauseOf(["x"], [], ["y"]) }),
      `${RED}No pudimos pausar TLXC-2611-0018La tarjeta podría cobrarlo. Intenta registrar otra vez; si vuelve a fallar, avisa hoy a soporte técnico.`,
    ],
    [
      "solo por la tarjeta en curso, dos cobros",
      [X, Y],
      reject(FLIGHT, FLIGHT_MESSAGE, { pause: pauseOf(["x"], ["y"]) }),
      `${FLIGHT_MESSAGE.replace("pago. Hay", "pagoHay")}La tarjeta quedó en pausaTLXC-2610-0017 y TLXC-2611-0018 no se volverán a cobrar a la tarjeta mientras tanto. Siguen por cobrar.`,
    ],
    [
      "solo por la tarjeta en curso, un cobro",
      [Y],
      reject(FLIGHT, FLIGHT_MESSAGE, { pause: pauseOf([], ["y"]) }),
      `${FLIGHT_MESSAGE.replace("pago. Hay", "pagoHay")}La tarjeta quedó en pausaTLXC-2611-0018 no se volverá a cobrar a la tarjeta mientras tanto. Sigue por cobrar.`,
    ],
    [
      "factura sustituta detenida",
      [X, Y],
      reject("SAAS_PAYMENT_INVOICE_HELD", "No se registró el pago. La factura está detenida.", {
        invoice_ids: ["x"],
        pause: pauseOf(["x", "y"]),
        ...DUE,
      }),
      `No se registró el pagoLa factura de TLXC-2610-0017 está detenida. Resuélvela primero en el detalle del cobro y después registra este depósito completo.${DEADLINE}Ver cobroLa tarjeta quedó en pausaTLXC-2610-0017 y TLXC-2611-0018 no se cobrarán a la tarjeta, para que el cliente no pague dos veces. Siguen por cobrar.`,
    ],
  ])("%s: su texto, con foco, y lo capturado sigue", async (_name, rows, error, text) => {
    const { user, onOpenChange } = setup(rows, previewOf(), [error]);
    await screen.findByTestId("ops-pay-consequence");
    typeKey();
    await user.type(screen.getByLabelText(/Nota interna/), "nota");
    await user.click(submit());
    const box = await panel();
    expect(textOf(box)).toBe(text);
    expect(box.firstElementChild).toHaveFocus();
    expect(within(box).getAllByRole("alert")[0]).toHaveTextContent("No se registró el pago");
    expect(screen.getByLabelText(/Nota interna/)).toHaveValue("nota");
    expect(screen.getByLabelText("Clave de rastreo SPEI")).toHaveValue(SPEI_KEY);
    expect(submit()).toBeEnabled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(mocks.toast).not.toHaveBeenCalled();
  });

  it("al rechazarse otra vez el foco regresa, con la misma clave de idempotencia", async () => {
    const { user } = setup([X], previewOf(), [reject(PUE, PUE_MESSAGE, { pause: pauseOf(["x"]) })]);
    await screen.findByTestId("ops-pay-consequence");
    typeKey();
    await user.click(submit());
    const box = await panel();
    await user.click(submit());
    await waitFor(() => expect(registers()).toHaveLength(2));
    await waitFor(() => expect(box.firstElementChild).toHaveFocus());
    expect(sent(1).idempotency_key).toBe(sent(0).idempotency_key);
  });

  it("un error de captura no habla de la tarjeta", async () => {
    const { user } = setup([X], previewOf(), [apiError(422, "AMOUNT_MISMATCH", "Monto distinto")]);
    await screen.findByTestId("ops-pay-consequence");
    typeKey();
    await user.click(submit());
    await waitFor(() => expect(mocks.toast).toHaveBeenCalled());
    expect(screen.queryByTestId("ops-pay-rejection")).toBeNull();
    expect(screen.queryByText(/en pausa/)).toBeNull();
  });
});

describe("Registrar pago · mismo depósito en partes", () => {
  const PAUSED =
    "La tarjeta quedó en pausaTLXC-2611-0012 no se cobrará a la tarjeta, para que el cliente no pague dos veces. Sigue por cobrar.";
  const splitError = (reason: keyof typeof SPLIT_MESSAGE, join: unknown = undefined) =>
    reject(SPLIT_CODE, SPLIT_MESSAGE[reason], { reason, pause: pauseOf(["b"]), external_complement: join, ...DUE });
  const OWN = previewOf({ complements: [{ receiver_rfc: RFC_A, invoice_ids: ["b"], amount_cents: CENTS }] });

  async function rejected(error: Error, after: Answer = registeredOf(["b"], [leftByHand({ joined: true })])) {
    const view = setup([OURS], OWN, [error, after]);
    await screen.findByTestId("ops-pay-consequence");
    await waitFor(() => expect(previews()).toHaveLength(1));
    typeKey();
    await view.user.click(submit());
    return { ...view, box: await panel() };
  }

  it("se puede sumar: sin respuesta no se envía; con «Sí» manda el registro y su versión", async () => {
    const { user, box } = await rejected(splitError("can_join", joinOf()));
    const yes = within(box).getByRole("radio", { name: "Sí, agregar este cobro" });
    expect(yes).not.toBeChecked();
    expect(within(box).getByRole("radio", { name: "No, es otro depósito" })).not.toBeChecked();
    expect(textOf(box)).toContain(PAUSED);
    expect(textOf(box)).not.toContain("Si el depósito ya llegó");
    await user.click(submit());
    expect(registers()).toHaveLength(1);
    expect(within(box).getByText("Elige si es el mismo depósito.")).toBeInTheDocument();
    expect(yes).toHaveFocus();
    await user.click(yes);
    expect(textOf(box)).toContain(
      "TLXC-2611-0012 se suma al complemento que hará Laura Ortiz a mano: ahora son 2 facturas por $5,180.56, a más tardar el 5 ene 2027.",
    );
    await user.click(submit());
    expect(textOf(await screen.findByTestId("ops-pay-registered"))).toBe(
      "Pago registrado y sumado al complemento pendiente.Ver complemento",
    );
    expect(sent(1)).toMatchObject({ join_external_complement: { id: "ec-1", expected_version: 3 } });
    expect(sent(1)).not.toHaveProperty("external_complements");
    expect(sent(1).idempotency_key).toBe(sent(0).idempotency_key);
  });

  it("si alguien cambió ese complemento: avisa, trae la versión actual y conserva lo escrito", async () => {
    const message = "Alguien más cambió este complemento. Revisa los datos nuevos.";
    const { user, box } = await rejected(
      reject(SPLIT_CODE, SPLIT_MESSAGE.can_join, {
        reason: "can_join",
        invoice_ids: ["b"],
        pause: pauseOf(["b"]),
        external_complement: joinOf(),
      }),
      reject("SAAS_EXTERNAL_COMPLEMENT_CHANGED", message, { external_complement_id: "ec-1", version: 4 }),
    );
    mocks.get.mockImplementation(async () => complementOf({ version: 4, responsible_name: "Raúl Peña" }));
    await user.click(within(box).getByRole("radio", { name: "Sí, agregar este cobro" }));
    await user.click(submit());
    await waitFor(() =>
      expect(textOf(box)).toContain(
        "TLXC-2611-0012 se suma al complemento que hará Raúl Peña a mano: ahora son 3 facturas por $7,770.84, a más tardar el 5 ene 2027.",
      ),
    );
    expect(mocks.toast).toHaveBeenCalledWith(expect.objectContaining({ description: message }));
    expect(within(box).getByRole("radio", { name: "Sí, agregar este cobro" })).toBeChecked();
    expect(screen.getByLabelText("Clave de rastreo SPEI")).toHaveValue(SPEI_KEY);
    await user.click(submit());
    await waitFor(() => expect(registers()).toHaveLength(3));
    expect(sent(1)).toMatchObject({ join_external_complement: { id: "ec-1", expected_version: 3 } });
    expect(sent(2)).toMatchObject({ join_external_complement: { id: "ec-1", expected_version: 4 } });
  });

  it("con responsable supuesto no afirma que esa persona lo hará", async () => {
    const { user, box } = await rejected(
      splitError("can_join", joinOf({ responsible_name: "Daniel Vega", responsible_assumed: true })),
    );
    await user.click(within(box).getByRole("radio", { name: "Sí, agregar este cobro" }));
    expect(textOf(box)).toContain(
      "TLXC-2611-0012 se suma al complemento que se hace a mano: ahora son 2 facturas por $5,180.56, a más tardar el 5 ene 2027. Falta confirmar quién lo hace.",
    );
    expect(textOf(box)).not.toContain("Daniel Vega");
  });

  it.each([
    ["con responsable", {}, "que hará Laura Ortiz a mano: ahora son 2 facturas por $5,180.56. El plazo venció el 5 ene 2027: pídeselo hoy."],
    [
      "por confirmar",
      { responsible_assumed: true },
      "que se hace a mano: ahora son 2 facturas por $5,180.56. El plazo venció el 5 ene 2027: hay que hacerlo hoy. Falta confirmar quién lo hace.",
    ],
  ])("con el plazo vencido, %s", async (_name, over, text) => {
    mocks.today = "2027-01-07";
    const { user, box } = await rejected(splitError("can_join", joinOf(over)));
    await user.click(within(box).getByRole("radio", { name: "Sí, agregar este cobro" }));
    expect(textOf(box)).toContain(`TLXC-2611-0012 se suma al complemento ${text}`);
  });

  it("con folio capturado se abre ese complemento y al volver sigue lo capturado", async () => {
    const { user, box } = await rejected(splitError("folio_captured", joinOf()));
    await user.click(within(box).getByRole("button", { name: "Ver complemento" }));
    await screen.findByTestId("ops-external-complement-sheet");
    await user.keyboard("{Escape}");
    expect(await screen.findByLabelText("Clave de rastreo SPEI")).toHaveValue(SPEI_KEY);
    expect(await panel()).toBeInTheDocument();
  });

  it("si lo iba a emitir el sistema lo dice y pide el nombre", async () => {
    const { user, box } = await rejected(
      splitError("can_join", joinOf({ id: null, version: null, responsible_name: null, replaced_folio: "TLXC-2610-0011" })),
    );
    await user.click(within(box).getByRole("radio", { name: "Sí, agregar este cobro" }));
    expect(textOf(box)).toContain("El sistema ya no emitirá el de TLXC-2610-0011.");
    await user.click(submit());
    expect(registers()).toHaveLength(1);
    const field = within(box).getByLabelText("Quién hará el complemento");
    expect(field).toHaveFocus();
    await user.type(field, "Laura Ortiz");
    await user.click(submit());
    await waitFor(() => expect(registers()).toHaveLength(2));
    expect(sent(1)).toMatchObject({
      join_external_complement: { id: null, expected_version: null },
      external_complements: [{ receiver_rfc: RFC_A, responsible_name: "Laura Ortiz" }],
    });
  });

  it.each(["folio_captured", "data_differs", "own_complement_exists"] as const)(
    "%s: su texto, y decir que es otro depósito exige el motivo",
    async (reason) => {
      const { user, box } = await rejected(splitError(reason));
      expect(textOf(box)).toContain(SPLIT_MESSAGE[reason].replace("No se registró el pago. ", ""));
      expect(textOf(box)).toContain(PAUSED);
      expect(textOf(box)).not.toContain("Si el depósito ya llegó");
      expect(within(box).queryByRole("radio")).toBeNull();
      expect(within(box).queryByLabelText("¿Por qué es otro depósito?")).toBeNull();
      await user.click(within(box).getByRole("checkbox", { name: "Es otro depósito" }));
      await user.click(submit());
      expect(registers()).toHaveLength(1);
      const field = within(box).getByLabelText("¿Por qué es otro depósito?");
      expect(field).toHaveFocus();
      expect(field).toHaveAccessibleDescription(
        "Queda en Auditoría con tu nombre. El cliente no lo ve. Escribe por qué es otro depósito.",
      );
      await user.type(field, "El banco repitió la clave");
      await user.click(submit());
      await waitFor(() => expect(registers()).toHaveLength(2));
      expect(sent(1)).toMatchObject({ duplicate_reference_reason: "El banco repitió la clave" });
      expect(sent(1)).not.toHaveProperty("join_external_complement");
    },
  );

  it("al corregir lo capturado, la respuesta anterior ya no se pide ni se manda", async () => {
    const { user, box } = await rejected(splitError("data_differs"));
    await user.click(within(box).getByRole("checkbox", { name: "Es otro depósito" }));
    fireEvent.change(screen.getByLabelText("Fecha del pago"), { target: { value: "2026-12-09" } });
    expect(screen.queryByTestId("ops-pay-split")).toBeNull();
    await user.click(submit());
    await waitFor(() => expect(registers()).toHaveLength(2));
    expect(sent(1)).not.toHaveProperty("duplicate_reference_reason");
  });
});
