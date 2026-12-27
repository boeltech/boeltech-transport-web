/**
 * Atrasos uno por uno en la página con los hooks reales: solo se simula el API. Los
 * importes ajustados salen de la vista previa y lo que se envía es lo que se guardó.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import { renderWithProviders } from "@/test/renderWithProviders";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { PAY_RUN_ROUTE_PATTERN } from "../../application/settlementsRoutes";
import { settlementsQueryKeys } from "../../domain";
import type { DriverAdvance } from "../../domain/entities";
import type {
  PayRunDetail,
  PayRunLine,
  PayRunOperator,
  PayRunWritePayload,
} from "../../domain/payRun";
import { EMPTY_PAY_RUN_TEMPLATE } from "../../domain/payRun";
import type { PayRunLineAdjustment } from "../../domain/payRunAdjustments";
import PayRunPage from "./PayRunPage";

const { permissions, api } = vi.hoisted(() => ({
  permissions: { granted: new Set<string>() },
  api: {
    getPayRun: vi.fn(),
    getSettings: vi.fn(),
    listAdvances: vi.fn(),
    previewSettlement: vi.fn(),
    previewPayRunOperator: vi.fn(),
    createFromPayRun: vi.fn(),
    reviewAndPayPayRun: vi.fn(),
    batchApproveSettlements: vi.fn(),
  },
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
vi.mock("../../infrastructure/settlementsApi", () => ({ settlementsApi: api }));

const WEEKS = [
  { periodStart: "2026-11-16", periodEnd: "2026-11-22" },
  { periodStart: "2026-11-23", periodEnd: "2026-11-29" },
  { periodStart: "2026-11-30", periodEnd: "2026-12-06" },
];

function line(week: number, net: number, overrides: Partial<PayRunLine> = {}): PayRunLine {
  return {
    ...EMPTY_PAY_RUN_TEMPLATE,
    ...WEEKS[week]!,
    isArrears: week < 2,
    settlementId: null,
    settlementNumber: null,
    status: null,
    payRunDate: null,
    estimatedNet: net,
    estimatedGross: net,
    suggestedAdvanceDeduction: null,
    tripIds: ["t"],
    warnings: [],
    effect: "includable",
    primaryReason: null,
    ...overrides,
  };
}

function operator(id: string, name: string, lines: PayRunLine[], suggested = 0): PayRunOperator {
  return {
    ...EMPTY_PAY_RUN_TEMPLATE,
    employeeId: id,
    employeeFullName: name,
    employmentType: "employee",
    salaryType: "weekly",
    paymentMethod: "bank_transfer",
    group: "ready",
    lines,
    arrearsPeriods: lines.filter((item) => item.isArrears).length,
    estimatedNet: lines.reduce((sum, item) => sum + (item.estimatedNet ?? 0), 0),
    suggestedAdvanceDeduction: suggested,
    warnings: [],
    primaryReason: null,
  };
}

const rogelio = () => operator("rogelio", "Rogelio Núñez", [line(0, 1000), line(1, 2000), line(2, 3000)]);
const luis = () => operator("luis", "Luis Chi", [line(2, 500)]);
let operators: PayRunOperator[];

function detail(): PayRunDetail {
  return {
    salaryPeriod: "weekly",
    payDate: "2026-12-07",
    payDateSource: "configured",
    currentPeriod: WEEKS[2]!,
    daysToPay: 0,
    operatorsCount: operators.length,
    attentionCount: 0,
    estimatedTotal: 0,
    state: "to_review",
    nextPayDate: "2026-12-14",
    groups: { attention: [], ready: operators, excluded: [] },
    totals: {
      bank_transfer: { operatorsCount: 0, estimatedTotal: 0 },
      cash: { operatorsCount: 0, estimatedTotal: 0 },
    },
    actions: {
      singleStep: { allowed: false, reason: null },
      submit: { allowed: true, reason: null },
      approve: { allowed: false, reason: null },
      disburse: { allowed: false, reason: null },
    },
  };
}

/** Como el API. Suma 7 de más para que un cálculo propio de la web no pase la prueba. */
function serverPreview(employeeId: string, adjustments: readonly PayRunLineAdjustment[]) {
  const source = operators.find((item) => item.employeeId === employeeId)!;
  const lines = source.lines.flatMap((item) => {
    const found = adjustments.find((entry) => entry.periodStart === item.periodStart);
    if (found?.exclude) return [];
    const delta = (found?.customItems ?? []).reduce(
      (sum, entry) => sum + (entry.isDeduction ? -entry.amount : entry.amount),
      0,
    );
    return [{ ...item, estimatedNet: item.estimatedNet! + (delta === 0 ? 0 : delta + 7) }];
  });
  return operator(employeeId, source.employeeFullName, lines, source.suggestedAdvanceDeduction);
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function renderPage() {
  const queryClient = createTestQueryClient();
  renderWithProviders(<PayRunPage />, {
    route: "/finance/operator-payments/runs/weekly",
    path: PAY_RUN_ROUTE_PATTERN,
    dataRouter: true,
    queryClient,
  });
  return { user: userEvent.setup(), queryClient };
}
type User = ReturnType<typeof userEvent.setup>;

const button = (name: string | RegExp) => screen.getByRole("button", { name });
const sheet = () => within(screen.getByTestId("pay-run-adjust-sheet"));
const result = () => sheet().getByTestId("pay-run-adjust-result");
const saveButton = () => sheet().getByRole("button", { name: "Guardar en el corte" });
const row = (name: string) =>
  [
    ...screen.queryAllByTestId("pay-run-ready-row"),
    ...screen.queryAllByTestId("pay-run-attention-row"),
    ...screen.queryAllByTestId("pay-run-excluded-row"),
  ].find((item) => within(item).queryByText(name))!;
const lastPayload = () => api.createFromPayRun.mock.calls.at(-1)![1] as PayRunWritePayload;
const LABELS = ["16 – 22 nov", "23 – 29 nov", "30 nov – 6 dic"];

async function expand(user: User) {
  await user.click(await screen.findByRole("button", { name: /Mostrar periodos de Rogelio/ }));
}
const openWeek = (user: User, week: number) =>
  user.click(button(`Ajustar ${LABELS[week]} de Rogelio Núñez`));
async function save(user: User) {
  await waitFor(() => expect(saveButton()).toBeEnabled());
  await user.click(saveButton());
  await waitFor(() =>
    expect(screen.queryByTestId("pay-run-adjust-sheet")).not.toBeInTheDocument(),
  );
}
async function addBonus(user: User, week: number, amount = "450") {
  await openWeek(user, week);
  await user.type(sheet().getByLabelText("Concepto"), "Estadía en planta");
  await user.type(sheet().getByLabelText("Importe"), amount);
  await save(user);
}
async function removeWeek(user: User, week: number) {
  await openWeek(user, week);
  await user.click(sheet().getByRole("checkbox"));
  await save(user);
}
const submit = async (user: User, name: string | RegExp) => {
  await waitFor(() => expect(button(name)).toBeEnabled());
  await user.click(button(name));
};

const written = { created: [], existing: [], omitted: [], readyToRegister: [], idempotentReplay: false };

beforeEach(() => {
  vi.resetAllMocks();
  permissions.granted = new Set(["settlements.update", "settlements.create"]);
  operators = [rogelio(), luis()];
  api.getPayRun.mockImplementation(async () => detail());
  api.getSettings.mockResolvedValue({ paySchedule: null });
  api.listAdvances.mockResolvedValue({
    data: [],
    pagination: { page: 1, limit: 100, total: 0, totalPages: 1 },
  });
  api.previewSettlement.mockRejectedValue(new Error("sin detalle"));
  api.previewPayRunOperator.mockImplementation(
    async (_period: string, id: string, _date: string, lines: PayRunLineAdjustment[]) =>
      serverPreview(id, lines),
  );
  api.createFromPayRun.mockResolvedValue(written);
});

describe("PayRunPage · ajustar una semana", () => {
  it("suma un concepto: muestra el importe del API y envía solo esa semana", async () => {
    const { user } = renderPage();
    await expand(user);
    await addBonus(user, 0);

    expect(within(row("Rogelio Núñez")).getByText("$6,457.00")).toBeInTheDocument();
    const weeks = screen.getAllByTestId("pay-run-period-row");
    expect(within(weeks[0]!).getByText("$1,457.00")).toBeInTheDocument();
    expect(within(weeks[0]!).getByText("Ajustado")).toBeInTheDocument();
    expect(within(weeks[1]!).getByText("$2,000.00")).toBeInTheDocument();
    expect(screen.getByTestId("pay-run-adjustments-pending")).toHaveTextContent("1 pago ajustado");

    await submit(user, "Enviar 4 pagos a autorización");
    await waitFor(() => expect(api.createFromPayRun).toHaveBeenCalledTimes(1));
    expect(lastPayload().lineAdjustments).toEqual([
      {
        employeeId: "rogelio",
        ...WEEKS[0],
        customItems: [{ itemType: "bonus", description: "Estadía en planta", amount: 450 }],
      },
    ]);
  });

  it("sin ajustes no manda el campo", async () => {
    const { user } = renderPage();
    await screen.findByText("Luis Chi");
    await submit(user, "Enviar 4 pagos a autorización");
    await waitFor(() => expect(api.createFromPayRun).toHaveBeenCalled());
    expect(lastPayload()).not.toHaveProperty("lineAdjustments");
    expect(api.previewPayRunOperator).not.toHaveBeenCalled();
  });

  it("una resta viaja como ajuste con descuento", async () => {
    const { user } = renderPage();
    await expand(user);
    await openWeek(user, 1);
    // Con teclado: jsdom no trae los eventos de puntero que usa el selector.
    act(() => sheet().getByLabelText("Tipo").focus());
    await user.keyboard("{Enter}");
    (await screen.findByRole("option", { name: "Resta" })).focus();
    await user.keyboard("{Enter}");
    await user.type(sheet().getByLabelText("Concepto"), "Daño");
    await user.type(sheet().getByLabelText("Importe"), "100");
    await save(user);
    expect(api.previewPayRunOperator.mock.calls.at(-1)![3]).toEqual([
      {
        employeeId: "rogelio",
        ...WEEKS[1],
        customItems: [
          { itemType: "adjustment", description: "Daño", amount: 100, isDeduction: true },
        ],
      },
    ]);
  });

  it("falta el concepto: no calcula ni guarda, y lo dice junto al campo", async () => {
    const { user } = renderPage();
    await expand(user);
    await openWeek(user, 0);
    await user.type(sheet().getByLabelText("Importe"), "450");
    expect(result()).toHaveTextContent("Completa el concepto y el importe");
    await user.click(saveButton());
    expect(await sheet().findByText("Escribe el concepto")).toBeInTheDocument();
    expect(api.previewPayRunOperator).not.toHaveBeenCalled();
  });

  it("«Quitar el ajuste» devuelve el importe calculado y no envía nada", async () => {
    const { user } = renderPage();
    await expand(user);
    await addBonus(user, 0);
    await openWeek(user, 0);
    await user.click(sheet().getByRole("button", { name: "Quitar el ajuste" }));
    expect(within(row("Rogelio Núñez")).getByText("$6,000.00")).toBeInTheDocument();
    expect(screen.queryByTestId("pay-run-adjustments-pending")).not.toBeInTheDocument();
    await submit(user, "Enviar 4 pagos a autorización");
    await waitFor(() => expect(api.createFromPayRun).toHaveBeenCalled());
    expect(lastPayload()).not.toHaveProperty("lineAdjustments");
  });

  it("quien solo trae el periodo actual no ofrece «Ajustar»", async () => {
    const { user } = renderPage();
    await expand(user);
    expect(screen.getAllByRole("button", { name: /^Ajustar/ })).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /^Ajustar.*Luis/ })).not.toBeInTheDocument();
  });

  it("sin permiso de crear no se ofrece «Ajustar»", async () => {
    permissions.granted = new Set(["settlements.update"]);
    const { user } = renderPage();
    await expand(user);
    expect(screen.queryByRole("button", { name: /^Ajustar/ })).not.toBeInTheDocument();
  });
});

describe("PayRunPage · vista previa", () => {
  it("una respuesta que llega tarde no pisa la del último importe", async () => {
    const slow = deferred<PayRunOperator>();
    api.previewPayRunOperator.mockImplementation(
      async (_period: string, id: string, _date: string, lines: PayRunLineAdjustment[]) =>
        lines[0]?.customItems?.[0]?.amount === 4 ? slow.promise : serverPreview(id, lines),
    );
    const { user } = renderPage();
    await expand(user);
    await openWeek(user, 0);
    await user.type(sheet().getByLabelText("Concepto"), "Estadía");
    await user.type(sheet().getByLabelText("Importe"), "4");
    await waitFor(() => expect(api.previewPayRunOperator).toHaveBeenCalledTimes(1));
    expect(result()).toHaveTextContent("Calculando…");
    expect(saveButton()).toBeDisabled();

    await user.type(sheet().getByLabelText("Importe"), "50");
    await waitFor(() => expect(result()).toHaveTextContent("$1,457.00"));
    await act(async () =>
      slow.resolve(operator("rogelio", "Rogelio Núñez", [line(0, 99_999)])),
    );
    expect(result()).toHaveTextContent("$1,457.00");
    expect(result()).not.toHaveTextContent("99,999");
  });

  it("si falla, no se guarda; «Reintentar» lo resuelve", async () => {
    api.previewPayRunOperator.mockRejectedValueOnce(new Error("sin red"));
    const { user } = renderPage();
    await expand(user);
    await openWeek(user, 0);
    await user.type(sheet().getByLabelText("Concepto"), "Estadía");
    await user.click(sheet().getByLabelText("Importe"));
    await user.paste("450");
    const error = await sheet().findByTestId("pay-run-adjust-error");
    expect(saveButton()).toBeDisabled();
    await user.click(within(error).getByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(result()).toHaveTextContent("$1,457.00"));
  });

  it("una resta que no cabe se explica en la hoja", async () => {
    api.previewPayRunOperator.mockRejectedValue(
      new ApiError("x", 422, "SETTLEMENT_DEDUCTIONS_EXCEED_GROSS"),
    );
    const { user } = renderPage();
    await expand(user);
    await openWeek(user, 0);
    await user.type(sheet().getByLabelText("Concepto"), "Daño");
    await user.type(sheet().getByLabelText("Importe"), "9");
    expect(await sheet().findByText("La resta no cabe")).toBeInTheDocument();
  });

  it("si el recálculo falla tras recargar el corte, el operador no se envía", async () => {
    const { user, queryClient } = renderPage();
    await expand(user);
    await addBonus(user, 0);
    api.previewPayRunOperator.mockRejectedValue(new Error("sin red"));
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey: settlementsQueryKeys.payRuns() });
    });
    expect(await screen.findByText("Ajuste sin calcular")).toBeInTheDocument();
    await submit(user, "Enviar 1 pago a autorización");
    await waitFor(() => expect(api.createFromPayRun).toHaveBeenCalled());
    expect(lastPayload().employeeIds).toEqual(["luis"]);
    expect(lastPayload()).not.toHaveProperty("lineAdjustments");
  });
});

describe("PayRunPage · sacar semanas", () => {
  it("la semana sacada no se envía como revisada y el anticipo pasa a la anterior", async () => {
    const open = { code: "open_advance", message: "abierto" } as const;
    operators = [
      operator("rogelio", "Rogelio Núñez", [
        line(0, 1000),
        line(1, 2000, { warnings: [open] }),
        line(2, 3000, { warnings: [open] }),
      ], 800),
    ];
    const advance = {
      id: "adv", folio: "ANT-1", employeeId: "rogelio", balanceRemaining: 800, availableBalance: 800,
      reservedAmount: 0, status: "disbursed", createdAt: "2026-11-01",
    } as DriverAdvance;
    api.listAdvances.mockImplementation(async ({ status }: { status: string }) => {
      const data = status === "disbursed" ? [advance] : [];
      return { data, pagination: { page: 1, limit: 100, total: data.length, totalPages: 1 } };
    });
    const { user } = renderPage();
    await expand(user);
    await openWeek(user, 2);
    await user.click(sheet().getByRole("checkbox"));
    await waitFor(() =>
      expect(result()).toHaveTextContent("23 – 29 nov: de $2,000.00 a $1,200.00"),
    );
    await save(user);

    expect(within(row("Rogelio Núñez")).getByText("$2,200.00")).toBeInTheDocument();
    expect(screen.getByText("Fuera de este corte · sigue en «Por armar»")).toBeInTheDocument();
    await submit(user, "Enviar 2 pagos a autorización");
    await waitFor(() => expect(api.createFromPayRun).toHaveBeenCalled());
    expect(lastPayload().lineAdjustments).toEqual([
      { employeeId: "rogelio", ...WEEKS[2], exclude: true },
    ]);
    expect(lastPayload().reviewedPayments).toHaveLength(2);
    expect(lastPayload().advancesToApply).toEqual([
      { employeeId: "rogelio", advanceId: "adv", amountToDeduct: 800 },
    ]);
  });

  it("sin ninguna semana, el operador queda fuera y no se envía; se puede volver a incluir", async () => {
    const { user } = renderPage();
    await expand(user);
    await removeWeek(user, 0);
    await removeWeek(user, 1);
    await openWeek(user, 2);
    await user.click(sheet().getByRole("checkbox"));
    await waitFor(() => expect(result()).toHaveTextContent("Rogelio no entra a este corte."));
    await save(user);

    expect(within(row("Rogelio Núñez")).getByText(/Quitaste todos sus pagos/)).toBeInTheDocument();
    await submit(user, "Enviar 1 pago a autorización");
    await waitFor(() => expect(api.createFromPayRun).toHaveBeenCalled());
    expect(lastPayload().employeeIds).toEqual(["luis"]);
    expect(lastPayload()).not.toHaveProperty("lineAdjustments");

    await user.click(button("Volver a incluir"));
    expect(within(row("Rogelio Núñez")).getByText("$6,000.00")).toBeInTheDocument();
  });

  it("después de enviar, la semana sacada sigue fuera y ya no avisa al salir", async () => {
    const { user } = renderPage();
    await expand(user);
    await removeWeek(user, 0);
    api.createFromPayRun.mockImplementation(async () => {
      const paid = (id: string, week: number) => ({
        employeeId: id, ...WEEKS[week]!, settlementId: `${id}-${week}`, settlementNumber: "LIQ",
        status: "pending_approval" as const, netAmount: 1,
      });
      const folio = (item: PayRunLine, id: string): PayRunLine => ({
        ...item, settlementId: id, status: "pending_approval", effect: "created",
      });
      operators = [
        operator("rogelio", "Rogelio Núñez", [line(0, 1000), folio(line(1, 2000), "r1"), folio(line(2, 3000), "r2")]),
        operator("luis", "Luis Chi", [folio(line(2, 500), "l2")]),
      ];
      return { ...written, created: [paid("rogelio", 1), paid("rogelio", 2), paid("luis", 2)] };
    });
    await submit(user, "Enviar 3 pagos a autorización");
    await waitFor(() =>
      expect(screen.queryByTestId("pay-run-adjustments-pending")).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: /^Enviar \d/ })).not.toBeInTheDocument(),
    );
    expect(screen.getByText("Fuera de este corte · sigue en «Por armar»")).toBeInTheDocument();
    expect(screen.queryByTestId("pay-run-adjustments-dropped")).not.toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Pagos a operadores" }));
    expect(await screen.findByText("Otra página")).toBeInTheDocument();
  });
});

describe("PayRunPage · corte ya enviado con una semana fuera (H2)", () => {
  const folio = (item: PayRunLine, id: string): PayRunLine => ({
    ...item,
    settlementId: id,
    settlementNumber: id,
    status: "pending_approval",
    payRunDate: "2026-12-07",
    effect: "created",
  });
  beforeEach(() => {
    operators = [
      operator("rogelio", "Rogelio Núñez", [line(0, 1000), folio(line(1, 2000), "r1"), folio(line(2, 3000), "r2")]),
      operator("luis", "Luis Chi", [folio(line(2, 500), "l2")]),
    ];
    api.getPayRun.mockImplementation(async () => ({
      ...detail(),
      actions: { ...detail().actions, approve: { allowed: true, reason: null } },
    }));
  });

  it("al reabrir ofrece «Autorizar» primero y autoriza solo lo enviado", async () => {
    api.batchApproveSettlements.mockResolvedValue({ processed: ["r1", "r2", "l2"], omitted: [] });
    const { user } = renderPage();
    const approve = await screen.findByRole("button", { name: "Autorizar 3 pagos" });
    const send = button("Enviar 1 pago a autorización");
    expect(approve.compareDocumentPosition(send)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await user.click(approve);
    await waitFor(() => expect(api.batchApproveSettlements).toHaveBeenCalledTimes(1));
    expect(JSON.stringify(api.batchApproveSettlements.mock.calls[0])).toContain('["r1","r2","l2"]');
    expect(api.createFromPayRun).not.toHaveBeenCalled();
  });

  it("enviar o guardar la semana que se quedó fuera pide confirmar y dice cuál es", async () => {
    const { user } = renderPage();
    await screen.findByRole("button", { name: "Autorizar 3 pagos" });
    await submit(user, "Enviar 1 pago a autorización");
    const dialog = await screen.findByRole("dialog", { name: "¿Enviar el pago que se quedó fuera?" });
    expect(dialog).toHaveTextContent("Rogelio Núñez · 16 – 22 nov");
    expect(dialog).toHaveTextContent("$1,000.00");
    await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(api.createFromPayRun).not.toHaveBeenCalled();

    await submit(user, "Guardar como borradores");
    const drafts = await screen.findByRole("dialog", { name: "¿Guardar el pago que se quedó fuera?" });
    await user.click(within(drafts).getByRole("button", { name: "Guardar como borradores" }));
    await waitFor(() => expect(api.createFromPayRun).toHaveBeenCalledTimes(1));
    expect(lastPayload()).toMatchObject({ employeeIds: ["rogelio"], submitForApproval: false });
  });

  it("si el corte se recarga solo con otro pago, la confirmación no deja enviarlo", async () => {
    const { user, queryClient } = renderPage();
    await screen.findByRole("button", { name: "Autorizar 3 pagos" });
    await submit(user, "Enviar 1 pago a autorización");
    await screen.findByRole("dialog", { name: "¿Enviar el pago que se quedó fuera?" });
    operators = [...operators, operator("ana", "Ana Pech", [line(2, 9000)])];
    await act(() => queryClient.refetchQueries({ queryKey: settlementsQueryKeys.all }));

    const dialog = within(await screen.findByRole("dialog"));
    expect(await dialog.findByText(/El corte cambió desde que lo abriste/)).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Enviar 2 pagos a autorización" })).toBeDisabled();
    await user.click(dialog.getByRole("button", { name: "Revisar el corte" }));
    expect(await screen.findByTestId("pay-run-changed-notice")).toBeInTheDocument();
    expect(api.createFromPayRun).not.toHaveBeenCalled();

    // Ya revisado, se puede volver a abrir y enviar.
    await submit(user, "Enviar 2 pagos a autorización");
    const again = await screen.findByRole("dialog", { name: "¿Enviar los 2 pagos que se quedaron fuera?" });
    expect(again).toHaveTextContent("Ana Pech");
    await user.click(within(again).getByRole("button", { name: "Enviar 2 pagos a autorización" }));
    await waitFor(() => expect(api.createFromPayRun).toHaveBeenCalledTimes(1));
    expect(lastPayload().employeeIds).toEqual(["rogelio", "ana"]);
  });

  it("quien no autoriza solo ve «Enviar», también con confirmación", async () => {
    api.getPayRun.mockImplementation(async () => detail());
    const { user } = renderPage();
    await screen.findByRole("button", { name: "Enviar 1 pago a autorización" });
    await submit(user, "Enviar 1 pago a autorización");
    expect(screen.queryByRole("button", { name: /^Autorizar/ })).not.toBeInTheDocument();
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Enviar 1 pago a autorización" }));
    await waitFor(() => expect(api.createFromPayRun).toHaveBeenCalledTimes(1));
    expect(lastPayload().submitForApproval).toBe(true);
  });

  it("H6: con un solo pago la nota va en singular", async () => {
    renderPage();
    expect(await screen.findByText(/va a «En autorización»/)).not.toHaveTextContent("los 1");
  });
});

describe("PayRunPage · 409 y salida", () => {
  it("409 PAY_RUN_CHANGED: recarga, conserva lo que aplica y quita lo que ya tiene folio", async () => {
    const { user } = renderPage();
    await expand(user);
    await addBonus(user, 0);
    await removeWeek(user, 1);
    api.createFromPayRun.mockImplementationOnce(async () => {
      operators = [
        operator("rogelio", "Rogelio Núñez", [
          line(0, 1000, { settlementId: "s", status: "draft", effect: "created" }),
          line(1, 2000),
          line(2, 3000),
        ]),
        luis(),
      ];
      throw new ApiError("El corte cambió", 409, "PAY_RUN_CHANGED");
    });
    await submit(user, "Enviar 3 pagos a autorización");
    expect(await screen.findByTestId("pay-run-changed-notice")).toHaveTextContent(
      "Tus ajustes se conservan",
    );
    expect(await screen.findByTestId("pay-run-adjustments-dropped")).toHaveTextContent(
      "Quitamos 1 ajuste",
    );
    expect(api.createFromPayRun).toHaveBeenCalledTimes(1);

    await submit(user, "Enviar 2 pagos a autorización");
    await waitFor(() => expect(api.createFromPayRun).toHaveBeenCalledTimes(2));
    expect(lastPayload().lineAdjustments).toEqual([
      { employeeId: "rogelio", ...WEEKS[1], exclude: true },
    ]);
    const keys = api.createFromPayRun.mock.calls.map((call) => call[2]);
    expect(keys[0]).not.toBe(keys[1]);
  });

  it("con ajustes sin enviar avisa al salir, y se puede seguir o salir", async () => {
    const { user } = renderPage();
    await expand(user);
    await addBonus(user, 0);
    await user.click(screen.getByRole("link", { name: "Pagos a operadores" }));
    const dialog = await screen.findByRole("alertdialog", { name: "¿Salir sin enviar los ajustes?" });
    await user.click(within(dialog).getByRole("button", { name: "Seguir en el corte" }));
    expect(within(row("Rogelio Núñez")).getByText("$6,457.00")).toBeInTheDocument();

    await user.click(screen.getByRole("link", { name: "Pagos a operadores" }));
    await user.click(await screen.findByRole("button", { name: "Salir sin enviar" }));
    expect(await screen.findByText("Otra página")).toBeInTheDocument();
  });
});
