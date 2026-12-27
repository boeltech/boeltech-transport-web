/**
 * QA-37 / QA-38 en la página con los hooks reales: solo se simula el API. Sin «Pagos en
 * el sistema desde» no se crean atrasos, y los ajustes sin cargar no se pueden guardar.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import { renderWithProviders } from "@/test/renderWithProviders";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { PAY_RUN_ROUTE_PATTERN } from "../../application/settlementsRoutes";
import { settlementsQueryKeys } from "../../domain";
import type { SettlementPaySchedule } from "../../domain/entities";
import type { PayRunDetail, PayRunLine, PayRunOperator } from "../../domain/payRun";
import { EMPTY_PAY_RUN_TEMPLATE } from "../../domain/payRun";
import PayRunPage from "./PayRunPage";

const { permissions, api } = vi.hoisted(() => ({
  permissions: { granted: new Set<string>() },
  api: {
    getPayRun: vi.fn(),
    getSettings: vi.fn(),
    updatePaySchedule: vi.fn(),
    createFromPayRun: vi.fn(),
    reviewAndPayPayRun: vi.fn(),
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

vi.mock("../../infrastructure/settlementsApi", () => ({ settlementsApi: api }));

const compensation = vi.hoisted(() => ({
  cancelScheduledAssignment: vi.fn(),
  batchCreateAssignments: vi.fn(),
}));
vi.mock("@features/compensation/infrastructure/compensationApi", () => ({
  compensationApi: compensation,
}));
/** Solo el guardado de «Reemplazar el programado», con las mutaciones reales. */
vi.mock("@features/compensation/presentation/components/tariff-change/ChangeTariffSheet", async () => {
  const hooks = await import("@features/compensation/application/hooks/useAssignments");
  return {
    ChangeTariffSheet: function TariffSheetStub({ onDone }: { onDone?: () => void }) {
      const cancel = hooks.useCancelScheduledAssignment({ beforeReplace: true });
      const create = hooks.useBatchCreateTemplateAssignments();
      const save = async () => {
        await cancel.mutateAsync({ id: "prog-1" });
        await create.mutateAsync({
          templateId: "tpl-1",
          employeeIds: ["raul"],
          effectiveFrom: "2026-11-16",
        });
        onDone?.();
      };
      return <button onClick={() => void save()}>Guardar tarifa</button>;
    },
  };
});

const SCHEDULE: SettlementPaySchedule = {
  payWeekdayWeekly: 5,
  payOffsetDaysBiweekly: 2,
  payOffsetDaysMonthly: null,
  perTripPayRun: "biweekly",
  payRunsStartDate: null,
};
let schedule: SettlementPaySchedule;

/** Doce quincenas, de junio a noviembre de 2026; la última es la del corte. */
const QUINCENAS = Array.from({ length: 12 }, (_, index) => {
  const month = 6 + Math.floor(index / 2);
  const mm = String(month).padStart(2, "0");
  const lastDay = new Date(Date.UTC(2026, month, 0)).getUTCDate();
  return index % 2 === 0
    ? { periodStart: `2026-${mm}-01`, periodEnd: `2026-${mm}-15` }
    : { periodStart: `2026-${mm}-16`, periodEnd: `2026-${mm}-${lastDay}` };
});

function lines(needsStartDate: boolean | undefined): PayRunLine[] {
  return QUINCENAS.map((period, index) => {
    const isArrears = index < QUINCENAS.length - 1;
    return {
      ...EMPTY_PAY_RUN_TEMPLATE,
      ...period,
      isArrears,
      settlementId: null,
      settlementNumber: null,
      status: null,
      payRunDate: null,
      estimatedNet: 6_000,
      estimatedGross: 6_000,
      suggestedAdvanceDeduction: null,
      tripIds: [],
      warnings: [],
      effect: "includable",
      primaryReason: null,
      ...(needsStartDate === undefined ? {} : { needsStartDate: needsStartDate && isArrears }),
    };
  });
}

function operator(rows: PayRunLine[], overrides: Partial<PayRunOperator> = {}): PayRunOperator {
  return {
    ...EMPTY_PAY_RUN_TEMPLATE,
    employeeId: "raul",
    employeeFullName: "Raúl Dzib",
    employmentType: "employee",
    salaryType: "biweekly",
    paymentMethod: "bank_transfer",
    group: "ready",
    lines: rows,
    arrearsPeriods: rows.filter((row) => row.isArrears).length,
    estimatedNet: rows.length * 6_000,
    suggestedAdvanceDeduction: 0,
    warnings: [],
    primaryReason: null,
    ...overrides,
  };
}

function run(operators: PayRunOperator[], overrides: Partial<PayRunDetail> = {}): PayRunDetail {
  return {
    salaryPeriod: "biweekly",
    payDate: "2026-12-02",
    payDateSource: "configured",
    currentPeriod: { periodStart: "2026-11-16", periodEnd: "2026-11-30" },
    daysToPay: -3,
    operatorsCount: operators.length,
    attentionCount: 0,
    estimatedTotal: 0,
    state: "to_review",
    nextPayDate: "2026-12-17",
    groups: {
      attention: operators.filter((op) => op.group === "attention"),
      ready: operators.filter((op) => op.group === "ready"),
      excluded: [],
    },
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
    payRunsStartDate: null,
    ...overrides,
  };
}

/** Como el API: sin fecha manda todo marcado; con fecha, solo lo que termina después. */
const serverRun = (overrides: Partial<PayRunDetail> = {}) => {
  const date = schedule.payRunsStartDate;
  const rows = lines(date === null).filter((row) => !date || row.periodEnd >= date);
  return run([operator(rows)], { payRunsStartDate: date, ...overrides });
};
const SINGLE_STEP = {
  singleStep: { allowed: true, reason: null },
  submit: { allowed: true, reason: null },
  approve: { allowed: false, reason: null },
  disburse: { allowed: false, reason: null },
} as const;

const NOTICE =
  "Este corte trae 11 pagos atrasados por $66,000.00. Antes de crearlos, indica desde qué fecha pagas en Tlamx, para no pagar dos veces.";
const ASK = "Pide a un administrador o contador que la ponga.";

function renderPage(search = "", options: Parameters<typeof renderWithProviders>[1] = {}) {
  renderWithProviders(<PayRunPage />, {
    route: `/finance/operator-payments/runs/biweekly${search}`,
    path: PAY_RUN_ROUTE_PATTERN,
    dataRouter: true,
    ...options,
  });
  return userEvent.setup();
}
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const notice = () => screen.findByTestId("pay-run-start-date-notice");
const sheet = () => within(screen.getByTestId("pay-run-schedule-sheet"));
const dateField = () => sheet().findByLabelText("Pagos en el sistema desde");

beforeEach(() => {
  vi.resetAllMocks();
  permissions.granted = new Set(["settlements.update", "settlements.create"]);
  schedule = SCHEDULE;
  api.getPayRun.mockImplementation(async () => serverRun());
  api.getSettings.mockImplementation(async () => ({ paySchedule: schedule }));
  api.updatePaySchedule.mockImplementation(async (next: SettlementPaySchedule) => {
    schedule = next;
  });
  const written = { created: [], existing: [], omitted: [], readyToRegister: [], idempotentReplay: false };
  api.createFromPayRun.mockResolvedValue(written);
  api.reviewAndPayPayRun.mockResolvedValue(written);
});

describe("PayRunPage · QA-37: aviso y bloqueo", () => {
  it("CA-2: avisa 11 pagos por $66,000.00 y deshabilita enviar y borradores con su motivo", async () => {
    const user = renderPage();
    expect(await notice()).toHaveTextContent(NOTICE);
    const submit = button("Enviar 12 pagos a autorización");
    const drafts = button("Guardar como borradores");
    expect(submit).toBeDisabled();
    expect(drafts).toBeDisabled();

    await user.hover(drafts.parentElement!);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Falta la fecha desde la que pagas en Tlamx.",
    );
  });

  it("CA-2: también deshabilita «Armar y pagar»", async () => {
    api.getPayRun.mockImplementation(async () => serverRun({ actions: SINGLE_STEP }));
    renderPage();
    await notice();
    expect(button("Armar y pagar 12 pagos")).toBeDisabled();
  });

  it("CA-1: sin atrasos no hay aviso ni bloqueo", async () => {
    api.getPayRun.mockImplementation(async () => run([operator(lines(true).slice(-1))]));
    renderPage();
    expect(await screen.findByRole("button", { name: "Enviar 1 pago a autorización" })).toBeEnabled();
    expect(screen.queryByTestId("pay-run-start-date-notice")).not.toBeInTheDocument();
  });

  it("con un API anterior (campos ausentes) no avisa ni bloquea", async () => {
    api.getPayRun.mockImplementation(async () =>
      run([operator(lines(undefined))], { payRunsStartDate: undefined }),
    );
    renderPage();
    expect(await screen.findByRole("button", { name: "Enviar 12 pagos a autorización" })).toBeEnabled();
    expect(screen.queryByTestId("pay-run-start-date-notice")).not.toBeInTheDocument();
  });

  it("atrasos solo en «Revisa»: avisa sin bloquear; al confirmar viajes, bloquea", async () => {
    const warning = { code: "missing_ack_zero_km", message: "sin km" } as const;
    const pending = operator(
      lines(true).map((row) => ({
        ...row,
        effect: "blocking" as const,
        primaryReason: warning.code,
        warnings: [warning],
      })),
      { group: "attention", primaryReason: warning.code },
    );
    const current = operator(lines(true).slice(-1), { employeeId: "luis", employeeFullName: "Luis Chi" });
    api.getPayRun.mockImplementation(async () => run([pending, current]));
    const user = renderPage();
    await notice();
    expect(button("Enviar 1 pago a autorización")).toBeEnabled();

    await user.click(button("Confirmar km"));
    expect(button("Enviar 13 pagos a autorización")).toBeDisabled();
  });

  it("CA-10: el gerente pone la fecha y no crea; sin permiso, solo la frase", async () => {
    permissions.granted = new Set(["settlements.update"]);
    renderPage();
    expect(await notice()).not.toHaveTextContent(ASK);
    expect(button("Poner la fecha")).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Guardar como borradores" })).not.toBeInTheDocument();
  });

  it("CA-10: sin permiso de configurar no hay botón", async () => {
    permissions.granted = new Set(["settlements.create"]);
    renderPage();
    expect(await notice()).toHaveTextContent(`${NOTICE} ${ASK}`);
    expect(screen.queryByRole("button", { name: "Poner la fecha" })).not.toBeInTheDocument();
  });

  it("si toca también «Sin día de pago configurado», solo se ve el de la fecha", async () => {
    api.getPayRun.mockImplementation(async () => serverRun({ payDateSource: "period_end" }));
    renderPage();
    await notice();
    expect(screen.queryByTestId("pay-run-schedule-notice")).not.toBeInTheDocument();
  });

  it("si el API responde que falta la fecha, recarga el corte y muestra el aviso", async () => {
    let known = false;
    api.getPayRun.mockImplementation(async () =>
      known ? serverRun() : run([operator(lines(undefined))], { payRunsStartDate: undefined }),
    );
    api.createFromPayRun.mockImplementation(async () => {
      known = true;
      throw new ApiError("Falta la fecha", 422, "PAY_RUNS_START_DATE_REQUIRED");
    });
    const user = renderPage();
    await user.click(await screen.findByRole("button", { name: "Enviar 12 pagos a autorización" }));
    expect(await notice()).toHaveTextContent(NOTICE);
  });
});

describe("PayRunPage · QA-37: poner la fecha", () => {
  it("CA-4: la sugerencia llena sin guardar; al guardar queda una quincena y no se crea nada", async () => {
    const user = renderPage();
    await notice();
    await user.click(button("Poner la fecha"));
    expect(await dateField()).toHaveTextContent("Elegir fecha");

    await user.click(sheet().getByRole("button", { name: "Usar 16 nov 2026" }));
    expect(await dateField()).toHaveTextContent(/16 nov 2026/);
    expect(await dateField()).toHaveFocus();
    expect(sheet().getByText("Con esta fecha no entran pagos atrasados a este corte.")).toBeInTheDocument();
    expect(sheet().queryByText("Si este es tu primer corte en Tlamx:")).not.toBeInTheDocument();
    expect(api.updatePaySchedule).not.toHaveBeenCalled();

    await user.click(sheet().getByRole("button", { name: "Guardar" }));
    expect(await screen.findByRole("button", { name: "Enviar 1 pago a autorización" })).toBeEnabled();
    // CA-9: guardar solo la fecha conserva los días.
    expect(api.updatePaySchedule).toHaveBeenCalledWith({ ...SCHEDULE, payRunsStartDate: "2026-11-16" });
    expect(screen.queryByTestId("pay-run-start-date-notice")).not.toBeInTheDocument();
    expect(api.createFromPayRun).not.toHaveBeenCalled();
  });

  it("CA-5, CA-12: con teclado, 1 nov anticipa 1 pago por $6,000.00 asociado al campo", async () => {
    const user = renderPage();
    await notice();
    button("Poner la fecha").focus();
    await user.keyboard("{Enter}");
    await user.click(await sheet().findByRole("button", { name: /^Usar/ }));
    const field = await dateField();
    field.focus();
    await user.keyboard("{Enter}");
    screen.getByRole("button", { name: "1" }).focus();
    await user.keyboard("{Enter}");

    expect(field).toHaveTextContent(/01 nov 2026/);
    expect(field).toHaveAccessibleDescription(
      /Los periodos que terminaron antes de esta fecha.*Con esta fecha entra 1 pago atrasado por \$6,000\.00 a este corte\./,
    );
  });

  it("explica que una fecha posterior al periodo deja fuera el corte", async () => {
    const user = renderPage();
    await notice();
    await user.click(button("Poner la fecha"));
    await user.click(await sheet().findByRole("button", { name: /^Usar/ }));
    await user.click(await dateField());
    await user.click(button("Mes siguiente"));
    await user.click(button("1"));
    expect(
      sheet().getByText("El periodo de este corte (16 – 30 nov) termina antes de esa fecha: no se paga aquí."),
    ).toBeInTheDocument();
  });

  it("no deja enviar mientras el corte se recalcula, y usa otra llave", async () => {
    schedule = { ...SCHEDULE, payRunsStartDate: "2026-11-01" };
    api.createFromPayRun.mockRejectedValueOnce(new Error("sin red"));
    const user = renderPage();
    const submit = await screen.findByRole("button", { name: "Enviar 2 pagos a autorización" });
    await user.click(submit);

    await user.click(button("Más acciones de la corrida"));
    await user.click(await screen.findByRole("menuitem", { name: "Configurar días de pago" }));
    await user.click(await screen.findByLabelText("Pagos en el sistema desde"));
    await user.click(button("16"));
    expect(sheet().getByText("Los pagos ya creados no cambian.")).toBeInTheDocument();

    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    api.getPayRun.mockImplementation(async () => {
      await held;
      return serverRun();
    });
    await user.click(sheet().getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(screen.queryByTestId("pay-run-schedule-sheet")).not.toBeInTheDocument());
    expect(button("Enviar 2 pagos a autorización")).toBeDisabled();

    release();
    const recalculated = await screen.findByRole("button", { name: "Enviar 1 pago a autorización" });
    await waitFor(() => expect(recalculated).toBeEnabled());
    await user.click(recalculated);
    const keys = api.createFromPayRun.mock.calls.map((call) => call[2] as string);
    expect(keys).toHaveLength(2);
    expect(keys[0]).not.toBe(keys[1]);
  });

  it("QA-44: mover la fecha hacia atrás pide confirmar otra vez los km", async () => {
    schedule = { ...SCHEDULE, payRunsStartDate: "2026-11-16" };
    const warning = { code: "missing_ack_zero_km", message: "sin km" } as const;
    api.getPayRun.mockImplementation(async () => {
      const date = schedule.payRunsStartDate!;
      const rows = lines(false)
        .filter((row) => row.periodEnd >= date)
        .map((row) => ({
          ...row,
          effect: "blocking" as const,
          primaryReason: warning.code,
          warnings: [warning],
        }));
      return run([operator(rows, { group: "attention", primaryReason: warning.code })], {
        payRunsStartDate: date,
      });
    });
    const user = renderPage();
    await user.click(await screen.findByRole("button", { name: "Confirmar km" }));
    expect(button("Enviar 1 pago a autorización")).toBeEnabled();

    await user.click(button("Más acciones de la corrida"));
    await user.click(await screen.findByRole("menuitem", { name: "Configurar días de pago" }));
    await user.click(await screen.findByLabelText("Pagos en el sistema desde"));
    await user.click(button("1"));
    await user.click(sheet().getByRole("button", { name: "Guardar" }));
    await waitFor(() => expect(api.getPayRun).toHaveBeenCalledTimes(2));

    // La confirmación era de una quincena: no cubre la que reaparece.
    expect(await screen.findByRole("button", { name: "Confirmar km" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /^Enviar \d+ pagos? a autorización$/ })).not.toBeInTheDocument();

    await user.click(button("Confirmar km"));
    expect(await screen.findByRole("button", { name: "Enviar 2 pagos a autorización" })).toBeEnabled();
  });

  it("CA-9: cambiar solo un día conserva la fecha y quita la fecha vieja de la URL", async () => {
    schedule = { ...SCHEDULE, payRunsStartDate: "2026-11-01" };
    const user = renderPage("?pay_date=2026-12-02");
    await screen.findByRole("button", { name: "Enviar 2 pagos a autorización" });
    expect(api.getPayRun).toHaveBeenLastCalledWith("biweekly", "2026-12-02");

    await user.click(button("Más acciones de la corrida"));
    await user.click(await screen.findByRole("menuitem", { name: "Configurar días de pago" }));
    const days = await screen.findByLabelText("Quincenal: Días después del cierre");
    await user.clear(days);
    await user.type(days, "4");
    await user.click(sheet().getByRole("button", { name: "Guardar" }));

    await waitFor(() =>
      expect(api.updatePaySchedule).toHaveBeenCalledWith({ ...schedule, payOffsetDaysBiweekly: 4 }),
    );
    expect(schedule.payRunsStartDate).toBe("2026-11-01");
    await waitFor(() => expect(api.getPayRun).toHaveBeenLastCalledWith("biweekly", undefined));
  });
});

describe("PayRunPage · QA-37 H3: ajustes sin cargar", () => {
  const LOAD_FAILED = "No pudimos cargar los días de pago.";

  it("cargando no se puede guardar", async () => {
    api.getSettings.mockReturnValue(new Promise(() => {}));
    const user = renderPage();
    await notice();
    await user.click(button("Poner la fecha"));
    expect(await sheet().findByText("Cargando los días de pago…")).toBeInTheDocument();
    expect(sheet().queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument();
  });

  it("con error, aunque haya copia en caché, solo se puede reintentar", async () => {
    api.getSettings.mockRejectedValueOnce(new Error("sin red"));
    const queryClient = createTestQueryClient({ defaultOptions: { queries: { gcTime: 60_000 } } });
    queryClient.setQueryData(settlementsQueryKeys.settings(), { paySchedule: SCHEDULE });
    const user = renderPage("", { queryClient });
    await notice();
    await user.click(button("Poner la fecha"));

    expect(await sheet().findByText(LOAD_FAILED)).toBeInTheDocument();
    expect(sheet().queryByRole("button", { name: "Guardar" })).not.toBeInTheDocument();
    await user.click(sheet().getByRole("button", { name: "Reintentar" }));
    expect(await sheet().findByRole("button", { name: "Guardar" })).toBeInTheDocument();
    expect(api.updatePaySchedule).not.toHaveBeenCalled();
  });

  it("una respuesta sin los días de pago también es error", async () => {
    api.getSettings.mockResolvedValue({ paySchedule: null });
    const user = renderPage();
    await notice();
    await user.click(button("Poner la fecha"));
    expect(await sheet().findByText(LOAD_FAILED)).toBeInTheDocument();
  });

  it("un refresco posterior, aun con error, no borra lo escrito", async () => {
    const queryClient = createTestQueryClient();
    const user = renderPage("", { queryClient });
    await notice();
    await user.click(button("Poner la fecha"));
    await user.click(await sheet().findByRole("button", { name: /^Usar/ }));

    api.getSettings.mockRejectedValue(new Error("sin red"));
    await queryClient.refetchQueries({ queryKey: settlementsQueryKeys.settings() });
    expect(await dateField()).toHaveTextContent(/16 nov 2026/);
    expect(sheet().getByRole("button", { name: "Guardar" })).toBeEnabled();
  });
});

describe("PayRunPage · QA-41: el corte cambió desde que se abrió", () => {
  const CHANGED = "El corte cambió desde que lo abriste. Revísalo y vuelve a enviarlo.";
  const reviewed = (count: number) =>
    QUINCENAS.slice(-count).map((period) => ({ employeeId: "raul", ...period }));
  const calls = (mock: typeof api.createFromPayRun) =>
    mock.mock.calls.map(([, payload, key]) => ({
      reviewedPayments: (payload as { reviewedPayments: unknown }).reviewedPayments,
      key: key as string,
    }));
  /** Otra persona mueve la fecha hacia atrás: el corte pasa de 1 a 12 pagos. */
  const rejectOnce = (mock: typeof api.createFromPayRun) =>
    mock.mockImplementationOnce(async () => {
      schedule = { ...SCHEDULE, payRunsStartDate: "2026-06-01" };
      throw new ApiError("cambió", 409, "PAY_RUN_CHANGED", {
        salary_period: "biweekly",
        pay_date: "2026-12-02",
        operators_count: 1,
        payments_count: 11,
      });
    });

  beforeEach(() => {
    schedule = { ...SCHEDULE, payRunsStartDate: "2026-11-16" };
  });

  it.each([
    ["Guardar como borradores", false],
    ["Enviar 1 pago a autorización", true],
  ])("«%s» manda solo los pagos que cuenta el botón", async (name, submitForApproval) => {
    const withFolio = { ...lines(false)[9]!, settlementId: "s-1", settlementNumber: "PAG-1" };
    const excluded = { ...lines(false)[10]!, effect: "excluded" as const };
    api.getPayRun.mockImplementation(async () =>
      run([operator([withFolio, excluded, lines(false)[11]!])]),
    );
    const user = renderPage();
    await user.click(await screen.findByRole("button", { name }));
    await waitFor(() => expect(api.createFromPayRun).toHaveBeenCalledTimes(1));
    expect(api.createFromPayRun.mock.calls[0]![1]).toMatchObject({
      submitForApproval,
      employeeIds: ["raul"],
      reviewedPayments: reviewed(1),
    });
  });

  it("en la página: avisa, recarga una vez, no reenvía y el siguiente envío lleva los 12", async () => {
    rejectOnce(api.createFromPayRun);
    const user = renderPage();
    await user.click(await screen.findByRole("button", { name: "Enviar 1 pago a autorización" }));

    expect(await screen.findByTestId("pay-run-changed-notice")).toHaveTextContent(CHANGED);
    const submit = await screen.findByRole("button", { name: "Enviar 12 pagos a autorización" });
    await waitFor(() => expect(submit).toBeEnabled());
    expect(api.getPayRun).toHaveBeenCalledTimes(2);
    expect(api.createFromPayRun).toHaveBeenCalledTimes(1);

    await user.click(submit);
    await waitFor(() => expect(api.createFromPayRun).toHaveBeenCalledTimes(2));
    expect(screen.queryByTestId("pay-run-changed-notice")).not.toBeInTheDocument();
    const [first, second] = calls(api.createFromPayRun);
    expect(first!.reviewedPayments).toEqual(reviewed(1));
    expect(second!.reviewedPayments).toEqual(reviewed(12));
    expect(second!.key).not.toBe(first!.key);
  });

  it("borra las confirmaciones de viajes", async () => {
    const warning = { code: "missing_ack_zero_km", message: "sin km" } as const;
    const row = {
      ...lines(false)[11]!,
      effect: "blocking" as const,
      primaryReason: warning.code,
      warnings: [warning],
    };
    api.getPayRun.mockImplementation(async () =>
      run([operator([row], { group: "attention", primaryReason: warning.code })]),
    );
    rejectOnce(api.createFromPayRun);
    const user = renderPage();
    await user.click(await screen.findByRole("button", { name: "Confirmar km" }));
    await user.click(button("Enviar 1 pago a autorización"));
    await screen.findByTestId("pay-run-changed-notice");
    expect(await screen.findByRole("button", { name: "Confirmar km" })).toBeEnabled();
  });

  it("en el diálogo: no se confirma hasta cerrarlo y volver a abrirlo", async () => {
    api.getPayRun.mockImplementation(async () => serverRun({ actions: SINGLE_STEP }));
    rejectOnce(api.reviewAndPayPayRun);
    const user = renderPage();
    await user.click(await screen.findByRole("button", { name: "Armar y pagar 1 pago" }));
    await user.click(button("Armar y pasar a registrar"));

    const dialog = within(await screen.findByRole("dialog"));
    expect(await dialog.findByText(CHANGED)).toBeInTheDocument();
    await dialog.findByText(/12 pagos/);
    expect(dialog.getByRole("button", { name: "Armar y pasar a registrar" })).toBeDisabled();
    expect(api.getPayRun).toHaveBeenCalledTimes(2);
    expect(api.reviewAndPayPayRun).toHaveBeenCalledTimes(1);

    await user.click(dialog.getByRole("button", { name: "Revisar el corte" }));
    expect(await screen.findByTestId("pay-run-changed-notice")).toHaveTextContent(CHANGED);
    await user.click(button("Armar y pagar 12 pagos"));
    expect(screen.queryByText(CHANGED)).not.toBeInTheDocument();
    await user.click(button("Armar y pasar a registrar"));
    await waitFor(() => expect(api.reviewAndPayPayRun).toHaveBeenCalledTimes(2));
    const [first, second] = calls(api.reviewAndPayPayRun);
    expect(first!.reviewedPayments).toEqual(reviewed(1));
    expect(second!.reviewedPayments).toEqual(reviewed(12));
    expect(second!.key).not.toBe(first!.key);
  });

  /** Como en la red: la respuesta llega después de que la página atiende el guardado. */
  const respondLater = () =>
    api.getPayRun.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve));
      return serverRun();
    });

  /** Como al volver a la ventana: el corte se vuelve a pedir sin que nadie lo pida aquí. */
  const refetchAlone = (client: ReturnType<typeof createTestQueryClient>) =>
    act(() => client.refetchQueries({ queryKey: settlementsQueryKeys.all }));

  it("QA-51 · si el corte se recarga solo con pagos nuevos, el diálogo no deja confirmar", async () => {
    api.getPayRun.mockImplementation(async () => serverRun({ actions: SINGLE_STEP }));
    const queryClient = createTestQueryClient();
    const user = renderPage("", { queryClient });
    await user.click(await screen.findByRole("button", { name: "Armar y pagar 1 pago" }));
    schedule = { ...SCHEDULE, payRunsStartDate: "2026-06-01" };
    await refetchAlone(queryClient);

    const dialog = within(await screen.findByRole("dialog"));
    expect(await dialog.findByText(CHANGED)).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Armar y pasar a registrar" })).toBeDisabled();
    await user.click(dialog.getByRole("button", { name: "Revisar el corte" }));
    expect(await screen.findByTestId("pay-run-changed-notice")).toBeInTheDocument();
    expect(api.reviewAndPayPayRun).not.toHaveBeenCalled();
  });

  it("QA-51 · un viaje nuevo en un pago ya visto borra la confirmación de km", async () => {
    const warning = { code: "missing_ack_zero_km", message: "sin km" } as const;
    let tripIds = ["t-1"];
    api.getPayRun.mockImplementation(async () => {
      const row = {
        ...lines(false)[11]!,
        effect: "blocking" as const,
        primaryReason: warning.code,
        warnings: [warning],
        tripIds,
      };
      return run([operator([row], { group: "attention", primaryReason: warning.code })]);
    });
    const queryClient = createTestQueryClient();
    const user = renderPage("", { queryClient });
    await user.click(await screen.findByRole("button", { name: "Confirmar km" }));
    expect(button("Enviar 1 pago a autorización")).toBeEnabled();
    tripIds = ["t-1", "t-2"];
    await refetchAlone(queryClient);
    expect(await screen.findByRole("button", { name: "Confirmar km" })).toBeEnabled();
    expect(screen.getByTestId("pay-run-changed-notice")).toBeInTheDocument();
  });

  it("QA-51 · recargarse solo sin cambios, o con menos pagos, no avisa", async () => {
    schedule = { ...SCHEDULE, payRunsStartDate: "2026-06-01" };
    const queryClient = createTestQueryClient();
    renderPage("", { queryClient });
    await screen.findByRole("button", { name: "Enviar 12 pagos a autorización" });
    await refetchAlone(queryClient);
    schedule = { ...SCHEDULE, payRunsStartDate: "2026-11-16" };
    await refetchAlone(queryClient);
    await screen.findByRole("button", { name: "Enviar 1 pago a autorización" });
    expect(screen.queryByTestId("pay-run-changed-notice")).not.toBeInTheDocument();
  });

  it("QA-51 · los pagos que aparecen por guardar la fecha aquí no avisan", async () => {
    respondLater();
    const user = renderPage();
    await user.click(await screen.findByRole("button", { name: "Más acciones de la corrida" }));
    await user.click(await screen.findByRole("menuitem", { name: "Configurar días de pago" }));
    await user.click(await dateField());
    await user.click(button("1"));
    await user.click(sheet().getByRole("button", { name: "Guardar" }));
    await screen.findByRole("button", { name: "Enviar 2 pagos a autorización" });
    expect(screen.queryByTestId("pay-run-changed-notice")).not.toBeInTheDocument();
  });

  it("QA-56 · otro guardado de la persona, ajeno al corte, no tapa los pagos nuevos", async () => {
    api.getPayRun.mockImplementation(async () => serverRun({ actions: SINGLE_STEP }));
    const queryClient = createTestQueryClient();
    const user = renderPage("", { queryClient });
    await user.click(await screen.findByRole("button", { name: "Armar y pagar 1 pago" }));
    // P. ej. marcar una notificación como leída.
    await act(() =>
      queryClient
        .getMutationCache()
        .build(queryClient, { mutationFn: async () => "ok" })
        .execute(undefined),
    );
    schedule = { ...SCHEDULE, payRunsStartDate: "2026-06-01" };
    await refetchAlone(queryClient);
    const dialog = within(await screen.findByRole("dialog"));
    expect(await dialog.findByText(CHANGED)).toBeInTheDocument();
    expect(dialog.getByRole("button", { name: "Armar y pasar a registrar" })).toBeDisabled();
  });

  it("QA-56 · si otra persona cambia el día de pago, avisa aunque los pagos sean los mismos", async () => {
    const queryClient = createTestQueryClient();
    renderPage("", { queryClient });
    await screen.findByRole("button", { name: "Enviar 1 pago a autorización" });
    api.getPayRun.mockImplementation(async () => serverRun({ payDate: "2026-12-04" }));
    await refetchAlone(queryClient);
    expect(await screen.findByTestId("pay-run-changed-notice")).toHaveTextContent(CHANGED);
  });

  it("QA-56 · con la copia en caché no se envía hasta que llega la primera respuesta", async () => {
    const queryClient = createTestQueryClient({ defaultOptions: { queries: { gcTime: 60_000 } } });
    queryClient.setQueryData(settlementsQueryKeys.payRun("biweekly", undefined), serverRun());
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    api.getPayRun.mockImplementation(async () => {
      await held;
      return serverRun();
    });
    schedule = { ...SCHEDULE, payRunsStartDate: "2026-06-01" };
    renderPage("", { queryClient });
    expect(await screen.findByRole("button", { name: "Enviar 1 pago a autorización" })).toBeDisabled();
    expect(button("Guardar como borradores")).toBeDisabled();
    release();
    expect(await screen.findByRole("button", { name: "Enviar 12 pagos a autorización" })).toBeEnabled();
  });

  it("QA-64 · reemplazar la tarifa programada desde el corte lo recarga sin aviso falso", async () => {
    let scheduled = true;
    let assigned = false;
    const beto = operator([lines(false)[11]!], { employeeId: "beto", employeeFullName: "Beto Uc" });
    const km = { code: "missing_ack_zero_km", message: "sin km" } as const;
    const ana = operator(
      [{ ...lines(false)[11]!, effect: "blocking", primaryReason: km.code, warnings: [km], tripIds: ["t-1"] }],
      { employeeId: "ana", employeeFullName: "Ana Poot", group: "attention", primaryReason: km.code },
    );
    api.getPayRun.mockImplementation(async () => {
      // Al cancelar la programada, la anterior vuelve a cubrir otra quincena.
      const rows = lines(false).slice(assigned ? 10 : 11);
      const raul = assigned
        ? operator(rows)
        : operator(
            scheduled
              ? [{ ...rows[0]!, effect: "excluded", primaryReason: "no_payable_template" }]
              : rows,
            { group: "attention", primaryReason: "no_payable_template" },
          );
      await new Promise((resolve) => setTimeout(resolve));
      return run([raul, beto, ana]);
    });
    compensation.cancelScheduledAssignment.mockImplementation(async () => {
      scheduled = false;
    });
    compensation.batchCreateAssignments.mockImplementation(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
      assigned = true;
      return { createdCount: 1, skippedCount: 0, conflicts: [] };
    });
    const user = renderPage();
    await user.click(await screen.findByRole("button", { name: "Confirmar km" }));
    await user.click(button("Asignar tarifa"));
    await user.click(await screen.findByRole("button", { name: "Guardar tarifa" }));

    // Raúl 2, Beto 1 y Ana 1: la confirmación de km de Ana se conserva.
    expect(
      await screen.findByRole("button", { name: "Enviar 4 pagos a autorización" }),
    ).toBeEnabled();
    expect(screen.queryByTestId("pay-run-changed-notice")).not.toBeInTheDocument();
    // Apertura, la de la mutación y la que ya pedía la página, que descarta la anterior.
    expect(api.getPayRun).toHaveBeenCalledTimes(3);
  });

  it("QA-56 · tras un cambio propio, el siguiente cambio ajeno sí avisa", async () => {
    respondLater();
    const queryClient = createTestQueryClient();
    const user = renderPage("", { queryClient });
    await user.click(await screen.findByRole("button", { name: "Más acciones de la corrida" }));
    await user.click(await screen.findByRole("menuitem", { name: "Configurar días de pago" }));
    await user.click(await dateField());
    await user.click(button("1"));
    await user.click(sheet().getByRole("button", { name: "Guardar" }));
    await screen.findByRole("button", { name: "Enviar 2 pagos a autorización" });
    expect(screen.queryByTestId("pay-run-changed-notice")).not.toBeInTheDocument();
    schedule = { ...SCHEDULE, payRunsStartDate: "2026-06-01" };
    await refetchAlone(queryClient);
    expect(await screen.findByTestId("pay-run-changed-notice")).toBeInTheDocument();
  });

  it("otro error del diálogo se ve como antes y deja reintentar", async () => {
    api.getPayRun.mockImplementation(async () => serverRun({ actions: SINGLE_STEP }));
    api.reviewAndPayPayRun.mockRejectedValueOnce(new ApiError("Sin permiso", 403, "FORBIDDEN"));
    const user = renderPage();
    await user.click(await screen.findByRole("button", { name: "Armar y pagar 1 pago" }));
    await user.click(button("Armar y pasar a registrar"));
    expect(await screen.findByText("No se pudo armar y pagar el corte")).toBeInTheDocument();
    expect(screen.queryByText(CHANGED)).not.toBeInTheDocument();
    expect(button("Armar y pasar a registrar")).toBeEnabled();
    expect(button("Cancelar")).toBeInTheDocument();
  });
});

describe("PayRunPage · QA-43: viajes anteriores a la fecha", () => {
  const person = (index: number, employmentType = "permanent") => ({
    employeeId: `op-${index}`,
    employeeFullName: `Operador ${index}`,
    employmentType,
  });
  const tripsNotice = () => screen.findByTestId("pay-run-trips-before-start");

  beforeEach(() => {
    schedule = { ...SCHEDULE, payRunsStartDate: "2026-11-16" };
  });

  it("avisa sin cambiar los pagos y enlaza a cada operador en Pagos", async () => {
    api.getPayRun.mockImplementation(async () =>
      serverRun({
        tripsBeforeStartDate: { tripsCount: 1, operators: [person(1), person(2, "contractor")] },
      }),
    );
    renderPage();
    expect(await tripsNotice()).toHaveTextContent(
      "Hay 1 viaje completado sin pagar de un periodo anterior al 16 nov 2026, desde cuando pagas en Tlamx. No entra a este corte.",
    );
    expect(screen.getByRole("link", { name: "Operador 1" })).toHaveAttribute(
      "href",
      "/finance/operator-payments?bucket=pending&search=Operador+1",
    );
    expect(screen.getByRole("link", { name: "Operador 2" })).toHaveAttribute(
      "href",
      "/finance/operator-payments?bucket=pending&search=Operador+2&includeContractors=true",
    );
    expect(button("Enviar 1 pago a autorización")).toBeEnabled();
  });

  it("con más de 5 operadores muestra el resto a pedido", async () => {
    api.getPayRun.mockImplementation(async () =>
      serverRun({
        tripsBeforeStartDate: { tripsCount: 9, operators: [1, 2, 3, 4, 5, 6, 7].map((n) => person(n)) },
      }),
    );
    const user = renderPage();
    const alert = within(await tripsNotice());
    expect(alert.getByText(/^Hay 9 viajes completados sin pagar de periodos anteriores/)).toBeInTheDocument();
    expect(alert.getAllByRole("link")).toHaveLength(5);
    await user.click(alert.getByRole("button", { name: "Ver los 2 restantes" }));
    expect(alert.getAllByRole("link")).toHaveLength(7);
  });

  it.each([null, undefined])("con %s no hay aviso", async (tripsBeforeStartDate) => {
    api.getPayRun.mockImplementation(async () => serverRun({ tripsBeforeStartDate }));
    renderPage();
    await screen.findByRole("button", { name: "Enviar 1 pago a autorización" });
    expect(screen.queryByTestId("pay-run-trips-before-start")).not.toBeInTheDocument();
  });
});

describe("PayRunPage · QA-38 en «Armar y pagar el corte»", () => {
  it.each([
    [1, "1 operador tiene periodos más antiguos que no caben en este corte. Aparecen cuando pagues estos."],
    [2, "2 operadores tienen periodos más antiguos que no caben en este corte. Aparecen cuando pagues estos."],
    [0, null],
  ])("%i operadores con periodos fuera del tope", async (count, text) => {
    const operators = [0, 1].map((index) =>
      operator(lines(false).slice(-1), {
        employeeId: `op-${index}`,
        warnings: index < count ? [{ code: "too_many_pending_periods", message: "fuera" }] : [],
      }),
    );
    api.getPayRun.mockImplementation(async () => run(operators, { actions: SINGLE_STEP }));
    const user = renderPage();
    await user.click(await screen.findByRole("button", { name: "Armar y pagar 2 pagos" }));
    const dialog = within(await screen.findByRole("dialog"));
    if (text) expect(dialog.getByText(text)).toBeInTheDocument();
    else expect(dialog.queryByText(/periodos más antiguos/)).not.toBeInTheDocument();
  });
});
