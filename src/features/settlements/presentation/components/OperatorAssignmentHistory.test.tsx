import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithTheme } from "@/test/renderWithTheme";
import { OperatorAssignmentHistory } from "./OperatorAssignmentHistory";
import { settlementsCopy } from "../copy/settlementsCopy";

const copy = settlementsCopy.operatorsList.panel;

vi.mock("@features/compensation/application/hooks", () => ({
  useTemplateAssignments: () => ({
    data: {
      data: [
        {
          id: "asg-old",
          employeeId: "emp-1",
          templateId: "tpl-1",
          templateName: "Foráneo v1",
          effectiveFrom: "2026-09-01",
          effectiveTo: "2026-10-31",
          isActive: true,
          settlementsCount: 2,
        },
        {
          id: "asg-cur",
          employeeId: "emp-1",
          templateId: "tpl-2",
          templateName: "Foráneo v2",
          effectiveFrom: "2026-11-01",
          effectiveTo: null,
          isActive: true,
          settlementsCount: 0,
        },
        {
          id: "asg-off",
          employeeId: "emp-1",
          templateId: "tpl-0",
          templateName: "Local",
          effectiveFrom: "2026-01-01",
          effectiveTo: "2026-08-31",
          isActive: false,
          settlementsCount: 1,
        },
      ],
    },
    isLoading: false,
    isError: false,
  }),
  useAssignmentSettlements: (id: string) => {
    if (id === "asg-old") {
      return {
        data: {
          data: [
            {
              id: "stl-1",
              settlementNumber: "LIQ-202611-0001",
              periodStart: "2026-10-01",
              periodEnd: "2026-10-07",
              status: "disbursed",
              settlementKind: "regular",
              netAmount: 3000,
              currency: "MXN",
              disbursedAt: null,
            },
          ],
          pagination: { total: 2, page: 1, limit: 10, totalPages: 1 },
        },
        isLoading: false,
        isError: false,
      };
    }
    if (id === "asg-off") {
      return {
        data: {
          data: [
            {
              id: "stl-2",
              settlementNumber: "LIQ-202608-0009",
              periodStart: "2026-08-01",
              periodEnd: "2026-08-07",
              status: "disbursed",
              settlementKind: "regular",
              netAmount: 2500,
              currency: "MXN",
              disbursedAt: null,
            },
          ],
          pagination: { total: 1, page: 1, limit: 10, totalPages: 1 },
        },
        isLoading: false,
        isError: false,
      };
    }
    return {
      data: { data: [], pagination: { total: 0, page: 1, limit: 10, totalPages: 0 } },
      isLoading: false,
      isError: false,
    };
  },
}));

describe("OperatorAssignmentHistory (CA-U2 / CA-U4)", () => {
  it("lista tramos concluidos y desactivados, no solo vigentes", () => {
    renderWithTheme(<OperatorAssignmentHistory employeeId="emp-1" />);

    expect(screen.getByTestId("operators-history-row-asg-cur")).toBeInTheDocument();
    expect(screen.getByTestId("operators-history-row-asg-old")).toHaveAttribute(
      "data-status",
      "concluded",
    );
    expect(screen.getByTestId("operators-history-row-asg-off")).toHaveAttribute(
      "data-status",
      "deactivated",
    );
  });

  it("muestra N pagos y link al detalle del pago", () => {
    renderWithTheme(<OperatorAssignmentHistory employeeId="emp-1" />);

    expect(screen.getByTestId("operators-assignment-payments-asg-old")).toHaveTextContent(
      copy.paymentsUsed(2),
    );
    const link = screen.getByTestId("operators-payment-link-stl-1");
    expect(link).toHaveAttribute("href", "/finance/operator-payments/stl-1");
    expect(link).toHaveTextContent("LIQ-202611-0001");
    expect(screen.getByTestId("operators-assignment-payments-asg-cur")).toHaveTextContent(
      copy.paymentsNone,
    );
  });
});
