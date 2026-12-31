/** Complemento hecho por fuera: datos, capturar y quitar el folio. Solo se simula la red. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { CAPTURED, complementOf, FOLIO_UUID, LATE, SPEI_KEY, voidedFolio } from "./externalComplement.fixtures";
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

async function setup(over: Record<string, unknown> = {}, canMutate = true) {
  const user = userEvent.setup();
  const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  net.get.mockResolvedValue(complementOf(over));
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OpsExternalComplementSheet complementId="ec-1" onClose={onClose} canMutate={canMutate} />
    </QueryClientProvider>,
  );
  const sheet = await screen.findByTestId("ops-external-complement-sheet");
  await waitFor(() => expect(sheet).not.toHaveTextContent("Cargando el complemento"));
  return { user, sheet, onClose, writeText };
}

const button = (name: string) => screen.getByRole("button", { name });
const uuid = () => screen.getByLabelText("Folio fiscal del complemento");

async function fillCapture(user: ReturnType<typeof userEvent.setup>) {
  await user.click(button("Capturar folio"));
  await user.type(uuid(), FOLIO_UUID.toLowerCase());
  fireEvent.change(screen.getByLabelText("Fecha de emisión"), { target: { value: "2026-12-10" } });
  await user.type(screen.getByLabelText("Dónde están el XML y el PDF"), "Carpeta diciembre");
  await user.click(screen.getByRole("checkbox"));
}

describe("Hoja del complemento hecho por fuera, con el del sistema cancelado", () => {
  const ONE = "E5E5E5E5-5555-4555-8555-000000000005";
  const TWO = "E5E5E5E5-5555-4555-8555-000000000006";
  const OLDER = "AAAAAAAA-1111-4111-8111-000000000001";
  const cancelled = (...uuids: string[]) => uuids.map((uuid, i) => ({ cfdi_id: `k-${i}`, uuid }));
  const K13H = (uuid: string) =>
    `El complemento que el sistema emitió para ese pago, ${uuid}, está cancelado. Revisa en el SAT si ya se hizo otro a mano. Si no, el nuevo debe indicar que sustituye a ese (relación 04): pasa este folio a quien lo hará.`;
  const REPLACES = (uuid: string) =>
    `El nuevo complemento sustituye al anterior, ${uuid} (relación 04). Después se cancela el anterior, si no se ha cancelado (motivo 01).`;
  const S9 = `El complemento del sistema, ${ONE}, ya está cancelado. Revisa en el SAT si ya se hizo otro a mano con todas las facturas. Si no, el nuevo debe sustituir a los dos anteriores, con relación 04 a cada folio: el del sistema y el hecho a mano que se quitó, ${FOLIO_UUID}. Pasa los dos folios a quien lo hará. Si el hecho a mano que se quitó sigue vigente, se cancela después, con motivo 01 y el folio del nuevo.`;
  const S10 = `El complemento del sistema, ${ONE}, ya está cancelado. Busca el folio correcto del hecho a mano y revisa su XML. Si incluye todas las facturas, captura ese folio y no hagas otro. Si le falta alguna, no lo captures ni lo canceles: avisa a soporte técnico para que lo revise un contador.`;
  const NOTICES = /sustituye al anterior|El complemento que el sistema|El complemento del sistema/g;
  const copiedWith = async (over: Record<string, unknown>) => {
    const { user, sheet, writeText } = await setup(over);
    await user.click(button("Copiar datos"));
    return { sheet, copied: writeText.mock.calls.at(-1)![0].split("\n\n") };
  };
  const invalid = voidedFolio("f-1", FOLIO_UUID, "complement_invalid");
  const mistyped = voidedFolio("f-1", FOLIO_UUID, "capture_error");
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([[[ONE]], [[ONE, TWO]]])("nunca hubo folio: K13h por cada uno, y se copia a cuál sustituye (%j)", async (uuids) => {
    const { sheet, copied } = await copiedWith({ cancelled_complements: cancelled(...uuids) });
    expect(sheet).toHaveTextContent("Laura Ortiz hace a mano un solo complemento con estas 2 facturas");
    for (const uuid of uuids) expect(screen.getByText(K13H(uuid))).toBeInTheDocument();
    expect(sheet.textContent!.match(NOTICES)).toHaveLength(uuids.length);
    expect(copied.slice(0, uuids.length)).toEqual(uuids.map(REPLACES));
    expect(copied[uuids.length]).toMatch(/^Monto del complemento: /);
  });

  it.each([
    ["está mal", [invalid], FOLIO_UUID, S9],
    ["mal capturado", [mistyped], null, S10],
    ["mal capturado, y antes otro que estaba mal", [mistyped, voidedFolio("f-0", OLDER, "complement_invalid")], OLDER, S10],
  ])("se quitó el folio (%s): un solo aviso, y se copia el mismo", async (_name, folios, replaces_uuid, text) => {
    const { sheet, copied } = await copiedWith({ cancelled_complements: cancelled(ONE), folios, replaces_uuid });
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(sheet.textContent!.match(NOTICES)).toHaveLength(1);
    expect(copied[0]).toBe(text);
    expect(copied.join("\n").match(NOTICES)).toHaveLength(1);
  });

  it.each([
    ["lista vacía", { cancelled_complements: [] }],
    ["API anterior", {}],
  ])("%s: solo el renglón de siempre, igual en lo copiado", async (_name, over) => {
    const { sheet, copied } = await copiedWith({ ...over, folios: [invalid], replaces_uuid: FOLIO_UUID });
    expect(sheet).toHaveTextContent(REPLACES(FOLIO_UUID));
    expect(sheet.textContent!.match(NOTICES)).toHaveLength(1);
    expect(copied[0]).toBe(REPLACES(FOLIO_UUID));
  });
});

describe("Hoja del complemento hecho por fuera", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-14T18:00:00.000Z") });
    return () => vi.useRealTimers();
  });

  it("dice quién, cuándo y con qué datos; lo copiado es lo mismo que se ve", async () => {
    const { user, sheet, writeText } = await setup();
    expect(sheet).toHaveTextContent(
      "Laura Ortiz hace a mano un solo complemento con estas 2 facturas, a más tardar el 5 ene 2027. Cuando lo tenga, captura aquí su folio.",
    );
    for (const text of ["$5,180.56", SPEI_KEY, "TLXC-2610-0011", "Tómalo del XML de esa factura.", "16 %"]) {
      expect(sheet).toHaveTextContent(text);
    }
    await user.click(button("Copiar datos"));
    const copied = writeText.mock.calls[0]![0];
    const data = screen.getByTestId("ops-external-complement-data");
    for (const dt of data.querySelectorAll("dt")) {
      expect(copied).toContain(`${dt.textContent}: ${dt.nextElementSibling!.textContent}`);
    }
    expect(copied.split("\n").filter((l) => /^[^:]+: /.test(l))).toHaveLength(data.querySelectorAll("dt").length + 1);
    expect(net.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Datos copiados" }));
  });

  it.each([
    [{}, "Laura Ortiz hace a mano el complemento de esta factura, a más tardar el 5 ene 2027. Cuando lo tenga, captura aquí su folio."],
    [
      { responsible_name: "Daniel Vega", responsible_assumed: true },
      "Falta confirmar quién lo hace. Se hace a mano el complemento de esta factura, a más tardar el 5 ene 2027. Una factura hecha por fuera la cerró Daniel Vega. Cuando esté listo, captura aquí su folio y quién lo hizo.",
    ],
  ])("con una sola factura: %j", async (over, text) => {
    const { sheet } = await setup({ invoice_count: 1, ...over });
    expect(sheet).toHaveTextContent(text);
  });

  it("si no se puede copiar, dice cómo hacerlo a mano", async () => {
    const { user, writeText } = await setup();
    writeText.mockRejectedValue(new Error("sin permiso"));
    await user.click(button("Copiar datos"));
    await waitFor(() =>
      expect(net.toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "No se pudieron copiar los datos", description: "Selecciona el texto para copiarlo." }),
      ),
    );
  });

  it("sin hora capturada lo avisa, y si el depósito pagó algo más, dice qué monto no usar", async () => {
    const { sheet } = await setup({
      deposit_cents: 700000,
      payment: { paid_at: "2026-12-09T18:00:00.000Z", has_time: false, sat_payment_form: "03", currency: "MXN", reference: null },
    });
    expect(sheet).toHaveTextContent("9 dic 2026, 12:00 · no se capturó la hora");
    expect(sheet).toHaveTextContent("Depósito completo: $7,000.00. No uses este monto en el complemento.");
  });

  it("si falta un dato del cliente, dice qué pedir en vez de dejarlo en blanco", async () => {
    const { sheet } = await setup({ receiver: null, issuer: null });
    expect(sheet).toHaveTextContent("No lo tenemos. Pídele al cliente su constancia vigente.");
    expect(sheet).toHaveTextContent("No lo tenemos. Tómalo del XML de la factura.");
  });

  it.each([
    [{ status: "due_soon", days_left: 0 }, "Vence hoy"],
    [{ status: "due_soon", days_left: 1 }, "Vence mañana"],
    [{ status: "due_soon", days_left: 2 }, "Vence en 2 días"],
    [{ ...LATE, deadline: "2026-12-12" }, "Venció el 12 dic 2026"],
  ])("resalta el plazo: %j", async (over, text) => {
    const { sheet } = await setup(over);
    expect(sheet).toHaveTextContent(text);
  });

  it("vencido: pide hacerlo hoy con la fecha real del pago", async () => {
    const { sheet } = await setup(LATE);
    expect(sheet).toHaveTextContent("Hay que hacerlo hoy, con la fecha real del pago: 9 dic 2026.");
  });

  it("responsable por confirmar: no afirma el nombre y «Quién lo hizo» sale vacío", async () => {
    const { user, sheet } = await setup({ responsible_assumed: true });
    expect(sheet).toHaveTextContent("Falta confirmar quién lo hace.");
    expect(sheet).toHaveTextContent("Una factura hecha por fuera la cerró Laura Ortiz.");
    await user.click(button("Capturar folio"));
    expect(screen.getByLabelText("Quién lo hizo")).toHaveValue("");
  });

  it("captura el folio: propone a la responsable, manda la versión y termina en «Folio capturado»", async () => {
    const { user, sheet } = await setup();
    net.post.mockResolvedValue(complementOf(CAPTURED));
    await fillCapture(user);
    expect(screen.getByLabelText("Quién lo hizo")).toHaveValue("Laura Ortiz");
    net.get.mockResolvedValue(complementOf(CAPTURED));
    await user.click(button("Guardar folio"));
    await waitFor(() => expect(sheet).toHaveTextContent("Folio capturado"));
    expect(net.post).toHaveBeenCalledExactlyOnceWith(
      `${PATH}/folios`,
      {
        expected_version: 1,
        uuid: FOLIO_UUID,
        issued_on: "2026-12-10",
        issued_by_name: "Laura Ortiz",
        files_location: "Carpeta diciembre",
        confirmed: true,
      },
      expect.anything(),
    );
    expect(net.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Folio guardado", description: "El pendiente salió de Hoy." }),
    );
    expect(sheet).toHaveTextContent("Daniel Vega · 14 dic 2026");
  });

  it("no envía con datos incompletos y dice qué corregir en cada campo", async () => {
    const { user, sheet } = await setup({ responsible_name: null });
    await user.click(button("Capturar folio"));
    await user.type(uuid(), "123");
    // Antes del día del pago.
    fireEvent.change(screen.getByLabelText("Fecha de emisión"), { target: { value: "2026-12-08" } });
    await user.click(button("Guardar folio"));
    for (const text of [
      "Revisa el folio: debe tener 36 caracteres, con guiones.",
      "Elige una fecha entre el 9 dic 2026 y hoy. El complemento no puede ser anterior al pago ni a las facturas que incluye.",
      "Escribe quién lo hizo, de 3 a 120 caracteres.",
      "Escribe dónde están, de 5 a 200 caracteres.",
      "Confirma que revisaste el complemento.",
    ]) {
      await waitFor(() => expect(sheet).toHaveTextContent(text));
    }
    expect(uuid()).toHaveFocus();
    expect(net.post).not.toHaveBeenCalled();
  });

  it.each([
    ["2026-12-11", "2026-12-10", false],
    ["2026-12-11", "2026-12-11", true],
    ["2026-12-11", "2026-12-14", true],
    ["2026-12-11", "2026-12-15", false],
    // Sin el dato de la API manda el día del pago.
    [null, "2026-12-08", false],
    [null, "2026-12-09", true],
  ])("fecha de emisión con mínima %s: %s → %s", async (issued_on_min, day, valid) => {
    const { user, sheet } = await setup({ issued_on_min });
    net.post.mockResolvedValue(complementOf(CAPTURED));
    await fillCapture(user);
    const input = screen.getByLabelText("Fecha de emisión");
    expect(input).toHaveAttribute("min", issued_on_min ?? "2026-12-09");
    expect(input).toHaveAttribute("max", "2026-12-14");
    fireEvent.change(input, { target: { value: day } });
    await user.click(button("Guardar folio"));
    if (valid) await waitFor(() => expect(net.post).toHaveBeenCalledOnce());
    else {
      await waitFor(() =>
        expect(sheet).toHaveTextContent(
          `Elige una fecha entre el ${issued_on_min ? "11" : "9"} dic 2026 y hoy. El complemento no puede ser anterior`,
        ),
      );
      expect(net.post).not.toHaveBeenCalled();
    }
  });

  it("si la API rechaza la fecha: muestra su texto, recarga la mínima y conserva lo escrito", async () => {
    const { user } = await setup();
    const message = "Elige una fecha entre el 12 dic 2026 y hoy.";
    net.post.mockRejectedValue(
      new ApiError(message, 422, "SAAS_EXTERNAL_COMPLEMENT_INVALID", { field: "issued_on", issued_on_min: "2026-12-12" }),
    );
    net.get.mockResolvedValue(complementOf({ issued_on_min: "2026-12-12" }));
    await fillCapture(user);
    await user.click(button("Guardar folio"));
    const input = screen.getByLabelText("Fecha de emisión");
    await waitFor(() => expect(input).toHaveAttribute("min", "2026-12-12"));
    expect(input).toHaveAccessibleDescription(expect.stringContaining(message));
    expect(input).toHaveValue("2026-12-10");
    expect(uuid()).toHaveValue(FOLIO_UUID.toLowerCase());
  });

  it("folio repetido: el error sale en su campo y conserva lo escrito", async () => {
    const { user } = await setup();
    const message = "Ese folio ya está guardado en otra factura o complemento. Revisa que sea el de este pago.";
    net.post.mockRejectedValue(new ApiError(message, 409, "SAAS_EXTERNAL_COMPLEMENT_FOLIO_IN_USE", { field: "uuid" }));
    await fillCapture(user);
    await user.click(button("Guardar folio"));
    await waitFor(() => expect(uuid()).toHaveAccessibleDescription(expect.stringContaining(message)));
    expect(uuid()).toHaveValue(FOLIO_UUID.toLowerCase());
    expect(screen.getByLabelText("Dónde están el XML y el PDF")).toHaveValue("Carpeta diciembre");
  });

  it("si alguien más lo cambió: avisa, conserva lo escrito y reintenta con la versión nueva", async () => {
    const { user, sheet } = await setup();
    const message = "Alguien más cambió este complemento. Revisa los datos nuevos.";
    net.post.mockRejectedValueOnce(new ApiError(message, 409, "SAAS_EXTERNAL_COMPLEMENT_CHANGED", { version: 2 }));
    net.get.mockResolvedValue(complementOf({ version: 2 }));
    await fillCapture(user);
    await user.click(button("Guardar folio"));
    await waitFor(() => expect(sheet).toHaveTextContent(message));
    expect(uuid()).toHaveValue(FOLIO_UUID.toLowerCase());
    await waitFor(() => expect(net.get).toHaveBeenCalledTimes(2));
    net.post.mockResolvedValue(complementOf(CAPTURED));
    await user.click(button("Guardar folio"));
    await waitFor(() => expect(net.post).toHaveBeenCalledTimes(2));
    expect(net.post.mock.calls[1]![1]).toMatchObject({ expected_version: 2 });
  });

  it("sin conexión dice que no se guardó; «Volver» y regresar conserva lo escrito", async () => {
    const { user, sheet } = await setup();
    net.post.mockRejectedValue(new ApiError("x", 0, "NETWORK_ERROR"));
    await fillCapture(user);
    await user.click(button("Guardar folio"));
    await waitFor(() => expect(sheet).toHaveTextContent("No se guardó. Intenta de nuevo."));
    await user.click(button("Volver"));
    await user.click(button("Capturar folio"));
    expect(uuid()).toHaveValue(FOLIO_UUID.toLowerCase());
  });

  it("quitar por captura: exige causa y motivo, y pasa a capturar el correcto", async () => {
    const { user, sheet } = await setup(CAPTURED);
    await user.click(button("Quitar folio"));
    expect(sheet).toHaveTextContent("Vuelve a quedar pendiente en Hoy, con la misma fecha: 5 ene 2027");
    await user.click(button("Quitar folio"));
    await waitFor(() => expect(sheet).toHaveTextContent("Elige qué pasó."));
    expect(sheet).toHaveTextContent("Escribe por qué lo quitas.");
    expect(net.post).not.toHaveBeenCalled();
    await user.click(screen.getByRole("radio", { name: "Lo capturé mal" }));
    await user.type(screen.getByLabelText("¿Por qué lo quitas?"), "Puse el de otra cuenta");
    net.post.mockResolvedValue(complementOf({ version: 3 }));
    net.get.mockResolvedValue(complementOf({ version: 3 }));
    await user.click(button("Quitar folio"));
    await waitFor(() => expect(uuid()).toHaveValue(""));
    expect(net.post).toHaveBeenCalledExactlyOnceWith(
      `${PATH}/folios/f-1/void`,
      { expected_version: 2, cause: "capture_error", reason: "Puse el de otra cuenta" },
      expect.anything(),
    );
  });

  it("quitar por complemento cancelado: vuelve a pendiente y dice a cuál sustituye", async () => {
    const { user, sheet } = await setup(CAPTURED);
    await user.click(button("Quitar folio"));
    await user.click(screen.getByRole("radio", { name: "El complemento se canceló o está mal" }));
    expect(sheet).toHaveTextContent("relación 04");
    await user.type(screen.getByLabelText("¿Por qué lo quitas?"), "Se canceló");
    const after = complementOf({ version: 3, replaces_uuid: FOLIO_UUID });
    net.post.mockResolvedValue(after);
    net.get.mockResolvedValue(after);
    await user.click(button("Quitar folio"));
    await waitFor(() => expect(sheet).toHaveTextContent(`El nuevo complemento sustituye al anterior, ${FOLIO_UUID}`));
    expect(net.toast).toHaveBeenCalledWith(expect.objectContaining({ description: "Falta el complemento nuevo." }));
  });

  it("soporte ve y copia los datos, pero no captura ni quita", async () => {
    const { sheet } = await setup({}, false);
    expect(button("Copiar datos")).toBeInTheDocument();
    expect(within(sheet).queryByRole("button", { name: "Capturar folio" })).toBeNull();
    expect(sheet).toHaveTextContent("Solo el propietario puede capturar o quitar el folio.");
    expect(sheet).not.toHaveTextContent("captura aquí");
  });

  it("soporte no puede quitar un folio capturado", async () => {
    const { sheet } = await setup(CAPTURED, false);
    expect(within(sheet).queryByRole("button", { name: "Quitar folio" })).toBeNull();
  });

  it("la API anterior no tiene la ruta: se cierra sin mostrar un error", async () => {
    net.get.mockRejectedValue(new ApiError("Not found", 404));
    const onClose = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <OpsExternalComplementSheet complementId="ec-1" onClose={onClose} canMutate />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it("si no carga, lo dice y «Reintentar» lo vuelve a pedir", async () => {
    net.get.mockRejectedValue(new Error("Network Error"));
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <OpsExternalComplementSheet complementId="ec-1" onClose={vi.fn()} canMutate />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("No se pudo cargar el complemento. Intenta de nuevo.")).toBeInTheDocument();
    net.get.mockResolvedValue(complementOf());
    await userEvent.click(button("Reintentar"));
    expect(await screen.findByText("Monto del complemento")).toBeInTheDocument();
  });

  it("si el complemento no existe, dice lo que respondió la API", async () => {
    const message = "No encontramos este complemento. Actualiza la página.";
    net.get.mockRejectedValue(new ApiError(message, 404, "SAAS_EXTERNAL_COMPLEMENT_NOT_FOUND"));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <OpsExternalComplementSheet complementId="ec-1" onClose={vi.fn()} canMutate />
      </QueryClientProvider>,
    );
    expect(await screen.findByText(message)).toBeInTheDocument();
  });
});
