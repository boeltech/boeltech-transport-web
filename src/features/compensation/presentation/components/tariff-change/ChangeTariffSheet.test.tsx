import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { focusManager, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import { compensationApi } from "../../../infrastructure/compensationApi";
import { ChangeTariffSheet, type ChangeTariffOperator } from "./ChangeTariffSheet";

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: toastMock }),
}));

vi.mock("@tanstack/react-query", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-query")>();
  return {
    ...actual,
    useQueries: (options: unknown) => useQueriesMock(options),
  };
});

vi.mock("../../../infrastructure/compensationApi", () => ({
  compensationApi: {
    previewBatchAssignments: vi.fn(),
  },
}));

vi.mock("./TariffTimelineBar", () => ({
  TariffTimelineBar: () => null,
}));

const {
  emptyTemplates,
  templatesQueryMock,
  templatesErrorMock,
  refetchMock,
  probeMock,
  probePlaceholderMock,
  probeErrorMock,
  probeRefetchMock,
  useQueriesMock,
  createMock,
  toastMock,
} = vi.hoisted(() => {
  const emptyTemplates = { data: [] as unknown[], pagination: { total: 0 } };
  return {
    emptyTemplates,
    templatesErrorMock: vi.fn(() => false),
    refetchMock: vi.fn(),
    probePlaceholderMock: vi.fn(() => false),
    probeErrorMock: vi.fn(() => false),
    probeRefetchMock: vi.fn(),
    useQueriesMock: vi.fn((_options: unknown): unknown[] => []),
    createMock: vi.fn(),
    toastMock: vi.fn(),
    probeMock: vi.fn((_payload?: { templateId: string } | null): unknown => undefined),
    templatesQueryMock: vi.fn(
      (_params?: Record<string, unknown>): typeof emptyTemplates | undefined => emptyTemplates,
    ),
  };
});

vi.mock("../../../application/hooks", () => ({
  useCompensationTemplates: (params?: Record<string, unknown>) => ({
    data: templatesQueryMock(params),
    isLoading: false,
    isError: templatesErrorMock(),
    isFetching: false,
    refetch: refetchMock,
  }),
  useBatchAssignmentPreview: (payload?: { templateId: string } | null) => ({
    data: probeMock(payload),
    isPlaceholderData: probePlaceholderMock(),
    isFetching: false,
    isSuccess: false,
    isError: probeErrorMock(),
    refetch: probeRefetchMock,
  }),
  useBatchCreateTemplateAssignments: () => ({
    mutateAsync: createMock,
    isPending: false,
  }),
}));

/**
 * El test de OperatorPaymentsOperatorsPage mockea ChangeTariffSheet y no puede
 * montar el Sheet real (el barrel de compensation agota el heap de jsdom).
 * Este harness replica el stack de handleRowAction: CTA de fila → ficha + tarifa.
 */
function OperatorsTariffStack() {
  const [fichaOpen, setFichaOpen] = useState(false);
  const [tariffOpen, setTariffOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        data-testid="operators-row-action-emp-j"
        onClick={() => {
          setFichaOpen(true);
          setTariffOpen(true);
        }}
      >
        Cambiar tarifa
      </button>
      <Sheet open={fichaOpen} onOpenChange={setFichaOpen}>
        <SheetContent
          side="right"
          data-testid="operators-ficha-sheet"
          onFocusOutside={(event) => event.preventDefault()}
        >
          <SheetHeader>
            <SheetTitle>Ficha del operador</SheetTitle>
            <SheetDescription>Stack ficha + Cambiar tarifa</SheetDescription>
          </SheetHeader>
          <input aria-label="Campo de la ficha" />
        </SheetContent>
      </Sheet>
      <ChangeTariffSheet
        open={tariffOpen}
        onOpenChange={setTariffOpen}
        operators={[{ employeeId: "emp-j", fullName: "Juan Pérez Ramírez" }]}
        mode="change"
      />
    </>
  );
}

function renderStack() {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <OperatorsTariffStack />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("ChangeTariffSheet — stack ficha+tarifa", () => {
  it("clic en «Cambiar tarifa» deja change-tariff-sheet montado junto a la ficha", async () => {
    const user = userEvent.setup();
    renderStack();

    await user.click(screen.getByTestId("operators-row-action-emp-j"));

    expect(await screen.findByTestId("operators-ficha-sheet")).toBeInTheDocument();
    expect(await screen.findByTestId("change-tariff-sheet")).toBeInTheDocument();

    // El clic en la ficha es pointer-outside (debe poder cerrar). El bug es
    // onFocusOutside al apilar: mover el foco sin pointer.
    screen.getByLabelText("Campo de la ficha").focus();

    await waitFor(() => {
      expect(screen.getByTestId("change-tariff-sheet")).toBeInTheDocument();
    });
    expect(screen.getByTestId("operators-ficha-sheet")).toBeInTheDocument();
  });

  it("Cancelar sigue cerrando el sheet de tarifa", async () => {
    const user = userEvent.setup();
    renderStack();

    await user.click(screen.getByTestId("operators-row-action-emp-j"));
    expect(await screen.findByTestId("change-tariff-sheet")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Cancelar" }));
    await waitFor(() => {
      expect(screen.queryByTestId("change-tariff-sheet")).not.toBeInTheDocument();
    });
  });
});

describe("ChangeTariffSheet — tarifas que se pueden elegir", () => {
  const template = (id: string, name: string, activeAssignmentsCount: number) => ({
    id,
    name,
    version: 1,
    status: "active",
    inactiveReason: null,
    activeAssignmentsCount,
  });
  const inUse = template("t-mecapa", "Foráneo-mecapa", 5);
  const unused = template("t-estandar", "Foráneo estandar", 0);
  const unusedToo = template("t-torres", "Tarifa Transportes Torres", 0);
  const inUseList = { data: [inUse], pagination: { total: 1 } };
  const activeList = { data: [unused, inUse, unusedToo], pagination: { total: 3 } };

  // Igual que el API: «En uso» (`scope=current`) solo trae las que tienen operadores.
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-26T18:00:00Z") });
    templatesQueryMock.mockImplementation((params) => {
      if (params?.scope === "current") return inUseList;
      if (params?.status === "active") return activeList;
      return emptyTemplates;
    });
    templatesErrorMock.mockReturnValue(false);
    probeMock.mockReset();
    probePlaceholderMock.mockReturnValue(false);
    probeErrorMock.mockReturnValue(false);
    probeRefetchMock.mockClear();
    refetchMock.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const mecapa = { id: "t-mecapa", name: "Foráneo-mecapa", version: 1, payability: "active" as const };
  const torres = { id: "t-torres", name: "Tarifa Transportes Torres", version: 1, payability: "active" as const };

  /** Sonda con historial, del más antiguo al más nuevo, como lo manda el API. */
  const probeWithHistory = {
    employees: [
      {
        employeeId: "e1",
        employeeFullName: "Adriana",
        outcome: "create",
        suggestedEffectiveFrom: "2026-12-21",
        minEffectiveFrom: "2026-12-21",
        payRhythm: "weekly",
        currentPeriod: { start: "2026-12-21", end: "2026-12-27" },
        nextPeriodStart: "2026-12-28",
        firstUnpaidTripDay: null,
        scheduled: null,
        timeline: [
          { assignmentId: "a1", templateId: "t-vieja", templateName: "Operador Foráneo Estándar", templateVersion: 2, effectiveFrom: "2026-09-01", effectiveTo: "2026-09-28", change: "unchanged" },
          { assignmentId: "a2", templateId: "t-mecapa", templateName: "Foráneo-mecapa", templateVersion: 1, effectiveFrom: "2026-09-29", effectiveTo: "2026-12-25", change: "closed" },
        ],
      },
    ],
    conflicts: [],
  };

  function renderSheet(
    operators: ChangeTariffOperator[],
    props: { mode?: "assign" | "change"; initialTemplateId?: string; excludeTemplateId?: string } = {},
  ) {
    return render(
      <QueryClientProvider client={createTestQueryClient()}>
        <MemoryRouter>
          <ChangeTariffSheet open onOpenChange={() => {}} operators={operators} {...props} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
  }

  const optionIds = () =>
    screen
      .getAllByTestId("change-tariff-template-option")
      .map((option) => option.getAttribute("data-template-id"));

  it("ofrece las activas sin operadores y marca la actual desde que se abre", () => {
    renderSheet([{ employeeId: "e1", fullName: "Fernando", currentTemplate: mecapa }]);

    expect(optionIds()).toEqual(["t-estandar", "t-torres"]);
    expect(screen.getByTestId("change-tariff-template-current")).toHaveTextContent(
      "Es la que ya tiene.",
    );
  });

  it("preselecciona una tarifa recién creada al asignarla desde su ficha", () => {
    renderSheet([{ employeeId: "e1", fullName: "Fernando" }], {
      mode: "assign",
      initialTemplateId: "t-estandar",
    });

    expect(screen.getByRole("option", { selected: true })).toHaveAttribute(
      "data-template-id",
      "t-estandar",
    );
  });

  it("a varios: quita la tarifa actual solo si todos la comparten", () => {
    const values = () =>
      Array.from(screen.getByTestId<HTMLSelectElement>("change-tariff-template").options)
        .map((option) => option.value)
        .filter(Boolean);

    const shared = renderSheet([
      { employeeId: "e1", fullName: "A", currentTemplate: mecapa },
      { employeeId: "e2", fullName: "B", currentTemplate: mecapa },
    ]);
    expect(values()).toEqual(["t-estandar", "t-torres"]);
    shared.unmount();

    renderSheet([
      { employeeId: "e1", fullName: "A", currentTemplate: mecapa },
      { employeeId: "e2", fullName: "B", currentTemplate: torres },
    ]);
    expect(values()).toEqual(["t-estandar", "t-mecapa", "t-torres"]);
  });

  it("no lista desactivadas ni reemplazadas y explica que solo salen las activas", () => {
    renderSheet([{ employeeId: "e1", fullName: "Fernando", currentTemplate: mecapa }]);

    expect(screen.getByText("Solo aparecen las tarifas activas.")).toBeInTheDocument();
    expect(templatesQueryMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ status: "inactive" }),
    );
  });

  it.each([
    ["deactivated" as const, "Es la que ya tiene. Está desactivada: no calcula pagos."],
    [
      "superseded" as const,
      "Es la que ya tiene. Hay una versión nueva; esta sigue pagando hasta que la cambies.",
    ],
  ])("la actual %s se ve una vez con su estado y se puede elegir cualquier activa", (payability, text) => {
    renderSheet([
      {
        employeeId: "e1",
        fullName: "Fernando",
        currentTemplate: { id: "t-vieja", name: "Tarifa-01", version: 1, payability },
      },
    ]);

    expect(screen.getAllByTestId("change-tariff-template-current")).toHaveLength(1);
    expect(screen.getByTestId("change-tariff-template-current")).toHaveTextContent(
      `Tarifa-01 v1${text}`,
    );
    expect(optionIds()).toEqual(["t-estandar", "t-mecapa", "t-torres"]);
  });

  it("el encabezado nombra la tarifa vigente aunque haya anteriores", () => {
    probeMock.mockReturnValue(probeWithHistory);
    renderSheet([{ employeeId: "e1", fullName: "Adriana", currentTemplate: mecapa }]);

    expect(screen.getByText(/^Hoy usa Foráneo-mecapa v1 desde el/)).toBeInTheDocument();
    expect(screen.queryByText(/Operador Foráneo Estándar/)).not.toBeInTheDocument();
  });

  it("sin conocer la actual: al elegirla se explica y no se puede guardar", async () => {
    const user = userEvent.setup();
    probeMock.mockImplementation((payload) => (payload ? probeWithHistory : undefined));
    renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);
    expect(optionIds()).toContain("t-mecapa");

    await user.click(screen.getByRole("option", { name: /Foráneo-mecapa/ }));

    expect(screen.getByTestId("change-tariff-template-current")).toHaveTextContent(
      "Foráneo-mecapa v1Es la que ya tiene.",
    );
    expect(optionIds()).toEqual(["t-estandar", "t-torres"]);
    expect(screen.getByRole("button", { name: /^Cambiar tarifa/ })).toBeDisabled();
    // El botón que tenía el foco se desmontó: el foco se queda en el selector.
    expect(screen.getByTestId("change-tariff-picker")).toHaveFocus();
  });

  describe("cuando la vista previa omite al operador (timeline vacío)", () => {
    const skipped = (existing: { effectiveFrom: string; reason: string }) => ({
      employees: [
        {
          ...probeWithHistory.employees[0],
          outcome: "skip",
          firstUnpaidTripDay: "2026-12-22",
          timeline: [],
        },
      ],
      conflicts: [
        {
          employeeId: "e1",
          code: "OVERLAPPING_ACTIVE_ASSIGNMENT",
          reason: existing.reason,
          existingAssignmentId: "a2",
          existingTemplateId: "t-mecapa",
          existingTemplateName: "Foráneo-mecapa",
          existingTemplateVersion: 1,
          existingEffectiveFrom: existing.effectiveFrom,
          existingEffectiveTo: null,
        },
      ],
    });

    it.each([
      ["hoy ya está pagado", { effectiveFrom: "2026-09-29", reason: "period_settled" }],
      ["empezó hoy", { effectiveFrom: "2026-12-26", reason: "previous_starts_on_or_after" }],
    ])("reconoce la que ya tiene si %s", async (_case, existing) => {
      const user = userEvent.setup();
      probeMock.mockImplementation((payload) => (payload ? skipped(existing) : undefined));
      renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);

      await user.click(screen.getByRole("option", { name: /Foráneo-mecapa/ }));

      expect(screen.getByTestId("change-tariff-template-current")).toHaveTextContent(
        "Es la que ya tiene.",
      );
      expect(screen.getByRole("button", { name: /^Cambiar tarifa/ })).toBeDisabled();
      expect(screen.queryByText(/Nunca ha tenido tarifa/)).not.toBeInTheDocument();
    });

    it("una programada no es la que ya tiene", async () => {
      const user = userEvent.setup();
      probeMock.mockImplementation((payload) =>
        payload
          ? skipped({ effectiveFrom: "2027-01-04", reason: "previous_starts_on_or_after" })
          : undefined,
      );
      renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);

      await user.click(screen.getByRole("option", { name: /Foráneo-mecapa/ }));

      expect(screen.queryByTestId("change-tariff-template-current")).not.toBeInTheDocument();
    });
  });

  describe("«Nunca ha tenido tarifa» solo si la sonda lo confirma", () => {
    const employee = probeWithHistory.employees[0]!;
    const onlyNew = {
      employees: [
        {
          ...employee,
          timeline: [
            { assignmentId: null, templateId: "t-estandar", templateName: "Foráneo estandar", templateVersion: 1, effectiveFrom: "2026-12-26", effectiveTo: null, change: "new" },
          ],
        },
      ],
      conflicts: [],
    };
    // El API no dice qué tarifa tiene cuando el ritmo de pago no coincide.
    const otherRhythm = {
      employees: [{ ...employee, outcome: "skip", timeline: [] }],
      conflicts: [
        {
          employeeId: "e1",
          code: "COMPENSATION_PERIOD_MISMATCH",
          reason: "period_mismatch",
          employeeSalaryType: "weekly",
        },
      ],
    };
    const generic = "Elige la tarifa y desde cuándo aplica.";
    const chooseFirst = async () =>
      userEvent.setup().click(screen.getByRole("option", { name: /Foráneo estandar/ }));

    it("quien nunca ha tenido ve solo las activas, y se afirma al confirmarlo", async () => {
      probeMock.mockImplementation((payload) => (payload ? onlyNew : undefined));
      renderSheet([{ employeeId: "e1", fullName: "Adriana" }], { mode: "assign" });

      expect(optionIds()).toEqual(["t-estandar", "t-mecapa", "t-torres"]);
      expect(screen.queryByTestId("change-tariff-template-current")).not.toBeInTheDocument();
      expect(screen.getByText(generic)).toBeInTheDocument();
      expect(screen.queryByText(/Nunca ha tenido tarifa/)).not.toBeInTheDocument();

      await chooseFirst();

      expect(screen.getByText("Nunca ha tenido tarifa. Cobra semanal.")).toBeInTheDocument();
      expect(optionIds()).toEqual(["t-estandar", "t-mecapa", "t-torres"]);
    });

    it.each([
      ["la tarifa es de otro ritmo de pago", otherRhythm, false],
      ["la respuesta es de una consulta anterior", onlyNew, true],
    ])("texto genérico si %s", async (_case, data, isPlaceholder) => {
      probePlaceholderMock.mockReturnValue(isPlaceholder);
      probeMock.mockImplementation((payload) => (payload ? data : undefined));
      renderSheet([{ employeeId: "e1", fullName: "Adriana" }], { mode: "assign" });

      await chooseFirst();

      expect(screen.getByText(generic)).toBeInTheDocument();
      expect(screen.queryByText(/Nunca ha tenido tarifa/)).not.toBeInTheDocument();
    });

    it("sin operadores tampoco lo afirma", () => {
      renderSheet([], { mode: "assign" });

      expect(screen.getByText(generic)).toBeInTheDocument();
    });
  });

  describe("ST-20: viajes y pagos previos solo si el API los confirma", () => {
    const employee = probeWithHistory.employees[0]!;
    const render20 = async (extra: object, firstTariff: boolean) => {
      const timeline = firstTariff
        ? [{ assignmentId: null, templateId: "t-estandar", templateName: "Foráneo estandar", templateVersion: 1, effectiveFrom: "2026-12-21", effectiveTo: null, change: "new" }]
        : [{ assignmentId: "a2", templateId: "t-mecapa", templateName: "Foráneo-mecapa", templateVersion: 1, effectiveFrom: "2026-09-29", effectiveTo: null, change: "unchanged" }];
      const data = { employees: [{ ...employee, timeline, ...extra }], conflicts: [] };
      probeMock.mockImplementation((payload) => (payload ? data : undefined));
      renderSheet([{ employeeId: "e1", fullName: "Adriana" }], {
        mode: firstTariff ? "assign" : "change",
      });
      await userEvent.setup().click(screen.getByRole("option", { name: /Foráneo estandar/ }));
    };

    it("sin viajes ni pagos: ni «su primer viaje» ni pagos", async () => {
      await render20({ lastSettledDay: null }, true);

      expect(
        screen.getByText(
          "Nunca ha tenido tarifa. Cobra semanal. Todavía no tiene pagos en Tlamx.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByTestId("change-tariff-from-suggested")).toHaveTextContent(
        "Desde el inicio del periodo, 21 dic",
      );
      expect(screen.getByTestId("change-tariff-from-hint")).toHaveTextContent(
        /^Puede empezar en cualquier periodo desde su ingreso\.$/,
      );
      expect(screen.queryByText(/primer viaje|ya cobró|ya tiene pagos/)).not.toBeInTheDocument();
    });

    it("con viajes sin pagar sugiere el del primero", async () => {
      await render20({ lastSettledDay: null, firstUnpaidTripDay: "2026-12-22" }, true);

      expect(screen.getByTestId("change-tariff-from-suggested")).toHaveTextContent(
        /su primer viaje$/,
      );
      expect(screen.getByTestId("change-tariff-from-hint")).toHaveTextContent(
        "Sugerimos el del primer viaje sin pagar.",
      );
    });

    it.each([
      ["con pagos", { lastSettledDay: "2026-12-13" }, /Cobra semanal; ya tiene pagos hasta el 13 dic/],
      ["sin pagos", { lastSettledDay: null }, /Cobra semanal\. Todavía no tiene pagos en Tlamx\.$/],
      ["sin el dato", {}, /Cobra semanal\.$/],
    ])("con tarifa en uso, %s", async (_case, extra, expected) => {
      await render20(extra, false);

      expect(screen.getByText(/^Hoy usa Foráneo-mecapa v1/)).toHaveTextContent(expected);
      expect(screen.queryByText(/ya se le pagó|ya cobró/)).not.toBeInTheDocument();
    });
  });

  describe("al guardar, con la vista previa por fecha", () => {
    const employee = probeWithHistory.employees[0]!;
    const previewApi = vi.mocked(compensationApi.previewBatchAssignments);
    type Preview = Awaited<ReturnType<typeof compensationApi.previewBatchAssignments>>;

    beforeEach(async () => {
      const actual =
        await vi.importActual<typeof import("@tanstack/react-query")>("@tanstack/react-query");
      useQueriesMock.mockImplementation((options) =>
        actual.useQueries(options as Parameters<typeof actual.useQueries>[0]) as unknown[],
      );
      createMock.mockResolvedValue({ createdCount: 2, conflicts: [] });
      toastMock.mockReset();
    });

    afterEach(() => {
      useQueriesMock.mockImplementation(() => []);
      previewApi.mockReset();
      createMock.mockReset();
    });

    it("reemplazar la programada va en la misma petición que crea el cambio (ST-6)", async () => {
      const user = userEvent.setup();
      const preview = {
        employees: [
          employee,
          { ...employee, employeeId: "e2", employeeFullName: "Beto", outcome: "skip", timeline: [] },
        ],
        conflicts: [
          {
            employeeId: "e2",
            code: "OVERLAPPING_ACTIVE_ASSIGNMENT",
            reason: "previous_starts_on_or_after",
            existingAssignmentId: "prog-2",
            existingTemplateId: "t-mecapa",
            existingTemplateName: "Foráneo-mecapa",
            existingTemplateVersion: 1,
            existingEffectiveFrom: "2027-01-04",
            existingEffectiveTo: null,
          },
        ],
      };
      probeMock.mockImplementation((payload) => (payload ? preview : undefined));
      previewApi.mockImplementation((payload) =>
        Promise.resolve(
          (payload.replaceScheduledIds?.includes("prog-2")
            ? { employees: [employee, { ...employee, employeeId: "e2" }], conflicts: [] }
            : preview) as unknown as Preview,
        ),
      );
      renderSheet([
        { employeeId: "e1", fullName: "Adriana" },
        { employeeId: "e2", fullName: "Beto" },
      ]);

      await user.selectOptions(screen.getByTestId("change-tariff-template"), "t-torres");
      await user.click(await screen.findByTestId("change-tariff-replace-scheduled"));
      await waitFor(() =>
        expect(screen.getByTestId("change-tariff-save")).toHaveTextContent("Cambiar 2 operadores"),
      );
      await waitFor(() => expect(screen.getByTestId("change-tariff-save")).toBeEnabled());
      await user.click(screen.getByTestId("change-tariff-save"));

      await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
      expect(createMock).toHaveBeenCalledWith({
        templateId: "t-torres",
        employeeIds: ["e1", "e2"],
        effectiveFrom: "2026-12-21",
        closePreviousAssignment: true,
        replaceScheduledIds: ["prog-2"],
        reason: null,
      });
    });

    it("no deja guardar con la sonda de otro operador; al llegar la suya, usa su fecha", async () => {
      const user = userEvent.setup();
      const own = { employees: [employee], conflicts: [] };
      previewApi.mockResolvedValue(own as unknown as Preview);
      probePlaceholderMock.mockReturnValue(true);
      probeMock.mockReturnValue({ employees: [{ ...employee, employeeId: "e0" }], conflicts: [] });
      const client = createTestQueryClient();
      const ui = () => (
        <QueryClientProvider client={client}>
          <MemoryRouter>
            <ChangeTariffSheet
              open
              onOpenChange={() => {}}
              operators={[{ employeeId: "e1", fullName: "Adriana" }]}
            />
          </MemoryRouter>
        </QueryClientProvider>
      );
      const view = render(ui());

      await user.click(screen.getByRole("option", { name: /Torres/ }));
      // La vista previa de «hoy» ya respondió: sin la guarda, el botón estaría activo.
      await waitFor(() => expect(client.isFetching()).toBe(0));
      expect(previewApi).toHaveBeenCalledWith(
        expect.objectContaining({ effectiveFrom: "2026-12-26" }),
      );
      expect(screen.getByTestId("change-tariff-save")).toBeDisabled();

      probePlaceholderMock.mockReturnValue(false);
      probeMock.mockReturnValue(own);
      view.rerender(ui());

      await waitFor(() => expect(screen.getByTestId("change-tariff-save")).toBeEnabled());
      await user.click(screen.getByTestId("change-tariff-save"));
      expect(createMock).toHaveBeenCalledWith(
        expect.objectContaining({ employeeIds: ["e1"], effectiveFrom: "2026-12-21" }),
      );
    });

    describe("el botón apagado siempre dice por qué (ST-3, ST-21)", () => {
      type Existing = { id: string; from: string; templateId?: string };
      type Scenario = Record<string, Existing | Existing[] | null>;

      /** Como el API: choca con la tarifa que empieza el día pedido o después, y no trae timeline. */
      const previewFor = (existing: Scenario) => (
        effectiveFrom: string,
        ids = Object.keys(existing),
        replaceIds: string[] = [],
      ) => {
        const blocks = (id: string) =>
          [existing[id] ?? []]
            .flat()
            .find((item) => item.from >= effectiveFrom && !replaceIds.includes(item.id)) ?? null;
        return {
          employees: ids.map((id) => ({
            ...employee,
            employeeId: id,
            employeeFullName: id,
            ...(blocks(id) ? { outcome: "skip", timeline: [] } : {}),
          })),
          conflicts: ids.flatMap((id) => {
            const block = blocks(id);
            return block
              ? [
                  {
                    employeeId: id,
                    code: "OVERLAPPING_ACTIVE_ASSIGNMENT",
                    reason: "previous_starts_on_or_after",
                    existingAssignmentId: block.id,
                    existingTemplateId: block.templateId ?? "t-mecapa",
                    existingTemplateName: "Foráneo-mecapa",
                    existingTemplateVersion: 1,
                    existingEffectiveFrom: block.from,
                    existingEffectiveTo: null,
                  },
                ]
              : [];
          }),
        };
      };

      const mockScenario = (existing: Scenario) => {
        const preview = previewFor(existing);
        probeMock.mockImplementation((payload) => (payload ? preview("2026-12-26") : undefined));
        previewApi.mockImplementation((payload) =>
          Promise.resolve(
            preview(
              payload.effectiveFrom,
              payload.employeeIds,
              payload.replaceScheduledIds,
            ) as unknown as Preview,
          ),
        );
      };

      const inUse = { id: "a2", from: "2026-12-21" };
      const programmed = (id: string) => ({ id, from: "2027-01-04" });
      const saveButton = () => screen.getByTestId("change-tariff-save");
      const chooseOne = async (user: ReturnType<typeof userEvent.setup>) =>
        user.click(screen.getByRole("option", { name: /Torres/ }));

      it("sin tarifa elegida pide elegirla", () => {
        renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);

        expect(saveButton()).toBeDisabled();
        expect(saveButton()).toHaveAccessibleDescription("Elige una tarifa.");
      });

      it("en uso desde la fecha elegida: lo explica y «Empezar el …» deja guardar", async () => {
        const user = userEvent.setup();
        mockScenario({ e1: inUse });
        renderSheet([{ employeeId: "e1", fullName: "Adriana", currentTemplate: mecapa }]);
        await chooseOne(user);

        expect(
          await screen.findByText(
            "Foráneo-mecapa v1 ya empieza el 21 dic. La nueva debe empezar después de ese día.",
          ),
        ).toBeInTheDocument();
        expect(
          screen.getByText(
            "El periodo actual se paga con Foráneo-mecapa v1. Si esa tarifa todavía no se ha usado en ningún pago, también puedes editarla en Tarifas; el cambio aplica a todos los que la tienen.",
          ),
        ).toBeInTheDocument();
        expect(saveButton()).toBeDisabled();
        expect(saveButton()).toHaveAccessibleDescription(/ya empieza el 21 dic/);
        expect(screen.queryByTestId("change-tariff-replace-scheduled")).not.toBeInTheDocument();
        expect(screen.queryByTestId("change-tariff-what-happens")).not.toBeInTheDocument();

        await user.click(screen.getByRole("button", { name: "Empezar el 28 dic" }));

        await waitFor(() => expect(saveButton()).toBeEnabled());
        expect(screen.getByTestId("change-tariff-from")).toHaveValue("2026-12-28");
        expect(screen.getByTestId("change-tariff-from")).toHaveFocus();
        await user.click(saveButton());
        expect(createMock).toHaveBeenCalledWith(
          expect.objectContaining({ employeeIds: ["e1"], effectiveFrom: "2026-12-28" }),
        );
        expect(createMock.mock.calls[0]![0]).not.toHaveProperty("replaceScheduledIds");
      });

      it("un solo operador con programado: la casilla enciende el botón y lo reemplaza", async () => {
        const user = userEvent.setup();
        mockScenario({ e1: programmed("prog-1") });
        renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);
        await chooseOne(user);

        expect(
          await screen.findByText("Ya tiene Foráneo-mecapa v1 programada desde el 4 ene."),
        ).toBeInTheDocument();
        expect(saveButton()).toBeDisabled();

        await user.click(screen.getByRole("checkbox", { name: "Reemplazar el programado" }));

        await waitFor(() => expect(saveButton()).toBeEnabled());
        expect(screen.getByRole("checkbox", { name: "Reemplazar el programado" })).toBeChecked();
        await user.click(saveButton());
        await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
        expect(createMock.mock.calls[0]![0]).toMatchObject({ replaceScheduledIds: ["prog-1"] });
      });

      it("una marcada que ya no estorba con otra fecha no se cancela", async () => {
        const user = userEvent.setup();
        mockScenario({ e1: programmed("prog-1") });
        renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);
        await chooseOne(user);
        await user.click(await screen.findByTestId("change-tariff-replace-scheduled"));

        await user.click(screen.getByTestId("change-tariff-from-other"));
        await user.type(screen.getByTestId("change-tariff-from"), "2027-01-11");
        await waitFor(() => expect(saveButton()).toHaveTextContent("desde el 11 ene"));
        await waitFor(() => expect(saveButton()).toBeEnabled());
        await user.click(saveButton());

        await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
        expect(createMock.mock.calls[0]![0]).not.toHaveProperty("replaceScheduledIds");
      });

      it("con dos programadas pide confirmar cada una y manda las dos", async () => {
        const user = userEvent.setup();
        mockScenario({ e1: [programmed("prog-1"), { id: "prog-2", from: "2027-01-18" }] });
        renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);
        await chooseOne(user);
        await user.click(await screen.findByTestId("change-tariff-replace-scheduled"));

        expect(
          await screen.findByText("Ya tiene Foráneo-mecapa v1 programada desde el 18 ene."),
        ).toBeInTheDocument();
        expect(saveButton()).toBeDisabled();
        const [first, second] = screen.getAllByTestId("change-tariff-replace-scheduled");
        expect(first).toBeChecked();
        expect(second).not.toBeChecked();
        await user.click(second!);

        await waitFor(() => expect(saveButton()).toBeEnabled());
        await user.click(saveButton());
        await waitFor(() => expect(createMock).toHaveBeenCalledTimes(1));
        expect(createMock.mock.calls[0]![0]).toMatchObject({
          replaceScheduledIds: ["prog-1", "prog-2"],
        });
      });

      it("si la programada ya se usó, lo dice y ya no ofrece reemplazarla", async () => {
        const user = userEvent.setup();
        mockScenario({ e1: programmed("prog-1") });
        const base = previewFor({ e1: programmed("prog-1") })("2026-12-21");
        previewApi.mockImplementation((payload) =>
          Promise.resolve(
            (payload.replaceScheduledIds
              ? {
                  ...base,
                  conflicts: [
                    { ...base.conflicts[0], reason: undefined, code: "ASSIGNMENT_IN_USE" },
                  ],
                }
              : base) as unknown as Preview,
          ),
        );
        renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);
        await chooseOne(user);
        await user.click(await screen.findByTestId("change-tariff-replace-scheduled"));

        expect(
          await screen.findByText(
            "Foráneo-mecapa v1 ya empieza el 4 ene. La nueva debe empezar después de ese día.",
          ),
        ).toBeInTheDocument();
        expect(screen.queryByTestId("change-tariff-replace-scheduled")).not.toBeInTheDocument();
        expect(saveButton()).toBeDisabled();
      });

      describe("si falla al guardar (ST-6)", () => {
        const networkError = new Error("Network Error");
        const lastToast = () => toastMock.mock.calls.at(-1)![0];
        const markAndSave = async (user: ReturnType<typeof userEvent.setup>) => {
          await user.click(await screen.findByTestId("change-tariff-replace-scheduled"));
          await waitFor(() => expect(saveButton()).toBeEnabled());
          await user.click(saveButton());
        };

        it("el programado sigue y volver a guardar termina bien", async () => {
          const user = userEvent.setup();
          mockScenario({ e1: programmed("prog-1") });
          createMock.mockRejectedValueOnce(networkError);
          renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);
          await chooseOne(user);
          await markAndSave(user);

          await waitFor(() => expect(toastMock).toHaveBeenCalledTimes(1));
          expect(lastToast()).toMatchObject({
            title: "No se guardó la tarifa nueva",
            description:
              "El cambio programado de Adriana sigue como estaba. Vuelve a intentarlo.",
          });
          await waitFor(() => expect(saveButton()).toBeEnabled());
          createMock.mockResolvedValueOnce({ createdCount: 1, conflicts: [] });
          await user.click(saveButton());

          await waitFor(() => expect(createMock).toHaveBeenCalledTimes(2));
          expect(createMock.mock.calls[1]![0]).toEqual(createMock.mock.calls[0]![0]);
          await waitFor(() =>
            expect(lastToast()).toMatchObject({ title: "Tarifa cambiada a 1 operador" }),
          );
        });

        it("se cortó la respuesta pero sí se guardó: cuenta como hecho", async () => {
          const user = userEvent.setup();
          mockScenario({ e1: programmed("prog-1") });
          createMock.mockImplementationOnce(async () => {
            mockScenario({ e1: { id: "new-1", from: "2026-12-21", templateId: "t-torres" } });
            throw networkError;
          });
          renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);
          await chooseOne(user);
          await markAndSave(user);

          await waitFor(() => expect(toastMock).toHaveBeenCalledTimes(1));
          expect(lastToast()).toMatchObject({
            title: "Tarifa cambiada a 1 operador",
            variant: "success",
          });
          expect(createMock).toHaveBeenCalledTimes(1);
        });

        it("sin poder confirmarlo no afirma cómo quedó", async () => {
          const user = userEvent.setup();
          mockScenario({ e1: programmed("prog-1") });
          createMock.mockImplementationOnce(async () => {
            previewApi.mockRejectedValue(networkError);
            throw networkError;
          });
          renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);
          await chooseOne(user);
          await markAndSave(user);

          await waitFor(() => expect(toastMock).toHaveBeenCalledTimes(1));
          expect(lastToast()).toMatchObject({ title: "No pudimos confirmar si se guardó" });
        });

        it("falla la segunda fecha: dice quién falta y el reintento solo lo manda a él", async () => {
          const user = userEvent.setup();
          mockScenario({ e1: null, e2: null, e3: programmed("prog-3") });
          const probe = previewFor({ e1: null, e2: null, e3: programmed("prog-3") })("2026-12-26");
          probe.employees[2] = { ...probe.employees[2]!, suggestedEffectiveFrom: "2026-12-28" };
          probeMock.mockImplementation((payload) => (payload ? probe : undefined));
          createMock
            .mockResolvedValueOnce({ createdCount: 2, conflicts: [] })
            .mockRejectedValueOnce(networkError)
            .mockResolvedValueOnce({ createdCount: 1, conflicts: [] });
          renderSheet(
            [
              { employeeId: "e1", fullName: "Adriana" },
              { employeeId: "e2", fullName: "Beto" },
              { employeeId: "e3", fullName: "Carla" },
            ],
            { initialTemplateId: "t-torres" },
          );
          await markAndSave(user);

          await waitFor(() => expect(toastMock).toHaveBeenCalledTimes(1));
          expect(lastToast()).toMatchObject({
            title: "No se guardó la tarifa nueva",
            description:
              "Se cambió a 2 de 3 operadores. Faltan: Carla. Vuelve a guardar para terminar.",
          });
          expect(createMock.mock.calls[0]![0]).not.toHaveProperty("replaceScheduledIds");
          await waitFor(() => expect(saveButton()).toBeEnabled());
          await user.click(saveButton());

          await waitFor(() => expect(createMock).toHaveBeenCalledTimes(3));
          expect(createMock.mock.calls[2]![0]).toMatchObject({
            employeeIds: ["e3"],
            effectiveFrom: "2026-12-28",
            replaceScheduledIds: ["prog-3"],
          });
        });
      });

      it("lote con todos programados: dice por qué y al marcar dice cuántos cambia", async () => {
        const user = userEvent.setup();
        mockScenario({ e1: programmed("prog-1"), e2: programmed("prog-2") });
        // Prefijada como en «Pasarlos a la v2».
        renderSheet(
          [
            { employeeId: "e1", fullName: "Adriana" },
            { employeeId: "e2", fullName: "Beto" },
          ],
          { initialTemplateId: "t-torres" },
        );

        await waitFor(() =>
          expect(saveButton()).toHaveAccessibleDescription(
            "Nadie cambia con esta fecha. Elige otra fecha o reemplaza los cambios programados.",
          ),
        );
        expect(saveButton()).toBeDisabled();

        await user.click(
          screen.getByRole("checkbox", { name: "Reemplazar el programado de Adriana" }),
        );
        await waitFor(() => expect(saveButton()).toBeEnabled());
        expect(saveButton()).toHaveTextContent("Cambiar tarifa");
        await user.click(screen.getByRole("checkbox", { name: "Reemplazar el programado de Beto" }));
        await waitFor(() => expect(saveButton()).toHaveTextContent("Cambiar 2 operadores"));
      });

      it("lote con todos en uso: no ofrece reemplazar programados", async () => {
        mockScenario({ e1: inUse, e2: inUse });
        renderSheet(
          [
            { employeeId: "e1", fullName: "Adriana" },
            { employeeId: "e2", fullName: "Beto" },
          ],
          { initialTemplateId: "t-torres" },
        );

        await waitFor(() =>
          expect(screen.getByTestId("change-tariff-save-reason")).toHaveTextContent(
            /^Nadie cambia con esta fecha\. Elige otra fecha\.$/,
          ),
        );
        expect(screen.queryByTestId("change-tariff-replace-scheduled")).not.toBeInTheDocument();
      });

      it("lote mixto: cada operador en su grupo", async () => {
        mockScenario({ e1: null, e2: inUse, e3: programmed("prog-3") });
        renderSheet(
          [
            { employeeId: "e1", fullName: "Adriana" },
            { employeeId: "e2", fullName: "Beto" },
            { employeeId: "e3", fullName: "Carla" },
          ],
          { initialTemplateId: "t-torres" },
        );
        const row = async (name: string) =>
          (await screen.findByText(name)).closest<HTMLElement>("[data-testid=change-tariff-row]")!;

        const group = async (name: string) => (await row(name)).closest("section")!;
        await waitFor(async () => expect(await group("Adriana")).toHaveTextContent(/^Se cambian 1/));
        expect(await group("Beto")).toHaveTextContent(/^No se cambian 1/);
        expect(await group("Carla")).toHaveTextContent(/^Con conflicto 1/);
        expect(await row("Beto")).toHaveTextContent(
          "Ya usa Foráneo-mecapa v1 desde el 21 dic. Elige una fecha posterior.",
        );
        expect(within(await row("Beto")).queryByRole("checkbox")).not.toBeInTheDocument();
        expect(within(await row("Carla")).getByRole("checkbox")).toBeInTheDocument();
        expect(saveButton()).toBeEnabled();
      });

      it("fecha antes de la permitida: dice desde cuál", async () => {
        const user = userEvent.setup();
        mockScenario({ e1: null });
        renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);
        await chooseOne(user);
        await user.click(screen.getByTestId("change-tariff-from-other"));
        await user.type(screen.getByTestId("change-tariff-from"), "2026-12-14");

        expect(saveButton()).toBeDisabled();
        expect(saveButton()).toHaveAccessibleDescription("Elige una fecha desde el 21 dic.");
      });

      it.each([
        ["weekly", "semanal"],
        ["biweekly", "quincenal"],
        ["monthly", "mensual"],
      ])("tarifa de otro ritmo (%s): lo dice en español", async (rhythm, label) => {
        const user = userEvent.setup();
        const mismatch = {
          employees: [{ ...employee, outcome: "skip", timeline: [] }],
          conflicts: [
            {
              employeeId: "e1",
              code: "COMPENSATION_PERIOD_MISMATCH",
              reason: "period_mismatch",
              employeeSalaryType: rhythm,
            },
          ],
        };
        probeMock.mockImplementation((payload) => (payload ? mismatch : undefined));
        previewApi.mockResolvedValue(mismatch as unknown as Preview);
        renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);
        await chooseOne(user);

        expect(
          await screen.findByText(
            `Esta tarifa tiene conceptos de otro ritmo de pago. El operador cobra ${label}.`,
          ),
        ).toBeInTheDocument();
        expect(saveButton()).toBeDisabled();
      });

      it("mientras se calcula muestra carga; si falla, permite reintentar", async () => {
        const user = userEvent.setup();
        const view = renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);
        await chooseOne(user);
        expect(saveButton()).toBeDisabled();
        expect(saveButton().querySelector(".animate-spin")).not.toBeNull();
        view.unmount();

        probeErrorMock.mockReturnValue(true);
        renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);
        await chooseOne(user);
        expect(saveButton()).toBeDisabled();
        expect(saveButton()).toHaveAccessibleDescription("No se pudo revisar el cambio.");
        await user.click(screen.getByRole("button", { name: "Reintentar" }));
        expect(probeRefetchMock).toHaveBeenCalledTimes(1);
      });

      it("cancelar en otra ventana y volver enciende el botón sin recargar (ST-15)", async () => {
        const user = userEvent.setup();
        mockScenario({ e1: programmed("prog-1") });
        renderSheet([{ employeeId: "e1", fullName: "Adriana" }]);
        await chooseOne(user);
        await screen.findByTestId("change-tariff-replace-scheduled");
        expect(saveButton()).toBeDisabled();

        mockScenario({ e1: null });
        act(() => focusManager.setFocused(false));
        act(() => focusManager.setFocused(true));

        await waitFor(() => expect(saveButton()).toBeEnabled());
        focusManager.setFocused(undefined);
      });
    });
  });

  it("la tarifa que se deja no se ofrece, pero no se afirma que ya la tiene", () => {
    renderSheet([{ employeeId: "e1", fullName: "Eva" }], { excludeTemplateId: "t-mecapa" });

    expect(optionIds()).toEqual(["t-estandar", "t-torres"]);
    expect(screen.queryByTestId("change-tariff-template-current")).not.toBeInTheDocument();
  });

  it("al asignar, si la única activa es la que ya tiene no dice que no hay activas", () => {
    templatesQueryMock.mockImplementation(() => inUseList);
    renderSheet([{ employeeId: "e1", fullName: "Fernando", currentTemplate: mecapa }], {
      mode: "assign",
    });

    expect(screen.getByText("No hay otras tarifas activas.")).toBeInTheDocument();
  });

  it("un refresco fallido con la lista ya cargada no la quita", () => {
    templatesErrorMock.mockReturnValue(true);
    renderSheet([{ employeeId: "e1", fullName: "Fernando", currentTemplate: mecapa }]);

    expect(optionIds()).toEqual(["t-estandar", "t-torres"]);
    expect(screen.queryByTestId("change-tariff-load-error")).not.toBeInTheDocument();
  });

  it("si la única activa es la que ya tiene, lo dice y lleva a todas las tarifas", () => {
    templatesQueryMock.mockImplementation(() => inUseList);
    renderSheet([{ employeeId: "e1", fullName: "Fernando", currentTemplate: mecapa }]);

    expect(screen.getByText("No hay otras tarifas activas.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ir a Tarifas" })).toHaveAttribute(
      "href",
      "/finance/operator-payments/tariffs?status=all",
    );
    expect(screen.getByTestId("change-tariff-template-current")).toBeInTheDocument();
    expect(screen.queryByText("Solo aparecen las tarifas activas.")).not.toBeInTheDocument();
  });

  it.each([1, 2])("si las tarifas no cargan ofrece reintentar (%i operadores)", async (count) => {
    const user = userEvent.setup();
    templatesErrorMock.mockReturnValue(true);
    templatesQueryMock.mockImplementation(() => undefined);
    renderSheet(
      Array.from({ length: count }, (_, i) => ({ employeeId: `e${i}`, fullName: `Op ${i}` })),
    );

    expect(screen.getByText("No pudimos cargar las tarifas.")).toBeInTheDocument();
    expect(screen.queryByText(/No hay .*tarifas activas/)).not.toBeInTheDocument();
    expect(screen.queryByText("Desde")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(refetchMock).toHaveBeenCalledTimes(1);
  });
});
