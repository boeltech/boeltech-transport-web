import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { SettlementCreateEntryPage } from "./SettlementCreateEntryPage";

const create = vi.fn();
const mutation = { isPending: false, isError: false, error: null as unknown };
const mockToast = vi.fn();
const payments = [
  {
    id: "stl-week",
    settlementNumber: "LIQ-202612-0021",
    settlementKind: "regular",
    status: "disbursed",
    periodStart: "2026-12-14",
    periodEnd: "2026-12-20",
    netAmount: 6420,
  },
  {
    id: "stl-reimb",
    settlementNumber: "LIQ-202612-0022",
    settlementKind: "reimbursement_only",
    status: "disbursed",
    periodStart: "2026-12-14",
    periodEnd: "2026-12-20",
    netAmount: 300,
  },
];

vi.mock("../../application/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../application/hooks")>();
  return {
    ...actual,
    useCreateComplementSettlement: () => ({ mutateAsync: create, ...mutation }),
    useSettlements: () => ({ data: { data: payments }, isLoading: false, isError: false }),
    useDriverAdvances: ({ status }: { status: string }) => ({
      isLoading: false,
      data: { data: status === "disbursed" ? [{ balanceRemaining: 1200 }] : [] },
    }),
  };
});
vi.mock("../hooks/useOperatorTripOptions", () => ({
  useOperatorTripOptions: () => ({ options: [], hasDriver: true, isLoading: false }),
}));
vi.mock("@features/employees/application", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/employees/application")>()),
  useEmployeeBasic: (id: string) => ({
    data: id ? { firstName: "Pedro", lastName: "Infante", salaryType: "weekly" } : undefined,
  }),
}));
vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast: mockToast }),
}));
vi.mock("@shared/ui/employee-async-combobox", () => ({
  EmployeeAsyncCombobox: ({ label }: { label: string }) => <span>{label}</span>,
}));

const WEEK = "employeeId=emp-1&periodStart=2026-12-14&periodEnd=2026-12-20";

function renderPage(kind = "complement", query = WEEK) {
  render(
    <MemoryRouter initialEntries={[`/finance/operator-payments/new?kind=${kind}&${query}`]}>
      <Routes>
        <Route path="/finance/operator-payments/new" element={<SettlementCreateEntryPage />} />
        <Route path="/finance/operator-payments/:id" element={<div data-testid="detail" />} />
      </Routes>
    </MemoryRouter>,
  );
}

const write = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const fill = (concept: string, amount: string) => {
  write("Concepto", concept);
  write("Importe", amount);
};
const submit = () => fireEvent.click(screen.getByRole("button", { name: "Enviar a autorización" }));

describe("SettlementComplementCreatePage", () => {
  beforeEach(() => {
    create.mockReset();
    create.mockResolvedValue({ id: "stl-new", status: "pending_approval" });
    mockToast.mockReset();
    Object.assign(mutation, { isPending: false, isError: false, error: null });
  });

  it("envía directo solo lo escrito, en su semana, y abre el pago", async () => {
    renderPage();
    fill("Bono de diciembre", "1500");
    expect(screen.getByTestId("complement-total")).toHaveTextContent("$1,500.00");
    expect(screen.getByTestId("complement-summary")).toHaveTextContent(
      "No cuenta como pago de la semana.",
    );
    expect(screen.getByTestId("complement-summary")).toHaveTextContent(
      "Tlamx no calcula ISR ni IMSS de este pago. Avísale a quien lleva tu nómina.",
    );
    submit();

    expect(await screen.findByTestId("detail")).toBeInTheDocument();
    expect(create).toHaveBeenCalledTimes(1);
    expect(create.mock.calls[0]![0].payload).toEqual({
      employeeId: "emp-1",
      periodStart: "2026-12-14",
      periodEnd: "2026-12-20",
      motive: null,
      items: [{ description: "Bono de diciembre", amount: 1500, tripId: null }],
      notes: null,
      submitForApproval: true,
    });
  });

  it("reintentar lo mismo conserva la llave; cambiar algo la cambia", async () => {
    create.mockRejectedValue(new ApiError("Error de conexión.", 0, "NETWORK_ERROR"));
    renderPage();
    fill("Bono", "1500");
    submit();
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    submit();
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
    write("Importe", "1600");
    submit();
    await waitFor(() => expect(create).toHaveBeenCalledTimes(3));

    const keys = create.mock.calls.map(([input]) => input.idempotencyKey);
    expect(keys[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it("sin respuesta del servidor no afirma que falló", () => {
    Object.assign(mutation, { isError: true, error: new ApiError("Conexión", 0, "NETWORK_ERROR") });
    renderPage();
    expect(screen.getByTestId("complement-error")).toHaveTextContent(
      "No sabemos si el pago se creó.",
    );
    expect(screen.queryByText("No se creó el pago")).not.toBeInTheDocument();
  });

  it("vacío no envía y dice qué falta", async () => {
    renderPage("complement", "");
    submit();
    expect((await screen.findAllByText("Elige al operador")).length).toBeGreaterThan(0);
    expect(create).not.toHaveBeenCalled();
  });

  it("«Sí, elegir el pago» lleva al detalle del pago de esa semana y no crea otro", () => {
    renderPage();
    fireEvent.click(screen.getByRole("radio", { name: /Sí, elegir el pago/ }));

    expect(screen.queryByTestId("complement-item")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Enviar a autorización" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Abrir el pago" }));
    expect(screen.getByTestId("detail")).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();
  });

  it("al pasar a finiquito conserva lo escrito y lo manda con su motivo", async () => {
    renderPage();
    fill("Prima de antigüedad", "9000");
    fireEvent.click(screen.getByRole("radio", { name: /Finiquito/ }));

    expect(screen.getByText("Tlamx no calcula el finiquito.")).toBeInTheDocument();
    expect(screen.queryByText("3. ¿Corrige un pago que ya hiciste?")).not.toBeInTheDocument();
    const balances = screen.getByTestId("complement-open-balances");
    expect(balances).toHaveTextContent("$1,200.00");
    expect(within(balances).getByRole("link", { name: "Ver anticipos" })).toBeInTheDocument();
    submit();

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0]![0].payload).toMatchObject({
      motive: "finiquito",
      items: [{ description: "Prima de antigüedad", amount: 9000 }],
    });
  });
});
