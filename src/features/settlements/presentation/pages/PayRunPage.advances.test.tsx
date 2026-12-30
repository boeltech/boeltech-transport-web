/**
 * QA-16 / QA-12 en la página con los hooks reales: solo se simula el API. El anticipo
 * que se muestra, se resta de «A pagar» y se envía debe ser el mismo.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderWithProviders } from "@/test/renderWithProviders";
import { PAY_RUN_ROUTE_PATTERN } from "../../application/settlementsRoutes";
import type { DriverAdvance } from "../../domain/entities";
import type {
  PayRunDetail,
  PayRunLine,
  PayRunOperator,
  PayRunWritePayload,
} from "../../domain/payRun";
import { EMPTY_PAY_RUN_TEMPLATE } from "../../domain/payRun";
import PayRunPage from "./PayRunPage";

const { permissions, api, writes } = vi.hoisted(() => ({
  permissions: { granted: new Set<string>() },
  api: {
    run: null as unknown,
    advances: [] as unknown[],
    failAdvances: false,
    holdAdvances: null as Promise<void> | null,
  },
  writes: [] as Array<{ mode: string; payload: unknown }>,
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: (module: string, action: string) =>
      permissions.granted.has(`${module}.${action}`),
  }),
}));

vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@features/approvals/application", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/approvals/application")>()),
  invalidateApprovalsRelatedQueries: vi.fn(),
}));

vi.mock("@features/compensation/application/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/compensation/application/hooks")>()),
  useTemplateAssignments: () => ({ data: { data: [] } }),
}));

vi.mock("../../infrastructure/settlementsApi", () => {
  const write = (mode: string) => async (_period: string, payload: unknown) => {
    writes.push({ mode, payload });
    return { created: [], existing: [], omitted: [], readyToRegister: [], idempotentReplay: false };
  };
  return {
    settlementsApi: {
      getPayRun: async () => api.run,
      getSettings: async () => ({ paySchedule: null }),
      listAdvances: async ({ status }: { status: string }) => {
        if (api.holdAdvances) await api.holdAdvances;
        if (api.failAdvances) throw new Error("sin red");
        const data = status === "disbursed" ? api.advances : [];
        return { data, pagination: { page: 1, limit: 100, total: data.length, totalPages: 1 } };
      },
      setAdvancePeriodDeductionPlan: async (id: string, amount: number) => {
        api.advances = (api.advances as DriverAdvance[]).map((advance) =>
          advance.id === id ? { ...advance, periodDeductionCap: amount } : advance,
        );
        return { advanceId: id, amountPerPeriod: amount, projectedPeriodsEstimate: 8 };
      },
      createFromPayRun: write("create"),
      reviewAndPayPayRun: write("review_and_pay"),
    },
  };
});

const NO_RULE = { code: "missing_ack_no_rule", message: "sin regla" } as const;
const EXCEEDS = { code: "deductions_exceed_capacity", message: "no cabe" } as const;
const OPEN = { code: "open_advance", message: "abierto" } as const;

function operator(
  id: string,
  name: string,
  net: number,
  suggested: number,
  blocking: PayRunLine["warnings"] = [],
): PayRunOperator {
  const primaryReason = blocking[0]?.code ?? null;
  return {
    ...EMPTY_PAY_RUN_TEMPLATE,
    employeeId: id,
    employeeFullName: name,
    employmentType: "employee",
    salaryType: "biweekly",
    paymentMethod: "bank_transfer",
    group: primaryReason ? "attention" : "ready",
    lines: [
      {
        ...EMPTY_PAY_RUN_TEMPLATE,
        periodStart: "2026-11-16",
        periodEnd: "2026-11-30",
        isArrears: false,
        settlementId: null,
        settlementNumber: null,
        status: null,
        payRunDate: null,
        estimatedNet: net,
        estimatedGross: net,
        suggestedAdvanceDeduction: suggested,
        tripIds: ["t-1"],
        warnings: [...(suggested > 0 ? [OPEN] : []), ...blocking],
        effect: primaryReason ? "blocking" : "includable",
        primaryReason,
      },
    ],
    arrearsPeriods: 0,
    estimatedNet: net,
    suggestedAdvanceDeduction: suggested,
    warnings: [],
    primaryReason,
  };
}

function advance(id: string, employeeId: string, balance: number): DriverAdvance {
  return {
    id,
    tenantId: "t",
    folio: id.toUpperCase(),
    employeeId,
    employeeFullName: employeeId,
    tripId: null,
    amount: balance,
    balanceRemaining: balance,
    reservedAmount: 0,
    availableBalance: balance,
    currency: "MXN",
    category: "loan",
    status: "disbursed",
    disbursedAt: "2026-11-01T00:00:00.000Z",
    paymentMethod: "cash",
    bankReference: null,
    notes: null,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    periodDeductionCap: null,
  };
}

function runWith(operators: PayRunOperator[], singleStep = false): PayRunDetail {
  const total = operators.reduce((sum, op) => sum + op.estimatedNet, 0);
  const attention = operators.filter((op) => op.group === "attention");
  return {
    salaryPeriod: "biweekly",
    payDate: "2026-12-02",
    payDateSource: "configured",
    currentPeriod: { periodStart: "2026-11-16", periodEnd: "2026-11-30" },
    daysToPay: 0,
    operatorsCount: operators.length,
    attentionCount: attention.length,
    estimatedTotal: total,
    state: "to_review",
    nextPayDate: "2026-12-17",
    groups: {
      attention,
      ready: operators.filter((op) => op.group === "ready"),
      excluded: [],
    },
    totals: {
      bank_transfer: { operatorsCount: operators.length, estimatedTotal: total },
      cash: { operatorsCount: 0, estimatedTotal: 0 },
    },
    actions: {
      singleStep: { allowed: singleStep, reason: null },
      submit: { allowed: true, reason: null },
      approve: { allowed: false, reason: null },
      disburse: { allowed: false, reason: null },
    },
  };
}

const sofia = () => operator("sofia", "Sofía Ramos", 300, 300, [NO_RULE, EXCEEDS]);
const luis = () => operator("luis", "Luis Ñuzco", 1_000, 0);

function renderPage() {
  renderWithProviders(<PayRunPage />, {
    route: "/finance/operator-payments/runs/biweekly",
    path: PAY_RUN_ROUTE_PATTERN,
    dataRouter: true,
  });
  return userEvent.setup();
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });
async function rowOf(name: string, testId: "attention" | "ready") {
  return waitFor(() => {
    const row = screen
      .getAllByTestId(`pay-run-${testId}-row`)
      .find((candidate) => within(candidate).queryByText(name));
    if (!row) throw new Error(`${name} no está en ${testId}`);
    return row;
  });
}
const lastPayload = () => writes.at(-1)!.payload as PayRunWritePayload;
const summary = () => screen.getByTestId("pay-run-cut-summary");

async function split(user: ReturnType<typeof userEvent.setup>, amount: string) {
  await user.type(await screen.findByTestId("advance-repartir-amount"), amount);
  await user.click(button("Guardar plan"));
}

beforeEach(() => {
  permissions.granted = new Set(["settlements.update", "settlements.create"]);
  api.run = runWith([sofia(), luis()]);
  api.advances = [advance("adv-014", "sofia", 800)];
  api.failAdvances = false;
  api.holdAdvances = null;
  writes.length = 0;
});

describe("PayRunPage · ST-2: «A pagar» es lo que el botón crea", () => {
  it("con un pago ya registrado, resumen, fila, panel y diálogo dicen el mismo monto", async () => {
    const alba = operator("alba", "Alba Ríos", 34_269, 0);
    const [pending] = alba.lines;
    api.run = runWith(
      [
        {
          ...alba,
          estimatedNet: 48_669,
          lines: [
            {
              ...pending!,
              periodStart: "2026-11-01",
              periodEnd: "2026-11-15",
              estimatedNet: 14_400,
              estimatedGross: null,
              settlementId: "s-1",
              settlementNumber: "LIQ-1",
              status: "disbursed",
              effect: "created",
            },
            pending!,
          ],
        },
      ],
      true,
    );
    const user = renderPage();
    const row = await rowOf("Alba Ríos", "ready");
    expect(within(row).getByText("$34,269.00")).toBeInTheDocument();
    expect(within(row).getByText("ya pagado $14,400.00")).toBeInTheDocument();
    expect(within(summary()).getAllByText("$34,269.00")).toHaveLength(2);
    expect(within(summary()).getByText("Ya pagado: $14,400.00")).toBeInTheDocument();

    await user.click(within(row).getByRole("button", { name: /^Alba Ríos/ }));
    const panel = await screen.findByTestId("pay-run-operator-sheet");
    expect(within(panel).getAllByText("$34,269.00").length).toBeGreaterThanOrEqual(2);
    expect(within(panel).getByText("ya pagado $14,400.00")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("48,669");
    await user.keyboard("{Escape}");

    await waitFor(() => expect(button(/^Armar y pagar/)).toBeEnabled());
    await user.click(button(/^Armar y pagar/));
    expect(within(await screen.findByRole("dialog")).getByText(/· 1 pago · \$34,269\.00$/)).toBeInTheDocument();
  });
});

describe("PayRunPage · QA-16: el anticipo que no cabe no se envía", () => {
  it("CA-1, CA-2: tras confirmar sigue en Revisa; al repartir $100 entra y se envían $100", async () => {
    const user = renderPage();
    let row = await rowOf("Sofía Ramos", "attention");
    await user.click(within(row).getByRole("button", { name: "Confirmar" }));

    row = await rowOf("Sofía Ramos", "attention");
    expect(within(row).getByText("Descuentos mayores al pago")).toBeInTheDocument();
    expect(within(row).getByText("quedaría en $0.00")).toBeInTheDocument();
    expect(within(row).getByText("$0.00")).toBeInTheDocument();
    expect(button("Enviar 1 pago a autorización")).toBeEnabled();
    expect(within(summary()).getByText("1 por repartir")).toBeInTheDocument();

    await user.click(within(row).getByRole("button", { name: "Repartir" }));
    await split(user, "100");

    row = await rowOf("Sofía Ramos", "ready");
    expect(within(row).getByText("Anticipo $100.00")).toBeInTheDocument();
    expect(within(row).getByText("$200.00")).toBeInTheDocument();
    expect(within(summary()).getByText("$1,200.00")).toBeInTheDocument();

    await waitFor(() => expect(button("Enviar 2 pagos a autorización")).toBeEnabled());
    await user.click(button("Enviar 2 pagos a autorización"));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]!.mode).toBe("create");
    expect(lastPayload()).toMatchObject({
      employeeIds: expect.arrayContaining(["sofia", "luis"]),
      acknowledgements: [{ employeeId: "sofia", acknowledgeNoRuleTrips: true }],
      advancesToApply: [{ employeeId: "sofia", advanceId: "adv-014", amountToDeduct: 100 }],
    });
  });

  it("CA-1: enviar sin repartir deja fuera al operador", async () => {
    const user = renderPage();
    const row = await rowOf("Sofía Ramos", "attention");
    await user.click(within(row).getByRole("button", { name: "Confirmar" }));
    await waitFor(() =>
      expect(
        screen.getAllByRole("button", { name: /^(Enviar|Armar).* pagos? / })[0],
      ).toBeEnabled(),
    );
    await user.click(screen.getByRole("button", { name: /^Enviar / }));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(lastPayload().employeeIds).toEqual(["luis"]);
    expect(lastPayload().advancesToApply).toEqual([]);
  });

  it("CA-3, CA-4: repartir todo el pago antes de confirmar; fila, panel y diálogo dicen $0.00", async () => {
    api.run = runWith([sofia(), luis()], true);
    api.advances = [{ ...advance("adv-014", "sofia", 800), periodDeductionCap: 300 }];
    const user = renderPage();
    let row = await rowOf("Sofía Ramos", "attention");
    expect(within(row).queryByText("Descuentos mayores al pago")).not.toBeInTheDocument();
    await user.click(within(row).getByRole("button", { name: "Confirmar" }));

    row = await rowOf("Sofía Ramos", "ready");
    expect(within(row).getByText("su pago 16 – 30 nov queda en $0.00")).toBeInTheDocument();
    await user.click(within(row).getByRole("button", { name: /Sofía Ramos/ }));
    const panel = await screen.findByTestId("pay-run-operator-sheet");
    expect(within(panel).getByText(/Ese pago queda en \$0\.00\./)).toBeInTheDocument();
    expect(within(panel).getByText("Viajes confirmados: entra al corte.")).toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.click(button("Armar y pagar 2 pagos"));
    const dialog = await screen.findByRole("dialog", { name: "Armar y pagar el corte" });
    expect(within(dialog).getByText(/\$1,000\.00$/)).toBeInTheDocument();
    expect(
      within(dialog).getByText("Se descuentan $300.00 de anticipos a 1 operador."),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText("1 pago queda en $0.00 por el anticipo."),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Armar y pasar a registrar" }));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(writes[0]!.mode).toBe("review_and_pay");
    expect(lastPayload().advancesToApply).toEqual([
      { employeeId: "sofia", advanceId: "adv-014", amountToDeduct: 300 },
    ]);
  });

  it("CA-17: sin permiso de repartir, el panel dice a quién pedirlo", async () => {
    permissions.granted = new Set(["settlements.create"]);
    api.run = runWith([operator("sofia", "Sofía Ramos", 300, 300, [EXCEEDS])]);
    const user = renderPage();
    const row = await rowOf("Sofía Ramos", "attention");
    await user.click(await within(row).findByRole("button", { name: "Revisar" }));
    const panel = await screen.findByTestId("pay-run-operator-sheet");
    expect(
      within(panel).getByText(
        "Su anticipo de $800.00 supera su pago 16 – 30 nov, que es de $300.00. Elige cuánto descontar.",
      ),
    ).toBeInTheDocument();
    expect(
      within(panel).getByText("Pide a un administrador o contador que reparta el anticipo."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Repartir" })).not.toBeInTheDocument();
  });
});

describe("PayRunPage · QA-12: dos anticipos", () => {
  beforeEach(() => {
    api.run = runWith([operator("ana", "Ana Méndez", 5_000, 1_300)]);
    api.advances = [advance("adv-2", "ana", 500), advance("adv-1", "ana", 800)];
  });

  it("CA-7, CA-18: anuncia, resta y envía solo el mayor", async () => {
    const user = renderPage();
    const row = await rowOf("Ana Méndez", "ready");
    expect(await within(row).findByText("Anticipo $800.00")).toBeInTheDocument();
    expect(within(row).getByText("$4,200.00")).toBeInTheDocument();
    expect(within(summary()).getByText("$4,200.00")).toBeInTheDocument();
    expect(within(summary()).getByText("-$800.00")).toBeInTheDocument();

    await user.click(within(row).getByRole("button", { name: /Ana Méndez/ }));
    const panel = await screen.findByTestId("pay-run-operator-sheet");
    expect(
      within(panel).getByText(/Tiene otro anticipo de \$500\.00 que no se descuenta/),
    ).toBeInTheDocument();
    expect(within(panel).getByText("Anticipo −$800.00")).toBeInTheDocument();
    expect(screen.queryByText(/1,300/)).not.toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.click(button("Enviar 1 pago a autorización"));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(lastPayload().advancesToApply).toEqual([
      { employeeId: "ana", advanceId: "adv-1", amountToDeduct: 800 },
    ]);
  });
});

describe("PayRunPage · carga de anticipos", () => {
  beforeEach(() => {
    api.run = runWith([operator("ana", "Ana Méndez", 5_000, 800), luis()]);
    api.advances = [advance("adv-1", "ana", 800)];
  });

  it("CA-12: si falla, no se envía y «Reintentar» lo resuelve", async () => {
    api.failAdvances = true;
    const user = renderPage();
    const row = await waitFor(async () => {
      const candidate = await rowOf("Ana Méndez", "attention");
      expect(within(candidate).getByText("Anticipo sin cargar")).toBeInTheDocument();
      return candidate;
    });
    expect(within(row).getByText("Sin calcular")).toBeInTheDocument();
    expect(within(summary()).getByText("1 anticipo sin cargar")).toBeInTheDocument();

    await user.click(button("Enviar 1 pago a autorización"));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(lastPayload().employeeIds).toEqual(["luis"]);

    await rowOf("Ana Méndez", "attention");
    api.failAdvances = false;
    await user.click(await screen.findByRole("button", { name: "Reintentar" }));
    const ready = await rowOf("Ana Méndez", "ready");
    expect(await within(ready).findByText("Anticipo $800.00")).toBeInTheDocument();
  });

  it("CA-13: mientras carga no se envía ni se muestra un monto", async () => {
    let release = () => {};
    api.holdAdvances = new Promise<void>((resolve) => {
      release = resolve;
    });
    renderPage();
    const row = await rowOf("Ana Méndez", "ready");
    expect(within(row).getByText("Calculando anticipo…")).toBeInTheDocument();
    expect(within(row).getByText("Calculando…")).toBeInTheDocument();
    expect(within(summary()).getAllByText("Calculando…")).toHaveLength(2);
    expect(screen.queryByText(/800/)).not.toBeInTheDocument();
    expect(button("Enviar 2 pagos a autorización")).toBeDisabled();
    expect(button("Guardar como borradores")).toBeDisabled();

    release();
    await waitFor(() => expect(button("Enviar 2 pagos a autorización")).toBeEnabled());
  });

  it("T7: si falla el refresco tras «Repartir», no se envía con el monto anterior", async () => {
    const user = renderPage();
    const row = await rowOf("Ana Méndez", "ready");
    await within(row).findByText("Anticipo $800.00");
    await user.click(within(row).getByRole("button", { name: /Ana Méndez/ }));
    await user.click(await screen.findByRole("button", { name: "Repartir" }));
    await screen.findByTestId("advance-repartir-amount");
    api.failAdvances = true;
    await split(user, "100");

    const attention = await rowOf("Ana Méndez", "attention");
    expect(within(attention).getByText("Anticipo sin cargar")).toBeInTheDocument();
    await user.click(button("Enviar 1 pago a autorización"));
    await waitFor(() => expect(writes).toHaveLength(1));
    expect(lastPayload().employeeIds).toEqual(["luis"]);
  });
});
