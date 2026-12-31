/**
 * Registrar pago · complemento único por depósito. Hooks, consulta y mapeo reales; solo se simula la
 * respuesta HTTP. Riesgos: QR-T08 (cobro) y QR-T19 (dato desactualizado).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AxiosError, type AxiosResponse } from "axios";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { UNCONFIRMED_REQUEST_COPY } from "@shared/api/sendOnce";
import { OpsRegisterPaymentSheet } from "./OpsRegisterPaymentSheet";
import { opsRegisterPaymentCopy as copy } from "./opsCollectionsCopy";

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), toast: vi.fn() }));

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

const CENTS = 259028;
const FIRST = (n: number) => `Los ${n} cobros pasan a Pagado y queda en Auditoría con tu nombre.`;
const T1 =
  "Sus facturas son a crédito: se emite un solo complemento de pago con las 2 (forma 03 · transferencia) y se envía al correo de facturación.";
const T2 = "TLXC-2609-0010 no tiene factura a crédito por fuera";
const T3 =
  "El sistema no factura este cobro. Si le hiciste una factura a crédito en otro lado, no marques esta casilla ni registres el pago.";
const T4 = "Confirma que TLXC-2609-0010 no tiene factura a crédito por fuera.";
const T5 =
  "El depósito de $5,180.56 se reparte: complemento de pago por $2,590.28 (TLXC-2610-0011) y $2,590.28 para TLXC-2609-0010, que queda pagado sin factura del sistema. Tu confirmación queda en Auditoría.";

type Cfdi = "credit" | "cash" | "none";
const row = (id: string, folio: string, cfdi: Cfdi, extra: Record<string, unknown> = {}) => ({
  id,
  tenant_id: "t-1",
  period_key: "2026-10",
  status: "open",
  total_cents: CENTS,
  amount_due_cents: CENTS,
  due_date: "2026-11-15T18:00:00.000Z",
  days_overdue: 0,
  folio,
  account: { id: "acc-1", name: "Transportes del Bajío" },
  product_code: "tlamx",
  cfdi: {
    status_view: { credit: "credit_open", cash: "invoiced_cash", none: "no_invoice" }[cfdi],
    uuid: cfdi === "none" ? null : `uuid-${id}`,
    payment_method_sat: { credit: "PPD", cash: "PUE", none: null }[cfdi],
  },
  ...extra,
});
const CREDIT_A = row("a", "TLXC-2610-0011", "credit");
const CREDIT_B = row("b", "TLXC-2611-0012", "credit");
const CASH = row("c", "TLXC-2611-0013", "cash");
const EXTERNAL = row("x", "TLXC-2609-0010", "none");
const EXTERNAL_2 = row("y", "TLXC-2608-0009", "none");

const complement = (...ids: string[]) => ({
  receiver_rfc: "TBA0903128K1",
  invoice_ids: ids,
  amount_cents: CENTS * ids.length,
});
const external = (id: string, folio: string) => ({ invoice_id: id, folio, amount_cents: CENTS });
const previewOf = (over: Record<string, unknown> = {}) => ({
  data: { complements: [], pue: [], needs_external_confirmation: [], warnings: [], blocked: null, ...over },
  message: "Revisión del pago",
});
const MIXED = previewOf({
  complements: [complement("a")],
  needs_external_confirmation: [external("x", "TLXC-2609-0010")],
});
const REGISTERED = {
  data: { payment_group_id: "g", invoices: [{ id: "a" }, { id: "x" }], reactivated_tenant_ids: [], replayed: false },
  message: "Pago registrado",
};

const isPreview = (url: string) => url.endsWith("/payments/preview");
const previews = () => mocks.post.mock.calls.filter(([url]) => isPreview(url as string));
const registers = () => mocks.post.mock.calls.filter(([url]) => !isPreview(url as string));
const registerBody = (n = 0) => registers()[n]![1] as Record<string, unknown>;

/** Mismo camino que el interceptor: del JSON de la API al ApiError que recibe la hoja. */
function apiError(status: number, code: string, error: string, details?: Record<string, unknown>) {
  const response = { status, data: { error, code, details } } as unknown as AxiosResponse;
  return ApiError.fromAxiosError(
    new AxiosError("fallo", undefined, undefined, undefined, response) as Parameters<typeof ApiError.fromAxiosError>[0],
  );
}
const needsConfirmation = () =>
  apiError(422, "SAAS_PAYMENT_EXTERNAL_CONFIRMATION_REQUIRED", T4, { invoice_ids: ["x"] });

function setup(
  rows: unknown[],
  preview: (body: { invoice_ids: string[] }) => unknown,
  register: () => unknown = () => REGISTERED,
) {
  mocks.get.mockResolvedValue({ data: rows, pagination: { page: 1, page_size: 100, total: rows.length } });
  mocks.post.mockImplementation(async (url: string, body: { invoice_ids: string[] }) =>
    isPreview(url) ? preview(body) : register(),
  );
  const onOpenChange = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <div className="platform-ops">
        <OpsRegisterPaymentSheet accountId="acc-1" open onOpenChange={onOpenChange} />
      </div>
    </QueryClientProvider>,
  );
  return { user: userEvent.setup(), onOpenChange };
}
const fail = (error: unknown) => () => {
  throw error;
};

const consequence = () => screen.findByTestId("ops-pay-consequence");
const consequenceBody = async () => (await consequence()).textContent!.replace(copy.consequence.title, "").trim();
const submit = () => screen.getByTestId("ops-pay-submit");
const pickTransfer = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByLabelText(copy.methods.manual));
const charge = (n: number) => within(screen.getAllByTestId("ops-pay-invoice")[n]!).getByRole("checkbox");
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));

describe("Registrar pago · complemento por depósito", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("T1: dos facturas a crédito en un complemento", async () => {
    setup([CREDIT_A, CREDIT_B], () => previewOf({ complements: [complement("a", "b")] }));
    await waitFor(async () => expect(await consequenceBody()).toBe(`${FIRST(2)} ${T1}`));
    expect(screen.queryByText(/por cada una/)).toBeNull();
    expect(previews()).toHaveLength(1);
    expect(previews()[0]).toEqual([
      "/platform/accounts/acc-1/payments/preview",
      { invoice_ids: ["a", "b"], paid_at: expect.stringMatching(/T18:00:00\.000Z$/), method: "spei", sat_payment_form: null },
      { authScope: "platform" },
    ]);
  });

  it("una sola factura a crédito: se consulta y conserva el texto de hoy", async () => {
    setup([CREDIT_A], () => previewOf());
    expect(await consequenceBody()).toBe(
      "El cobro pasa a Pagado y queda en Auditoría con tu nombre. Su factura es a crédito: se emite un complemento de pago (forma 03 · transferencia) y se envía al correo de facturación.",
    );
    await waitFor(() => expect(previews()).toHaveLength(1));
    await settle();
    expect(await consequenceBody()).toMatch(/se emite un complemento de pago \(forma 03/);
  });

  it("varios cobros sin ninguna factura a crédito: no consulta", async () => {
    setup([CASH, EXTERNAL], () => previewOf());
    expect(await consequenceBody()).toBe(FIRST(2));
    await settle();
    expect(previews()).toHaveLength(0);
  });

  it("dos complementos para dos facturas: por cada una", async () => {
    setup([CREDIT_A, CREDIT_B], () => previewOf({ complements: [complement("a"), complement("b")] }));
    await waitFor(async () =>
      expect(await consequenceBody()).toContain("se emite un complemento de pago por cada una"),
    );
    expect(screen.queryByText(/un solo complemento/)).toBeNull();
  });

  it.each([
    [
      "factura de contado ya emitida",
      [CREDIT_A, CASH],
      { complements: [complement("a")], pue: [{ invoice_id: "c", amount_cents: CENTS, already_stamped: true }] },
      0,
    ],
    [
      "tres facturas en dos complementos",
      [CREDIT_A, CREDIT_B, { ...CASH, cfdi: CREDIT_A.cfdi }],
      { complements: [complement("a", "b"), complement("c")] },
      0,
    ],
    [
      "dos facturas a crédito y un cobro sin factura",
      [CREDIT_A, CREDIT_B, EXTERNAL],
      { complements: [complement("a", "b")], needs_external_confirmation: [external("x", "TLXC-2609-0010")] },
      1,
    ],
    [
      "dos cobros sin factura",
      [CREDIT_A, EXTERNAL, EXTERNAL_2],
      {
        complements: [complement("a")],
        needs_external_confirmation: [external("x", "TLXC-2609-0010"), external("y", "TLXC-2608-0009")],
      },
      2,
    ],
    [
      "importes que no suman lo elegido",
      [CREDIT_A, CREDIT_B],
      { complements: [{ ...complement("a", "b"), amount_cents: CENTS }] },
      0,
    ],
    [
      "la API no dejaría registrar",
      [CREDIT_A, CREDIT_B],
      {
        complements: [complement("a", "b")],
        blocked: { code: "SAAS_PAYMENT_MULTIPLE_ISSUERS", message: "Emisores distintos", details: {} },
      },
      0,
    ],
  ])("sin texto aprobado (%s): solo la primera frase y sus casillas", async (_name, rows, over, boxes) => {
    setup(rows, () => previewOf(over));
    await waitFor(() => expect(previews()).toHaveLength(1));
    await settle();
    expect(await consequenceBody()).toBe(FIRST(rows.length));
    expect(screen.queryAllByTestId("ops-pay-external")).toHaveLength(boxes);
    expect(screen.queryByText("Emisores distintos")).toBeNull();
  });

  it("T2, T3, T4 y T5: sin marcar no se envía; marcada con teclado se envía su id, y solo ese", async () => {
    const { user, onOpenChange } = setup([CREDIT_A, EXTERNAL], () => MIXED);
    const box = await screen.findByRole("checkbox", { name: T2 });
    expect(box).not.toBeChecked();
    expect(box).toHaveAccessibleDescription(T3);
    expect(await consequenceBody()).toBe(`${FIRST(2)} ${T5}`);
    // Entre «Nota interna» y «Qué pasa al registrar».
    const notes = screen.getByLabelText(/Nota interna/);
    expect(notes.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(box.compareDocumentPosition(await consequence()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    await pickTransfer(user);
    expect(submit()).toBeEnabled();
    await user.click(submit());
    expect(registers()).toHaveLength(0);
    expect(screen.getByRole("alert")).toHaveTextContent(T4);
    expect(box).toHaveAccessibleDescription(`${T3} ${T4}`);
    expect(box).toBeInvalid();
    expect(box).toHaveFocus();

    await user.keyboard(" ");
    expect(box).toBeChecked();
    expect(screen.queryByText(T4)).toBeNull();
    await user.click(submit());
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(registerBody()).toMatchObject({
      invoice_ids: ["a", "x"],
      amount_cents: CENTS * 2,
      no_external_credit_invoice_ids: ["x"],
    });
    // Al registrar se refresca Cobranza, pero no se consulta otra vez con cobros ya pagados.
    expect(previews()).toHaveLength(2);
  });

  it("sin casillas no manda el campo nuevo", async () => {
    const { user, onOpenChange } = setup([CREDIT_A, CREDIT_B], () => previewOf({ complements: [complement("a", "b")] }));
    await consequence();
    await pickTransfer(user);
    await user.click(submit());
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(registerBody()).not.toHaveProperty("no_external_credit_invoice_ids");
  });

  it("al cambiar los cobros se desmarca, también si se vuelve a la misma selección", async () => {
    const { user } = setup([CREDIT_A, EXTERNAL, CREDIT_B], (body) =>
      previewOf({
        complements: [complement(...body.invoice_ids.filter((id) => id !== "x"))],
        needs_external_confirmation: [external("x", "TLXC-2609-0010")],
      }),
    );
    await user.click(await screen.findByRole("checkbox", { name: T2 }));
    expect(screen.getByRole("checkbox", { name: T2 })).toBeChecked();
    await user.click(charge(2));
    expect(await screen.findByRole("checkbox", { name: T2 })).not.toBeChecked();
    await user.click(screen.getByRole("checkbox", { name: T2 }));
    await user.click(charge(2));
    await user.click(charge(2));
    expect(await screen.findByRole("checkbox", { name: T2 })).not.toBeChecked();
  });

  it("una respuesta de otra selección que llega tarde no se usa", async () => {
    let release: (value: unknown) => void = () => {};
    const { user } = setup([CREDIT_A, CREDIT_B, CASH], (body) =>
      body.invoice_ids.length === 3
        ? new Promise((resolve) => {
            release = resolve;
          })
        : new Promise(() => {}),
    );
    await waitFor(() => expect(previews()).toHaveLength(1));
    await user.click(charge(2));
    await waitFor(() => expect(previews()).toHaveLength(2));
    await act(async () => release(previewOf({ complements: [complement("a", "b")] })));
    await settle();
    expect(await consequenceBody()).toBe(FIRST(2));
  });

  it("al cambiar la fecha consulta otra vez: la casilla sigue y el reparto espera la respuesta", async () => {
    let calls = 0;
    const { user } = setup([CREDIT_A, EXTERNAL], () => (++calls === 1 ? MIXED : new Promise(() => {})));
    await user.click(await screen.findByRole("checkbox", { name: T2 }));
    fireEvent.change(screen.getByLabelText(copy.paidAt), { target: { value: "2026-01-15" } });
    await waitFor(() => expect(previews()).toHaveLength(2));
    expect(previews()[1]![1]).toMatchObject({ paid_at: "2026-01-15T18:00:00.000Z" });
    expect(screen.getByRole("checkbox", { name: T2 })).toBeChecked();
    expect(await consequenceBody()).toBe(FIRST(2));
  });

  it("escribir monto, clave o nota no consulta otra vez; sin forma SAT elegida tampoco", async () => {
    const { user } = setup([CREDIT_A, CREDIT_B], () => previewOf({ complements: [complement("a", "b")] }));
    await waitFor(() => expect(previews()).toHaveLength(1));
    await user.type(screen.getByLabelText(copy.amount), "1");
    await user.type(screen.getByLabelText(copy.reference.spei.label), "ABC");
    await user.type(screen.getByLabelText(/Nota interna/), "nota");
    await user.click(screen.getByLabelText(copy.methods.card_external));
    await settle();
    expect(previews()).toHaveLength(1);
    expect(await consequenceBody()).toBe(FIRST(2));
  });

  it("un solo complemento con otra forma de pago: solo la primera frase", async () => {
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.releasePointerCapture ??= () => {};
    const { user } = setup([CREDIT_A, CREDIT_B], () => previewOf({ complements: [complement("a", "b")] }));
    await waitFor(async () => expect(await consequenceBody()).toContain(T1));
    await user.click(screen.getByLabelText(copy.methods.card_external));
    await user.click(screen.getByRole("combobox", { name: copy.satPaymentForm.label }));
    await user.click(await screen.findByRole("option", { name: "04 · Tarjeta de crédito" }));
    await waitFor(() => expect(previews()).toHaveLength(2));
    expect(previews()[1]![1]).toMatchObject({ method: "card_external", sat_payment_form: "04" });
    await settle();
    expect(await consequenceBody()).toBe(FIRST(2));
  });

  it.each([
    ["responde 404 (API anterior)", apiError(404, "NOT_FOUND", "Ruta no encontrada")],
    ["falla", apiError(500, "INTERNAL_ERROR", "Error interno")],
  ])("si la consulta %s se puede registrar, sin aviso ni promesas", async (_name, error) => {
    const { user, onOpenChange } = setup([CREDIT_A, CREDIT_B], fail(error));
    await waitFor(() => expect(previews()).toHaveLength(1));
    await settle();
    expect(await consequenceBody()).toBe(FIRST(2));
    expect(mocks.toast).not.toHaveBeenCalled();
    await pickTransfer(user);
    await user.click(submit());
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("422 sin casilla a la vista: aparece con error y foco; al marcarla se registra con la misma clave", async () => {
    let calls = 0;
    const { user, onOpenChange } = setup(
      [CREDIT_A, EXTERNAL],
      fail(apiError(500, "INTERNAL_ERROR", "Error interno")),
      () => {
        if (++calls === 1) throw needsConfirmation();
        return REGISTERED;
      },
    );
    await consequence();
    await pickTransfer(user);
    await user.type(screen.getByLabelText(/Nota interna/), "depósito del día 9");
    expect(screen.queryByTestId("ops-pay-external")).toBeNull();
    await user.click(submit());

    const box = await screen.findByRole("checkbox", { name: T2 });
    expect(box).toHaveFocus();
    expect(box).toHaveAccessibleDescription(`${T3} ${T4}`);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(mocks.toast).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Nota interna/)).toHaveValue("depósito del día 9");

    await user.click(box);
    await user.click(submit());
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(registerBody(0)).not.toHaveProperty("no_external_credit_invoice_ids");
    expect(registerBody(1)).toMatchObject({ no_external_credit_invoice_ids: ["x"], notes: "depósito del día 9" });
    expect(registerBody(1).idempotency_key).toBe(registerBody(0).idempotency_key);
  });

  it("422 que contradice la consulta: retira la promesa y pide la casilla", async () => {
    const { user } = setup(
      [CREDIT_A, EXTERNAL],
      () => previewOf({ complements: [complement("a", "x")] }),
      fail(needsConfirmation()),
    );
    await waitFor(async () => expect(await consequenceBody()).toContain("un solo complemento"));
    await pickTransfer(user);
    await user.click(submit());
    expect(await screen.findByRole("checkbox", { name: T2 })).toBeInTheDocument();
    await settle();
    expect(await consequenceBody()).toBe(FIRST(2));
  });

  it.each([
    [409, "SAAS_CHARGE_IN_FLIGHT", "No se registró el pago. Hay un cobro con tarjeta en curso de TLXC-2612-0001."],
    [409, "SAAS_PAYMENT_PUE_NOT_MATCHING", "No se registró el pago. La factura de TLXC-2611-0007 tiene otra forma de pago."],
    [409, "SAAS_PAYMENT_RECEIVER_DATA_DIFFERS", "No se registró el pago. No sabemos qué datos usar."],
    [409, "SAAS_PAYMENT_MULTIPLE_ISSUERS", "No se registró el pago. Las facturas tienen emisores distintos."],
    [409, "SAAS_CFDI_STAMP_UNRESOLVED", "No se registró el pago. Una factura se está timbrando."],
    [503, "SAAS_PAYMENT_ISSUER_UNKNOWN", "No se registró el pago. No pudimos leer una de las facturas."],
  ])("%i %s: muestra el mensaje de la API y conserva lo capturado", async (status, code, message) => {
    const { user, onOpenChange } = setup(
      [CREDIT_A, EXTERNAL],
      () => MIXED,
      fail(apiError(status, code, message, { invoice_ids: ["a"] })),
    );
    await user.click(await screen.findByRole("checkbox", { name: T2 }));
    await pickTransfer(user);
    await user.type(screen.getByLabelText(/Nota interna/), "nota");
    await user.click(submit());
    await waitFor(() =>
      expect(mocks.toast).toHaveBeenCalledWith({ title: copy.errorTitle, description: message, variant: "error" }),
    );
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Nota interna/)).toHaveValue("nota");
    expect(screen.getByRole("checkbox", { name: T2 })).toBeChecked();
    expect(charge(0)).toBeChecked();
  });

  it("sin respuesta al registrar: no afirma el resultado", async () => {
    const { user } = setup([CREDIT_A, CREDIT_B], () => previewOf(), fail(new ApiError("Error de conexión.", 0, "NETWORK_ERROR")));
    await consequence();
    await pickTransfer(user);
    await user.click(submit());
    await waitFor(() => expect(mocks.toast).toHaveBeenCalledWith({ ...UNCONFIRMED_REQUEST_COPY, variant: "error" }));
  });

  it("T6: con la tarjeta en curso pide esperar el resultado", async () => {
    setup(
      [row("a", "TLXC-2610-0011", "credit", { collection: { mode: "auto_stripe", has_payment_method: true, last_attempt: null, state: "confirming" } })],
      () => previewOf(),
    );
    const alert = await screen.findByTestId("ops-pay-confirming");
    expect(within(alert).getByText("Hay un cobro con tarjeta en curso")).toBeInTheDocument();
    expect(alert).toHaveTextContent("Espera el resultado antes de registrar.");
  });
});
