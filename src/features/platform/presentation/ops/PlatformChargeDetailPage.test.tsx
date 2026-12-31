/** Detalle del cobro: solo se simula la red; hooks, mappers y reglas son los reales. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type { PlatformSaasCfdiDetail } from "../../domain/saasCfdi";
import { chargeEventText, repReviewNote } from "./opsChargeDetailCopy";
import { PlatformChargeDetailPage } from "./PlatformChargeDetailPage";
import { todayMexicoCity } from "./registerPaymentForm";

const net = vi.hoisted(() => ({
  role: "platform_owner",
  toast: vi.fn(),
  routes: {} as Record<string, unknown>,
  post: vi.fn(),
}));

vi.mock("@shared/hooks", async (original) => ({
  ...(await original<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast: net.toast }),
}));
vi.mock("../providers/PlatformAuthProvider", () => ({
  usePlatformAuth: () => ({ user: { platformRole: net.role } }),
}));
vi.mock("@shared/api", async (original) => ({
  ...(await original<typeof import("@shared/api")>()),
  apiClient: {
    get: (path: string) => {
      const hit = net.routes[path.split("?")[0]!];
      if (hit instanceof Error) return Promise.reject(hit);
      return hit === undefined
        ? Promise.reject(new Error(`sin simular: ${path}`))
        : Promise.resolve({ data: hit, message: "" });
    },
    post: async (path: string, body: unknown) => ({ data: await net.post(path, body), message: "" }),
  },
}));

const BASE = "/platform/tenants/t-1";
const invoice = (over: Record<string, unknown> = {}) => ({
  id: "inv-1",
  tenant_id: "t-1",
  folio: "TLXC-2609-0031",
  period_key: "2026-09",
  status: "open",
  currency: "MXN",
  plan_code: "FLOTA-S",
  subtotal_cents: 527586,
  tax_cents: 84414,
  total_cents: 612000,
  amount_due_cents: 612000,
  amount_paid_cents: 0,
  issued_at: "2026-10-01T12:00:00.000Z",
  due_date: "2026-10-23T05:59:59.000Z",
  days_overdue: 34,
  origin: "auto_period_issue",
  collection: { card_rail_enabled: false, state: "none" },
  reversals: [],
  replaces: null,
  replaced_by: null,
  payments: [],
  items: [
    { id: "i1", kind: "subscription", description: "Plan Flota", quantity: 1, unit_price_cents: 527586, total_cents: 527586, sort_order: 0 },
  ],
  cfdi: {
    status_view: "invoiced_credit",
    series: "TLX",
    folio: 987,
    uuid: "3B8F21C4-0000-4000-8000-00009D02E7A1",
    payment_method_sat: "PPD",
    note: null,
    void_block: null,
  },
  ...over,
});

function mount(over: Record<string, unknown> = {}, routes: Record<string, unknown> = {}) {
  net.routes = {
    [`${BASE}/saas-invoices/inv-1`]: invoice(over),
    [`${BASE}/saas-invoices/inv-1/timeline`]: { events: [] },
    [`${BASE}/saas-invoices/inv-1/cfdis`]: { cfdis: [] },
    [`${BASE}/saas-invoices`]: [],
    [`${BASE}/payment-methods`]: [],
    [BASE]: { id: "t-1", name: "Altiplano", product_code: "tlamx", account: null, usage: {}, health: {} },
    ...routes,
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, retryDelay: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/platform/billing/ar/t-1/inv-1"]}>
        <Routes>
          <Route path="/platform/billing/ar/:tenantId/:invoiceId" element={<PlatformChargeDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const mountWithAccount = (over: Record<string, unknown> = {}, billing_email: string | null = null) =>
  mount(over, {
    [BASE]: { id: "t-1", name: "Altiplano", account: { id: "acc-1", display_name: "Altiplano" }, usage: {}, health: {} },
    "/platform/accounts/acc-1": {
      id: "acc-1",
      display_name: "Altiplano",
      subscriptions: [],
      balance: { currency: "MXN", open_cents: 0, overdue_cents: 0 },
      kpis: {
        health: { score: null, subscription_id: null, product_code: null },
        balance_by_subscription: [],
        subscriptions: { total: 0, by_stage: {} },
        next_event: null,
      },
      suggested_action: { code: "none", subscription_id: null },
      requires_action: [],
      recent_activity: [],
      fiscal_receiver: { legal_name: "ALTIPLANO", rfc: "ALT010101AAA", postal_code: "78000", tax_regime: "601", cfdi_use: "G03", billing_email, complete: true },
    },
  });

const WAS_INVOICED =
  "Este mes ya tuvo una factura timbrada, así que no se puede volver a emitir desde aquí: la nueva tendría que indicar a cuál sustituye. Consulta a tu contador.";

const cfdi = (over: Record<string, unknown> = {}) => ({
  id: "c-1",
  kind: "I",
  status: "stamped",
  series: "TLX",
  folio: 987,
  uuid: "3B8F21C4-0000-4000-8000-00009D02E7A1",
  created_at: "2026-10-01T12:00:00.000Z",
  attempts: [],
  ...over,
});

const RECONCILIATION = {
  tenant_id: "t-1",
  tenant_name: "Altiplano",
  subdomain: "altiplano",
  period_key: "2026-09",
  plan_code: "FLOTA-S",
  plan_name: "Flota",
  monthly_price_cents: 527586,
  billing_cycle: "monthly",
  status: "active",
  included_stamps: 0,
  stamps_used: 0,
  overage_stamps: 0,
  overage_price_cents: 0,
  overage_total_cents: 0,
  active_modules: [],
  modules_total_cents: 0,
  subtotal_cents: 527586,
  iva_cents: 84414,
  total_cents: 612000,
};

const loaded = () => screen.findByTestId("platform-charge-detail");
const actionRow = (id: string) =>
  screen.getByTestId("ops-charge-actions").querySelector<HTMLElement>(`[data-charge-action="${id}"]`)!;

describe("PlatformChargeDetailPage", () => {
  beforeEach(() => {
    net.role = "platform_owner";
    net.toast.mockClear();
    net.post.mockReset();
    HTMLElement.prototype.hasPointerCapture = () => false;
    HTMLElement.prototype.scrollIntoView = () => {};
  });

  it("vencido: folio, atraso, conceptos y acciones", async () => {
    mount();
    await loaded();
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Cobro TLXC-2609-0031");
    expect(screen.getByText("Vencido 34 días")).toBeInTheDocument();
    expect(screen.getByText("Plan Flota")).toBeInTheDocument();
    expect(screen.getByText("IVA 16 %")).toBeInTheDocument();
    expect(within(actionRow("void")).getByRole("button")).toBeEnabled();
  });

  it("acción bloqueada: deshabilitada y con su motivo a la vista", async () => {
    mount({ cfdi: { ...invoice().cfdi, void_block: "stamp_in_review" } });
    await loaded();
    const button = within(actionRow("void")).getByRole("button", { name: "Anular cobro…" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription(/está en revisión/);
    expect(within(actionRow("change_due_date")).getByRole("button")).toBeEnabled();
  });

  it("sustituta detenida: motivo junto a Corregir y aviso sin Reintentar", async () => {
    mount(
      { cfdi: { ...invoice().cfdi, uuid: null, status_view: "in_review", void_block: "substitute_original_cancelled" } },
      {
        [`${BASE}/saas-invoices/inv-1/cfdis`]: {
          cfdis: [
            cfdi({
              status: "in_review",
              status_view: "in_review",
              uuid: null,
              last_error: { kind: "config", code: "ORIGINAL_CANCELLED_UNCONFIRMED", message: "x" },
            }),
            cfdi({ id: "c-0", status: "cancelled", status_view: "cancelled" }),
          ],
        },
      },
    );
    await loaded();
    await screen.findByTestId("ops-charge-review");
    const button = within(actionRow("correct_amount")).getByRole("button");
    expect(button).toBeDisabled();
    expect(within(actionRow("void")).getByRole("button", { name: "Anular cobro…" })).toBeEnabled();
    expect(actionRow("reissue")).toBeNull();
    expect(button).toHaveAccessibleDescription(
      "La factura de este cobro está detenida: la anterior ya está cancelada en el SAT. Atiéndela primero en Comprobantes.",
    );
    const review = await screen.findByTestId("ops-charge-review");
    expect(review).toHaveTextContent(
      "Esta factura está detenida y no se timbrará sola: la anterior ya está cancelada en el SAT. Antes de seguir, revisa en el Portal del SAT con qué motivo se canceló y si ya existe otra factura de este cobro.",
    );
    expect(review).not.toHaveTextContent(/Consulta a tu contador|complemento|plazo|vence/i);
    expect(screen.queryByRole("button", { name: /Reintentar|Reencolar/ })).toBeNull();
  });

  it("factura cancelada sin sustituta: lo dice junto a Corregir, deja anular y no vuelve a emitir", async () => {
    const user = userEvent.setup();
    net.post.mockResolvedValue({});
    mount(
      {
        cfdi: {
          ...invoice().cfdi,
          status_view: "emitting",
          series: null,
          folio: null,
          uuid: null,
          payment_method_sat: null,
          void_block: "substitute_original_cancelled",
        },
      },
      {
        [`${BASE}/saas-invoices/inv-1/cfdis`]: {
          cfdis: [cfdi({ status: "cancelled", status_view: "cancelled" })],
        },
      },
    );
    await loaded();
    expect(
      await screen.findByText(
        "No se puede corregir este cobro: su factura ya está cancelada en el SAT. Revisa en el Portal del SAT con qué motivo se canceló y si ya existe otra factura de este cobro. Consulta a tu contador antes de seguir.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/detenida/)).toBeNull();
    expect(within(actionRow("correct_amount")).getByRole("button")).toBeDisabled();
    const actions = [...screen.getByTestId("ops-charge-actions").querySelectorAll("[data-charge-action]")];
    expect(actions.map((row) => row.getAttribute("data-charge-action"))).toEqual([
      "register_payment",
      "correct_amount",
      "change_due_date",
      "correct_data",
      "void",
    ]);

    await user.click(within(actionRow("void")).getByRole("button", { name: "Anular cobro…" }));
    expect(await screen.findByTestId("ops-void-no-reissue")).toBeInTheDocument();
  });

  describe.each([
    [
      "account_not_enabled",
      "La facturación de esta cuenta no está activada.",
      " El comprobante queda en espera y sale solo cuando se active.",
    ],
    [
      "before_account_start",
      "Este cobro es anterior al inicio de facturación de la cuenta.",
      " El comprobante queda en espera y no sale solo.",
    ],
  ])("retenida (%s)", (hold_reason, first, rest) => {
    const original = { series: "TLX", folio: 986, cancelled: true };
    const release = {
      status: "active",
      released_at: "2026-12-05T16:32:00.000Z",
      released_by_name: "Andrea Solís",
    };

    it.each([
      ["liberada hoy", { original, release }, first],
      ["en cola sin liberación, pasada la medianoche", { original, release: null }, first],
      ["con la original vigente", { original: { ...original, cancelled: false } }, first + rest],
      ["otra factura", {}, first + rest],
    ])("%s", async (_case, over, text) => {
      const waiting = { status: "pending", status_view: "emitting", uuid: null, hold_reason };
      mount({}, { [`${BASE}/saas-invoices/inv-1/cfdis`]: { cfdis: [cfdi({ ...waiting, ...over })] } });
      const panel = within(await screen.findByTestId("ops-charge-documents"));
      expect(await panel.findByText(text)).toBeInTheDocument();
    });
  });

  it.each([
    [
      "sin pagar",
      { charge: { folio: "C-1", status: "open" } },
      "Complemento de pago: lo hace Julia Campos a mano cuando se pague el cobro. La consola no lo emite.",
    ],
    [
      "pagada",
      {
        charge: { folio: "C-1", status: "paid" },
        external_complement: {
          id: "ec-1",
          responsible_name: "Julia Campos",
          responsible_assumed: false,
          deadline: "2026-12-05",
          days_left: 2,
          current_folio: null,
        },
      },
      "Complemento de pago pendiente: lo hace Julia Campos a mano, a más tardar el 5 dic 2026, con todas las facturas a crédito del mismo RFC que cubrió ese pago. La consola no lo emite. Si ya se hizo, no hagas otro: captura su folio.",
    ],
  ])("cerrada por fuera a crédito, %s: dice quién hace el complemento", async (_name, over, text) => {
    const closed = {
      status: "invoiced_externally",
      status_view: "invoiced_externally",
      uuid: null,
      external_invoice: {
        uuid: "3F2504E0-4F89-41D3-9A0C-0305E82C3301",
        reason: "x",
        closed_at: "2026-11-18T18:00:00.000Z",
        payment_method: "PPD",
        responsible_name: "Julia Campos",
      },
    };
    mount({}, { [`${BASE}/saas-invoices/inv-1/cfdis`]: { cfdis: [cfdi({ ...closed, ...over })] } });
    const panel = within(await screen.findByTestId("ops-charge-documents"));
    expect(await panel.findByText(text)).toBeInTheDocument();
  });

  it("la historia dice que la factura se liberó", () => {
    const event = {
      type: "cfdi_action",
      at: "2026-11-18T16:32:00.000Z",
      actor: "Andrea Solís",
      data: { action: "released", kind: "I" },
    };
    expect(chargeEventText(event, "2026-10")).toMatch(/: liberada para timbrar$/);
  });

  it("sin cuenta: Registrar pago deshabilitado, con a quién pedirla y sin enlace", async () => {
    mount();
    await loaded();
    const row = actionRow("register_payment");
    expect(row).toHaveTextContent("Este cliente no tiene cuenta. Pide a soporte técnico que le asigne una para registrar el pago.");
    expect(within(row).queryByRole("link")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Registrar pago" })).toHaveLength(1);
    expect(within(row).getByRole("button", { name: "Registrar pago" })).toBeDisabled();
  });

  it.each([true, false])(
    "si falla la consulta del cliente lo dice, y Reintentar la repite (factura timbrada: %s)",
    async (stamped) => {
      const user = userEvent.setup();
      mount(stamped ? {} : { cfdi: null }, { [BASE]: new Error("sin red") });
      const row = await vi.waitFor(() => actionRow("register_payment"), { timeout: 8000 });
      const text = "No se pudo consultar la cuenta de este cliente. Recarga la página.";
      expect(row).toHaveTextContent(text);
      expect(screen.queryByText(/no tiene cuenta/)).toBeNull();
      if (stamped) {
        await user.click(within(actionRow("correct_data")).getByRole("button"));
        const sheet = await screen.findByTestId("ops-correct-data-sheet");
        expect(within(sheet).getByText("No se pudieron cargar los datos fiscales")).toBeInTheDocument();
        await user.click(within(sheet).getByRole("button", { name: "Cancelar" }));
      } else {
        expect(actionRow("correct_data")).toHaveTextContent(text);
      }

      net.routes[BASE] = {
        id: "t-1",
        name: "Altiplano",
        account: { id: "acc-1", display_name: "Altiplano" },
        usage: {},
        health: {},
      };
      await user.click(within(actionRow("register_payment")).getByRole("button", { name: "Reintentar" }));
      expect(
        await within(actionRow("register_payment")).findByRole("button", { name: "Registrar pago" }),
      ).toBeEnabled();
      expect(screen.queryByText(text)).toBeNull();
    },
    15_000,
  );

  it.each([
    [true, "Correo con la nueva fecha a pagos@altiplano.test y a los administradores del cliente."],
    [false, "Correo con la nueva fecha a los administradores del cliente."],
  ])("Cambiar el vencimiento: dice a quién llega el correo (de facturación: %s)", async (hasEmail, text) => {
    mountWithAccount({}, hasEmail ? "pagos@altiplano.test" : null);
    await loaded();
    await userEvent.click(within(actionRow("change_due_date")).getByRole("button"));
    expect(
      await within(await screen.findByTestId("ops-change-due-date-sheet")).findByText(text),
    ).toBeInTheDocument();
  });

  it("Corregir el monto: manda pesos en centavos con el total de la vista previa", async () => {
    const user = userEvent.setup();
    net.post.mockResolvedValue(
      invoice({ status: "void", replaced_by: { id: "inv-2", folio: "TLXC-2609-0040" } }),
    );
    mount();
    await loaded();
    await user.click(within(actionRow("correct_amount")).getByRole("button"));
    const sheet = await screen.findByTestId("ops-correct-amount-sheet");
    expect(sheet).toHaveTextContent("El cliente tiene que aceptar la cancelación");
    expect(sheet).not.toHaveTextContent("se puede cargar a la tarjeta");

    await user.click(within(sheet).getByRole("button", { name: "Corregir el monto" }));
    expect(within(sheet).getByRole("alert")).toHaveTextContent("Cambia algún concepto");
    expect(net.post).not.toHaveBeenCalled();

    await user.click(within(sheet).getByRole("button", { name: "Agregar ajuste o descuento" }));
    await user.type(within(sheet).getByLabelText("Concepto 2"), "Descuento");
    await user.type(within(sheet).getByLabelText("Precio sin IVA 2"), "-600");
    expect(within(sheet).getByTestId("ops-correct-totals")).toHaveTextContent("$5,424.00");
    await user.click(within(sheet).getByRole("button", { name: "Corregir a $5,424.00" }));

    await vi.waitFor(() => expect(net.post).toHaveBeenCalledTimes(1));
    expect(net.post).toHaveBeenCalledWith(`${BASE}/saas-invoices/inv-1/void`, {
      void_reason_code: "amount_error",
      void_reason: "Error en el monto",
      replacement: {
        expected_total_cents: 542400,
        items: [
          { kind: "subscription", code: null, description: "Plan Flota", quantity: 1, unit_price_cents: 527586 },
          { kind: "adjustment", code: null, description: "Descuento", quantity: 1, unit_price_cents: -60000 },
        ],
      },
    });
    await vi.waitFor(() => expect(screen.queryByTestId("ops-correct-amount-sheet")).toBeNull());
    expect(net.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Cobro corregido", description: expect.stringContaining("TLXC-2609-0040") }),
    );
  });

  it("Corregir el monto sin factura timbrada: sin aviso del SAT; con tarjeta guardada, avisa del cargo", async () => {
    mount(
      { cfdi: null, collection: { card_rail_enabled: true, state: "none" } },
      { [`${BASE}/payment-methods`]: [{ id: "pm", is_default: true, last4: "4242", brand: "visa" }] },
    );
    await loaded();
    await screen.findByText("terminación 4242");
    await userEvent.click(within(actionRow("correct_amount")).getByRole("button"));
    const sheet = await screen.findByTestId("ops-correct-amount-sheet");
    expect(sheet).not.toHaveTextContent("aceptar la cancelación");
    expect(sheet).toHaveTextContent("El cobro corregido se puede cargar a la tarjeta");
  });

  it.each([
    [409, "SAAS_REISSUE_TOTAL_CHANGED", "El total cambió. Revisa los montos y vuelve a intentarlo."],
    [409, "SAAS_CHARGE_IN_FLIGHT", "Hay un cobro con tarjeta en curso. Espera a que se confirme."],
    [
      422,
      "SAAS_CFDI_ACCOUNT_NOT_ENABLED",
      "La facturación de esta cuenta no está activada, así que no se puede emitir la factura que sustituye a la actual. No se anuló el cobro. Pide que se active y vuelve a intentarlo.",
    ],
  ])("Corregir datos con factura timbrada: %i %s se lee completo y la hoja sigue abierta", async (status, code, message) => {
    const user = userEvent.setup();
    net.post.mockRejectedValue(new ApiError(message, status, code));
    mountWithAccount();
    await loaded();
    await user.click(within(actionRow("correct_data")).getByRole("button"));
    const sheet = await screen.findByTestId("ops-correct-data-sheet");
    expect(await within(sheet).findByTestId("ops-correct-receiver")).toHaveTextContent("ALT010101AAA");
    expect(within(sheet).getByText("601 · General de Ley Personas Morales")).toBeInTheDocument();
    expect(within(sheet).getByText("G03 · Gastos en general")).toBeInTheDocument();
    await user.click(within(sheet).getByRole("button", { name: "Sustituir la factura" }));
    expect(await within(sheet).findByText(message)).toBeInTheDocument();
    expect(net.post).toHaveBeenCalledWith(`${BASE}/saas-invoices/inv-1/void`, {
      void_reason_code: "data_error",
      void_reason: "Error en los datos",
    });
  });

  it.each([
    [{ reason: "description_invalid_char", line: 1 }, "Concepto 2: Mensaje del api"],
    [{ reason: "discount_not_covered" }, "Mensaje del api"],
  ])("422 de las líneas %j: se lee con su concepto y la hoja sigue abierta", async (details, text) => {
    const user = userEvent.setup();
    net.post.mockRejectedValue(
      ApiError.fromAxiosError({
        response: {
          status: 422,
          data: { error: "Mensaje del api", code: "SAAS_VOID_REPLACEMENT_INVALID", details },
        },
      } as never),
    );
    mountWithAccount();
    await loaded();
    await user.click(within(actionRow("correct_amount")).getByRole("button"));
    const sheet = await screen.findByTestId("ops-correct-amount-sheet");
    const price = within(sheet).getByLabelText("Precio sin IVA 1");
    await user.clear(price);
    await user.type(price, "5000");
    await user.click(within(sheet).getByRole("button", { name: /^Corregir a / }));
    expect(await within(sheet).findByText(text)).toBeInTheDocument();
    expect(price).toHaveValue("5000");
  });

  describe.each(["correct_amount", "correct_data"])("Corregir y la factura nueva no se timbra (%s)", (action) => {
    const correct = async (correction_result?: Record<string, unknown> | null) => {
      const user = userEvent.setup();
      net.post.mockResolvedValue(
        invoice({
          status: "void",
          replaced_by: { id: "inv-2", folio: "TLXC-2609-0040" },
          ...(correction_result === undefined ? {} : { correction_result }),
        }),
      );
      mountWithAccount();
      await loaded();
      await user.click(within(actionRow(action)).getByRole("button"));
      if (action === "correct_amount") {
        const sheet = await screen.findByTestId("ops-correct-amount-sheet");
        const price = within(sheet).getByLabelText("Precio sin IVA 1");
        await user.clear(price);
        await user.type(price, "5000");
        await user.click(within(sheet).getByRole("button", { name: /^Corregir a / }));
      } else {
        const sheet = await screen.findByTestId("ops-correct-data-sheet");
        await within(sheet).findByTestId("ops-correct-receiver");
        await user.click(within(sheet).getByRole("button", { name: "Sustituir la factura" }));
      }
      await vi.waitFor(() => expect(net.toast).toHaveBeenCalledTimes(1));
      return net.toast.mock.calls[0]![0] as {
        title: string;
        description: string;
        variant: string;
        action?: { label: string; onClick: () => void };
      };
    };
    const result = (status: string, original_check_minutes: number | null = null) => ({
      status,
      replacement_invoice_id: "inv-2",
      replacement_cfdi_id: "c-2",
      original_check_minutes,
    });

    it("detenida: avisa y «Abrir factura» abre la del cobro corregido", async () => {
      const notice = await correct(result("held_original_cancelled"));
      expect(notice).toMatchObject({
        title: "El cobro se corrigió, pero su factura quedó detenida",
        description:
          "La factura anterior ya está cancelada en el SAT, así que la nueva no se timbró. Abre la factura para ver qué sigue.",
        variant: "warning",
        action: { label: "Abrir factura" },
      });
      net.routes[`${BASE}/saas-invoices/inv-2/cfdis`] = {
        cfdis: [
          cfdi({
            id: "c-2",
            status: "in_review",
            status_view: "in_review",
            uuid: null,
            last_error: { kind: "config", code: "ORIGINAL_CANCELLED_UNCONFIRMED", message: "x" },
          }),
        ],
      };
      act(() => notice.action!.onClick());
      const sheet = await screen.findByTestId("ops-saas-cfdi-sheet");
      expect(sheet).toHaveTextContent("Folio de cobro TLXC-2609-0040");
      expect(await within(sheet).findByText(/^Esta factura está detenida y no se timbrará sola/)).toBeInTheDocument();
    });

    it.each([
      ["waiting_sat", 60, "El cobro se corrigió y su factura está en espera", "El SAT no confirmó el estado de la factura anterior. Volveremos a consultar en cerca de una hora."],
      ["waiting_sat", null, "El cobro se corrigió y su factura está en espera", "El SAT no confirmó el estado de la factura anterior. Volveremos a consultar en cerca de una hora."],
      ["waiting_sat", 15, "El cobro se corrigió y su factura está en espera", "El SAT no confirmó el estado de la factura anterior. Volveremos a consultar en unos 15 minutos."],
      ["waiting_original_cancellation", null, "El cobro se corrigió y su factura está en espera", "La factura anterior tiene una cancelación en proceso en el SAT. La nueva espera hasta saber si se cancela."],
    ])("en espera: %s, %s minutos", async (status, minutes, title, description) => {
      const notice = await correct(result(status, minutes));
      expect(notice).toMatchObject({ title, description, variant: "warning" });
      expect(notice.action).toBeUndefined();
    });

    it.each([
      ["api anterior", undefined],
      ["sin sustituta", null],
      ["timbrada", result("stamped")],
      ["other", result("other")],
      ["estado desconocido", result("nuevo")],
    ])("%s: el aviso de siempre", async (_name, correction) => {
      expect(await correct(correction)).toMatchObject({
        title: "Cobro corregido",
        variant: "success",
        action: { label: "Ver el corregido" },
      });
    });
  });

  it("Corregir: si el cobro ya se anuló y solo falta el SAT, cierra y avisa", async () => {
    const user = userEvent.setup();
    net.post.mockRejectedValue(
      ApiError.fromAxiosError({
        response: { status: 502, data: { error: "Falló el PAC", code: "SAAS_CFDI_CANCEL_FAILED", details: { voided: true } } },
      } as never),
    );
    mountWithAccount();
    await loaded();
    await user.click(within(actionRow("correct_data")).getByRole("button"));
    const sheet = await screen.findByTestId("ops-correct-data-sheet");
    await within(sheet).findByTestId("ops-correct-receiver");
    await user.click(within(sheet).getByRole("button", { name: "Sustituir la factura" }));
    await vi.waitFor(() => expect(screen.queryByTestId("ops-correct-data-sheet")).toBeNull());
    expect(net.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "El cobro se corrigió", variant: "warning" }),
    );
  });

  it("Corregir datos sin factura timbrada abre la ficha fiscal", async () => {
    mountWithAccount({ cfdi: null });
    await loaded();
    await userEvent.click(within(actionRow("correct_data")).getByRole("button"));
    expect(await screen.findByTestId("ops-fiscal-receiver-sheet")).toBeInTheDocument();
  });

  it.each([
    [true, "success", "Le avisamos al cliente por correo."],
    [false, "warning", "La fecha cambió, pero no se pudo enviar el correo. Avísale al cliente."],
  ])("Cambiar el vencimiento: notified %s", async (notified, variant, description) => {
    const user = userEvent.setup();
    const day = todayMexicoCity(new Date(Date.now() + 10 * 86_400_000));
    net.post.mockResolvedValue({ ...invoice(), notified });
    mount();
    await loaded();
    await user.click(within(actionRow("change_due_date")).getByRole("button"));
    const sheet = await screen.findByTestId("ops-change-due-date-sheet");
    await user.click(within(sheet).getByRole("button", { name: "Cambiar el vencimiento" }));
    expect(within(sheet).getAllByText("Elige la nueva fecha.").length).toBeGreaterThan(0);
    expect(net.post).not.toHaveBeenCalled();

    fireEvent.change(within(sheet).getByLabelText("Nueva fecha"), { target: { value: day } });
    expect(sheet).toHaveTextContent("10 días a partir de hoy");
    await user.type(within(sheet).getByLabelText(/^Motivo/), "Prórroga acordada");
    await user.click(within(sheet).getByRole("button", { name: /^Cambiar al / }));
    await vi.waitFor(() =>
      expect(net.toast).toHaveBeenCalledWith(expect.objectContaining({ variant, description })),
    );
    expect(net.post).toHaveBeenCalledWith(`${BASE}/saas-invoices/inv-1/due-date`, {
      due_date: day,
      reason: "Prórroga acordada",
      notify: true,
    });
  });

  it.each([
    ["con tarjeta y cobro automático", true, true, true],
    ["con tarjeta y cobro automático apagado", false, true, false],
    ["sin tarjeta", true, false, false],
  ])("Cambiar el vencimiento %s: aviso de la tarjeta = %s", async (_name, card_rail_enabled, card, warns) => {
    mount(
      { collection: { card_rail_enabled, state: "none" } },
      { [`${BASE}/payment-methods`]: card ? [{ id: "pm", is_default: true, last4: "4242", brand: "visa" }] : [] },
    );
    await loaded();
    // Sin cobro automático la página no nombra la tarjeta: se espera a que llegue su consulta.
    if (warns) await screen.findByText("terminación 4242");
    else await new Promise((r) => setTimeout(r, 50));
    await userEvent.click(within(actionRow("change_due_date")).getByRole("button"));
    const sheet = await screen.findByTestId("ops-change-due-date-sheet");
    const title = "El cobro a la tarjeta no espera a la nueva fecha";
    if (warns) {
      expect(within(sheet).getByText(title)).toBeInTheDocument();
      expect(
        within(sheet).getByText(
          "El cliente tiene tarjeta guardada: el cobro automático puede hacerse antes del nuevo vencimiento.",
        ),
      ).toBeInTheDocument();
    } else expect(within(sheet).queryByText(title)).toBeNull();
  });

  it.each([
    ["sin otro vencido", [], true],
    ["con otro vencido", [{ id: "inv-8", period_key: "2026-08" }], false],
  ])("Cambiar el vencimiento %s: promete salir de la mora = %s", async (_name, others, promises) => {
    mount(
      {},
      {
        [`${BASE}/saas-invoices`]: [invoice(), ...others.map((o) => invoice(o))],
        [BASE]: { id: "t-1", name: "Altiplano", subscription_status: "past_due", account: null, usage: {}, health: {} },
      },
    );
    await loaded();
    await userEvent.click(within(actionRow("change_due_date")).getByRole("button"));
    const sheet = await screen.findByTestId("ops-change-due-date-sheet");
    if (promises) expect(await within(sheet).findByText(/deja de estar en mora/)).toBeInTheDocument();
    else {
      await new Promise((r) => setTimeout(r, 50));
      expect(within(sheet).queryByText(/deja de estar en mora/)).toBeNull();
    }
  });

  it.each(["draft", "open", "paid", "void"])("support ve el cobro sin acciones: %s", async (status) => {
    net.role = "platform_support";
    mount({ status, replaced_by: status === "void" ? { id: "inv-2", folio: "TLXC-2609-0040" } : null });
    await loaded();
    await screen.findByText(
      status === "void" ? "Este cobro se anuló sin factura." : "Todavía no hay factura de este cobro.",
    );
    expect(screen.queryByTestId("ops-charge-actions")).toBeNull();
    expect(screen.queryAllByRole("button")).toHaveLength(0);
  });

  it("anulado enlaza al corregido", async () => {
    mount({ status: "void", replaced_by: { id: "inv-2", folio: "TLXC-2609-0040" } });
    await loaded();
    expect(screen.getByRole("link", { name: "TLXC-2609-0040" })).toHaveAttribute(
      "href",
      "/platform/billing/ar/t-1/inv-2",
    );
    expect(within(actionRow("view_replacement")).getByRole("button")).toBeEnabled();
  });

  it("anulado sin vínculo: volver a emitir solo si el mes no tiene otro cobro", async () => {
    const list = `${BASE}/saas-invoices`;
    const first = mount({ status: "void" }, { [list]: [invoice({ status: "void" })] });
    expect(await screen.findByTestId("ops-charge-actions")).toHaveTextContent("Volver a emitir");
    first.unmount();

    const second = mount(
      { status: "void" },
      { [list]: [invoice({ status: "void" }), invoice({ id: "inv-9" })] },
    );
    await loaded();
    const notice = await screen.findByTestId("ops-charge-voided");
    await vi.waitFor(() => expect(notice).toHaveTextContent("Septiembre ya tiene otro cobro:"));
    expect(within(notice).getByRole("link")).toHaveAttribute("href", "/platform/billing/ar/t-1/inv-9");
    expect(screen.queryByTestId("ops-charge-actions")).toBeNull();
    second.unmount();

    mount({ status: "void" }, { [list]: new Error("sin red") });
    await loaded();
    await screen.findByText("Todavía no hay movimientos.");
    expect(screen.queryByTestId("ops-charge-actions")).toBeNull();
  });

  it.each(["cancelled", "cancel_pending", "in_review"])(
    "anulado con factura timbrada (%s): sin «Volver a emitir» y con el motivo, solo para owner",
    async (status) => {
      const routes = {
        [`${BASE}/saas-invoices`]: [invoice({ status: "void" })],
        [`${BASE}/saas-invoices/inv-1/cfdis`]: { cfdis: [cfdi({ status })] },
      };
      const first = mount({ status: "void" }, routes);
      await loaded();
      expect(await screen.findByText(WAS_INVOICED, { exact: false })).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Volver a emitir" })).toBeNull();
      first.unmount();

      net.role = "platform_support";
      mount({ status: "void" }, routes);
      await loaded();
      await screen.findByText("Factura");
      expect(screen.queryByText(WAS_INVOICED, { exact: false })).toBeNull();
      expect(screen.getByTestId("ops-charge-voided")).toHaveTextContent("No tiene un cobro corregido.");
    },
  );

  it("anulado: con la factura sin timbrar se ofrece volver a emitir; si los comprobantes fallan, no", async () => {
    const list = { [`${BASE}/saas-invoices`]: [invoice({ status: "void" })] };
    const docs = `${BASE}/saas-invoices/inv-1/cfdis`;
    const first = mount({ status: "void" }, { ...list, [docs]: { cfdis: [cfdi({ status: "cancelled", uuid: null })] } });
    expect(await screen.findByTestId("ops-charge-actions")).toHaveTextContent("Volver a emitir");
    first.unmount();

    mount({ status: "void" }, { ...list, [docs]: new Error("sin red") });
    await loaded();
    await screen.findByText("No se pudieron cargar los comprobantes.", {}, { timeout: 8000 });
    expect(screen.queryByRole("button", { name: "Volver a emitir" })).toBeNull();
    expect(screen.queryByText(WAS_INVOICED, { exact: false })).toBeNull();
  }, 15_000);

  it("el 409 de «Volver a emitir» se lee completo y la hoja sigue abierta", async () => {
    const user = userEvent.setup();
    net.post.mockRejectedValue(new ApiError(WAS_INVOICED, 409, "SAAS_REISSUE_PERIOD_WAS_INVOICED"));
    mount(
      { status: "void" },
      {
        [`${BASE}/saas-invoices`]: [invoice({ status: "void" })],
        "/platform/billing/reconciliation": [RECONCILIATION],
      },
    );
    await screen.findByTestId("ops-charge-actions");
    await user.click(screen.getAllByRole("button", { name: "Volver a emitir" })[0]!);
    const sheet = await screen.findByRole("dialog");
    const submit = within(sheet).getByRole("button", { name: /^Emitir|^Volver a emitir/ });
    await vi.waitFor(() => expect(submit).toBeEnabled());
    await user.click(submit);
    await vi.waitFor(() =>
      expect(net.toast).toHaveBeenCalledWith(
        expect.objectContaining({ description: WAS_INVOICED, variant: "error" }),
      ),
    );
    expect(sheet).toBeInTheDocument();
  });

  it("documentos con UUID en revisión o cancelándose no cuentan como «0 vigentes»", async () => {
    const docs = `${BASE}/saas-invoices/inv-1/cfdis`;
    const first = mount({}, { [docs]: { cfdis: [cfdi({ status: "in_review" })] } });
    const panel = await screen.findByTestId("ops-charge-documents");
    await within(panel).findByText("1 por atender");
    first.unmount();
    mount({}, { [docs]: { cfdis: [cfdi({ status: "cancel_pending" })] } });
    expect(await screen.findByText("1 cancelándose")).toBeInTheDocument();
  });

  it.each([
    ["2099-12-05", /^El pago sí está registrado\. El complemento debe salir a más tardar el 05 dic\.$/],
    ["2020-12-05", /^El pago sí está registrado\. El plazo del complemento venció el 05 dic\.$/],
    [null, /^El pago sí está registrado\.$/],
    [undefined, /^El pago sí está registrado\.$/],
  ])("complemento en revisión con plazo %s", async (rep_deadline, text) => {
    mount(
      { status: "paid" },
      { [`${BASE}/saas-invoices/inv-1/cfdis`]: { cfdis: [cfdi({ kind: "P", status: "in_review", uuid: null, rep_deadline })] } },
    );
    expect(within(await screen.findByTestId("ops-charge-review")).getByText(text)).toBeInTheDocument();
  });

  it.each([
    [null, 4],
    ["2099-01-05", 3],
  ])("complemento detenido por datos distintos (plazo %s): el plazo sale una vez", async (rep_deadline, lines) => {
    const last_error = { kind: "config", code: "COMPLEMENT_RECEIVER_DATA_DIFFERS", message: "x" };
    mount(
      { status: "paid" },
      { [`${BASE}/saas-invoices/inv-1/cfdis`]: { cfdis: [cfdi({ kind: "P", status: "in_review", uuid: null, last_error, rep_deadline })] } },
    );
    const review = within(await screen.findByTestId("ops-charge-review"));
    expect(review.getByText("El complemento de pago no se timbró")).toBeInTheDocument();
    const reason = review.getByText(/No registres el pago otra vez\./);
    expect(reason).toHaveClass("whitespace-pre-line");
    expect(reason.textContent?.split("\n")).toHaveLength(lines);
    expect(review.queryAllByText(/día 5 del mes siguiente/)).toHaveLength(rep_deadline ? 0 : 1);
    expect(review.queryAllByText(/a más tardar el 05 ene/)).toHaveLength(rep_deadline ? 1 : 0);
    const row = within(screen.getByTestId("ops-charge-documents"));
    expect(
      row.getByText("Sus facturas tienen datos fiscales distintos y su RFC ya no es el de la cuenta."),
    ).toBeInTheDocument();
    expect(row.queryByText(/No registres el pago otra vez/)).toBeNull();
    expect(review.queryByRole("button", { name: /Reintentar/ })).toBeNull();
    expect(review.getByRole("button")).toBeEnabled();
  });

  it("el plazo de hoy todavía cuenta", () => {
    const doc = { kind: "P", uuid: null, repDeadline: "2026-12-05" } as PlatformSaasCfdiDetail;
    expect(repReviewNote(doc, "2026-12-05")).toMatch(/a más tardar/);
    expect(repReviewNote(doc, "2026-12-06")).toMatch(/venció/);
    expect(repReviewNote({ ...doc, kind: "I" }, "2026-12-05")).toBeNull();
  });

  it("no encontrado y error se distinguen", async () => {
    const path = `${BASE}/saas-invoices/inv-1`;
    const first = mount({}, { [path]: new ApiError("no", 404, "SAAS_INVOICE_NOT_FOUND") });
    expect(await screen.findByText("No encontramos este cobro")).toBeInTheDocument();
    first.unmount();
    mount({}, { [path]: new ApiError("no", 403, "FORBIDDEN") });
    expect(
      await screen.findByText("No se pudo cargar el cobro", {}, { timeout: 8000 }),
    ).toBeInTheDocument();
  }, 15_000);

  // Complemento hecho por fuera y tarjeta en pausa.
  const COMPLEMENT = {
    id: "ec-1",
    status: "pending",
    invoice_count: 2,
    responsible_name: "Laura Ortiz",
    responsible_assumed: false,
    deadline: "2027-01-05",
    days_left: 27,
    current_folio: null,
  };
  const PAUSE = { origin: "rejected_deposit", paused_on: "2026-12-09", transfer_notice_open: false };

  it("tarjeta en pausa: lo avisa y ofrece quitarla", async () => {
    const user = userEvent.setup();
    mountWithAccount({ card_pause: PAUSE });
    const alert = await screen.findByTestId("ops-charge-card-paused");
    expect(alert).toHaveTextContent("La tarjeta está en pausa");
    expect(alert).toHaveTextContent(
      "El 9 dic 2026 se rechazó un depósito que incluía este cobro. No se cobrará hasta quitar la pausa.",
    );
    expect(screen.getByText("Tarjeta en pausa")).toBeInTheDocument();
    await user.click(within(alert).getByRole("button", { name: "Quitar la pausa" }));
    expect(await screen.findByTestId("ops-release-pause-sheet")).toHaveTextContent("TLXC-2609-0031");
  });

  it("tarjeta en pausa: soporte la ve y no la quita; por aviso del cliente todavía no se anuncia", async () => {
    net.role = "platform_support";
    try {
      const first = mount({ card_pause: PAUSE });
      const alert = await screen.findByTestId("ops-charge-card-paused");
      expect(within(alert).queryByRole("button")).toBeNull();
      first.unmount();
      mount({ card_pause: { origin: "transfer_notice", paused_on: null, transfer_notice_open: true } });
      await screen.findAllByText(/TLXC-2609-0031/);
      expect(screen.queryByTestId("ops-charge-card-paused")).toBeNull();
    } finally {
      net.role = "platform_owner";
    }
  });

  it.each([
    [{}, "Pendiente: Laura Ortiz, a más tardar el 5 ene 2027"],
    [{ responsible_assumed: true }, "Pendiente: falta confirmar quién lo hace · vence el 5 ene 2027"],
    [{ status: "overdue", days_left: -2 }, "Fuera de plazo: venció el 5 ene 2027"],
    [
      { status: "captured", current_folio: { uuid: "5D0C8E17", issued_on: "2026-12-14" } },
      "Folio capturado · 5D0C8E17 · emitido el 14 dic 2026",
    ],
  ])("complemento a mano en comprobantes: %j", async (over, text) => {
    mount({ status: "paid", external_complement: { ...COMPLEMENT, ...over } });
    const row = await screen.findByTestId("ops-charge-external-complement");
    expect(row).toHaveTextContent("Complemento de pago · hecho por fuera");
    expect(row).toHaveTextContent(text);
    expect(within(row).getByRole("button", { name: "Ver complemento" })).toBeInTheDocument();
  });

  describe("la factura de este cobro se cerró por fuera, a crédito", () => {
    const REP = "E5E5E5E5-5555-4555-8555-000000000005";
    const CLOSED = cfdi({
      status: "invoiced_externally",
      status_view: "invoiced_externally",
      uuid: null,
      charge: { folio: "C-1", status: "paid" },
      external_invoice: {
        uuid: "3F2504E0-4F89-41D3-9A0C-0305E82C3301",
        reason: "x",
        closed_at: "2026-11-18T18:00:00.000Z",
        payment_method: "PPD",
        responsible_name: "Laura Ortiz",
        closed_by_name: "Andrea Solís",
      },
      external_complement: COMPLEMENT,
    });
    const FOLIO = { status: "captured", current_folio: { uuid: "5D0C8E17", issued_on: "2026-12-14" } };
    const row = async (over: Record<string, unknown>) => {
      const external_complement = { ...COMPLEMENT, ...over };
      mount(
        { status: "paid", external_complement },
        { [`${BASE}/saas-invoices/inv-1/cfdis`]: { cfdis: [{ ...CLOSED, external_complement }] } },
      );
      const item = await screen.findByTestId("ops-charge-external-complement");
      await screen.findByText(/3F2504E0/);
      return item;
    };

    it("pendiente: con qué facturas va, una sola vez y junto a su botón", async () => {
      const item = await row({});
      const text = /Complemento de pago pendiente: lo hace Laura Ortiz a mano, a más tardar el 5 ene 2027, con todas las facturas a crédito/;
      expect(item).not.toHaveTextContent("Pendiente: Laura Ortiz");
      expect(within(item).getByText(text)).toBeInTheDocument();
      expect(screen.getAllByText(text)).toHaveLength(1);
    });

    it("se quitó el folio y el de la consola sigue vigente: no dice quién lo hace", async () => {
      const item = await row({ coexists_with: { uuid: REP, status: "stamped" } });
      expect(item).toHaveTextContent(`ya están en el de la consola, ${REP}.`);
      expect(item).not.toHaveTextContent("Laura Ortiz");
    });

    it.each([
      ["stamped", `El de la consola, ${REP}, cubre las demás facturas de ese pago. No canceles ninguno.`],
      ["cancelled", `El de la consola, ${REP}, ya está cancelado y cubría las demás facturas de ese pago. Consulta a tu contador.`],
    ])("con folio y el de la consola %s", async (status, text) => {
      const item = await row({ ...FOLIO, coexists_with: { uuid: REP, status } });
      expect(item).toHaveTextContent("Folio capturado · 5D0C8E17");
      expect(within(item).getByText(text)).toBeInTheDocument();
    });
  });

  it("con complemento a mano no se corrige, anula ni devuelve, y se dice por qué", async () => {
    mount({ status: "paid", external_complement: COMPLEMENT });
    const actions = await screen.findByTestId("ops-charge-actions");
    expect(actions).toHaveTextContent(
      "Este cobro ya no se corrige ni se anula aquí: su complemento se hace a mano.",
    );
    expect(within(actions).queryByRole("button")).toBeNull();
  });

  it("factura a crédito hecha por fuera: se dice en el resumen", async () => {
    mount({ external_credit_invoice: { responsible_name: "Laura Ortiz" } });
    expect(await screen.findByText("hecha por fuera")).toBeInTheDocument();
  });

  it.each([
    ["external_complement_created", "Complemento por hacer a mano"],
    ["external_complement_folio_captured", "Folio del complemento capturado"],
    ["external_complement_folio_removed", "Folio del complemento quitado"],
    ["card_paused", "Tarjeta en pausa: depósito rechazado"],
    ["card_pause_released", "Pausa de la tarjeta quitada"],
  ])("historia: %s", async (type, text) => {
    mount({}, {
      [`${BASE}/saas-invoices/inv-1/timeline`]: {
        events: [{ type, at: "2026-12-09T18:00:00.000Z", actor: null, data: {} }],
      },
    });
    expect(await screen.findByText(text)).toBeInTheDocument();
  });
});
