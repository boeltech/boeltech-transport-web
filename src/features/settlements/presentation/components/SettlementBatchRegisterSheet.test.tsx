import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { DriverSettlement } from "../../domain/entities";
import { settlementsCopy } from "../copy/settlementsCopy";
import {
  resolveBatchRegisterActorAlertKind,
  SettlementBatchRegisterSheet,
} from "./SettlementBatchRegisterSheet";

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
    // TB4-P3-7 · D1=A: un folio por bloque/método (placeholder), no «Por operador».
    expect(screen.getByLabelText(copy.cashReference)).toHaveAttribute(
      "placeholder",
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
