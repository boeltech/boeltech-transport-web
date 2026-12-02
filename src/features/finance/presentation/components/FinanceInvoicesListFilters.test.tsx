import type { ComponentProps } from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { financeCopy } from "../copy";
import { FinanceInvoicesListFilters } from "./FinanceInvoicesListFilters";

function renderFilters(
  overrides: Partial<ComponentProps<typeof FinanceInvoicesListFilters>> = {},
) {
  return render(
    <FinanceInvoicesListFilters
      tipo="all"
      cobro="all"
      monthValue="all"
      currentMonthKey="2026-12"
      activePanelFilterCount={0}
      onTipoChange={vi.fn()}
      onCobroChange={vi.fn()}
      onMonthChange={vi.fn()}
      {...overrides}
    />,
  );
}

describe("FinanceInvoicesListFilters", () => {
  it("muestra trigger Filtros sin campos cuando idle", () => {
    renderFilters();

    expect(
      screen.getByRole("button", {
        name: new RegExp(financeCopy.invoices.workbench.showFilters, "i"),
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("combobox", {
        name: financeCopy.invoices.tipo.filterLabel,
      }),
    ).not.toBeInTheDocument();
  });

  it("con recortes activos abre panel y muestra badge + Tipo", () => {
    renderFilters({
      tipo: "primary_transport",
      activePanelFilterCount: 1,
    });

    expect(screen.getByText("1")).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", {
        name: financeCopy.invoices.tipo.filterLabel,
      }),
    ).toBeInTheDocument();
  });

  it("sin showCobro oculta Cómo se cobra (RL5 despachador)", () => {
    renderFilters({
      showCobro: false,
      activePanelFilterCount: 1,
      tipo: "accessory",
    });

    expect(
      screen.queryByRole("combobox", {
        name: financeCopy.invoices.cobro.filterLabel,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("combobox", {
        name: financeCopy.invoices.tipo.filterLabel,
      }),
    ).toBeInTheDocument();
  });
});
