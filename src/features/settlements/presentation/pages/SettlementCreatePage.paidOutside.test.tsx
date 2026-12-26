/** QA-43 punto 4 · «Pago fuera de ciclo» cuando el sueldo ya se pagó fuera (criterios F.1, F.2, F.7–F.10). */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { SettlementCreatePage } from "./SettlementCreatePage";

const { getMock, postMock } = vi.hoisted(() => ({ getMock: vi.fn(), postMock: vi.fn() }));

vi.mock("@shared/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/api")>()),
  apiClient: { get: getMock, post: postMock },
}));
vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({ hasPermission: () => true }),
}));
vi.mock("@features/notifications/infrastructure/notificationsApi", () => ({
  notificationsApi: { getUnreadCount: vi.fn().mockResolvedValue(0) },
}));
vi.mock("@features/compensation/infrastructure/compensationApi", () => ({
  compensationApi: {
    listAssignments: vi.fn().mockResolvedValue({
      data: [],
      pagination: { total: 0, page: 1, pageSize: 100, totalPages: 0 },
    }),
  },
}));
vi.mock("@features/employees/infrastructure/employeeRepository", () => ({
  fetchEmployees: vi.fn().mockResolvedValue({
    data: [],
    pagination: { total: 0, page: 1, limit: 100, totalPages: 1 },
  }),
  getEmployeeBasic: vi.fn().mockResolvedValue({
    id: "emp-1",
    employee_number: "001",
    first_name: "Tomás",
    last_name: "Arriaga",
    full_name: "Tomás Arriaga",
    salary_type: "weekly",
  }),
}));

type Params = Record<string, string>;
const CONCEPTS = { base_salary: 1000, fixed_allowances: 300, template_deductions: -300 };
type Concept = keyof typeof CONCEPTS;
const ALL = Object.keys(CONCEPTS) as Concept[];

/** Ejemplo aprobado: viaje $2,500, gastos $700, sueldo $1,000, prestaciones $300, deducciones −$300. */
function rawPreview(params: Params, block: Record<string, unknown> | null = {}) {
  const covers: readonly string[] =
    params.external_period_payment === "full"
      ? ALL
      : (params.external_period_covers?.split(",") ?? []);
  const pays = (concept: Concept) =>
    block !== null && !covers.includes(concept) ? CONCEPTS[concept] : 0;
  const deductions = -pays("template_deductions");
  const gross = 3200 + pays("base_salary") + pays("fixed_allowances");
  return {
    employee_id: "emp-1",
    employee_name: "Tomás Arriaga",
    period_start: params.period_start,
    period_end: params.period_end,
    agreement: {
      calculation_type: "fixed_per_trip",
      base_rate: 2500,
      has_fixed_salary: true,
      fixed_salary_amount: 1000,
      fixed_salary_period: "weekly",
      rules: [],
    },
    template: { id: "tpl", name: "Operador estándar", assignment_id: "a1", version: 1 },
    eligible_trips: [
      {
        trip_id: "t1",
        trip_code: "TLX-1042",
        route_type: "long_haul",
        scheduled_departure: "2026-11-14T08:00:00Z",
        completed_at: "2026-11-15T08:00:00Z",
        origin_city: "Monterrey",
        destination_city: "Nuevo Laredo",
        distance_km: 220,
        freight_revenue: 10000,
        calculated_commission: 2500,
        approved_reimbursable_expenses: 700,
      },
    ],
    open_advances: [],
    deductions: [],
    reimbursements: [],
    reimbursements_requiring_payee: [],
    summary: {
      total_commissions: 2500,
      total_base_salary: pays("base_salary"),
      total_fixed_allowances: pays("fixed_allowances"),
      total_reimbursements: 700,
      total_deductions: deductions,
      suggested_advance_deduction: 0,
      gross_amount: gross,
      net_amount: gross - deductions,
    },
    periodic_block:
      block === null
        ? {
            status: "not_applicable",
            settlement: null,
            suggested_period_start: null,
            external_declaration: null,
            can_pay_trip_only: true,
            concepts: null,
          }
        : {
            status: covers.length > 0 ? "excluded_external" : "included",
            settlement: null,
            suggested_period_start: null,
            external_declaration:
              covers.length > 0
                ? {
                    id: null,
                    period_start: params.period_start,
                    period_end: params.period_end,
                    created_at: null,
                    created_by_name: null,
                    reason: null,
                    covers,
                  }
                : null,
            can_pay_trip_only: true,
            concepts: ALL.map((concept) => ({
              concept,
              amount: CONCEPTS[concept],
              included: !covers.includes(concept),
            })),
            ...block,
          },
  };
}

let previewFor: (params: Params) => unknown;
let settings: Record<string, unknown>;

const WEEK = "employeeId=emp-1&periodStart=2026-11-09&periodEnd=2026-11-15";

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[`/finance/operator-payments/new?${WEEK}`]}>
        <Routes>
          <Route path="/finance/operator-payments/new" element={<SettlementCreatePage />} />
          <Route path="/finance/operator-payments/:id" element={<p>detalle del pago</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

const question = () => screen.findByTestId("salary-paid-outside-question");
const net = () => screen.getByTestId("create-net-amount");
const save = () => screen.getByRole("button", { name: "Guardar borrador" });
const submit = () => screen.queryByRole("button", { name: "Enviar a autorización" });
const include = () => screen.getByRole("radio", { name: /No, falta pagarlo/ });
const tripOnly = () => screen.getByRole("radio", { name: /Sí, paga solo el viaje/ });

describe("SettlementCreatePage · sueldo ya pagado fuera", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    previewFor = (params) => rawPreview(params);
    settings = {
      vobo_threshold_mxn: 0,
      active_approver_count: 2,
      active_executor_count: 2,
      pay_schedule: { pay_runs_start_date: "2026-11-16" },
      viewer_can_declare_external_payment: true,
    };
    getMock.mockImplementation(async (url: string, config?: { params?: Params }) => {
      if (url === "/settlements/preview") return { data: await previewFor(config?.params ?? {}) };
      if (url === "/settlements/settings") return { data: settings };
      if (url === "/settlements/external-trip-payments/candidates") {
        return {
          data: [
            {
              trip_id: "t1",
              trip_code: "TLX-1042",
              departure_day: "2026-11-14",
              origin_city: "Monterrey",
              destination_city: "Nuevo Laredo",
              estimated_pay: 2500,
              pending_expenses_amount: 700,
            },
          ],
          pagination: { total: 1, page: 1, pageSize: 100, totalPages: 1 },
        };
      }
      return { data: null };
    });
    postMock.mockResolvedValue({ data: { id: "s1", status: "draft" } });
  });

  it("F.2: antes de la fecha no hay opción marcada, total ni forma de guardar", async () => {
    renderPage();
    expect(await question()).toHaveTextContent(
      "Esta semana terminó antes del 16 nov 2026, desde cuando pagas en Tlamx.",
    );
    expect(screen.getByRole("group", { name: /¿Ya pagaste el sueldo de esta semana/ })).toBeVisible();
    expect(include()).not.toBeChecked();
    expect(tripOnly()).not.toBeChecked();
    await waitFor(() => expect(net()).toHaveTextContent("—"));
    expect(screen.getByTestId("create-perception-breakdown")).not.toBeVisible();
    expect(save()).toBeDisabled();
    expect(submit()).toBeDisabled();
    expect(screen.getByTestId("settlement-create-cta-hint")).toHaveTextContent(
      "Contesta si ya pagaste el sueldo para continuar.",
    );
    // Los dos totales se ven antes de elegir.
    expect(await question()).toHaveTextContent("$4,200.00");
    expect(await question()).toHaveTextContent("$3,200.00");
    expect(screen.queryByTestId("settlement-salary-before-start-date")).not.toBeInTheDocument();
  });

  it("F.1: «solo el viaje» muestra y crea $3,200, y el resumen dice qué se quitó", async () => {
    const user = userEvent.setup();
    renderPage();
    await question();
    await user.click(tripOnly());
    await waitFor(() => expect(net()).toHaveTextContent("$3,200.00"));
    const summary = screen.getByTestId("paid-outside-summary");
    expect([...summary.querySelectorAll("s")].map((node) => node.textContent)).toEqual([
      "$1,000.00",
      "$300.00",
      "-$300.00",
    ]);
    expect(summary).toHaveTextContent("Con la semana completa serían $4,200.00.");
    expect(within(screen.getByTestId("create-perception-breakdown")).queryByText(/^Sueldo base/)).toBeNull();

    await user.click(save());
    expect(await screen.findByText("detalle del pago")).toBeInTheDocument();
    expect(postMock).toHaveBeenCalledWith(
      "/settlements",
      expect.objectContaining({
        externalPeriodPayment: { scope: "full" },
        customItems: [],
        tripIds: ["t1"],
      }),
    );
  });

  it("pago parcial: desmarcar prestaciones las paga aquí ($3,500)", async () => {
    const user = userEvent.setup();
    renderPage();
    await question();
    await user.click(tripOnly());
    await user.click(await screen.findByRole("checkbox", { name: "Prestaciones fijas" }));
    await waitFor(() => expect(net()).toHaveTextContent("$3,500.00"));
    expect(
      screen.getByRole("checkbox", { name: /Prestaciones fijas.*entran en este pago/ }),
    ).not.toBeChecked();
    expect(screen.getByTestId("paid-outside-summary")).not.toHaveTextContent("Prestaciones fijas");
    await user.click(save());
    await waitFor(() =>
      expect(postMock).toHaveBeenCalledWith(
        "/settlements",
        expect.objectContaining({
          externalPeriodPayment: {
            scope: "partial",
            covers: ["base_salary", "template_deductions"],
          },
        }),
      ),
    );
  });

  it("sin ninguna casilla no se puede guardar y lo dice", async () => {
    const user = userEvent.setup();
    renderPage();
    await question();
    await user.click(tripOnly());
    for (const name of ["Sueldo base", "Prestaciones fijas", "Deducciones de la tarifa"]) {
      await user.click(await screen.findByRole("checkbox", { name }));
    }
    expect(await question()).toHaveTextContent("Marca al menos una parte");
    expect(net()).toHaveTextContent("—");
    expect(save()).toBeDisabled();
  });

  it("mientras recalcula no enseña el total anterior ni deja enviar", async () => {
    const user = userEvent.setup();
    let release: (value: unknown) => void = () => undefined;
    previewFor = (params) =>
      params.external_period_payment
        ? new Promise((resolve) => {
            release = () => resolve(rawPreview(params));
          })
        : rawPreview(params);
    renderPage();
    await question();
    await user.click(include());
    await waitFor(() => expect(net()).toHaveTextContent("$4,200.00"));
    await user.click(tripOnly());
    expect(net()).not.toHaveTextContent("$");
    expect(net()).toHaveAttribute("aria-busy", "true");
    expect(save()).toBeDisabled();
    expect(submit()).toBeDisabled();
    release(null);
    await waitFor(() => expect(net()).toHaveTextContent("$3,200.00"));
    expect(save()).toBeEnabled();
  });

  it("si la vista previa no confirma lo elegido, no se guarda", async () => {
    const user = userEvent.setup();
    // API que ignora la opción: devuelve el periodo completo.
    previewFor = (params) =>
      rawPreview({ period_start: params.period_start!, period_end: params.period_end! });
    renderPage();
    await question();
    await user.click(tripOnly());
    await waitFor(() =>
      expect(screen.getByTestId("settlement-create-cta-hint")).toHaveTextContent(
        "Tlamx no confirmó este cálculo",
      ),
    );
    expect(net()).toHaveTextContent("—");
    expect(save()).toBeDisabled();
  });

  it("cambiar de periodo borra la respuesta", async () => {
    const user = userEvent.setup();
    Element.prototype.scrollIntoView = vi.fn();
    Element.prototype.hasPointerCapture ??= () => false;
    settings = { ...settings, pay_schedule: { pay_runs_start_date: "2027-06-01" } };
    renderPage();
    await question();
    await user.click(tripOnly());
    await waitFor(() => expect(net()).toHaveTextContent("$3,200.00"));
    const choose = async (index: number) => {
      await user.click(screen.getByRole("combobox", { name: /Semana/i }));
      const options = await screen.findAllByRole("option");
      const label = options[index]!.textContent;
      await user.click(options[index]!);
      return label;
    };
    await choose(1);
    await waitFor(() => expect(net()).toHaveTextContent("—"));
    expect(tripOnly()).not.toBeChecked();
    expect(save()).toBeDisabled();
  });

  it("F.2: en un periodo posterior viene «No, falta pagarlo» y el alta no cambia", async () => {
    settings = { ...settings, pay_schedule: { pay_runs_start_date: "2026-11-09" } };
    const user = userEvent.setup();
    renderPage();
    await question();
    await waitFor(() => expect(include()).toBeChecked());
    await waitFor(() => expect(net()).toHaveTextContent("$4,200.00"));
    await user.click(save());
    await waitFor(() => expect(postMock).toHaveBeenCalled());
    expect(postMock.mock.calls[0]?.[1]).not.toHaveProperty("externalPeriodPayment");
  });

  it("API anterior: no aparece la opción y se conserva el aviso", async () => {
    previewFor = (params) => {
      const raw = rawPreview(params);
      const { status, settlement, suggested_period_start } = raw.periodic_block;
      return { ...raw, periodic_block: { status, settlement, suggested_period_start } };
    };
    delete settings.viewer_can_declare_external_payment;
    renderPage();
    expect(await screen.findByTestId("settlement-salary-before-start-date")).toHaveTextContent(
      "no crees este pago",
    );
    expect(screen.queryByTestId("salary-paid-outside-question")).not.toBeInTheDocument();
    await waitFor(() => expect(net()).toHaveTextContent("$4,200.00"));
    expect(save()).toBeEnabled();
  });

  it("F.7: sin permiso, «solo el viaje» y marcar salen apagados con su motivo", async () => {
    settings = { ...settings, viewer_can_declare_external_payment: false };
    previewFor = (params) => rawPreview(params, { can_pay_trip_only: false });
    renderPage();
    await question();
    expect(tripOnly()).toBeDisabled();
    expect(tripOnly()).toHaveAccessibleDescription(/Solo puede elegirlo quien arma pagos/);
    const mark = screen.getByRole("button", { name: "Marcar el viaje como pagado fuera" });
    expect(mark).toBeDisabled();
    expect(mark).toHaveAccessibleDescription("Solo puede marcarlos quien autoriza pagos.");
  });

  it("F.9: un contratista no ve la pregunta", async () => {
    previewFor = (params) => rawPreview(params, null);
    renderPage();
    await screen.findByText("TLX-1042");
    await waitFor(() => expect(net()).toHaveTextContent("$3,200.00"));
    expect(screen.queryByTestId("salary-paid-outside-question")).not.toBeInTheDocument();
    expect(save()).toBeEnabled();
  });

  it("un periodo ya declarado dice quién y cuándo, sin volver a preguntar", async () => {
    previewFor = (params) =>
      rawPreview({ ...params, external_period_payment: "full" }, {
        external_declaration: {
          id: "d1",
          period_start: "2026-11-09",
          period_end: "2026-11-15",
          created_at: "2026-12-09T16:42:00Z",
          created_by_name: "Marco Aurelio",
          reason: null,
          covers: ALL,
        },
      });
    renderPage();
    expect(await screen.findByTestId("settlement-period-paid-outside")).toHaveTextContent(
      /Sueldo base, prestaciones fijas y deducciones de la tarifa: no va en este pago\. Lo indicó Marco Aurelio/,
    );
    expect(screen.queryByTestId("salary-paid-outside-question")).not.toBeInTheDocument();
    await waitFor(() => expect(net()).toHaveTextContent("$3,200.00"));
  });

  it("F.8: si el viaje se marcó mientras tanto, el rechazo se queda a la vista y recalcula", async () => {
    const user = userEvent.setup();
    postMock.mockRejectedValue(
      new ApiError("TLX-1042 ya se marcó como pagado fuera de Tlamx.", 409, "TRIP_PAID_EXTERNALLY", {}),
    );
    renderPage();
    await question();
    await user.click(tripOnly());
    await waitFor(() => expect(save()).toBeEnabled());
    const before = getMock.mock.calls.filter(([url]) => url === "/settlements/preview").length;
    await user.click(save());
    expect(await screen.findByText("No se creó el pago")).toBeInTheDocument();
    expect(screen.getByText(/TLX-1042 ya se marcó/)).toBeInTheDocument();
    await waitFor(() =>
      expect(
        getMock.mock.calls.filter(([url]) => url === "/settlements/preview").length,
      ).toBeGreaterThan(before),
    );
  });

  it("F.10: se contesta con teclado y el enlace abre el diálogo con ese viaje elegido", async () => {
    const user = userEvent.setup();
    renderPage();
    await question();
    include().focus();
    await user.keyboard("{ArrowDown}");
    expect(tripOnly()).toBeChecked();
    screen.getByRole("button", { name: "Marcar el viaje como pagado fuera" }).focus();
    await user.keyboard("{Enter}");
    const dialog = await screen.findByRole("dialog", {
      name: "Marcar viajes pagados fuera de Tlamx",
    });
    expect(await within(dialog).findByRole("checkbox", { name: "Elegir TLX-1042" })).toBeChecked();
  });
});
