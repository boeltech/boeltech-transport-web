import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import OperatorPaymentsEntryPage from "./OperatorPaymentsEntryPage";

vi.mock("./SettlementsListPage", () => ({
  SettlementsListPage: () => <div data-testid="workbench">Workbench</div>,
}));

describe("OperatorPaymentsEntryPage (TEC-B F2 · D8)", () => {
  it("abre siempre el workbench", () => {
    render(
      <MemoryRouter initialEntries={["/finance/operator-payments"]}>
        <Routes>
          <Route path="/finance/operator-payments" element={<OperatorPaymentsEntryPage />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByTestId("workbench")).toBeInTheDocument();
  });
});
