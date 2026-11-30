import { beforeEach, describe, expect, it, vi } from "vitest";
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
import { PlatformCobranzaPage } from "./PlatformCobranzaPage";
import { collectionCell, conceptLine, opsCollectionsCopy } from "./opsCollectionsCopy";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  counts: vi.fn(),
  aging: vi.fn(),
  close: vi.fn(),
  issueDraft: vi.fn(),
  stripe: { configured: true },
  role: { value: "platform_owner" as "platform_owner" | "platform_support" },
}));

vi.mock("../../application/hooks/usePlatformCollections", () => ({
  usePlatformCollectionsList: (...a: unknown[]) => mocks.list(...a),
  usePlatformArCounts: (...a: unknown[]) => mocks.counts(...a),
  usePlatformArAging: (...a: unknown[]) => mocks.aging(...a),
  usePlatformArCloseSummary: (...a: unknown[]) => mocks.close(...a),
}));

vi.mock("../../application/hooks/usePlatformSaasAr", () => ({
  useIssueSaasInvoiceDraft: () => ({ mutateAsync: mocks.issueDraft, isPending: false }),
}));

vi.mock("@features/billing", () => ({
  isStripePublishableConfigured: () => mocks.stripe.configured,
}));

vi.mock("./OpsMarkSaasInvoicePaidSheet", () => ({
  OpsMarkSaasInvoicePaidSheet: ({ open, invoice }: { open: boolean; invoice: { id: string } | null }) =>
    open ? <div data-testid="mark-paid-sheet">{invoice?.id}</div> : null,
}));
vi.mock("./OpsChargeSaasInvoiceStripeSheet", () => ({
  OpsChargeSaasInvoiceStripeSheet: ({ open, invoice }: { open: boolean; invoice: { id: string } | null }) =>
    open ? <div data-testid="charge-sheet">{invoice?.id}</div> : null,
}));
vi.mock("./OpsVoidSaasInvoiceDialog", () => ({
  OpsVoidSaasInvoiceDialog: ({ open, invoice }: { open: boolean; invoice: { id: string } | null }) =>
    open ? <div data-testid="void-dialog">{invoice?.id}</div> : null,
}));
vi.mock("./OpsIssueSaasInvoiceSheet", () => ({
  OpsIssueSaasInvoiceSheet: ({ tenantId }: { tenantId: string }) => <div data-testid="issue-sheet">{tenantId}</div>,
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
    collection: { mode: "manual", hasPaymentMethod: false, lastAttempt: null },
    nextAction: "register_payment",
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
      lastAttempt: { outcome: "failed", failureCode: "expired_card", failureLabelKey: "expired_card", at: "2026-11-20T12:00:00.000Z" },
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
    collection: { mode: "auto_stripe", hasPaymentMethod: true, lastAttempt: null },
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
    issuedAt: "2026-11-01T12:00:00.000Z",
    exceptions: [
      { account: { id: "acc-sg", name: "Transportes Sierra Gorda" }, tenantId: "t-sg", productCode: "tlamx", reason: "SUB_NOT_ELIGIBLE" },
    ],
  },
  autoCharge: { charged: 24, chargedCents: 2705000, failed: 1, requiresAction: 1, processing: 1 },
  manual: { open: 1, openCents: 348000, accounts: [{ id: "acc-fr", name: "Fletes Rápidos del Norte" }] },
  carryOverOverdue: { invoices: 2, cents: 824000, accounts: 1 },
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
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.role.value = "platform_owner";
    mocks.stripe.configured = true;
    setData();
  });

  it("C1: cierre del mes en 3 pasos con resultado y enlace", () => {
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    const close = screen.getByTestId("ops-collections-close");
    expect(within(close).getByRole("heading", { name: "Cierre de octubre 2026" })).toBeInTheDocument();
    const issuance = screen.getByTestId("ops-close-step-issuance");
    expect(issuance).toHaveTextContent("1 excepción");
    expect(issuance).toHaveTextContent("28 cobros emitidos solos el 01 nov");
    expect(issuance).toHaveTextContent("Transportes Sierra Gorda no se emitió");
    const auto = screen.getByTestId("ops-close-step-auto_charge");
    expect(auto).toHaveTextContent("3 sin cobrar");
    expect(auto).toHaveTextContent("24 cobrados con tarjeta · $27,050.00.");
    expect(auto).toHaveTextContent("1 rechazado · 1 requiere confirmación · 1 en proceso.");
    expect(auto).not.toHaveTextContent(/reintent/i); // 2A
    const manual = screen.getByTestId("ops-close-step-manual");
    expect(manual).toHaveTextContent("1 cobro se paga por transferencia: Fletes Rápidos del Norte.");
    expect(manual).toHaveTextContent("Aparte siguen vencidos 2 cobros de meses anteriores (1 cuenta).");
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
    expect(rows[0]).toHaveTextContent("vencido 34 días");
    expect(rows[0]).toHaveTextContent("sin tarjeta guardada");
    expect(rows[1]).toHaveTextContent("Automático · Stripe");
    expect(rows[1]).toHaveTextContent("rechazado: tarjeta vencida");
    expect(within(rows[0]!).getByTestId("ops-product-chip")).toHaveTextContent("Tlamx");
    expect(screen.getByTestId("ops-collections-footer")).toHaveTextContent("6 cobros por cobrar · $15,050.00 MXN.");
  });

  it("C5: una acción por caso (1A: tarjeta vencida → ficha) y Anular en «···»", async () => {
    const user = userEvent.setup();
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar"] });
    const [manual, expired, auto] = screen.getAllByTestId("ops-collections-row");

    await user.click(within(manual!).getByRole("button", { name: "Registrar pago" }));
    expect(screen.getByTestId("mark-paid-sheet")).toHaveTextContent("inv-1");

    expect(within(expired!).getByRole("link", { name: "Revisar tarjeta" })).toHaveAttribute(
      "href",
      "/platform/accounts/acc-2/subscriptions/t-2?tab=cobranza",
    );
    expect(within(expired!).queryByRole("button", { name: /Pedir nueva tarjeta|Reenviar/ })).toBeNull();

    await user.click(within(auto!).getByRole("button", { name: "Cobrar ahora" }));
    expect(screen.getByTestId("charge-sheet")).toHaveTextContent("inv-3");

    // Una sola acción visible por fila (más el menú «···»).
    expect(within(manual!).getAllByRole("button")).toHaveLength(2);

    await user.click(within(manual!).getByRole("button", { name: "Más acciones de SAAS-2609-0031" }));
    await user.click(screen.getByRole("menuitem", { name: "Anular" }));
    expect(screen.getByTestId("void-dialog")).toHaveTextContent("inv-1");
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
    await user.click(within(first).getByRole("button", { name: /Más acciones/ }));
    expect(screen.queryByRole("menuitem", { name: "Anular" })).toBeNull();
    expect(screen.queryByRole("button", { name: opsCollectionsCopy.issueManual })).toBeNull();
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
  });

  it("Excepciones: lista lo no emitido del cierre arriba de los cobros rechazados", () => {
    renderWithTheme(<PlatformCobranzaPage />, { route: ["/platform/billing/ar?view=exceptions"] });
    const ex = screen.getByTestId("ops-collections-close-exceptions");
    expect(ex).toHaveTextContent("Transportes Sierra Gorda");
    expect(ex).toHaveTextContent("La suscripción no se cobra");
    expect(mocks.list).toHaveBeenLastCalledWith(expect.objectContaining({ view: "exceptions" }));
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
            lastAttempt: { outcome: "requires_action", failureCode: null, failureLabelKey: "authentication_required", at: "x" },
          },
        }),
      ),
    ).toEqual({ method: "Automático · Stripe", note: "requiere confirmación del cliente", tone: "warn" });
    expect(
      collectionCell(row({ status: "paid", paidAt: "2026-11-03T18:00:00.000Z", lastPayment: { paidAt: "2026-11-03T18:00:00.000Z", method: "spei" } })),
    ).toEqual({ method: "Manual · SPEI", note: "pagado el 03 nov", tone: "muted" });
  });
});
