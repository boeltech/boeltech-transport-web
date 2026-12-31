import { onTestFinished, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import type {
  PlatformArAging,
  PlatformArCloseSummary,
  PlatformArCounts,
  PlatformCollectionRow,
} from "../../domain/collections";
import { resolveCollectionsView } from "../../domain/collections";
import { platformCollectionsApi } from "../../infrastructure/platformCollectionsApi";
import { PlatformCobranzaPage } from "./PlatformCobranzaPage";
import { closeExceptionReason, collectionCell, conceptLine, opsCollectionsCopy } from "./opsCollectionsCopy";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  counts: vi.fn(),
  aging: vi.fn(),
  close: vi.fn(),
  issueDraft: vi.fn(),
  account: vi.fn(),
  invoiceCfdis: vi.fn(),
  sendNotice: vi.fn(),
  stripe: { configured: true },
  role: { value: "platform_owner" as "platform_owner" | "platform_support" },
}));

vi.mock("../../application/hooks/usePlatformCollections", () => ({
  usePlatformCollectionsList: (...a: unknown[]) => mocks.list(...a),
  usePlatformArCounts: (...a: unknown[]) => mocks.counts(...a),
  usePlatformArAging: (...a: unknown[]) => mocks.aging(...a),
  usePlatformArCloseSummary: (...a: unknown[]) => mocks.close(...a),
  useSendSaasChargeNotice: () => ({ mutateAsync: mocks.sendNotice, isPending: false }),
}));

vi.mock("../../infrastructure/platformAccountsApi", () => ({
  platformAccountsApi: {
    getContacts: vi.fn().mockResolvedValue({ contacts: [], access: [] }),
  },
}));

vi.mock("../../application/hooks/usePlatformAccounts", () => ({
  usePlatformAccounts: () => ({ data: { data: [] }, isLoading: false }),
  usePlatformAccount: (id: string) => mocks.account(id) ?? { data: undefined },
}));

vi.mock("../../application/hooks/usePlatformSaasCfdi", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../application/hooks/usePlatformSaasCfdi")>()),
  usePlatformInvoiceCfdis: (...a: unknown[]) =>
    mocks.invoiceCfdis(...a) ?? { data: undefined, isLoading: false, isError: false },
}));

vi.mock("../../application/hooks/usePlatformSaasAr", () => ({
  useIssueSaasInvoiceDraft: () => ({ mutate: mocks.issueDraft, isPending: false }),
}));

vi.mock("@features/billing", () => ({
  isStripePublishableConfigured: () => mocks.stripe.configured,
}));

vi.mock("./OpsRegisterPaymentSheet", () => ({
  OpsRegisterPaymentSheet: ({
    open,
    accountId,
    invoiceIds,
  }: {
    open: boolean;
    accountId: string | null;
    invoiceIds?: readonly string[] | null;
  }) => (open ? <div data-testid="register-payment-sheet">{`${accountId}:${(invoiceIds ?? []).join(",")}`}</div> : null),
}));
vi.mock("./OpsChargeSaasInvoiceStripeSheet", () => ({
  OpsChargeSaasInvoiceStripeSheet: ({ open, invoice }: { open: boolean; invoice: { id: string } | null }) =>
    open ? <div data-testid="charge-sheet">{invoice?.id}</div> : null,
}));
vi.mock("./OpsVoidSaasInvoiceSheet", () => ({
  OpsVoidSaasInvoiceSheet: ({
    open,
    invoice,
    onVoided,
  }: {
    open: boolean;
    invoice: { id: string; tenantId: string; periodKey: string } | null;
    onVoided?: (result: {
      tenantId: string;
      periodKey: string;
      followThroughReissue: boolean;
    }) => void;
  }) =>
    open ? (
      <div data-testid="void-dialog">
        {invoice?.id}
        <button
          type="button"
          onClick={() =>
            onVoided?.({
              tenantId: invoice!.tenantId,
              periodKey: invoice!.periodKey,
              followThroughReissue: true,
            })
          }
        >
          confirmar-void
        </button>
      </div>
    ) : null,
}));
vi.mock("./OpsIssueSaasInvoiceSheet", () => ({
  OpsIssueSaasInvoiceSheet: ({
    tenantId,
    defaultPeriodKey,
    afterVoid,
  }: {
    tenantId: string | null;
    defaultPeriodKey?: string;
    afterVoid?: boolean;
  }) => (
    <div data-testid="issue-sheet">
      {tenantId ?? "picker"}
      {defaultPeriodKey ? ` ${defaultPeriodKey}` : ""}
      {afterVoid ? " after-void" : ""}
    </div>
  ),
}));

vi.mock("../providers/PlatformAuthProvider", () => ({
  usePlatformAuth: () => ({
    user: { id: "u1", platformRole: mocks.role.value, scope: "platform", email: "o@t.com", firstName: "O", lastName: "T" },
  }),
}));

function row(over: Partial<PlatformCollectionRow> = {}): PlatformCollectionRow {
  return {
    id: "inv-1",
    tenantId: "t-1",
    subscriptionId: null,
    periodKey: "2026-09",
    periodStart: "2026-09-01T06:00:00.000Z",
    periodEnd: "2026-10-01T06:00:00.000Z",
    status: "open",
    currency: "MXN",
    planCode: "FLOTA-S",
    stampsIncluded: 0,
    stampsUsed: 0,
    stampsOverage: 0,
    subtotalCents: 527586,
    taxCents: 84414,
    totalCents: 612000,
    amountDueCents: 612000,
    amountPaidCents: 0,
    issuedAt: "2026-10-01T12:00:00.000Z",
    dueDate: "2026-10-22T18:00:00.000Z",
    paidAt: null,
    voidedAt: null,
    voidReason: null,
    notes: null,
    daysOverdue: 34,
    origin: "auto_period_issue",
    lastPayment: null,
    createdAt: "2026-10-01T12:00:00.000Z",
    updatedAt: "2026-10-01T12:00:00.000Z",
    tenantName: "altiplano",
    subdomain: "altiplano",
    subscriptionStatus: "past_due",
    folio: "SAAS-2609-0031",
    account: { id: "acc-1", name: "Logística Altiplano" },
    productCode: "tlamx",
    concept: { periodKey: "2026-09", planCode: "FLOTA-S", motrices: 12, addons: ["GPS"] },
    collection: { mode: "manual", hasPaymentMethod: false, manualMethod: null, lastAttempt: null },
    nextAction: "register_payment",
    cfdi: null,
    ...over,
  };
}

const ROWS: PlatformCollectionRow[] = [
  row(),
  row({
    id: "inv-2",
    tenantId: "t-2",
    folio: "SAAS-2610-0027",
    periodKey: "2026-10",
    concept: { periodKey: "2026-10", planCode: "TALENTO", motrices: 64, addons: [] },
    account: { id: "acc-2", name: "Autotransportes Ruta 57" },
    daysOverdue: 0,
    dueDate: "2099-11-30T18:00:00.000Z",
    collection: {
      mode: "auto_stripe",
      hasPaymentMethod: true,
      manualMethod: null,
      lastAttempt: { outcome: "failed", failureCode: "stolen_card", failureLabelKey: "stolen_card", at: "2026-11-20T12:00:00.000Z" },
      cardRailEnabled: true,
      state: "new_card",
      failureReasonKey: "stolen_card",
      noticeAction: "request_new_card",
    },
    nextAction: "open_subscription_billing",
  }),
  row({
    id: "inv-3",
    tenantId: "t-3",
    folio: "SAAS-2610-0038",
    account: { id: "acc-1", name: "Logística Altiplano" },
    daysOverdue: 0,
    dueDate: "2099-11-30T18:00:00.000Z",
    collection: { mode: "auto_stripe", hasPaymentMethod: true, manualMethod: null, lastAttempt: null },
    nextAction: "charge_now",
  }),
];

const COUNTS: PlatformArCounts = {
  toCollect: 6,
  overdue: 2,
  exceptions: 3,
  exceptionsDetail: { autoCharge: 2, issuance: 1, issuancePeriodKey: "2026-10" },
  paid: 24,
  all: 30,
  cfdiAttention: 2,
};

const AGING: PlatformArAging = {
  totalOpenCents: 1505000,
  buckets: [
    { id: "current", cents: 681000, invoices: 4, accounts: 4 },
    { id: "d1_30", cents: 0, invoices: 0, accounts: 0 },
    { id: "d31_60", cents: 824000, invoices: 2, accounts: 1 },
    { id: "d60_plus", cents: 0, invoices: 0, accounts: 0 },
  ],
};

const CLOSE: PlatformArCloseSummary = {
  periodKey: "2026-10",
  issuance: {
    ran: true,
    issued: 28,
    firstIssuedAt: "2026-11-01T12:00:00.000Z",
    lastIssuedAt: "2026-11-01T12:00:00.000Z",
    exceptions: [
      {
        account: { id: "acc-sg", name: "Transportes Sierra Gorda" },
        tenantId: "t-sg",
        productCode: "tlamx",
        reason: "SUB_NOT_ELIGIBLE",
        subscriptionStatus: "trialing",
      },
    ],
  },
  autoCharge: { charged: 24, chargedCents: 2705000, failed: 1, requiresAction: 1, processing: 1 },
  manual: { open: 1, openCents: 348000, accounts: [{ id: "acc-fr", name: "Fletes Rápidos del Norte" }] },
  carryOverOverdue: { invoices: 2, cents: 824000, accounts: 1 },
  invoicing: {
    cash: 20,
    credit: 8,
    attention: 2,
    repPending: 1,
    repDeadline: "2026-12-05",
  },
};

function setData(rows = ROWS) {
  mocks.list.mockReturnValue({
    data: { data: rows, pagination: { page: 1, limit: 25, total: rows.length, totalPages: 1 } },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  });
  mocks.counts.mockReturnValue({ data: COUNTS });
  mocks.aging.mockReturnValue({ data: AGING, isError: false });
  mocks.close.mockReturnValue({ data: CLOSE, isLoading: false, isError: false });
}

describe("PlatformCobranzaPage (consola F2)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    // El mes del cierre sale del reloj (último mes cerrado CDMX); se fija a nov 2026
    // para que el cierre por defecto sea octubre 2026 = CLOSE.periodKey.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-20T18:00:00.000Z"));
    mocks.role.value = "platform_owner";
    mocks.stripe.configured = true;
    setData();
  });

  it("C1: cierre del mes en 4 pasos con resultado y enlace", () => {
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    const close = screen.getByTestId("ops-collections-close");
    expect(within(close).getByRole("heading", { name: "Cierre de octubre 2026" })).toBeInTheDocument();
    const issuance = screen.getByTestId("ops-close-step-issuance");
    expect(issuance).toHaveTextContent("1 excepción");
    expect(issuance).toHaveTextContent("28 cobros emitidos el 01 nov 2026.");
    // F-14 (F3): el caso exacto de la excepción.
    expect(issuance).toHaveTextContent("Transportes Sierra Gorda no se emitió: la suscripción está en prueba.");
    const auto = screen.getByTestId("ops-close-step-auto_charge");
    expect(auto).toHaveTextContent("3 sin cobrar");
    expect(auto).toHaveTextContent("24 cobrados con tarjeta · $27,050.00.");
    expect(auto).toHaveTextContent("1 rechazado · 1 requiere confirmación · 1 en proceso.");
    expect(auto).not.toHaveTextContent(/reintent/i); // 2A
    const manual = screen.getByTestId("ops-close-step-manual");
    expect(manual).toHaveTextContent("1 cobro se paga por transferencia: Fletes Rápidos del Norte.");
    expect(manual).toHaveTextContent("Aparte siguen vencidos 2 cobros de meses anteriores (1 cuenta).");
    // F4 saas-cfdi-cobros: paso 4 «Facturación».
    const invoicing = screen.getByTestId("ops-close-step-invoicing");
    expect(invoicing).toHaveTextContent("Facturación");
    expect(invoicing).toHaveTextContent("20 facturas de contado y 8 a crédito timbradas.");
    expect(within(close).getAllByRole("listitem")).toHaveLength(4);
    expect(mocks.close).toHaveBeenCalledWith(expect.stringMatching(/^\d{4}-\d{2}$/), null);
  });

  it("C2: antigüedad en 4 tramos desde el servidor", () => {
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    const aging = screen.getByTestId("ops-collections-aging");
    expect(aging).toHaveTextContent("Por cobrar $15,050.00 MXN");
    for (const label of ["Al corriente", "1–30 días", "31–60 días", "Más de 60 días"]) {
      expect(within(aging).getByText(label)).toBeInTheDocument();
    }
    expect(aging).toHaveTextContent("2 cobros · 1 cuenta");
    expect(aging).toHaveTextContent("ninguno");
    // V5: tramos compactos del artboard; el tramo vencido con saldo se anuncia como «Vencido».
    const tiles = within(aging).getAllByRole("listitem");
    expect(tiles).toHaveLength(4);
    expect(tiles[2]).toHaveTextContent("$8,240.00 · Vencido");
    expect(tiles[1]).not.toHaveTextContent("Vencido");
  });

  it("C3: vistas con conteo; Por cobrar por defecto y la vista va a la API", async () => {
    const user = userEvent.setup();
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    const tabs = screen.getByRole("tablist", { name: opsCollectionsCopy.views.aria });
    const toCollect = within(tabs).getByRole("tab", { name: /Por cobrar/ });
    expect(toCollect).toHaveAttribute("aria-selected", "true");
    expect(toCollect).toHaveTextContent("6");
    expect(within(tabs).getByRole("tab", { name: /Pagados/ })).toHaveTextContent("24");
    expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ view: "to_collect", product: null }));

    await user.click(within(tabs).getByRole("tab", { name: /Vencidos/ }));
    expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ view: "overdue" }));
  });

  it("C4: fila con cuenta, producto, concepto, folio y «Cómo se cobra» con motivo", () => {
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    const rows = screen.getAllByTestId("ops-collections-row");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("Logística Altiplano");
    expect(rows[0]).toHaveTextContent("Septiembre 2026 · FLOTA-S · 12 motrices + GPS");
    expect(rows[0]).toHaveTextContent("SAAS-2609-0031");
    // Del 22 oct al 20 nov: se calcula con la fecha, no con `daysOverdue`.
    expect(rows[0]).toHaveTextContent("vencido 29 días");
    expect(rows[0]).toHaveTextContent("sin tarjeta guardada");
    expect(rows[1]).toHaveTextContent("Automático · Stripe");
    expect(rows[1]).toHaveTextContent("rechazado: reportada como robada");
    expect(within(rows[0]!).getByTestId("ops-product-chip")).toHaveTextContent("Tlamx");
    expect(screen.getByTestId("ops-collections-footer")).toHaveTextContent("6 cobros por cobrar · $15,050.00 MXN.");
  });

  it("C5: una acción por caso (F8: pedir nueva tarjeta envía) y Anular en «···»", async () => {
    const user = userEvent.setup();
    mocks.sendNotice.mockResolvedValue({
      sentAt: "2026-11-20T18:00:00.000Z",
      billingEmail: null,
      billingEmailPresent: true,
      adminCount: 1,
      nextAllowedAt: "2026-11-21T18:00:00.000Z",
    });
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    const [manual, stolen, auto] = screen.getAllByTestId("ops-collections-row");

    // F3 (RP1): la hoja es por cuenta, con el cobro de la fila preseleccionado.
    await user.click(within(manual!).getByRole("button", { name: "Registrar pago" }));
    expect(screen.getByTestId("register-payment-sheet")).toHaveTextContent("acc-1:inv-1");

    await user.click(within(stolen!).getByRole("button", { name: "Pedir nueva tarjeta" }));
    expect(mocks.sendNotice).toHaveBeenCalledWith({ tenantId: "t-2", invoiceId: "inv-2" });
    expect(within(stolen!).queryByRole("link", { name: "Revisar tarjeta" })).toBeNull();

    await user.click(within(auto!).getByRole("button", { name: "Cobrar ahora" }));
    expect(screen.getByTestId("charge-sheet")).toHaveTextContent("inv-3");

    // Una sola acción visible por fila (más el menú «···» y, desde F4, la celda «Factura»).
    expect(within(manual!).getAllByRole("button")).toHaveLength(3);
    expect(within(manual!).getByTestId("ops-collections-invoice")).toBeInTheDocument();

    await user.click(within(manual!).getByRole("button", { name: "Más acciones de SAAS-2609-0031" }));
    await user.click(screen.getByRole("menuitem", { name: "Anular" }));
    expect(screen.getByTestId("void-dialog")).toHaveTextContent("inv-1");
  });

  it("tras void no timbrado abre Emitir con el periodKey del cobro anulado", async () => {
    const user = userEvent.setup();
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    const manual = screen.getAllByTestId("ops-collections-row")[0]!;
    await user.click(within(manual).getByRole("button", { name: "Más acciones de SAAS-2609-0031" }));
    await user.click(screen.getByRole("menuitem", { name: "Anular" }));
    await user.click(screen.getByRole("button", { name: "confirmar-void" }));
    expect(screen.getByTestId("issue-sheet")).toHaveTextContent("t-1");
    expect(screen.getByTestId("issue-sheet")).toHaveTextContent("2026-09");
    expect(screen.getByTestId("issue-sheet")).toHaveTextContent("after-void");
  });

  it("C5: sin Stripe configurado, «Cobrar ahora» cae a Registrar pago", () => {
    mocks.stripe.configured = false;
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    const auto = screen.getAllByTestId("ops-collections-row")[2]!;
    expect(within(auto).queryByRole("button", { name: "Cobrar ahora" })).toBeNull();
    expect(within(auto).getByRole("button", { name: "Registrar pago" })).toBeInTheDocument();
  });

  it("soporte (solo lectura) ve el destino, sin acciones ni Anular", async () => {
    mocks.role.value = "platform_support";
    const user = userEvent.setup();
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    expect(screen.getByText(opsCollectionsCopy.readOnly)).toBeInTheDocument();
    const first = screen.getAllByTestId("ops-collections-row")[0]!;
    expect(within(first).queryByRole("button", { name: "Registrar pago" })).toBeNull();
    expect(within(first).getByRole("link", { name: "Ver ficha" })).toBeInTheDocument();
    const stolen = screen.getAllByTestId("ops-collections-row")[1]!;
    expect(within(stolen).queryByRole("button", { name: "Pedir nueva tarjeta" })).toBeNull();
    expect(within(stolen).getByRole("link", { name: "Ver ficha" })).toBeInTheDocument();
    await user.click(within(first).getByRole("button", { name: /Más acciones/ }));
    expect(screen.queryByRole("menuitem", { name: "Anular" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Avisar al cliente" })).toBeNull();
    expect(screen.queryByRole("button", { name: opsCollectionsCopy.issueManual })).toBeNull();
  });

  it("F8: confirming no ofrece cobro; retry pone Avisar al cliente en «···»", async () => {
    const user = userEvent.setup();
    setData([
      row({
        id: "inv-c",
        folio: "SAAS-2610-0099",
        collection: {
          mode: "auto_stripe",
          hasPaymentMethod: true,
          manualMethod: null,
          lastAttempt: { outcome: "processing", failureCode: null, failureLabelKey: null, at: "2026-11-20T12:00:00.000Z" },
          state: "confirming",
          noticeAction: null,
        },
        nextAction: null,
      }),
      row({
        id: "inv-r",
        folio: "SAAS-2610-0100",
        collection: {
          mode: "auto_stripe",
          hasPaymentMethod: true,
          manualMethod: null,
          lastAttempt: { outcome: "failed", failureCode: "insufficient_funds", failureLabelKey: "insufficient_funds", at: "2026-11-20T12:00:00.000Z" },
          state: "retry",
          failureReasonKey: "insufficient_funds",
          nextAttemptAt: "2026-12-04T18:00:00.000Z",
          noticeAction: "notify",
        },
        nextAction: "charge_now",
      }),
    ]);
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    const [confirming, retry] = screen.getAllByTestId("ops-collections-row");
    expect(within(confirming!).getByText("sin respuesta de Stripe · consultando")).toBeInTheDocument();
    expect(within(confirming!).queryByRole("button", { name: "Cobrar ahora" })).toBeNull();
    expect(within(retry!).getByRole("button", { name: "Cobrar ahora" })).toBeInTheDocument();
    await user.click(within(retry!).getByRole("button", { name: /Más acciones/ }));
    expect(screen.getByRole("menuitem", { name: "Avisar al cliente" })).toBeInTheDocument();
  });

  it("C6: Agrupar por cuenta", async () => {
    const user = userEvent.setup();
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    expect(screen.queryByTestId("ops-collections-group")).toBeNull();
    await user.click(screen.getByLabelText(opsCollectionsCopy.views.groupByAccount));
    const groups = screen.getAllByTestId("ops-collections-group");
    expect(groups).toHaveLength(2);
    expect(groups[0]).toHaveTextContent("Logística Altiplano");
    expect(groups[0]).toHaveTextContent("2 cobros · $12,240.00");
    // V5: la fila agrupada no repite la cuenta (ya va en la cabecera del grupo).
    const first = screen.getAllByTestId("ops-collections-row")[0]!;
    expect(within(first).queryByRole("link", { name: "Logística Altiplano" })).toBeNull();
    expect(within(first).getByTestId("ops-product-chip")).toBeInTheDocument();
  });

  it("V5: el pie no menciona Anular donde el menú no lo trae", () => {
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar?view=paid"] });
    expect(screen.getByTestId("ops-collections-footer")).toHaveTextContent("Las fichas están en «···».");
    expect(screen.getByTestId("ops-collections-footer")).not.toHaveTextContent("Anular");
  });

  it("Excepciones: lista lo no emitido del cierre arriba de los cobros rechazados", () => {
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar?view=exceptions"] });
    const ex = screen.getByTestId("ops-collections-close-exceptions");
    expect(ex).toHaveTextContent("Transportes Sierra Gorda");
    expect(ex).toHaveTextContent("La suscripción está en prueba");
    expect(screen.getByRole("heading", { name: opsCollectionsCopy.exceptions.autoTitle })).toBeInTheDocument();
    expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ view: "exceptions" }));
  });

  it("D-10 (F3): «Emitir cobro manual» siempre activo; sin filtro, la hoja pide cuenta y suscripción", async () => {
    const user = userEvent.setup();
    const { unmount } = renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    const issue = screen.getByRole("button", { name: opsCollectionsCopy.issueManual });
    expect(issue).toBeEnabled();
    await user.click(issue);
    expect(screen.getByTestId("issue-sheet")).toHaveTextContent("picker");
    unmount();

    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar?tenant_id=t-9"] });
    await user.click(screen.getByRole("button", { name: opsCollectionsCopy.issueManual }));
    expect(screen.getByTestId("issue-sheet")).toHaveTextContent("t-9");
  });

  it("un cobro sin cuenta no ofrece Registrar pago: dice a quién pedirla, sin enlace", () => {
    setData([row({ account: null })]);
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    expect(screen.queryByRole("button", { name: "Registrar pago" })).toBeNull();
    const note = screen.getByTestId("ops-pay-needs-account");
    expect(note).toHaveTextContent("Este cliente no tiene cuenta. Pide a soporte técnico que le asigne una para registrar el pago.");
    expect(within(note).queryByRole("link")).toBeNull();
  });

  it("vacío y error", () => {
    setData([]);
    const { unmount } = renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar?view=paid"] });
    expect(screen.getByText(opsCollectionsCopy.empty.paid.title)).toBeInTheDocument();
    unmount();

    mocks.list.mockReturnValue({ data: undefined, isLoading: false, isError: true, refetch: vi.fn() });
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    expect(screen.getByText(opsCollectionsCopy.error.title)).toBeInTheDocument();
  });

  it("S1/S2: toolbar pasa accountId, periodKey y q; empty filtrado distinto", () => {
    setData([]);
    const { unmount } = renderWithTheme(<PlatformCobranzaPage />, {
      route: ["/platform/billing/ar?account_id=acc-1&period_key=2026-10&q=saas-2609"],
    });
    expect(mocks.list).toHaveBeenLastCalledWith(
      expect.objectContaining({
        accountId: "acc-1",
        periodKey: "2026-10",
        q: "SAAS-2609",
      }),
    );
    const filters = screen.getByTestId("ops-collections-filters");
    expect(filters).toBeInTheDocument();
    expect(filters).not.toHaveClass("ops-panel");
    expect(screen.getByText(opsCollectionsCopy.emptyFiltered.title)).toBeInTheDocument();
    expect(screen.getByText(opsCollectionsCopy.filters.folioChip("SAAS-2609"))).toBeInTheDocument();
    unmount();

    setData(ROWS);
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    expect(screen.getByRole("columnheader", { name: opsCollectionsCopy.columns.folio })).toBeInTheDocument();
    expect(screen.getByRole("tab", { selected: true })).toHaveAttribute("data-view", "to_collect");
  });
});

describe("resolveCollectionsView", () => {
  it("acepta la URL nueva y la de la pantalla anterior", () => {
    expect(resolveCollectionsView(new URLSearchParams(""))).toBe("to_collect");
    expect(resolveCollectionsView(new URLSearchParams("view=paid"))).toBe("paid");
    expect(resolveCollectionsView(new URLSearchParams("status=open&tenant_id=t"))).toBe("to_collect");
    expect(resolveCollectionsView(new URLSearchParams("status=open&min_days_overdue=1"))).toBe("overdue");
    expect(resolveCollectionsView(new URLSearchParams("view=bogus&status=void"))).toBe("all");
  });
});

describe("opsCollectionsCopy", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("HS-20: fecha del cierre con la primera y la última emisión, en días de CDMX", () => {
    const { line } = opsCollectionsCopy.close.issuance;
    expect(line(3, "2026-12-01T12:00:00.000Z", "2026-12-01T12:00:00.000Z")).toBe("3 cobros emitidos el 01 dic 2026.");
    expect(line(1, "2026-12-01T12:00:00.000Z", "2026-12-01T12:00:00.000Z")).toBe("1 cobro emitido el 01 dic 2026.");
    expect(line(3, "2026-11-01T12:00:00.000Z", "2026-12-15T18:00:00.000Z")).toBe(
      "3 cobros emitidos entre el 01 nov 2026 y el 15 dic 2026.",
    );
    // Mismo día en CDMX (1 dic, 08:00 y 20:00), distinto en UTC.
    expect(line(2, "2026-12-01T14:00:00.000Z", "2026-12-02T02:00:00.000Z")).toBe("2 cobros emitidos el 01 dic 2026.");
    expect(line(0, null, null)).toBe("No se emitió ningún cobro.");
    expect(line(3, null, null)).toBe("3 cobros emitidos.");
  });

  it("HS-38: «Cómo se cobra» sin tarjeta, con tarjeta no habilitada y con tarjeta habilitada", () => {
    const cell = (over: Partial<PlatformCollectionRow["collection"]>) =>
      collectionCell(
        row({ collection: { mode: "manual", hasPaymentMethod: false, manualMethod: null, lastAttempt: null, ...over } }),
      );
    const off = { method: "Manual · transferencia", note: "tarjeta guardada, cobro automático apagado", tone: "muted" };
    expect(cell({ cardRailEnabled: false })).toEqual({ method: "Manual", note: "sin tarjeta guardada", tone: "muted" });
    expect(cell({ hasPaymentMethod: true, cardRailEnabled: false })).toEqual(off);
    expect(cell({ hasPaymentMethod: true, cardRailEnabled: false, state: "none" })).toEqual(off);
    expect(cell({ mode: "auto_stripe", hasPaymentMethod: true, cardRailEnabled: true })).toEqual({
      method: "Automático · Stripe",
      note: "tarjeta guardada",
      tone: "muted",
    });
  });

  it("concepto y «Cómo se cobra»", () => {
    expect(conceptLine(row({ concept: { periodKey: "2026-10", planCode: "FLOTA-M", motrices: 1, addons: [] } }))).toBe(
      "Octubre 2026 · FLOTA-M · 1 motriz",
    );
    expect(
      collectionCell(
        row({
          collection: {
            mode: "auto_stripe",
            hasPaymentMethod: true,
            manualMethod: null,
            lastAttempt: { outcome: "requires_action", failureCode: null, failureLabelKey: "authentication_required", at: "x" },
          },
        }),
      ),
    ).toEqual({ method: "Automático · Stripe", note: "requiere confirmación del cliente", tone: "warn" });
    expect(
      collectionCell(row({ status: "paid", paidAt: "2026-11-03T18:00:00.000Z", lastPayment: { paidAt: "2026-11-03T18:00:00.000Z", method: "spei" } })),
    ).toEqual({ method: "Manual · SPEI", note: "pagado el 03 nov", tone: "muted" });
    expect(
      collectionCell(row({ status: "paid", paidAt: "2026-12-01T18:00:00.000Z", lastPayment: { paidAt: "2026-12-01T18:00:00.000Z", method: "stripe" } })),
    ).toEqual({ method: "Tarjeta", note: "pagado el 01 dic", tone: "muted" });
    // F-13 (F3): el método habitual de un cobro manual abierto.
    expect(
      collectionCell(row({ collection: { mode: "manual", hasPaymentMethod: false, manualMethod: "spei", lastAttempt: null } })),
    ).toEqual({ method: "Manual · SPEI", note: "sin tarjeta guardada", tone: "muted" });
    expect(
      collectionCell(row({ collection: { mode: "manual", hasPaymentMethod: false, manualMethod: "manual", lastAttempt: null } }))
        .method,
    ).toBe("Manual · transferencia");
    expect(
      collectionCell(
        row({
          collection: {
            mode: "auto_stripe",
            hasPaymentMethod: true,
            manualMethod: null,
            lastAttempt: { outcome: "failed", failureCode: "stolen_card", failureLabelKey: "stolen_card", at: "x" },
            state: "new_card",
            failureReasonKey: "stolen_card",
          },
        }),
      ),
    ).toEqual({ method: "Automático · Stripe", note: "rechazado: reportada como robada", tone: "danger" });
    expect(
      collectionCell(
        row({
          status: "paid",
          paidAt: "2026-12-03T18:00:00.000Z",
          lastPayment: { paidAt: "2026-12-03T18:00:00.000Z", method: "stripe" },
          reversals: [
            {
              kind: "refund",
              amountCents: 259028,
              at: "2026-12-03T18:00:00.000Z",
              closedAt: "2026-12-03T18:00:00.000Z",
              status: "done",
              duplicate: false,
              reason: null,
              evidenceDueAt: null,
            },
          ],
        }),
      ).note,
    ).toBe("devuelto $2,590.28 · 3 dic");
    expect(
      collectionCell(
        row({
          status: "paid",
          paidAt: "2026-12-03T18:00:00.000Z",
          lastPayment: { paidAt: "2026-12-03T18:00:00.000Z", method: "stripe" },
          reversals: [
            {
              kind: "refund",
              amountCents: 259028,
              at: "2026-12-03T18:00:00.000Z",
              closedAt: null,
              status: "open",
              duplicate: false,
              reason: null,
              evidenceDueAt: null,
            },
          ],
        }),
      ).note,
    ).toBe("devolución en trámite $2,590.28 · 3 dic");
    expect(
      collectionCell(
        row({
          collection: {
            mode: "manual",
            hasPaymentMethod: false,
            manualMethod: null,
            lastAttempt: null,
            state: "confirming",
            cardRailEnabled: false,
          },
        }),
      ),
    ).toEqual({
      method: "Automático · Stripe",
      note: "sin respuesta de Stripe · consultando",
      tone: "muted",
    });
  });

  it("C6: el ··· vive en su columna y la espera de aviso es texto, no botón apagado", async () => {
    // Espera hasta manualNoticeNextAllowedAt; Date fijo antes de ese instante.
    // Solo Date: el caso hace click con userEvent, igual que el describe de la página.
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-20T12:00:00.000Z"));
    const user = userEvent.setup();
    setData([
      row({
        id: "inv-wait",
        folio: "SAAS-2611-0012",
        collection: {
          mode: "auto_stripe",
          hasPaymentMethod: true,
          manualMethod: null,
          lastAttempt: {
            outcome: "failed",
            failureCode: "stolen_card",
            failureLabelKey: "stolen_card",
            at: "2026-11-20T12:00:00.000Z",
          },
          cardRailEnabled: true,
          state: "new_card",
          failureReasonKey: "stolen_card",
          noticeAction: "request_new_card",
          lastNoticeAt: "2026-12-19T12:10:00.000Z",
          manualNoticeNextAllowedAt: "2026-12-21T18:00:00.000Z",
        },
        nextAction: "open_subscription_billing",
      }),
    ]);
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    const table = screen.getByTestId("ops-collections-table");
    expect(table.querySelectorAll("thead th")).toHaveLength(9);
    const dataRow = screen.getByTestId("ops-collections-row");
    expect(dataRow.querySelectorAll("td")).toHaveLength(9);
    expect(dataRow.querySelector(".ops-collections-menu-col")).not.toBeNull();
    expect(within(dataRow).queryByRole("button", { name: "Pedir nueva tarjeta" })).toBeNull();
    const wait = within(dataRow).getByTestId("ops-notice-wait");
    expect(wait.className).toMatch(/ops-type-caption/);
    expect(wait.className).toMatch(/ops-text-muted/);
    expect(wait.tagName).toBe("SPAN");
    expect(wait).toHaveTextContent("siguiente aviso:");
    await user.click(within(dataRow).getByRole("button", { name: /Más acciones/ }));
    const menu = screen.getByRole("menu");
    expect(dataRow.contains(menu)).toBe(false);
    expect(menu.closest(".ops-table-wrap")).toBeNull();
    expect(menu).toHaveStyle({ position: "fixed" });
  });

  it("F-14: motivo exacto de SUB_NOT_ELIGIBLE según el estado de la suscripción", () => {
    const reasons = { SUB_NOT_ELIGIBLE: "La suscripción no se cobra (prueba, pausada o cancelada)", NO_CUT: "No hay corte" };
    expect(closeExceptionReason({ reason: "SUB_NOT_ELIGIBLE", subscriptionStatus: "paused" }, reasons)).toBe(
      "La suscripción está pausada",
    );
    expect(closeExceptionReason({ reason: "SUB_NOT_ELIGIBLE", subscriptionStatus: null }, reasons)).toBe(
      reasons.SUB_NOT_ELIGIBLE,
    );
    expect(closeExceptionReason({ reason: "NO_CUT", subscriptionStatus: "trialing" }, reasons)).toBe("No hay corte");
    expect(closeExceptionReason({ reason: "X" }, reasons)).toBe("X");
  });
});

describe("Cobranza · ficha fiscal desde la hoja de la factura", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.role.value = "platform_owner";
    setData([
      row({
        cfdi: {
          id: "c-1",
          statusView: "in_review",
          series: "TLX",
          folio: 1030,
          hasPdf: false,
          hasXml: false,
          repCount: 0,
          creditNote: false,
        } as unknown as PlatformCollectionRow["cfdi"],
      }),
    ]);
    // Misma referencia en cada render, como React Query.
    const loaded = {
      data: { fiscalReceiver: { legalName: "Cliente acc-1", errors: [] } },
      isLoading: false,
    };
    mocks.account.mockImplementation((id: string) => (id === "acc-1" ? loaded : undefined));
  });
  afterEach(() => {
    mocks.account.mockReset();
    mocks.invoiceCfdis.mockReset();
  });

  it.each([
    ["Corregir receptor", "in_review", "clic"],
    ["Corregir receptor", "in_review", "teclado"],
    ["Completar datos fiscales", "waiting_receiver", "clic"],
    ["Completar datos fiscales", "waiting_receiver", "teclado"],
  ])("«%s» (%s, %s) abre la ficha de la cuenta y al cerrarla vuelve a la factura", async (name, statusView, how) => {
    mocks.invoiceCfdis.mockReturnValue({
      data: {
        invoiceId: "inv-1",
        tenantId: "t-1",
        cfdis: [
          {
            id: "c-1",
            kind: "I",
            status: statusView === "in_review" ? "in_review" : "blocked_receiver",
            statusView,
            reviewKind: null,
            lastError:
              statusView === "in_review"
                ? { kind: "validation", code: "CFDI40147", message: "x" }
                : null,
            attempts: [],
            cancellation: null,
            charge: null,
            totalCents: null,
            receiverSnapshot: null,
          },
        ],
      },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    const user = userEvent.setup();
    renderWithTheme(<PlatformCobranzaPage />);
    await user.click(screen.getAllByRole("button", { name: /En revisión/ })[0]!);
    const invoice = await screen.findByTestId("ops-saas-cfdi-sheet");
    const button = within(invoice).getByRole("button", { name });
    if (how === "clic") await user.click(button);
    else {
      button.focus();
      await user.keyboard("{Enter}");
    }

    const fiscal = await screen.findByTestId("ops-fiscal-receiver-sheet");
    expect(within(fiscal).getByLabelText("Razón social")).toHaveValue("Cliente acc-1");

    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("ops-fiscal-receiver-sheet")).toBeNull();
    await vi.waitFor(() => expect(screen.getByTestId("ops-saas-cfdi-sheet")).toHaveFocus());
  });
});

describe("Cobranza · cobro sin resultado y «Pagada antes de facturar»", () => {
  const cfdi = {
    statusView: "invoiced_credit" as const,
    series: "TLX",
    folio: 12,
    uuid: "u-1",
    paymentMethodSat: "PPD",
    note: null,
  };
  const showRows = (rows: PlatformCollectionRow[]) => {
    setData(rows);
    renderWithTheme(<PlatformCobranzaPage />);
    return screen.getAllByTestId("ops-collections-row");
  };

  it("la etiqueta sale solo en la factura marcada y no es una acción", () => {
    const [marked, plain, old] = showRows([
      row({ id: "a", cfdi: { ...cfdi, paidBeforeInvoice: true } }),
      row({ id: "b", cfdi: { ...cfdi, paidBeforeInvoice: false } }),
      row({ id: "c", cfdi }),
    ]);
    const label = within(marked!).getByText("Pagada antes de facturar");
    expect(label.closest("a, button")).toBeNull();
    expect(within(plain!).queryByText("Pagada antes de facturar")).toBeNull();
    expect(within(old!).queryByText("Pagada antes de facturar")).toBeNull();
  });

  it("facturado por fuera: etiqueta y folio fiscal hecho a mano", () => {
    const [closed] = showRows([
      row({
        cfdi: {
          ...cfdi,
          statusView: "invoiced_externally",
          series: null,
          folio: null,
          uuid: null,
          externalUuid: "3F2504E0-4F89-41D3-9A0C-0305E82C3301",
        },
      }),
    ]);
    expect(within(closed!).getByRole("button", { name: "Facturado por fuera" })).toBeInTheDocument();
    expect(within(closed!).getByText("3F2504E0-4F89-41D3-9A0C-0305E82C3301")).toBeInTheDocument();
  });

  it("cuenta sin activar: sin factura, retenida y retenida por fecha; con api anterior, como hoy", () => {
    const none = { ...cfdi, statusView: "no_invoice" as const, series: null, folio: null, uuid: null };
    const queued = { ...none, statusView: "emitting" as const };
    const rows = showRows([
      row({ id: "a", cfdi: { ...none, noInvoiceReason: "account_not_enabled" } }),
      row({ id: "b", cfdi: { ...queued, holdReason: "account_not_enabled" } }),
      row({ id: "c", cfdi: { ...queued, holdReason: "before_account_start" } }),
      row({ id: "d", cfdi: none }),
      row({ id: "e", cfdi: queued }),
    ]);
    expect(within(rows[0]!).getByRole("button", { name: "Sin factura" })).toBeInTheDocument();
    expect(within(rows[0]!).getByText("facturación sin activar para esta cuenta")).toBeInTheDocument();
    expect(
      within(rows[1]!).getByText("en espera: facturación sin activar para esta cuenta"),
    ).toBeInTheDocument();
    expect(
      within(rows[2]!).getByText(
        "en espera: el cobro es anterior al inicio de facturación de la cuenta",
      ),
    ).toBeInTheDocument();
    expect(within(rows[3]!).queryByText(/activar|en espera/)).toBeNull();
    expect(within(rows[4]!).getByText("en cola de timbrado")).toBeInTheDocument();
  });

  it("la factura que espera a Stripe no dice «en cola de timbrado»", () => {
    const [waiting] = showRows([
      row({
        cfdi: {
          ...cfdi,
          statusView: "emitting",
          note: { code: "CHARGE_RESULT_PENDING", since: "2027-01-02T00:00:12.000Z" },
        },
      }),
    ]);
    expect(within(waiting!).getByText("espera a que termine un cobro con tarjeta")).toBeInTheDocument();
    expect(within(waiting!).queryByText("en cola de timbrado")).toBeNull();
  });
});

describe.each(["UTC", "America/Mexico_City"])("Cobranza · CSV con el día de CDMX (navegador en %s)", (browserTz) => {
  const originalTz = process.env.TZ;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.TZ = browserTz;
    mocks.role.value = "platform_owner";
    setData();
  });

  afterEach(() => {
    if (originalTz === undefined) delete process.env.TZ;
    else process.env.TZ = originalTz;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function exportCsv(rows: PlatformCollectionRow[]) {
    vi.spyOn(platformCollectionsApi, "list").mockResolvedValue({
      data: rows,
      pagination: { page: 1, limit: 100, total: rows.length, totalPages: 1 },
    });
    const blobs: Blob[] = [];
    vi.stubGlobal(
      "URL",
      Object.assign(class extends URL {}, {
        createObjectURL: (blob: Blob) => {
          blobs.push(blob);
          return "blob:csv";
        },
        revokeObjectURL: () => undefined,
      }),
    );
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    renderWithTheme(<PlatformCobranzaPage />);
    await userEvent.setup().click(screen.getByRole("button", { name: opsCollectionsCopy.exportCsv }));
    await vi.waitFor(() => expect(blobs).toHaveLength(1));
    const bytes = await new Promise<Uint8Array>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
      reader.onerror = () => reject(reader.error);
      reader.readAsArrayBuffer(blobs[0]!);
    });
    const [header, ...lines] = new TextDecoder().decode(bytes).trimEnd().split("\n");
    const columns = header!.split(",");
    return {
      bom: [...bytes.slice(0, 3)],
      columns,
      dates: lines.map((line) => {
        const cells = line.split(",");
        return ["emitido", "vence", "pagado"].map((name) => cells[columns.indexOf(name)]);
      }),
    };
  }

  it("usa el día de CDMX en emitido, vence y pagado; sin fecha deja la celda vacía", async () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(browserTz);

    const csv = await exportCsv([
      // 31 dic 2026, 20:00 CDMX en las tres fechas: en UTC ya es 1 de enero.
      row({
        status: "paid",
        issuedAt: "2027-01-01T02:00:00.000Z",
        dueDate: "2027-01-01T02:00:00.000Z",
        paidAt: "2027-01-01T02:00:00.000Z",
      }),
      // Primer minuto y último instante del día en CDMX.
      row({
        status: "paid",
        issuedAt: "2026-12-31T06:00:00.000Z",
        dueDate: "2027-01-15T06:00:00.000Z",
        paidAt: "2027-01-01T05:59:59.999Z",
      }),
      row({ issuedAt: null, dueDate: null, paidAt: null }),
    ]);

    expect(csv.dates).toEqual([
      ["2026-12-31", "2026-12-31", "2026-12-31"],
      ["2026-12-31", "2027-01-15", "2026-12-31"],
      ["", "", ""],
    ]);
  });

  it("conserva el BOM y el orden de las columnas", async () => {
    const csv = await exportCsv([row()]);
    expect(csv.bom).toEqual([0xef, 0xbb, 0xbf]);
    expect(csv.columns).toEqual([
      "folio", "cuenta", "producto", "periodo", "plan", "subtotal", "iva", "total", "estado",
      "emitido", "vence", "pagado", "metodo_pago", "uuid", "factura_estado", "metodo_pago_sat", "forma_pago_sat",
    ]);
  });

  const paused = { cardPause: { origin: "rejected_deposit" as const, pausedOn: "2026-12-09" } };

  it.each([
    ["pending", "Complemento a mano: pendiente"],
    ["due_soon", "Complemento a mano: pendiente"],
    ["overdue", "Complemento a mano: fuera de plazo"],
    ["captured", "Complemento a mano: listo"],
  ] as const)("el renglón dice cómo va su complemento a mano: %s", (status, text) => {
    setData([
      row({
        externalComplement: {
          id: "ec-1",
          status,
          invoiceCount: 1,
          responsibleName: null,
          responsibleAssumed: false,
          deadline: "2027-01-05",
          daysLeft: null,
          currentFolio: null,
          coexistsWith: null,
        },
      }),
    ]);
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    expect(screen.getAllByText(text).length).toBeGreaterThan(0);
  });

  it("en pausa: lo dice, no ofrece cobrar a la tarjeta y solo el propietario puede quitarla", async () => {
    const user = userEvent.setup();
    setData([{ ...ROWS[2]!, ...paused }]);
    const view = renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    expect(screen.getAllByText("Tarjeta en pausa").length).toBeGreaterThan(0);
    expect(screen.queryByRole("button", { name: /Cobrar ahora/ })).toBeNull();
    expect(screen.getAllByRole("button", { name: /Registrar pago/ }).length).toBeGreaterThan(0);
    await user.click(screen.getAllByRole("button", { name: /Más acciones/ })[0]!);
    expect(screen.getByRole("menuitem", { name: "Quitar la pausa" })).toBeInTheDocument();
    view.unmount();
    mocks.role.value = "platform_support";
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    expect(screen.getAllByText("Tarjeta en pausa").length).toBeGreaterThan(0);
    expect(screen.queryByRole("menuitem", { name: "Quitar la pausa" })).toBeNull();
  });

  it("factura a crédito hecha por fuera: «A crédito · hecha por fuera»", () => {
    setData([row({ externalCreditInvoice: { responsibleName: "Laura Ortiz" } })]);
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    expect(screen.getAllByText("hecha por fuera").length).toBeGreaterThan(0);
  });

  it("cierre: lo hecho a mano y lo que está en pausa se dicen sin contarse como error", () => {
    mocks.close.mockReturnValue({
      data: {
        ...CLOSE,
        autoCharge: {
          ...CLOSE.autoCharge,
          failed: 0,
          requiresAction: 0,
          processing: 0,
          cardPaused: { count: 1, invoice: { id: "inv-9", tenantId: "t-9" } },
        },
        invoicing: {
          ...CLOSE.invoicing!,
          attention: 0,
          repPending: 0,
          byHand: { pending: 1, deadline: "2027-01-05", id: "ec-1" },
        },
      },
      isLoading: false,
      isError: false,
    });
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    const auto = screen.getByTestId("ops-close-step-auto_charge");
    expect(auto).toHaveTextContent("1 en pausa");
    expect(within(auto).getByRole("link")).toHaveAttribute("href", expect.stringContaining("inv-9"));
    const invoicing = screen.getByTestId("ops-close-step-invoicing");
    expect(invoicing).toHaveTextContent("1 complemento por hacer a mano");
    expect(within(invoicing).getByRole("button", { name: "Ver complemento" })).toBeInTheDocument();
  });

  it.each([
    [1, "2027-01-05", "1 complemento por hacer a mano · vence el 5 ene 2027"],
    [1, "2020-01-05", "1 complemento por hacer a mano · venció el 5 ene 2020 · hay que hacerlo hoy"],
    [2, "2027-01-05", "2 complementos por hacer a mano · el primero vence el 5 ene 2027"],
    [2, "2020-01-05", "2 complementos por hacer a mano · el primero venció el 5 ene 2020 · hay que hacerlo hoy"],
  ])("cierre: %s por hacer a mano con plazo %s", (pending, deadline, text) => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-20T18:00:00.000Z") });
    onTestFinished(() => void vi.useRealTimers());
    mocks.close.mockReturnValue({
      data: {
        ...CLOSE,
        invoicing: { ...CLOSE.invoicing!, attention: 0, repPending: 0, byHand: { pending, deadline, id: null } },
      },
      isLoading: false,
      isError: false,
    });
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    expect(within(screen.getByTestId("ops-close-step-invoicing")).getByText(text)).toBeInTheDocument();
  });
});
