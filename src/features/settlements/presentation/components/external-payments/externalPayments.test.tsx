/** QA-43 punto 4 · Marcar, listar y deshacer lo pagado fuera de Tlamx (criterios F.3–F.7, F.10). */

import type { ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { TooltipProvider } from "@shared/ui/tooltip";
import type { DriverSettlement, SettlementBacklogRow } from "../../../domain/entities";
import { settlementsQueryKeys } from "../../../domain/settlementsQueryKeys";
import { ExternalTripPaymentsPage } from "../../pages/ExternalTripPaymentsPage";
import { SettlementBacklogTable } from "../SettlementBacklogTable";
import { SettlementCancelDialog } from "../SettlementCancelDialog";
import { ExternalTripsBridge } from "./ExternalTripsBridge";
import { MarkTripsPaidOutsideDialog } from "./MarkTripsPaidOutsideDialog";
import { PeriodPaidOutsideCard } from "./PeriodPaidOutsideCard";

const { getMock, postMock, toastMock, permissions } = vi.hoisted(() => ({
  getMock: vi.fn(),
  postMock: vi.fn(),
  toastMock: vi.fn(),
  permissions: { create: true },
}));

vi.mock("@shared/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/api")>()),
  apiClient: { get: getMock, post: postMock },
}));
vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: (_module: string, action: string) => action !== "create" || permissions.create,
  }),
}));
vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast: toastMock }),
}));
vi.mock("@shared/utils/dateUtils", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/utils/dateUtils")>()),
  getTodayString: () => "2026-12-09",
}));

const candidate = (code: string, pay: number | null, expenses: number, day: string) => ({
  trip_id: code,
  trip_code: code,
  departure_day: day,
  origin_city: "Monterrey",
  destination_city: "Saltillo",
  estimated_pay: pay,
  pending_expenses_amount: expenses,
  in_payment_expenses_amount: 0,
});
const CANDIDATES = [
  candidate("TLX-1031", 2500, 700, "2026-11-10"),
  candidate("TLX-1037", 1800, 0, "2026-11-13"),
  candidate("TLX-1044", 2100, 350, "2026-11-14"),
];
const MARKED = {
  id: "m1",
  trip_id: "t1",
  trip_code: "TLX-1031",
  employee_id: "e1",
  employee_full_name: "Iván Cordero",
  employment_type: "employee",
  origin_city: "Monterrey",
  destination_city: "Nuevo Laredo",
  departure_day: "2026-11-10",
  period_start: "2026-11-09",
  period_end: "2026-11-15",
  paid_on: "2026-11-16",
  reason: "Transferencia hecha antes de usar Tlamx",
  externally_paid_expenses_amount: 0,
  pending_expenses_amount: 700,
  in_payment_expenses_amount: 0,
  created_at: "2026-12-09T16:42:00Z",
  created_by_name: "Marco Aurelio",
};
const page = (data: unknown[]) => ({
  data,
  pagination: { total: data.length, page: 1, pageSize: 25, totalPages: 1 },
});

let settings: Record<string, unknown>;
let marked: Record<string, unknown>[];
let detail: Record<string, unknown>;

function renderUi(ui: ReactElement, route = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const view = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[route]}>
        <TooltipProvider>{ui}</TooltipProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...view, invalidate };
}

beforeEach(() => {
  vi.clearAllMocks();
  permissions.create = true;
  settings = {
    vobo_threshold_mxn: 0,
    active_approver_count: 1,
    active_executor_count: 1,
    viewer_can_declare_external_payment: true,
  };
  marked = [MARKED];
  detail = {};
  getMock.mockImplementation(async (url: string) => {
    if (url === "/settlements/settings") return { data: settings };
    if (url.endsWith("/candidates")) return page(CANDIDATES);
    if (url === "/settlements/external-trip-payments") return page(marked);
    return { data: detail };
  });
  postMock.mockResolvedValue({ data: { id: "x", needs_off_cycle_payment: false } });
});

describe("MarkTripsPaidOutsideDialog", () => {
  const onClose = vi.fn();
  const open = async () => {
    const view = renderUi(
      <MarkTripsPaidOutsideDialog employee={{ id: "e1", name: "Iván Cordero" }} onClose={onClose} />,
    );
    await screen.findByText("Iván Cordero · 3 viajes completados sin pagar");
    return view;
  };
  const pick = (user: ReturnType<typeof userEvent.setup>, code: string) =>
    user.click(screen.getByRole("checkbox", { name: `Elegir ${code}` }));
  const chooseDate = async (user: ReturnType<typeof userEvent.setup>) => {
    await user.click(screen.getByLabelText(/Fecha en que se pagó/));
    await user.click(await screen.findByRole("button", { name: /^1 de diciembre|^1$/ }));
  };

  it("F.5: ninguno viene elegido; sin viaje, fecha ni motivo, el error sale en su campo", async () => {
    const user = userEvent.setup();
    await open();
    for (const box of screen.getAllByRole("checkbox")) expect(box).not.toBeChecked();
    await user.click(screen.getByRole("button", { name: "Marcar viajes" }));
    expect(screen.getByText("Elige al menos un viaje.")).toBeInTheDocument();
    expect(screen.getByLabelText(/Fecha en que se pagó/)).toHaveAccessibleDescription(
      "Elige la fecha en que se pagó.",
    );
    expect(screen.getByLabelText(/Motivo o referencia/)).toHaveAccessibleDescription(
      "Escribe cómo se pagó.",
    );
    expect(postMock).not.toHaveBeenCalled();
  });

  it("F.3 y F.4: dice cuánto sale de «Por armar» y qué gastos siguen; marca e invalida Pagos", async () => {
    const user = userEvent.setup();
    const { invalidate } = await open();
    await pick(user, "TLX-1031");
    await pick(user, "TLX-1037");
    const effect = screen.getByTestId("mark-trips-effect");
    expect(effect).toHaveTextContent("2 viajes salen de «Por armar»$4,300.00");
    expect(effect).toHaveTextContent("Gastos que siguen por pagar$700.00");
    expect(screen.getByRole("radio", { name: /Siguen por pagar/ })).toBeChecked();
    await chooseDate(user);
    await user.type(screen.getByLabelText(/Motivo o referencia/), "Transferencia");
    await user.click(screen.getByRole("button", { name: "Marcar 2 viajes" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(postMock).toHaveBeenCalledWith("/settlements/external-trip-payments", {
      employeeId: "e1",
      tripIds: ["TLX-1031", "TLX-1037"],
      paidOn: "2026-12-01",
      reason: "Transferencia",
      expensesPaidExternally: false,
    });
    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({ title: "2 viajes marcados como pagados fuera de Tlamx." }),
    );
    expect(invalidate).toHaveBeenCalledWith({ queryKey: settlementsQueryKeys.all });
  });

  it("F.4: «También los pagué fuera» se manda y cambia el resumen", async () => {
    const user = userEvent.setup();
    await open();
    await pick(user, "TLX-1031");
    await user.click(screen.getByRole("radio", { name: /También los pagué fuera/ }));
    expect(screen.getByTestId("mark-trips-effect")).toHaveTextContent(
      "Gastos que ya no quedan por pagar$700.00",
    );
    await chooseDate(user);
    await user.type(screen.getByLabelText(/Motivo o referencia/), "Efectivo");
    await user.click(screen.getByRole("button", { name: "Marcar 1 viaje" }));
    await waitFor(() =>
      expect(postMock.mock.calls[0]?.[1]).toMatchObject({
        expensesPaidExternally: true,
        expectedExpensesAmount: 700,
      }),
    );
  });

  it("sin gastos por pagar no pregunta por ellos", async () => {
    const user = userEvent.setup();
    await open();
    await pick(user, "TLX-1037");
    expect(screen.queryByText(/¿Y los gastos de estos viajes\?/)).not.toBeInTheDocument();
  });

  it("todos o ninguno: el conflicto dice viaje y folio, y conserva lo escrito", async () => {
    const user = userEvent.setup();
    postMock.mockRejectedValue(
      new ApiError("conflicto", 409, "TRIP_IN_ACTIVE_SETTLEMENT", {
        conflicts: [
          { trip_id: "TLX-1037", trip_code: "TLX-1037", settlement_number: "LIQ-202612-0018" },
        ],
      }),
    );
    await open();
    await pick(user, "TLX-1037");
    await chooseDate(user);
    await user.type(screen.getByLabelText(/Motivo o referencia/), "Transferencia");
    await user.click(screen.getByRole("button", { name: "Marcar 1 viaje" }));
    expect(await screen.findByText("No se marcó ningún viaje")).toBeInTheDocument();
    expect(
      screen.getByText(
        "TLX-1037 ya está en el pago LIQ-202612-0018. Quítalo de la selección y vuelve a intentarlo.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Motivo o referencia/)).toHaveValue("Transferencia");
    expect(screen.getByRole("checkbox", { name: "Elegir TLX-1037" })).toBeChecked();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("QA-59: si los gastos cambiaron, avisa, muestra el importe nuevo y conserva lo escrito", async () => {
    const user = userEvent.setup();
    const message = "Los gastos por pagar de estos viajes cambiaron. Revisa el nuevo importe.";
    postMock.mockRejectedValue(new ApiError(message, 409, "TRIP_EXPENSES_CHANGED", {}));
    await open();
    await pick(user, "TLX-1031");
    await user.click(screen.getByRole("radio", { name: /También los pagué fuera/ }));
    await chooseDate(user);
    await user.type(screen.getByLabelText(/Motivo o referencia/), "Efectivo");
    const readCandidates = getMock.getMockImplementation()!;
    getMock.mockImplementation(async (...args: unknown[]) => {
      const response = await readCandidates(...args);
      return {
        ...response,
        data: response.data.map((trip: { trip_id: string }) =>
          trip.trip_id === "TLX-1031" ? { ...trip, pending_expenses_amount: 1150 } : trip,
        ),
      };
    });
    await user.click(screen.getByRole("button", { name: "Marcar 1 viaje" }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId("mark-trips-effect")).toHaveTextContent(
        "Gastos que ya no quedan por pagar$1,150.00",
      ),
    );
    expect(screen.getByLabelText(/Motivo o referencia/)).toHaveValue("Efectivo");
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe("Menú de «Por armar»", () => {
  const row = (over: Partial<SettlementBacklogRow> = {}): SettlementBacklogRow => ({
    employeeId: "e1",
    employeeFullName: "Iván Cordero",
    branchId: null,
    branchName: null,
    periodStart: "2026-11-09",
    periodEnd: "2026-11-15",
    pendingTripsCount: 3,
    oldestTripAgeDays: 20,
    estimatedNetAmount: 8450,
    rowType: "trips_pending",
    warnings: [],
    periodOverlap: null,
    ...over,
  });
  const renderTable = (
    externalTrips: Parameters<typeof SettlementBacklogTable>[0]["externalTrips"],
    rows = [row()],
  ) => {
    const onNavigateCreate = vi.fn();
    renderUi(
      <SettlementBacklogTable
        rows={rows}
        isLoading={false}
        viewMode="table"
        onNavigateCreate={onNavigateCreate}
        externalTrips={externalTrips}
      />,
    );
    return onNavigateCreate;
  };
  const openMenu = async (user: ReturnType<typeof userEvent.setup>) => {
    screen.getByRole("button", { name: "Acciones de Iván Cordero" }).focus();
    await user.keyboard("{Enter}");
    return screen.findByRole("menu");
  };

  it("F.10: con teclado abre el pago fuera de ciclo con operador y semana ya elegidos", async () => {
    const user = userEvent.setup();
    const onNavigate = renderTable({ canDeclare: true, onMark: vi.fn() });
    const menu = await openMenu(user);
    expect(menu).toHaveTextContent("Con esta semana ya elegida");
    await user.keyboard("{Enter}");
    expect(onNavigate).toHaveBeenCalledWith(
      expect.stringMatching(/employeeId=e1&periodStart=2026-11-09&periodEnd=2026-11-15/),
    );
  });

  it("con varias semanas elige la más atrasada", async () => {
    const user = userEvent.setup();
    const onNavigate = renderTable({ canDeclare: true, onMark: vi.fn() }, [
      row({ periodStart: "2026-11-16", periodEnd: "2026-11-22" }),
      row(),
    ]);
    expect(await openMenu(user)).toHaveTextContent("Con la semana más atrasada ya elegida");
    await user.keyboard("{Enter}");
    expect(onNavigate).toHaveBeenCalledWith(expect.stringContaining("periodStart=2026-11-09"));
  });

  it("operador con solo un viaje fuera del corte: el menú abre con su semana", async () => {
    const user = userEvent.setup();
    const onNavigate = renderTable({ canDeclare: true, onMark: vi.fn() }, [
      row({ rowGroup: "out_of_cycle", outOfCycleReason: "before_start_date", estimatedNetAmount: null }),
    ]);
    await openMenu(user);
    await user.keyboard("{Enter}");
    expect(onNavigate).toHaveBeenCalledWith(expect.stringContaining("periodStart=2026-11-09"));
  });

  it("marcar entrega el operador de la fila", async () => {
    const user = userEvent.setup();
    const onMark = vi.fn();
    renderTable({ canDeclare: true, onMark });
    await openMenu(user);
    await user.click(screen.getByRole("menuitem", { name: /Marcar viajes pagados fuera/ }));
    expect(onMark).toHaveBeenCalledWith({ id: "e1", name: "Iván Cordero" });
  });

  it("F.7: sin permiso las opciones se ven apagadas, con motivo, y no hacen nada", async () => {
    const user = userEvent.setup();
    permissions.create = false;
    const onMark = vi.fn();
    const onNavigate = renderTable({ canDeclare: false, onMark });
    await openMenu(user);
    const mark = screen.getByRole("menuitem", { name: /Marcar viajes pagados fuera/ });
    expect(mark).toHaveAttribute("aria-disabled", "true");
    expect(mark).toHaveTextContent("Solo puede marcarlos quien autoriza pagos.");
    await user.click(mark);
    await user.click(screen.getByRole("menuitem", { name: /Pago fuera de ciclo/ }));
    expect(onMark).not.toHaveBeenCalled();
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it("API anterior: el menú no ofrece marcar", async () => {
    const user = userEvent.setup();
    renderTable(undefined);
    await openMenu(user);
    expect(screen.getAllByRole("menuitem")).toHaveLength(1);
  });
});

describe("ExternalTripPaymentsPage", () => {
  it("F.6: dice quién marcó, cuándo, fecha, motivo y gastos; deshacer pide confirmar", async () => {
    const user = userEvent.setup();
    const { invalidate } = renderUi(<ExternalTripPaymentsPage />);
    const line = (await screen.findByText("TLX-1031")).closest("tr")!;
    for (const text of [
      "Monterrey – Nuevo Laredo",
      "Salió el mar 10 nov",
      "Iván Cordero",
      "Semana 9 – 15 nov",
      "lun 16 nov 2026",
      "Transferencia hecha antes de usar Tlamx",
      "Por pagar",
      "$700.00",
      "Marco Aurelio",
    ]) {
      expect(line).toHaveTextContent(text);
    }
    expect(line).toHaveTextContent(/dic 2026/);

    await user.click(screen.getByRole("button", { name: "Deshacer TLX-1031 de Iván Cordero" }));
    const dialog = await screen.findByRole("dialog", { name: "¿Deshacer la marca de TLX-1031?" });
    expect(dialog).toHaveTextContent("Sus gastos ya estaban por pagar$700.00");
    expect(postMock).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Deshacer marca" }));
    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith("/settlements/external-trip-payments/m1/void", {}),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(invalidate).toHaveBeenCalledWith({ queryKey: settlementsQueryKeys.all });
  });

  it("si no se pudo deshacer, el diálogo sigue abierto con el motivo", async () => {
    const user = userEvent.setup();
    postMock.mockRejectedValue(new ApiError("sin red", 0));
    renderUi(<ExternalTripPaymentsPage />);
    await user.click(await screen.findByRole("button", { name: /^Deshacer TLX-1031/ }));
    await user.click(await screen.findByRole("button", { name: "Deshacer marca" }));
    expect(await screen.findByText(/no sabemos si se completó/)).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("F.7: sin permiso se consulta la lista y «Deshacer» sale apagado con motivo", async () => {
    settings.viewer_can_declare_external_payment = false;
    renderUi(<ExternalTripPaymentsPage />);
    expect(await screen.findByRole("button", { name: /^Deshacer TLX-1031/ })).toBeDisabled();
    expect(
      screen.getByText("Solo puede deshacerlo quien autoriza pagos."),
    ).toBeInTheDocument();
  });

  it("filtra por fecha de pago y dice cuando está vacía", async () => {
    marked = [];
    renderUi(<ExternalTripPaymentsPage />, "/?paid=last_month");
    expect(await screen.findByText("Sin resultados")).toBeInTheDocument();
    expect(getMock).toHaveBeenCalledWith("/settlements/external-trip-payments", {
      params: expect.objectContaining({
        status: "live",
        paid_from: "2026-11-01",
        paid_to: "2026-11-30",
      }),
    });
  });

  it("API anterior: no pide la lista", async () => {
    delete settings.viewer_can_declare_external_payment;
    renderUi(<ExternalTripPaymentsPage />);
    expect(await screen.findByText(/aún no está disponible/)).toBeInTheDocument();
    expect(getMock).not.toHaveBeenCalledWith(
      "/settlements/external-trip-payments",
      expect.anything(),
    );
  });
});

describe("ExternalTripsBridge", () => {
  it("muestra conteo sin monto y no aparece en cero", () => {
    const { rerender, container } = render(
      <MemoryRouter>
        <ExternalTripsBridge count={4} />
      </MemoryRouter>,
    );
    expect(screen.getByTestId("external-trips-bridge")).toHaveTextContent(
      "4 viajes pagados fuera de TlamxVer viajes",
    );
    expect(screen.getByRole("link", { name: "Ver viajes" })).toHaveAttribute(
      "href",
      "/finance/operator-payments/external-trips",
    );
    rerender(
      <MemoryRouter>
        <ExternalTripsBridge count={0} />
      </MemoryRouter>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe("Detalle del pago", () => {
  const settlement = {
    id: "s1",
    settlementNumber: "LIQ-202612-0021",
    employeeId: "e1",
    status: "draft",
    externalPeriodDeclaration: {
      id: "d1",
      periodStart: "2026-11-09",
      periodEnd: "2026-11-15",
      createdAt: "2026-12-09T16:42:00Z",
      createdByName: "Marco Aurelio",
      reason: null,
      covers: ["base_salary", "template_deductions"],
    },
  } as unknown as DriverSettlement;

  it("dice qué se pagó fuera, quién lo indicó y cuándo", () => {
    renderUi(<PeriodPaidOutsideCard settlement={settlement} canCreate />);
    const card = screen.getByTestId("settlement-paid-outside");
    expect(card).toHaveTextContent("Sueldo base y deducciones de la tarifa del 9 – 15 nov.");
    expect(card).toHaveTextContent(/Lo indicó Marco Aurelio el 09 dic 2026/);
  });

  it("sin declaración no muestra nada", () => {
    renderUi(
      <PeriodPaidOutsideCard
        settlement={{ ...settlement, externalPeriodDeclaration: null }}
        canCreate
      />,
    );
    expect(screen.queryByTestId("settlement-paid-outside")).not.toBeInTheDocument();
  });

  it("al deshacer avisa si el sueldo se paga fuera de ciclo", async () => {
    const user = userEvent.setup();
    postMock.mockResolvedValue({ data: { id: "d1", needs_off_cycle_payment: true } });
    const ui = (declaration: DriverSettlement["externalPeriodDeclaration"]) => (
      <PeriodPaidOutsideCard
        settlement={{ ...settlement, externalPeriodDeclaration: declaration }}
        canCreate
      />
    );
    const client = new QueryClient();
    const wrap = (node: ReactElement) => (
      <QueryClientProvider client={client}>
        <MemoryRouter>{node}</MemoryRouter>
      </QueryClientProvider>
    );
    const { rerender } = render(wrap(ui(settlement.externalPeriodDeclaration)));
    const undo = screen.getByRole("button", { name: "Deshacer" });
    await waitFor(() => expect(undo).toBeEnabled());
    await user.click(undo);
    await user.click(await screen.findByRole("button", { name: "Deshacer marca" }));
    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith(
        "/settlements/external-period-declarations/d1/void",
        {},
      ),
    );
    rerender(wrap(ui(null)));
    expect(await screen.findByTestId("settlement-needs-off-cycle")).toHaveTextContent(
      "Falta pagar el sueldo fuera de ciclo",
    );
    expect(screen.getByRole("link", { name: "Pagar fuera de ciclo" })).toHaveAttribute(
      "href",
      expect.stringMatching(/employeeId=e1&periodStart=2026-11-09&periodEnd=2026-11-15/),
    );
  });

  it("F.7: sin permiso, deshacer sale apagado; un rechazo del API se lee en el diálogo", async () => {
    settings.viewer_can_declare_external_payment = false;
    const { unmount } = renderUi(<PeriodPaidOutsideCard settlement={settlement} canCreate />);
    const undo = screen.getByRole("button", { name: "Deshacer" });
    expect(undo).toBeDisabled();
    expect(undo).toHaveAccessibleDescription("Solo puede deshacerlo quien autoriza pagos.");
    unmount();

    settings.viewer_can_declare_external_payment = true;
    postMock.mockRejectedValue(
      new ApiError("El pago LIQ-202612-0030 ya cuenta con esto.", 409, "PERIOD_DECLARATION_IN_USE"),
    );
    const user = userEvent.setup();
    renderUi(<PeriodPaidOutsideCard settlement={settlement} canCreate />);
    const enabled = screen.getByRole("button", { name: "Deshacer" });
    await waitFor(() => expect(enabled).toBeEnabled());
    await user.click(enabled);
    await user.click(await screen.findByRole("button", { name: "Deshacer marca" }));
    expect(await screen.findByText(/LIQ-202612-0030/)).toBeInTheDocument();
  });

  it("cancelar avisa que lo pagado fuera sigue vigente", () => {
    renderUi(<SettlementCancelDialog open onOpenChange={vi.fn()} settlement={settlement} />);
    expect(screen.getByTestId("cancel-keeps-paid-outside")).toHaveTextContent(
      "Aunque canceles, esto sigue como pagado fuera de Tlamx: sueldo base y deducciones de la tarifa.",
    );
  });
});
