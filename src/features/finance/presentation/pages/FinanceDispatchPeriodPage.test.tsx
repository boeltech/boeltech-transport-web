import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { FinanceDispatchPeriodPage } from "./FinanceDispatchPeriodPage";

describe("FinanceDispatchPeriodPage", () => {
  it("redirige a /finance/dispatch?tab=period (A1-18)", () => {
    render(
      <MemoryRouter initialEntries={["/finance/dispatch/period?dispatch_status=failed"]}>
        <Routes>
          <Route
            path="/finance/dispatch/period"
            element={<FinanceDispatchPeriodPage />}
          />
          <Route
            path="/finance/dispatch"
            element={<div data-testid="workbench">Envíos</div>}
          />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByTestId("workbench")).toBeInTheDocument();
  });
});
