import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import type { Employee } from "../../../domain/entities";
import { EmployeeCompensationTab } from "./EmployeeCompensationTab";

vi.mock("@features/compensation/application", () => ({
  useTemplateAssignments: () => ({
    isLoading: false,
    data: {
      data: [
        {
          id: "a-current",
          employeeId: "emp-1",
          templateId: "tpl-1",
          templateName: "Local estándar",
          templateVersion: 3,
          effectiveFrom: "2026-08-16",
          effectiveTo: "2026-12-15",
          isActive: true,
        },
        {
          id: "a-next",
          employeeId: "emp-1",
          templateId: "tpl-2",
          templateName: "Foráneo estándar",
          templateVersion: 2,
          effectiveFrom: "2026-12-16",
          effectiveTo: null,
          isActive: true,
        },
      ],
      pagination: { total: 2, page: 1, limit: 50, totalPages: 1 },
    },
  }),
}));

vi.mock("@features/settlements/application", () => ({
  useSettlements: () => ({
    data: {
      data: [
        {
          id: "pay-1",
          netAmount: 5480,
          periodEnd: "2026-11-17",
        },
      ],
      pagination: { total: 1, page: 1, limit: 1, totalPages: 1 },
    },
  }),
}));

vi.mock("@features/settlements/application/settlementsRoutes", () => ({
  SETTLEMENTS_OPERATORS_PATH: "/finance/operator-payments/operators",
}));

const employee = {
  id: "emp-1",
  baseSalary: 5000,
  salaryType: "biweekly",
  paymentMethod: "bank_transfer",
  bankClabe: "0123456789014410",
} as Employee;

describe("EmployeeCompensationTab (TEC-A F4 · D1)", () => {
  it("muestra tarifa solo lectura y enlace a Operadores", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-01T18:00:00Z"));

    render(
      <MemoryRouter>
        <EmployeeCompensationTab employee={employee} />
      </MemoryRouter>,
    );

    const card = screen.getByTestId("employee-tariff-readonly-card");
    expect(card).toHaveTextContent("solo lectura");
    expect(card).toHaveTextContent("Local estándar v3");
    expect(card).toHaveTextContent("Foráneo estándar v2");
    expect(card).toHaveTextContent("$5,480.00");
    expect(
      screen.getByRole("link", { name: "Ver en Operadores" }),
    ).toHaveAttribute(
      "href",
      "/finance/operator-payments/operators?employee=emp-1",
    );

    vi.useRealTimers();
  });
});
