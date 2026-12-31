import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithTheme } from "@/test/renderWithTheme";
import type { PlatformToday, PlatformTodayItem } from "../../domain/today";
import { PlatformHoyPage } from "./PlatformHoyPage";
import { itemKey, todayActionHref } from "./platformHoyItem";
import { opsTodayCopy, todayItemReason } from "./opsTodayCopy";

const mockUsePlatformToday = vi.fn();
const mockResend = vi.fn();

vi.mock("../../application/hooks/usePlatformToday", () => ({
  usePlatformToday: (...args: unknown[]) => mockUsePlatformToday(...args),
}));

vi.mock("../../application/hooks/usePlatformTenants", () => ({
  useResendPlatformTenantActivation: () => ({
    mutate: mockResend,
    isPending: false,
    variables: undefined,
  }),
}));

vi.mock("./OpsRegisterPaymentSheet", () => ({
  OpsRegisterPaymentSheet: ({
    open,
    accountId,
    tenantId,
    invoiceIds,
  }: {
    open: boolean;
    accountId: string | null;
    tenantId?: string | null;
    invoiceIds?: readonly string[] | null;
  }) =>
    open ? (
      <div data-testid="register-payment-sheet">{[accountId, tenantId, (invoiceIds ?? []).join(",")].join("|")}</div>
    ) : null,
}));

const authState = vi.hoisted(() => ({
  platformRole: "platform_owner" as "platform_owner" | "platform_support",
}));

vi.mock("../providers/PlatformAuthProvider", () => ({
  usePlatformAuth: () => ({
    user: {
      id: "u1",
      platformRole: authState.platformRole,
      scope: "platform",
      email: "o@t.com",
      firstName: "O",
      lastName: "T",
    },
  }),
}));

function item(over: Partial<PlatformTodayItem> = {}): PlatformTodayItem {
  return {
    account: { id: "acc-1", name: "Logística Altiplano" },
    tenantId: "t-1",
    productCode: "tlamx",
    productCodes: ["tlamx"],
    amountCents: 824_000,
    facts: {},
    action: "register_payment",
    ...over,
  };
}

function today(over: Partial<PlatformToday> = {}): PlatformToday {
  return {
    generatedAt: "2026-11-25T19:42:00.000Z",
    healthAsOf: null,
    kpis: {
      mrr: {
        cents: 3_660_000,
        prevPeriod: { periodKey: "2026-10", billedCents: 3_500_000 },
        byProduct: [{ productCode: "tlamx", cents: 3_660_000 }],
      },
      accounts: { total: 42, active: 39, trialing: 2, suspended: 1, byProduct: [{ productCode: "tlamx", count: 42 }] },
      overdue: { cents: 824_000, accounts: 1, oldestDays: 34, byProduct: [{ productCode: "tlamx", cents: 824_000 }] },
      collected: {
        periodKey: "2026-11",
        cents: 2_840_000,
        expectedCents: 3_660_000,
        byProduct: [{ productCode: "tlamx", cents: 2_840_000, expectedCents: 3_660_000 }],
      },
    },
    queues: [
      {
        id: "overdue",
        tone: "danger",
        items: [
          item({
            facts: {
              invoiceIds: ["i1", "i2"],
              periodKeys: ["2026-09"],
              invoiceCount: 2,
              daysOverdue: 34,
              accessSuspendedAt: "2026-11-22T18:00:00.000Z",
            },
          }),
        ],
      },
      {
        id: "auto_charge_failed",
        tone: "danger",
        items: [
          item({
            account: { id: "acc-2", name: "Autotransportes Ruta 57" },
            tenantId: "t-2",
            amountCents: 221_000,
            facts: { failureCode: "expired_card", dueDate: "2026-11-30T18:00:00.000Z", autoChargeOutcome: "failed" },
            action: "open_subscription_billing",
          }),
        ],
      },
      {
        id: "activation",
        tone: "warn",
        items: [
          item({
            account: { id: "acc-3", name: "Carga Segura del Pacífico" },
            tenantId: "t-3",
            amountCents: null,
            facts: { invitationStatus: "email_failed" },
            action: "resend_invitation",
          }),
        ],
      },
      { id: "to_issue", tone: "warn", items: [] },
      { id: "no_plan", tone: "warn", items: [] },
    ],
    upcoming: [
      {
        date: "2026-11-27T18:00:00.000Z",
        kind: "trial_ends",
        account: { id: "acc-4", name: "Transportes Sierra Gorda" },
        tenantId: "t-4",
        productCode: "tlamx",
        amountCents: null,
        count: 1,
      },
      {
        date: "2026-12-01T18:00:00.000Z",
        kind: "renewals",
        account: null,
        tenantId: null,
        productCode: null,
        amountCents: null,
        count: 28,
      },
    ],
    byProduct: [{ productCode: "tlamx", accounts: 42, mrrCents: 3_660_000, atRisk: 3 }],
    ...over,
  };
}

function mockToday(data: PlatformToday | undefined, extra: Record<string, unknown> = {}) {
  mockUsePlatformToday.mockReturnValue({
    data,
    isLoading: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
    ...extra,
  });
}

describe("PlatformHoyPage (consola Hoy F1)", () => {
  beforeEach(() => {
    authState.platformRole = "platform_owner";
    mockResend.mockReset();
  });

  it("H1: KPIs de negocio con hint y desglose", () => {
    mockToday(today());
    renderWithTheme(<PlatformHoyPage />, { route: ["/platform"] });

    const mrr = document.querySelector('[data-ops-kpi-cell="mrr"]')!;
    expect(mrr).toHaveTextContent(opsTodayCopy.kpi.mrr.label);
    expect(mrr).toHaveTextContent("$36.6k");
    expect(mrr).toHaveTextContent("Facturado en octubre: $35k");
    expect(screen.getByTestId("ops-kpi-split-mrr")).toHaveTextContent("Tlamx $36.6k");
    expect(document.querySelector('[data-ops-kpi-cell="accounts"]')).toHaveTextContent(
      "39 activas · 2 en prueba · 1 suspendida",
    );
    expect(screen.getByTestId("ops-kpi-value-overdue")).toHaveAttribute("data-tone", "danger");
    // Saldo vencido: monto exacto sin centavos (artboard «$8,240»), no compacto.
    expect(screen.getByTestId("ops-kpi-value-overdue")).toHaveTextContent("$8,240");
    expect(screen.getByTestId("ops-kpi-split-overdue")).toHaveTextContent("Tlamx $8,240");
    expect(document.querySelector('[data-ops-kpi-cell="collected"]')).toHaveTextContent(
      "Cobrado en noviembre",
    );
    expect(document.querySelector('[data-ops-kpi-cell="collected"]')).toHaveTextContent("78 %");
    expect(mockUsePlatformToday).toHaveBeenCalledWith(null);
  });

  it("H2: todas las colas con pendientes a la vista; vacías resumidas en una línea", () => {
    mockToday(today());
    renderWithTheme(<PlatformHoyPage />, { route: ["/platform"] });

    expect(screen.getByTestId("ops-today-queue-overdue")).toBeInTheDocument();
    expect(screen.getByTestId("ops-today-queue-auto_charge_failed")).toBeInTheDocument();
    expect(screen.getByTestId("ops-today-queue-activation")).toBeInTheDocument();
    expect(screen.queryByTestId("ops-today-queue-to_issue")).toBeNull();
    expect(screen.getByTestId("ops-today-empty-queues")).toHaveTextContent(
      "Sin pendientes en: Cobros por emitir · Cuentas sin plan",
    );
    expect(screen.getByTestId("ops-today-subtitle")).toHaveTextContent("3 pendientes en 3 cuentas");
    expect(screen.getByTestId("ops-today-subtitle")).toHaveTextContent(/^Miércoles 25 de noviembre · /);
  });

  it("H4–H5: frase por pendiente y una sola acción outline, sin Suspender", async () => {
    mockToday(today());
    renderWithTheme(<PlatformHoyPage />, { route: ["/platform"] });

    const overdue = screen.getByTestId("ops-today-queue-overdue");
    expect(
      within(overdue).getByText(
        "2 cobros de septiembre 2026 vencidos hace 34 días · acceso a Tlamx suspendido el 22 nov",
      ),
    ).toBeInTheDocument();
    const failed = screen.getByTestId("ops-today-queue-auto_charge_failed");
    expect(
      within(failed).getByText("Stripe rechazó el cobro (tarjeta vencida) · vence el 30 nov"),
    ).toBeInTheDocument();
    expect(within(failed).getByRole("link", { name: opsTodayCopy.actions.open_subscription_billing })).toHaveAttribute(
      "href",
      "/platform/accounts/acc-2/subscriptions/t-2?tab=cobranza",
    );
    for (const li of screen.getAllByTestId("ops-today-item")) {
      const actions = within(li).queryAllByRole("button").concat(within(li).queryAllByRole("link").filter((a) => a.getAttribute("data-ops-button")));
      expect(actions.length).toBeLessThanOrEqual(1);
    }
    expect(screen.queryByRole("button", { name: /suspender/i })).toBeNull();

    await userEvent.click(within(overdue).getByRole("button", { name: opsTodayCopy.actions.register_payment }));
    // F3 (RP1): hoja por cuenta con los cobros de la cola preseleccionados.
    expect(screen.getByTestId("register-payment-sheet")).toHaveTextContent("acc-1|t-1|i1,i2");

    const activation = screen.getByTestId("ops-today-queue-activation");
    await userEvent.click(within(activation).getByRole("button", { name: opsTodayCopy.actions.resend_invitation }));
    expect(mockResend).toHaveBeenCalledWith({ id: "t-3" });
  });

  it("soporte (solo lectura) ve el destino en vez de la acción", () => {
    authState.platformRole = "platform_support";
    mockToday(today());
    renderWithTheme(<PlatformHoyPage />, { route: ["/platform"] });

    const overdue = screen.getByTestId("ops-today-queue-overdue");
    expect(within(overdue).queryByRole("button", { name: opsTodayCopy.actions.register_payment })).toBeNull();
    expect(within(overdue).getByRole("link", { name: opsTodayCopy.actions.open_collections })).toHaveAttribute(
      "href",
      "/platform/billing/ar?view=to_collect&tenant_id=t-1",
    );
  });

  it("H6: Próximos 7 días y Por producto", () => {
    mockToday(today());
    renderWithTheme(<PlatformHoyPage />, { route: ["/platform"] });

    const upcoming = screen.getByTestId("ops-today-upcoming");
    expect(within(upcoming).getByText("Termina prueba")).toBeInTheDocument();
    expect(within(upcoming).getByText("Transportes Sierra Gorda · Tlamx")).toBeInTheDocument();
    expect(within(upcoming).getByText("Renuevan 28 suscripciones")).toBeInTheDocument();
    // Columna de fecha a 2 dígitos (artboard «01 dic»).
    expect(within(upcoming).getByText("01 dic")).toBeInTheDocument();
    const byProduct = screen.getByTestId("ops-today-by-product");
    expect(within(byProduct).getByText("$36.6k")).toBeInTheDocument();
    expect(within(byProduct).getByText(opsTodayCopy.byProductNote)).toBeInTheDocument();
  });

  it("F4 (V4 F-6, F-9): Próximos con folio del cobro y modo y monto de las renovaciones", () => {
    mockToday(
      today({
        upcoming: [
          {
            date: "2026-11-30T18:00:00.000Z",
            kind: "invoice_due",
            account: { id: "acc-5", name: "Fletes Rápidos del Norte" },
            tenantId: "t-5",
            productCode: "tlamx",
            amountCents: 348_000,
            count: 1,
            folio: "SAAS-2610-0042",
          },
          {
            date: "2026-12-01T18:00:00.000Z",
            kind: "renewals",
            account: null,
            tenantId: null,
            productCode: null,
            amountCents: 2_790_000,
            count: 28,
            collectionMode: "auto_stripe",
            autoChargeCount: 28,
          },
        ],
      }),
    );
    renderWithTheme(<PlatformHoyPage />, { route: ["/platform"] });

    const upcoming = screen.getByTestId("ops-today-upcoming");
    expect(within(upcoming).getByText("Vence SAAS-2610-0042 · $3,480")).toBeInTheDocument();
    expect(within(upcoming).getByText("Renuevan 28 suscripciones")).toBeInTheDocument();
    expect(within(upcoming).getByText("Cobro automático · $27.9k")).toBeInTheDocument();
  });

  it("sin pendientes: una línea de todo en orden", () => {
    mockToday(today({ queues: [{ id: "overdue", tone: "danger", items: [] }], upcoming: [] }));
    renderWithTheme(<PlatformHoyPage />, { route: ["/platform"] });

    expect(screen.getByTestId("ops-today-empty-queues")).toHaveTextContent(opsTodayCopy.allClear);
    expect(screen.getByText(opsTodayCopy.upcomingEmpty)).toBeInTheDocument();
    expect(screen.getByTestId("ops-today-subtitle")).toHaveTextContent("sin pendientes");
  });

  it("error: estado de error con reintento", () => {
    mockToday(undefined, { isError: true });
    renderWithTheme(<PlatformHoyPage />, { route: ["/platform"] });
    expect(screen.getByText(opsTodayCopy.error.title)).toBeInTheDocument();
  });
});

describe("todayActionHref", () => {
  it("lleva cada acción a la pantalla donde se hace (1A)", () => {
    expect(todayActionHref(item({ action: "open_usage" }))).toBe("/platform/accounts/acc-1/subscriptions/t-1?tab=plan");
    expect(todayActionHref(item({ action: "open_account" }))).toBe("/platform/accounts/acc-1");
    expect(todayActionHref(item({ action: "open_subscription" }))).toBe("/platform/accounts/acc-1/subscriptions/t-1");
  });
});

describe("cfdi_attention", () => {
  const attention = (facts: Record<string, unknown>) =>
    item({ tenantId: "t-1", amountCents: null, action: "open_collections" as const, facts });

  it("nota por emitir y cancelación: texto propio y destino en el filtro", () => {
    const nota = attention({
      invoiceFolios: ["C-1"],
      cfdiId: "e-1",
      cfdiKind: "E",
      cfdiStatus: "retry_wait",
      reason: "rep_pending",
    });
    expect(todayItemReason("cfdi_attention", nota, (c) => c)).toBe(
      "La nota de crédito de C-1 está por emitirse",
    );
    expect(todayActionHref(nota)).toBe("/platform/billing/ar?view=cfdi_attention&tenant_id=t-1");

    const retry = attention({
      invoiceFolios: ["C-1"],
      cfdiId: "e-1",
      cfdiKind: "E",
      cfdiStatus: "retry_wait",
      reason: "credit_note_retry",
    });
    expect(todayItemReason("cfdi_attention", retry, (c) => c)).toBe(
      "La nota de crédito de C-1 aún no se timbra · se reintenta en automático",
    );
    expect(todayActionHref(retry)).toContain("view=cfdi_attention");

    const cancel = attention({
      invoiceFolios: ["C-1"],
      cfdiId: "i-1",
      cfdiKind: "I",
      reason: "in_review",
      lastErrorKind: "validation",
      lastErrorCode: "CANCEL_REJECTED_BY_RECEIVER",
    });
    expect(todayItemReason("cfdi_attention", cancel, (c) => c)).toBe(
      "La factura de C-1 sigue vigente · el cliente no aceptó la cancelación",
    );

    const waiting = attention({
      invoiceFolios: ["C-1"],
      cfdiId: "i-1",
      cfdiKind: "I",
      cfdiStatus: "cancel_pending",
      reason: "cancel_waiting",
      lastErrorKind: "unknown",
      lastErrorCode: "CANCEL_PENDING_NOTICE",
    });
    expect(todayItemReason("cfdi_attention", waiting, (c) => c)).toBe(
      "La factura de C-1 sigue vigente · la cancelación sigue sin respuesta final del SAT",
    );
    expect(todayActionHref(waiting)).toContain("view=cfdi_attention");

    const charge = attention({
      invoiceFolios: ["C-1"],
      cfdiId: "i-1",
      cfdiKind: "I",
      cfdiStatus: "pending",
      reason: "charge_pending",
      lastErrorKind: "unknown",
      lastErrorCode: "CHARGE_RESULT_PENDING",
    });
    expect(todayItemReason("cfdi_attention", charge, (c) => c)).toBe(
      "La factura de C-1 espera a que termine un cobro con tarjeta",
    );
    expect(todayActionHref(charge)).toContain("view=cfdi_attention");

    const originalCheck = attention({
      invoiceFolios: ["C-1"],
      cfdiId: "i-1",
      cfdiKind: "I",
      cfdiStatus: "pending",
      reason: "original_check",
      lastErrorKind: "transport",
      lastErrorCode: "ORIGINAL_SAT_UNCONFIRMED",
    });
    expect(todayItemReason("cfdi_attention", originalCheck, (c) => c)).toBe(
      "La factura de C-1 sigue en espera · falta confirmar en el SAT el estado de la factura anterior",
    );
    expect(todayActionHref(originalCheck)).toContain("view=cfdi_attention");
  });

  it("nota retenida: dice que la cuenta no está activada, no que está por emitirse", () => {
    const facts = {
      invoiceFolios: ["TLXC-1"],
      cfdiId: "e-1",
      cfdiKind: "E",
      cfdiStatus: "pending",
      reason: "credit_note_retry",
    };
    expect(
      todayItemReason(
        "cfdi_attention",
        attention({ ...facts, holdReason: "account_not_enabled" }),
        (c) => c,
      ),
    ).toBe(
      "La nota de crédito de TLXC-1 está en espera · la facturación de la cuenta no está activada",
    );
    // Api anterior: sin el campo, como hoy.
    expect(todayItemReason("cfdi_attention", attention(facts), (c) => c)).toBe(
      "La nota de crédito de TLXC-1 aún no se timbra · se reintenta en automático",
    );
  });

  it("factura sin datos fiscales: no menciona un plazo del SAT", () => {
    const blocked = attention({
      invoiceFolios: ["C-1"],
      cfdiId: "i-1",
      cfdiKind: "I",
      cfdiStatus: "blocked_receiver",
      reason: "waiting_receiver",
    });
    expect(todayItemReason("cfdi_attention", blocked, (c) => c)).toBe(
      "La factura de C-1 espera datos fiscales",
    );
  });
});

describe("itemKey", () => {
  it("cfdi_attention: I+P mismo invoiceIds → keys distintas por cfdiId", () => {
    const shared = {
      account: { id: "acc-cfdi", name: "CFDI Co" },
      tenantId: "t-cfdi",
      amountCents: null,
      action: "open_collections" as const,
    };
    const ingreso = item({
      ...shared,
      facts: { invoiceIds: ["inv-1"], cfdiId: "cfdi-I", cfdiKind: "I", reason: "blocked_receiver" },
    });
    const rep = item({
      ...shared,
      facts: { invoiceIds: ["inv-1"], cfdiId: "cfdi-P", cfdiKind: "P", reason: "in_review" },
    });
    expect(itemKey("cfdi_attention", ingreso)).toBe("cfdi_attention:cfdi:cfdi-I");
    expect(itemKey("cfdi_attention", rep)).toBe("cfdi_attention:cfdi:cfdi-P");
    expect(itemKey("cfdi_attention", ingreso)).not.toBe(itemKey("cfdi_attention", rep));
  });

  it("csd_expiring sin cfdiId → key por tenant", () => {
    expect(
      itemKey(
        "cfdi_attention",
        item({
          tenantId: "t-csd",
          amountCents: null,
          facts: { reason: "csd_expiring" },
          action: "open_account",
        }),
      ),
    ).toBe("cfdi_attention:csd:t-csd");
  });

  it("otras colas: fórmula account/tenant/invoiceIds", () => {
    expect(
      itemKey(
        "overdue",
        item({
          facts: { invoiceIds: ["i1", "i2"] },
        }),
      ),
    ).toBe("overdue:acc-1:t-1:i1,i2");
  });
});

describe("todayItemReason", () => {
  const name = (c: string) => (c === "pb" ? "Producto B" : "Tlamx");
  it("nombra ambos productos cuando el vencido cubre dos", () => {
    expect(
      todayItemReason(
        "overdue",
        item({
          productCodes: ["tlamx", "pb"],
          facts: { invoiceCount: 2, periodKeys: ["2026-09"], daysOverdue: 34 },
        }),
        name,
      ),
    ).toBe("2 cobros de septiembre 2026 vencidos hace 34 días (Tlamx y Producto B)");
  });
  it("vencidos y borradores llevan mes y año, también con años distintos (HS-21)", () => {
    expect(
      todayItemReason(
        "overdue",
        item({ facts: { invoiceCount: 1, periodKeys: ["2026-11"], daysOverdue: 35 } }),
        name,
      ),
    ).toBe("Cobro de noviembre 2026 vencido hace 35 días");
    expect(
      todayItemReason(
        "overdue",
        item({ facts: { invoiceCount: 2, periodKeys: ["2026-12", "2027-01"], daysOverdue: 62 } }),
        name,
      ),
    ).toBe("2 cobros de diciembre 2026 y enero 2027 vencidos hace 62 días");
    expect(todayItemReason("to_issue", item({ facts: { periodKeys: ["2026-12"] } }), name)).toBe(
      "Cobro de diciembre 2026 en borrador",
    );
  });
  it("uso solo en porcentaje (3A)", () => {
    expect(todayItemReason("usage_near_limit", item({ facts: { quotaPct: 92 } }), name)).toBe("Timbres CFDI al 92 %");
  });
  it("activación con horas restantes", () => {
    const now = new Date("2026-11-25T00:00:00.000Z");
    expect(
      todayItemReason(
        "activation",
        item({ facts: { invitationStatus: "pending", invitationExpiresAt: "2026-11-26T17:00:00.000Z" } }),
        name,
        now,
      ),
    ).toBe("El admin no ha abierto la invitación · expira en 41 h");
  });

  const byHand = (over = {}) =>
    item({
      account: { id: "acc-9", name: "Transportes del Bajío" },
      amountCents: 518_056,
      facts: {
        externalComplement: {
          id: "ec-1",
          status: "due_soon",
          invoiceCount: 2,
          responsibleName: "Laura Ortiz",
          responsibleAssumed: false,
          deadline: "2027-01-05",
          daysLeft: 2,
          ...over,
        },
      },
      action: "capture_external_folio",
    });
  const queueOf = (...items: PlatformTodayItem[]): PlatformToday["queues"][number] => ({
    id: "external_complement",
    tone: "warn",
    items,
  });

  it.each([
    [{}, "2 facturas · lo hace Laura Ortiz · vence en 2 días"],
    [{ responsibleAssumed: true, daysLeft: 1 }, "2 facturas · falta confirmar quién lo hace · vence mañana"],
    [{ status: "overdue", daysLeft: -1 }, "2 facturas · lo hace Laura Ortiz · venció el 5 ene 2027 · hay que hacerlo hoy"],
    [{ coexistsActive: true, invoiceCount: 1, status: "pending" }, /1 factura · falta el folio · vence el 5 ene 2027(?! ·)/],
    [
      { coexistsActive: true, invoiceCount: 1, status: "overdue", daysLeft: -1, responsibleAssumed: true },
      /1 factura · falta el folio · venció el 5 ene 2027(?! ·)/,
    ],
  ])("complementos a mano: quién, cuántas y para cuándo %j", (over, text) => {
    mockToday(today({ queues: [queueOf(byHand(over))] }));
    renderWithTheme(<PlatformHoyPage />, { route: ["/platform"] });
    const queue = screen.getByTestId("ops-today-queue-external_complement");
    expect(queue).toHaveTextContent("Complementos por hacer a mano");
    expect(queue).toHaveTextContent(text);
    expect(within(queue).getByRole("button", { name: /Capturar folio/ })).toBeInTheDocument();
    // Sin colas vacías no hay nada que resumir.
    expect(screen.queryByTestId("ops-today-empty-queues")).toBeNull();
  });

  it("complementos a mano: soporte solo ve los datos", () => {
    authState.platformRole = "platform_support";
    mockToday(today({ queues: [queueOf(byHand())] }));
    renderWithTheme(<PlatformHoyPage />, { route: ["/platform"] });
    expect(screen.getByRole("button", { name: /Ver datos/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Capturar folio/ })).toBeNull();
  });

  it("un vencido con la tarjeta en pausa lo dice al final de su frase", () => {
    mockToday(today({ queues: [{ id: "overdue", tone: "danger", items: [item({ facts: { daysOverdue: 3, cardPaused: true } })] }] }));
    renderWithTheme(<PlatformHoyPage />, { route: ["/platform"] });
    expect(screen.getByTestId("ops-today-queue-overdue")).toHaveTextContent("· tarjeta en pausa");
  });

  it("una cola o una fecha que esta versión no conoce no rompe la página", () => {
    const data = today();
    mockToday({
      ...data,
      queues: [...data.queues, { id: "cola_nueva" as never, tone: "warn", items: [item()] }],
      upcoming: [...data.upcoming, { ...data.upcoming[0]!, kind: "fecha_nueva" as never }],
    });
    renderWithTheme(<PlatformHoyPage />, { route: ["/platform"] });
    expect(screen.getByTestId("ops-today-queue-overdue")).toBeInTheDocument();
    expect(screen.queryByTestId("ops-today-queue-cola_nueva")).toBeNull();
  });
});
