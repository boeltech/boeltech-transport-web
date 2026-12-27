import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DriverSettlement } from "../../domain/entities";
import { settlementsCopy } from "../copy/settlementsCopy";
import { resolveBatchRegisterActorAlertKind } from "../utils/batchRegisterActorAlert";
import { SettlementBatchRegisterSheet } from "./SettlementBatchRegisterSheet";

const mockMutateAsync = vi.fn();
const mockToast = vi.fn();

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: mockToast }),
}));

vi.mock("../../application/hooks", () => ({
  useBatchDisburseSettlements: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
}));

const copy = settlementsCopy.workbench.batchRegister;

function makeSettlement(
  overrides: Partial<DriverSettlement> & Pick<DriverSettlement, "id" | "employeeId">,
): DriverSettlement {
  return {
    tenantId: "t1",
    settlementNumber: `PAG-${overrides.id}`,
    settlementKind: "regular",
    employeeFullName: overrides.employeeFullName ?? "Operador",
    agreementSnapshot: {} as DriverSettlement["agreementSnapshot"],
    periodStart: "2026-11-02",
    periodEnd: "2026-11-08",
    status: "approved",
    totalTripsCommission: 0,
    totalBaseSalary: 0,
    totalReimbursableExpenses: 0,
    totalBonuses: 0,
    totalAdvancesDeducted: 0,
    totalOtherDeductions: 0,
    grossAmount: 10000,
    netAmount: overrides.netAmount ?? 10000,
    currency: "MXN",
    disbursedAt: null,
    disbursedBy: null,
    disbursementMethod: null,
    disbursementReference: null,
    approvedAt: "2026-11-09T10:00:00.000Z",
    approvedBy: "user-approver",
    approvedByName: "Mario López",
    rejectionReason: null,
    notes: null,
    createdAt: "2026-11-08T00:00:00.000Z",
    updatedAt: "2026-11-09T10:00:00.000Z",
    createdBy: "user-maker",
    createdByName: "Rosa Alcántara",
    submittedBy: "user-maker",
    submittedByName: "Rosa Alcántara",
    approvalRevision: "rev-1",
    ...overrides,
  };
}

function renderSheet(
  settlements: DriverSettlement[],
  hasClabeByEmployeeId: Map<string, boolean>,
  currentUserId?: string | null,
  payDate?: string | null,
) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <SettlementBatchRegisterSheet
          open
          onOpenChange={vi.fn()}
          settlements={settlements}
          hasClabeByEmployeeId={hasClabeByEmployeeId}
          currentUserId={currentUserId}
          payDate={payDate}
          onSuccess={vi.fn()}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("SettlementBatchRegisterSheet F4 two-block", () => {
  beforeEach(() => {
    mockMutateAsync.mockReset();
    mockToast.mockReset();
    mockMutateAsync.mockResolvedValue({
      processed: [{ settlementId: "a" }],
      omitted: [],
    });
  });

  it("muestra Transferencia y Efectivo; envía un disburse por método con references", async () => {
    const user = userEvent.setup();
    const week1 = makeSettlement({
      id: "a",
      employeeId: "e1",
      employeeFullName: "Juan Pérez",
      netAmount: 40000,
      approvalRevision: "rev-1",
    });
    const week2 = makeSettlement({
      id: "a2",
      employeeId: "e1",
      employeeFullName: "Juan Pérez",
      netAmount: 46000,
      periodStart: "2026-11-09",
      periodEnd: "2026-11-15",
      approvalRevision: "rev-1b",
    });
    const cash = makeSettlement({
      id: "b",
      employeeId: "e2",
      employeeFullName: "Héctor Vázquez",
      netAmount: 10400,
      approvalRevision: "rev-2",
    });
    const clabe = new Map([
      ["e1", true],
      ["e2", false],
    ]);

    renderSheet([week1, week2, cash], clabe);

    expect(screen.getByTestId("settlement-batch-register-sheet")).toBeInTheDocument();
    expect(screen.getByTestId("batch-register-spei")).toHaveTextContent(
      copy.transfer,
    );
    expect(screen.getByTestId("batch-register-spei")).toHaveTextContent(
      "Juan Pérez",
    );
    expect(screen.getByTestId("batch-register-spei")).toHaveTextContent(
      "2 semanas",
    );
    expect(screen.getByTestId("batch-register-spei")).toHaveTextContent(
      copy.operators(1),
    );
    expect(screen.getByTestId("batch-register-spei")).toHaveTextContent(
      copy.speiPlain,
    );
    expect(screen.getByTestId("batch-register-cash")).toHaveTextContent(
      copy.cash,
    );
    expect(screen.getByTestId("batch-register-cash")).toHaveTextContent(
      "Héctor Vázquez",
    );
    expect(screen.getByTestId("batch-register-cash")).toHaveTextContent(
      copy.noClabe,
    );
    // TB4-P3-7 · D1=A: un folio por bloque/método, no «Por operador».
    expect(screen.getByLabelText(copy.cashReference)).not.toHaveAttribute("placeholder");
    expect(screen.getByLabelText(copy.cashReference)).toHaveAccessibleDescription(
      copy.cashReferenceHint,
    );
    expect(copy.cashReferenceHint).toMatch(/bloque de efectivo/i);
    expect(copy.cashReferenceHint).not.toMatch(/por operador/i);
    expect(
      screen.getByTestId("batch-register-download-receipts"),
    ).toHaveTextContent(copy.downloadCashReceipts);
    expect(screen.getByRole("heading", { name: copy.title(2) })).toBeInTheDocument();
    expect(screen.getByTestId("batch-register-submit")).toHaveTextContent(
      copy.confirm(2),
    );
    expect(screen.queryByText(/BancaNet|Banamex|dispersión/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("batch-register-actor-alert")).toHaveTextContent(
      "Rosa Alcántara",
    );

    await user.type(
      screen.getByLabelText(copy.transferReference),
      "SPEI-WEEK-45",
    );
    await user.type(screen.getByLabelText(copy.cashReference), "REC-HECTOR");
    await user.click(screen.getByTestId("batch-register-submit"));

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalledTimes(2);
    });

    const transferPayload = mockMutateAsync.mock.calls[0]?.[0] as {
      settlementIds: string[];
      references?: Record<string, string>;
      disbursementReference?: string;
      disbursementMethod?: string;
      disbursedAt: string;
      expectedRevisions: Record<string, string>;
    };
    expect(transferPayload.settlementIds).toEqual(["a", "a2"]);
    expect(transferPayload.references).toEqual({
      bank_transfer: "SPEI-WEEK-45",
    });
    expect(transferPayload.disbursementReference).toBeUndefined();
    expect(transferPayload.disbursementMethod).toBeUndefined();
    expect(transferPayload.expectedRevisions).toEqual({
      a: "rev-1",
      a2: "rev-1b",
    });

    const cashPayload = mockMutateAsync.mock.calls[1]?.[0] as {
      settlementIds: string[];
      references?: Record<string, string>;
    };
    expect(cashPayload.settlementIds).toEqual(["b"]);
    expect(cashPayload.references).toEqual({ cash: "REC-HECTOR" });
  });

  it("C23: si la sesión armó/autorizó, muestra un solo responsable (no miente)", () => {
    const own = makeSettlement({
      id: "a",
      employeeId: "e1",
      createdBy: "user-session",
      submittedBy: "user-session",
      approvedBy: "user-session",
      approvedByName: "Yo Mismo",
      createdByName: "Yo Mismo",
      submittedByName: "Yo Mismo",
    });
    renderSheet([own], new Map([["e1", true]]), "user-session");
    expect(screen.getByTestId("batch-register-actor-alert")).toHaveTextContent(
      copy.soleResponsibleAlertTitle,
    );
    expect(
      screen.queryByText(/Tú no hiciste ninguno de esos pasos/),
    ).not.toBeInTheDocument();
  });

  it("TB4-P2-1: con payDate muestra pie de días después del día de pago", () => {
    const own = makeSettlement({
      id: "a",
      employeeId: "e1",
      settlementNumber: "PAG-0601",
    });
    renderSheet([own], new Map([["e1", true]]), "other", "2026-12-09");
    expect(
      screen.getByTestId("batch-register-payday-footnote"),
    ).toHaveTextContent(/día/);
  });

  it("resolveBatchRegisterActorAlertKind distingue A/B/C", () => {
    const s = makeSettlement({
      id: "a",
      employeeId: "e1",
      createdBy: "maker",
      approvedBy: "approver",
    });
    expect(
      resolveBatchRegisterActorAlertKind({
        settlements: [s],
        userId: "other",
        armers: "Rosa",
        approvers: "Mario",
      }),
    ).toBe("separation_ok");
    expect(
      resolveBatchRegisterActorAlertKind({
        settlements: [s],
        userId: "maker",
        armers: "Rosa",
        approvers: "Mario",
      }),
    ).toBe("sole_responsible");
    expect(
      resolveBatchRegisterActorAlertKind({
        settlements: [s],
        userId: "other",
        armers: "",
        approvers: "Mario",
      }),
    ).toBe("none");
  });
});

describe("SettlementBatchRegisterSheet · cierre visual", () => {
  /** 30 por transferencia (el último con dos quincenas) y 5 en efectivo. */
  const settlements = [
    ...Array.from({ length: 30 }, (_, i) =>
      makeSettlement({
        id: `t${i}`,
        employeeId: `et${i}`,
        employeeFullName: `Transfer ${i}`,
        netAmount: 100,
        ...(i === 29 ? { periodStart: "2026-11-01", periodEnd: "2026-11-15" } : {}),
      }),
    ),
    makeSettlement({
      id: "t30",
      employeeId: "et29",
      employeeFullName: "Transfer 29",
      netAmount: 100,
      periodStart: "2026-11-16",
      periodEnd: "2026-11-30",
    }),
    ...Array.from({ length: 5 }, (_, i) =>
      makeSettlement({ id: `c${i}`, employeeId: `ec${i}`, employeeFullName: `Cash ${i}`, netAmount: 100 }),
    ),
  ];
  const clabe = new Map(settlements.map((s) => [s.employeeId, s.id.startsWith("t")]));
  const spei = () => within(screen.getByTestId("batch-register-spei"));
  const cash = () => within(screen.getByTestId("batch-register-cash"));
  const submit = () => screen.getByTestId("batch-register-submit");
  const rowsOf = (block: ReturnType<typeof within>) => block.getAllByRole("listitem").length;

  beforeEach(() => {
    mockMutateAsync.mockReset();
    mockMutateAsync.mockResolvedValue({ processed: [], omitted: [] });
  });

  it("solo el cuerpo se desplaza: encabezado y botón de pagar quedan fuera", () => {
    renderSheet(settlements, clabe);
    const body = screen.getByTestId("batch-register-body");
    expect(body).toHaveClass("overflow-y-auto", "min-h-0", "flex-1");
    expect(screen.getByTestId("settlement-batch-register-sheet")).toHaveClass("overflow-hidden");
    expect(body).toContainElement(screen.getByTestId("batch-register-cash"));
    expect(body).not.toContainElement(submit());
    expect(body).not.toContainElement(screen.getByRole("heading", { name: copy.title(35) }));
  });

  it("fecha y referencia van antes que la lista de operadores", () => {
    renderSheet(settlements, clabe);
    for (const [block, label] of [
      [spei(), copy.transferReference],
      [cash(), copy.cashReference],
    ] as const) {
      const list = block.getByRole("list");
      for (const field of [block.getByLabelText(label), block.getByLabelText(copy.disbursedAtLabel)]) {
        expect(field.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      }
    }
  });

  it("CA4: muestra 3, «Ver los N» abre cada bloque aparte y no borra lo escrito", async () => {
    const user = userEvent.setup();
    renderSheet(settlements, clabe);
    expect(rowsOf(spei())).toBe(3);
    expect(rowsOf(cash())).toBe(3);
    // La nota sale aunque el operador con varios pagos esté oculto.
    expect(spei().getByText(copy.multiWeekHint)).toBeInTheDocument();
    await user.type(spei().getByLabelText(copy.transferReference), "SPEI-1");

    const toggle = spei().getByRole("button", { name: "Ver los 30 operadores de Transferencia" });
    expect(toggle).toHaveTextContent("Ver los 30");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);

    expect(rowsOf(spei())).toBe(30);
    expect(rowsOf(cash())).toBe(3);
    expect(spei().getByTestId("batch-register-row-et29")).toHaveTextContent("2 quincenas");
    const less = spei().getByRole("button", { name: "Ver menos operadores de Transferencia" });
    expect(less).toHaveAttribute("aria-expanded", "true");
    await user.click(less);
    expect(rowsOf(spei())).toBe(3);
    expect(spei().getByLabelText(copy.transferReference)).toHaveValue("SPEI-1");
  });

  it("con 3 operadores se ven todos y no hay enlace", () => {
    renderSheet(settlements.slice(0, 3), clabe);
    expect(rowsOf(spei())).toBe(3);
    expect(screen.queryByRole("button", { name: /^Ver / })).not.toBeInTheDocument();
  });

  it("registra a todos aunque solo se vean 3", async () => {
    const user = userEvent.setup();
    renderSheet(settlements, clabe);
    await user.type(spei().getByLabelText(copy.transferReference), "SPEI-1");
    await user.type(cash().getByLabelText(copy.cashReference), "REC-1");
    await user.click(submit());

    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalledTimes(2));
    const [transfer, cashCall] = mockMutateAsync.mock.calls.map(([input]) => input);
    const ids = (prefix: string) =>
      settlements.map((s) => s.id).filter((id) => id.startsWith(prefix));
    expect(transfer.settlementIds).toEqual(ids("t"));
    expect(Object.keys(transfer.expectedRevisions)).toEqual(ids("t"));
    expect(cashCall.settlementIds).toEqual(ids("c"));
  });

  it("CA3: al fallar enfoca el primer campo con error y cada forma dice qué falta", async () => {
    const user = userEvent.setup();
    renderSheet(settlements, clabe);
    await user.click(submit());

    const reference = spei().getByLabelText(copy.transferReference);
    expect(reference).toHaveFocus();
    expect(reference).toHaveAccessibleDescription("Falta la referencia");
    expect(cash().getByText("Falta el folio del recibo")).toBeInTheDocument();
    expect(cash().queryByText("Falta la referencia")).not.toBeInTheDocument();

    await user.type(reference, "SPEI-1");
    await user.click(submit());
    expect(cash().getByLabelText(copy.cashReference)).toHaveFocus();
    expect(mockMutateAsync).not.toHaveBeenCalled();
  });

  it("CA1: el encabezado dice de qué periodo es", () => {
    renderSheet([settlements[0]!], clabe);
    expect(screen.getByText("Semana 2 – 8 nov · 1 pago · $100.00")).toBeInTheDocument();
  });
});
