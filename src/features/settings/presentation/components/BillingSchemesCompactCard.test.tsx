import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { billingSchemesCopy } from "../copy/billingSchemesCopy";
import { BillingSchemesCompactCard } from "./BillingSchemesCompactCard";

const mockHasPermission = vi.fn();
const { schemesState, previewState } = vi.hoisted(() => ({
  schemesState: { data: [] as unknown[] },
  previewState: {
    data: null as null | Record<string, string | null>,
  },
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({ hasPermission: mockHasPermission }),
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("../../application/hooks/useBillingSchemes", () => ({
  useBillingSchemes: () => ({
    data: schemesState.data,
    isLoading: false,
    isError: false,
  }),
  useBillingSchemeClients: () => ({
    data: [
      {
        id: "c1",
        legalName: "ESCUELA KEMPER URGATE",
        taxId: null,
        invoiceAutoDispatchEnabled: true,
        repAutoDispatchEnabled: false,
      },
    ],
    isLoading: false,
    isError: false,
  }),
  useCreateBillingScheme: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useUpdateBillingScheme: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDeleteBillingScheme: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@features/finance/application/hooks/useBillingDispatchRuns", () => ({
  useBillingDispatchPeriodPreview: () => ({
    data: previewState.data,
    isLoading: false,
    isError: false,
  }),
}));

function renderCard() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter>
        <BillingSchemesCompactCard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("BillingSchemesCompactCard", () => {
  beforeEach(() => {
    schemesState.data = [];
    previewState.data = null;
    mockHasPermission.mockImplementation(
      (module: string, action: string) =>
        module === "invoices" && (action === "read" || action === "update"),
    );
  });

  it("empty primer uso: ritmo + CTA crear + atajo a clientes (sin Mandar)", () => {
    renderCard();

    expect(
      screen.getByText(billingSchemesCopy.list.title),
    ).toBeInTheDocument();
    expect(
      screen.getByText(billingSchemesCopy.list.emptyTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(billingSchemesCopy.list.emptyDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: billingSchemesCopy.page.clientsCta }),
    ).toHaveAttribute("href", "/clients");
    expect(
      screen.getByRole("button", {
        name: billingSchemesCopy.list.emptyCta,
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Mandar/i })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Armar/i }),
    ).not.toBeInTheDocument();
  });

  it("accountant sin update no ve el alta", () => {
    mockHasPermission.mockImplementation(
      (module: string, action: string) =>
        module === "invoices" && action === "read",
    );
    renderCard();

    expect(
      screen.queryByRole("button", {
        name: billingSchemesCopy.list.emptyCta,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: billingSchemesCopy.list.add }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(billingSchemesCopy.list.emptyTitle),
    ).toBeInTheDocument();
  });

  it("W19: ítems sin acciones (regla · N clientes); Editar y Más en el header del detalle", () => {
    schemesState.data = [
      {
        id: "s-weekly",
        tenantId: "t",
        name: "Corte semanal Lunes",
        cadenceKind: "periodic_weekly",
        params: { weekdays: [1] },
        isDefault: true,
        isActive: true,
        createdAt: "",
        updatedAt: "",
      },
      {
        id: "s-event",
        tenantId: "t",
        name: "Diario al vuelo",
        cadenceKind: "event",
        params: { windowHours: 48 },
        isDefault: false,
        isActive: true,
        createdAt: "",
        updatedAt: "",
      },
    ];
    previewState.data = {
      cutDate: "2026-11-30",
      inclusiveStart: "2026-11-23",
      inclusiveEnd: "2026-11-29",
      nextCutAt: "2026-12-07",
    };
    renderCard();

    // Una sola «Editar» (en el detalle), no una por ítem; sin «Desactivar» visible.
    expect(
      screen.getAllByRole("button", { name: billingSchemesCopy.detail.edit }),
    ).toHaveLength(1);
    expect(
      screen.queryByRole("button", { name: billingSchemesCopy.detail.deactivate }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: billingSchemesCopy.detail.more }),
    ).toBeInTheDocument();
    // «Nueva frecuencia» secundaria + atajo a Correo del periodo.
    expect(
      screen.getByRole("button", { name: billingSchemesCopy.list.add }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: billingSchemesCopy.page.periodMailCta }),
    ).toHaveAttribute("href", billingSchemesCopy.page.periodMailHref);
    // 2.ª línea del ítem con N clientes.
    expect(screen.getAllByText(/· 1 cliente$/).length).toBeGreaterThan(0);
    // Próximo corte con el rango que entra (periodos contiguos).
    expect(
      screen.getByText(
        billingSchemesCopy.detail.nextCutWithRange("lun 7 dic", "30 nov", "6 dic"),
      ),
    ).toBeInTheDocument();
  });

  it("H-2: al editar, si el ritmo diverge de lo guardado oculta calendario y avisa pending", async () => {
    const user = userEvent.setup();
    const savedCutLabel = billingSchemesCopy.detail.nextCutWithRange(
      "lun 7 dic",
      "30 nov",
      "6 dic",
    );
    schemesState.data = [
      {
        id: "s-weekly",
        tenantId: "t",
        name: "Corte semanal Lunes",
        cadenceKind: "periodic_weekly",
        params: { weekdays: [1] },
        isDefault: true,
        isActive: true,
        createdAt: "",
        updatedAt: "",
      },
    ];
    previewState.data = {
      cutDate: "2026-11-30",
      inclusiveStart: "2026-11-23",
      inclusiveEnd: "2026-11-29",
      nextCutAt: "2026-12-07",
    };
    renderCard();

    await user.click(
      screen.getByRole("button", { name: billingSchemesCopy.detail.edit }),
    );

    const sheet = screen.getByRole("dialog");
    // Con ritmo igual a lo guardado: corte/calendario de period-preview en el form.
    expect(within(sheet).getByText(new RegExp(savedCutLabel))).toBeInTheDocument();
    expect(
      within(sheet).getByText(billingSchemesCopy.calendar.title),
    ).toBeInTheDocument();
    expect(
      within(sheet).queryByText(billingSchemesCopy.form.previewNextCutPending),
    ).not.toBeInTheDocument();

    const monthlyRadio = within(sheet).getByDisplayValue("periodic_monthly");
    await user.click(monthlyRadio);
    expect(monthlyRadio).toBeChecked();

    // Divergencia: no mezclar API guardada; pending como al crear.
    expect(
      within(sheet).getByText(
        new RegExp(billingSchemesCopy.form.previewNextCutPending),
      ),
    ).toBeInTheDocument();
    expect(
      within(sheet).queryByText(new RegExp(savedCutLabel)),
    ).not.toBeInTheDocument();
    expect(
      within(sheet).queryByText(billingSchemesCopy.calendar.title),
    ).not.toBeInTheDocument();
  });
});
