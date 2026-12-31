import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { PlatformCollectionRow } from "../../domain/collections";
import type { PlatformAccountSubscription } from "../../domain/accounts";
import { OpsRegisterPaymentSheet } from "./OpsRegisterPaymentSheet";
import {
  formatAmountInput,
  paidAtIsoFromDate,
  parseAmountToCents,
  todayMexicoCity,
} from "./registerPaymentForm";
import { opsRegisterPaymentCopy as copy } from "./opsCollectionsCopy";

const mocks = vi.hoisted(() => ({
  invoices: vi.fn(),
  account: vi.fn(),
  mutate: vi.fn(),
  pending: { value: false },
  toast: vi.fn(),
  mutationOptions: null as null | { onSuccess?: (r: unknown) => void },
}));

vi.mock("../../application/hooks/usePlatformCollections", () => ({
  useAccountPaymentPreview: () => ({ data: undefined, isPlaceholderData: false }),
  usePlatformAccountOpenInvoices: (...a: unknown[]) => mocks.invoices(...a),
  useRecordAccountPayment: (opts: { onSuccess?: (r: unknown) => void }) => {
    mocks.mutationOptions = opts;
    return { mutate: mocks.mutate, isPending: mocks.pending.value };
  },
}));
vi.mock("../../application/hooks/usePlatformAccounts", () => ({
  usePlatformAccount: (...a: unknown[]) => mocks.account(...a),
}));
vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return { ...actual, useToast: () => ({ toast: mocks.toast }) };
});

const SPEI = "2026112540014BMOV0000412345678";

function inv(over: Partial<PlatformCollectionRow>): PlatformCollectionRow {
  return {
    id: "inv-a",
    tenantId: "t-tx",
    periodKey: "2026-09",
    status: "open",
    totalCents: 612000,
    amountDueCents: 612000,
    dueDate: "2026-10-15T06:00:00.000Z",
    daysOverdue: 34,
    folio: "SAAS-2610-0031",
    account: { id: "acc-1", name: "Logística Altiplano" },
    productCode: "tlamx",
    ...over,
  } as PlatformCollectionRow;
}

const A = inv({});
const B = inv({ id: "inv-b", tenantId: "t-pb", totalCents: 212000, amountDueCents: 212000, folio: "SAAS-2610-0032", productCode: "pb" });
const C = inv({ id: "inv-c", tenantId: "t-tx", totalCents: 100000, amountDueCents: 100000, folio: "SAAS-2611-0007", daysOverdue: 0 });

function sub(over: Partial<PlatformAccountSubscription>): PlatformAccountSubscription {
  return { id: "t-tx", productCode: "tlamx", accessStatus: "active", activeUsers: 14, suspendReasonCode: null, ...over } as PlatformAccountSubscription;
}

function setData(rows: PlatformCollectionRow[], subs: PlatformAccountSubscription[] = [sub({})]) {
  mocks.invoices.mockReturnValue({
    data: { data: rows, pagination: { page: 1, limit: 100, total: rows.length, totalPages: 1 } },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  });
  mocks.account.mockReturnValue({
    data: { id: "acc-1", displayName: "Logística Altiplano", rfc: "LAL120505QW3", subscriptions: subs },
  });
}

function renderSheet(props: Partial<Parameters<typeof OpsRegisterPaymentSheet>[0]> = {}) {
  return render(
    <MemoryRouter>
      <div className="platform-ops">
        <OpsRegisterPaymentSheet accountId="acc-1" accountLabel="Logística Altiplano" open onOpenChange={vi.fn()} {...props} />
      </div>
    </MemoryRouter>,
  );
}

const submitButton = () => screen.getByTestId("ops-pay-submit");
const payload = () => mocks.mutate.mock.calls[0]![0] as { accountId: string; payload: Record<string, unknown> };

describe("OpsRegisterPaymentSheet (F3 · RegistrarPago.dc.html)", () => {
  beforeAll(() => {
    // Radix Select (forma de pago SAT, F12b) usa pointer capture; jsdom no lo trae.
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.releasePointerCapture ??= () => {};
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.pending.value = false;
    setData([A, B, C]);
  });

  it("RP1: lista los cobros abiertos de la cuenta (varios productos) y preselecciona los pedidos", () => {
    renderSheet({ invoiceIds: ["inv-a", "inv-b"] });
    expect(mocks.invoices).toHaveBeenCalledWith("acc-1", true);
    expect(screen.getByText("Logística Altiplano · LAL120505QW3 · pago recibido fuera de Stripe")).toBeInTheDocument();
    // V5: título 19/600 del artboard y la hoja recibe el foco al abrir (no «Cancelar»).
    expect(screen.getByRole("heading", { name: copy.title })).toHaveClass("ops-pay-title");
    expect(screen.getByTestId("ops-register-payment-sheet")).toHaveFocus();
    const items = screen.getAllByTestId("ops-pay-invoice");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("SAAS-2610-0031");
    expect(items[0]).toHaveTextContent("Septiembre 2026 · vencido 34 días");
    expect(items[0]).toHaveTextContent("$6,120.00");
    expect(within(items[0]!).getByRole("checkbox")).toBeChecked();
    expect(within(items[1]!).getByRole("checkbox")).toBeChecked();
    expect(within(items[2]!).getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByTestId("ops-pay-total")).toHaveTextContent("$8,240.00 MXN");
    expect(screen.getByLabelText(copy.amount)).toHaveValue("8,240.00");
    expect(screen.getByText(copy.amountMatches)).toBeInTheDocument();
    expect(submitButton()).toHaveTextContent("Registrar pago de $8,240.00");
  });

  it("sin preselección toma los cobros de la suscripción; sin nada, todos", () => {
    const { unmount } = renderSheet({ tenantId: "t-tx" });
    expect(screen.getByTestId("ops-pay-total")).toHaveTextContent("$7,120.00");
    unmount();
    renderSheet();
    expect(screen.getByTestId("ops-pay-total")).toHaveTextContent("$9,240.00");
  });

  it("RP1/RP2: registra un pago por varios cobros con SPEI y clave de rastreo", async () => {
    const user = userEvent.setup();
    renderSheet({ invoiceIds: ["inv-a", "inv-b"] });
    await user.type(screen.getByLabelText(copy.reference.spei.label), "2026112540014bmov 0000412345678");
    await user.click(submitButton());
    expect(mocks.mutate).toHaveBeenCalledTimes(1);
    const { accountId, payload: p } = payload();
    expect(accountId).toBe("acc-1");
    expect(p).toMatchObject({
      invoiceIds: ["inv-a", "inv-b"],
      amountCents: 824000,
      method: "spei",
      reference: SPEI,
      notes: null,
      reactivateAccess: false,
      paidAt: paidAtIsoFromDate(todayMexicoCity()),
    });
    expect(p.idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
  });

  it("RP2: SPEI exige la clave; otros métodos la piden como opcional", async () => {
    const user = userEvent.setup();
    renderSheet({ invoiceIds: ["inv-a"] });
    await user.click(submitButton());
    expect(mocks.mutate).not.toHaveBeenCalled();
    expect(screen.getByText(copy.reference.spei.invalid)).toBeInTheDocument();
    // V5: el campo con error se pinta en rojo (data-error del kit Ops), no solo el mensaje.
    expect(screen.getByLabelText(copy.reference.spei.label)).toHaveAttribute("data-error", "true");
    expect(screen.getByLabelText(copy.amount)).not.toHaveAttribute("data-error");

    await user.click(screen.getByLabelText(copy.methods.manual));
    expect(screen.getByLabelText(/Referencia/)).toBeInTheDocument();
    await user.click(submitButton());
    expect(payload().payload).toMatchObject({ method: "manual", reference: null, amountCents: 612000 });
  });

  it("sin parciales: el monto debe ser el total; al cambiar la selección el monto la sigue", async () => {
    const user = userEvent.setup();
    renderSheet({ invoiceIds: ["inv-a", "inv-b"] });
    await user.click(screen.getByLabelText(copy.methods.other));
    await user.click(within(screen.getAllByTestId("ops-pay-invoice")[1]!).getByRole("checkbox"));
    expect(screen.getByLabelText(copy.amount)).toHaveValue("6,120.00");
    expect(submitButton()).toHaveTextContent("Registrar pago de $6,120.00");

    const amount = screen.getByLabelText(copy.amount);
    await user.clear(amount);
    await user.type(amount, "6000");
    await user.click(submitButton());
    expect(mocks.mutate).not.toHaveBeenCalled();
    expect(screen.getByText(copy.amountMismatch(612000))).toBeInTheDocument();
    expect(amount).toHaveAttribute("data-error", "true");
  });

  it("pide al menos un cobro", async () => {
    const user = userEvent.setup();
    renderSheet({ invoiceIds: ["inv-a"] });
    await user.click(screen.getByLabelText(copy.methods.other));
    await user.click(within(screen.getAllByTestId("ops-pay-invoice")[0]!).getByRole("checkbox"));
    await user.click(submitButton());
    expect(mocks.mutate).not.toHaveBeenCalled();
    expect(screen.getByText(copy.noneSelected)).toBeInTheDocument();
  });

  it("RP3: suspendido por mora → casilla con usuarios y consecuencia visible", async () => {
    setData(
      [A, B],
      [sub({ accessStatus: "suspended", suspendReasonCode: "past_due_policy", activeUsers: 14 }), sub({ id: "t-pb", productCode: "pb" })],
    );
    const user = userEvent.setup();
    renderSheet({ invoiceIds: ["inv-a", "inv-b"] });
    const consequence = screen.getByTestId("ops-pay-consequence");
    expect(consequence).toHaveTextContent("Los 2 cobros pasan a Pagado y queda en Auditoría con tu nombre.");
    expect(consequence).toHaveTextContent("El acceso a Tlamx sigue suspendido hasta que lo reactives.");
    expect(screen.getByText("Reactivar el acceso a Tlamx al registrar el pago")).toBeInTheDocument();
    expect(screen.getByText("14 usuarios recuperan el acceso de inmediato.")).toBeInTheDocument();

    await user.click(screen.getByTestId("ops-pay-reactivate"));
    expect(consequence).toHaveTextContent("El acceso a Tlamx se reactiva al registrar.");
    await user.click(screen.getByLabelText(copy.methods.other));
    // F12b: con «Otro» la forma de pago SAT es obligatoria; sin ella no se envía.
    await user.click(submitButton());
    expect(mocks.mutate).not.toHaveBeenCalled();
    expect(screen.getByText(copy.satPaymentForm.required)).toBeInTheDocument();
    await user.click(screen.getByRole("combobox", { name: copy.satPaymentForm.label }));
    expect(screen.queryByRole("option", { name: /99/ })).not.toBeInTheDocument();
    await user.click(await screen.findByRole("option", { name: "03 · Transferencia electrónica" }));
    await user.click(submitButton());
    expect(payload().payload).toMatchObject({ reactivateAccess: true, method: "other", satPaymentForm: "03" });

    // V5: el aviso de éxito nombra el producto reactivado (como la casilla), no un conteo de suscripciones.
    mocks.mutationOptions?.onSuccess?.({ invoiceIds: ["inv-a", "inv-b"], reactivatedTenantIds: ["t-tx"], externalComplements: [] });
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: copy.success(2), description: "Se reactivó el acceso a Tlamx." }),
    );
  });

  it("RP3: suspendido por otro motivo → sin casilla; la consecuencia lo dice", () => {
    setData([A], [sub({ accessStatus: "suspended", suspendReasonCode: "abuse" })]);
    renderSheet({ invoiceIds: ["inv-a"] });
    expect(screen.queryByTestId("ops-pay-reactivate")).toBeNull();
    expect(screen.getByTestId("ops-pay-consequence")).toHaveTextContent("se suspendió por otro motivo");
  });

  it("T6: con un cobro confirming seleccionado pide esperar el resultado de la tarjeta", () => {
    setData([
      inv({
        collection: {
          mode: "auto_stripe",
          hasPaymentMethod: true,
          manualMethod: null,
          lastAttempt: null,
          state: "confirming",
        },
      }),
    ]);
    renderSheet({ invoiceIds: ["inv-a"] });
    const alert = screen.getByTestId("ops-pay-confirming");
    expect(within(alert).getByText("Hay un cobro con tarjeta en curso")).toBeInTheDocument();
    expect(alert).toHaveTextContent("Espera el resultado antes de registrar.");
    expect(screen.queryByText(/se devuelve completo/)).toBeNull();
  });

  it("RP3: con acceso activo no hay casilla", () => {
    renderSheet({ invoiceIds: ["inv-a"] });
    expect(screen.queryByTestId("ops-pay-reactivate")).toBeNull();
    expect(screen.getByTestId("ops-pay-consequence")).toHaveTextContent("El cobro pasa a Pagado");
  });

  it("vacío, sin cuenta y envío en curso (loading)", () => {
    setData([]);
    const { unmount } = renderSheet();
    expect(screen.getByText(copy.empty.title)).toBeInTheDocument();
    expect(screen.queryByTestId("ops-pay-submit")).toBeNull();
    unmount();

    const second = renderSheet({ accountId: null });
    expect(screen.getByText(copy.noAccount.title)).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
    second.unmount();

    setData([A]);
    mocks.pending.value = true;
    renderSheet();
    expect(submitButton()).toHaveTextContent(copy.submitting);
  });
});

describe("helpers de Registrar pago", () => {
  it("parseAmountToCents / formatAmountInput", () => {
    expect(parseAmountToCents("8,240.00")).toBe(824000);
    expect(parseAmountToCents("$8240")).toBe(824000);
    expect(parseAmountToCents("8240.5")).toBe(824050);
    expect(parseAmountToCents("8.240,00")).toBeNull();
    expect(parseAmountToCents("")).toBeNull();
    expect(formatAmountInput(824000)).toBe("8,240.00");
  });

  it("la fecha del pago se manda como mediodía CDMX", () => {
    expect(paidAtIsoFromDate("2026-11-25")).toBe("2026-11-25T18:00:00.000Z");
    expect(todayMexicoCity(new Date("2026-11-26T03:00:00.000Z"))).toBe("2026-11-25");
  });
});
