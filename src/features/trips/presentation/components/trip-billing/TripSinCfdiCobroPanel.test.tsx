import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import type { Trip } from "@features/trips/domain";
import { TripStatus } from "@features/trips/domain";
import { tripInvoicingFixture } from "@features/trips/test/tripInvoicingFixture";

import { billingCopy } from "../../copy/tripDetail/billingCopy";
import { cfdiEmissionIntentCopy } from "../../copy/cfdiEmissionIntentCopy";
import { TripSinCfdiCobroPanel } from "./TripSinCfdiCobroPanel";

vi.mock("../TripLiquidacionControl", () => ({
  TripLiquidacionControl: () => (
    <div data-testid="trip-factura-viaje-panel-stub" />
  ),
}));

vi.mock("@features/trips/application", () => ({
  useOperationalCashReceipts: () => ({
    data: [],
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: () => true,
  }),
}));

function baseTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: "trip-1",
    tripCode: "TLX-1",
    tenantId: "t1",
    vehicleId: "v1",
    driverId: "d1",
    clientId: "c1",
    originBranchId: null,
    scheduledDeparture: new Date("2026-11-12T12:00:00Z"),
    scheduledArrival: new Date("2026-11-12T20:00:00Z"),
    actualDeparture: null,
    actualArrival: null,
    mileage: { start: null, end: null },
    originCity: "Monterrey",
    originState: "NL",
    destinationCity: "Saltillo",
    destinationState: "COAH",
    cargo: {
      description: null,
      weight: null,
      volume: null,
      units: null,
      value: null,
    },
    costs: {
      baseRate: 18500,
      fuelCost: 0,
      tollCost: 0,
      otherCosts: 0,
      totalCost: 0,
    },
    detailedCosts: null,
    profitability: null,
    status: TripStatus.SCHEDULED,
    operationalOutcome: "standard",
    falseTripDeclaredAt: null,
    falseTripDeclaredBy: null,
    falseTripDeclaredByName: null,
    notes: null,
    cancellationReason: null,
    invoicing: tripInvoicingFixture(),
    requiresFiscalAttention: false,
    requiresFiscalAttentionAt: null,
    fiscalAttention: null,
    fiscalActionRequired: null,
    totalDistRec: null,
    idCcp: null,
    cfdiDocumentIntent: "ingreso",
    cfdiEmissionIntent: "sin_cfdi_efectivo",
    operationalCashCollectedAt: null,
    operationalCashAmount: null,
    operationalCashNote: null,
    operationalCash: {
      status: "pending",
      collectedTotal: 0,
      pendingAmount: 18500,
      baseRate: 18500,
      receiptCount: 0,
    },
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: null,
    updatedBy: null,
    ...overrides,
  } as Trip;
}

function renderPanel(trip: Trip) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TripSinCfdiCobroPanel trip={trip} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("TripSinCfdiCobroPanel", () => {
  it("operativo: Por cobrar empuja deuda + hint Registrar + badge Pendiente", () => {
    renderPanel(baseTrip());
    expect(screen.getByText(billingCopy.sinCfdi.porCobrar)).toBeInTheDocument();
    expect(screen.getByTestId("trip-cobro-por-cobrar-value").textContent).toMatch(
      /18[,.]?500/,
    );
    expect(screen.getByTestId("trip-cobro-status-badge")).toHaveTextContent(
      cfdiEmissionIntentCopy.cash.statusPending,
    );
    expect(
      screen.getByText(
        new RegExp(
          `Usa «${cfdiEmissionIntentCopy.cash.ctaRegister}» en el encabezado`,
        ),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(billingCopy.sinCfdi.banner)).toBeInTheDocument();
  });

  it("M-4: Reserva (draft) no manda a un «Registrar cobro» que no existe en el encabezado", () => {
    renderPanel(baseTrip({ status: TripStatus.DRAFT }));
    expect(screen.getByTestId("trip-cobro-register-hint")).toHaveTextContent(
      billingCopy.sinCfdi.registerHintDraft,
    );
    expect(
      screen.queryByText(
        new RegExp(
          `Usa «${cfdiEmissionIntentCopy.cash.ctaRegister}» en el encabezado`,
        ),
      ),
    ).not.toBeInTheDocument();
  });

  it("M-4: programado conserva el hint hacia «Registrar cobro» del encabezado", () => {
    renderPanel(baseTrip({ status: TripStatus.SCHEDULED }));
    expect(screen.getByTestId("trip-cobro-register-hint")).toHaveTextContent(
      `Usa «${cfdiEmissionIntentCopy.cash.ctaRegister}» en el encabezado`,
    );
  });

  it("K-20: la columna principal permite encogerse (min-w-0)", () => {
    renderPanel(baseTrip());
    expect(screen.getByTestId("trip-billing-sin-cfdi-main")).toHaveClass(
      "min-w-0",
    );
  });

  it("UX-C0 D3: cancelled → Por cobrar No aplica, badge ≠ Pendiente, sin hint Registrar", () => {
    renderPanel(
      baseTrip({
        status: TripStatus.CANCELLED,
        operationalCash: {
          status: "pending",
          collectedTotal: 0,
          pendingAmount: 18500,
          baseRate: 18500,
          receiptCount: 0,
        },
      }),
    );

    expect(
      screen.getByText(billingCopy.sinCfdi.cancelledBanner),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.sinCfdi.banner),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.sinCfdi.cancelledPorCobrarLabel),
    ).toBeInTheDocument();
    expect(screen.getByTestId("trip-cobro-por-cobrar-value")).toHaveTextContent(
      billingCopy.sinCfdi.cancelledPorCobrarValue,
    );
    expect(screen.getByTestId("trip-cobro-status-badge")).toHaveTextContent(
      billingCopy.sinCfdi.cancelledBadge,
    );
    expect(screen.getByTestId("trip-cobro-status-badge")).not.toHaveTextContent(
      cfdiEmissionIntentCopy.cash.statusPending,
    );
    expect(
      screen.queryByText(
        new RegExp(
          `Usa «${cfdiEmissionIntentCopy.cash.ctaRegister}» en el encabezado`,
        ),
      ),
    ).not.toBeInTheDocument();
  });

  it("UX-C0 D3: cancelled con anticipo muestra Cobrado parcial y Por cobrar No aplica", () => {
    renderPanel(
      baseTrip({
        status: TripStatus.CANCELLED,
        operationalCash: {
          status: "partial",
          collectedTotal: 3000,
          pendingAmount: 15500,
          baseRate: 18500,
          receiptCount: 1,
        },
      }),
    );

    expect(screen.getByTestId("trip-cobro-status-badge")).toHaveTextContent(
      cfdiEmissionIntentCopy.cash.statusPartial,
    );
    expect(screen.getByTestId("trip-cobro-por-cobrar-value")).toHaveTextContent(
      billingCopy.sinCfdi.cancelledPorCobrarValue,
    );
    expect(
      screen.queryByText(
        new RegExp(
          `Usa «${cfdiEmissionIntentCopy.cash.ctaRegister}» en el encabezado`,
        ),
      ),
    ).not.toBeInTheDocument();
  });
});
