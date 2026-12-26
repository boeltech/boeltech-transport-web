/**
 * @vitest-environment jsdom
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TripStatus, type TripInvoicing, type TripListItem } from "@features/trips/domain";
import { tripInvoicingFixture } from "@features/trips/test/tripInvoicingFixture";
import { ROLES } from "@shared/constants/roles";

const mocks = vi.hoisted(() => ({
  trips: [] as unknown[],
  role: "admin" as string,
  navigate: vi.fn(),
}));

vi.mock("react-router-dom", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-router-dom")>()),
  useNavigate: () => mocks.navigate,
}));

vi.mock("@features/trips", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/trips")>()),
  useTrips: () => ({
    data: {
      data: mocks.trips,
      pagination: { page: 1, limit: 10, total: mocks.trips.length, totalPages: 1 },
    },
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
    isFetching: false,
  }),
  useInvoiceableWorkbenchSummary: () => ({
    data: {
      ready: 0,
      prorationPending: 0,
      blocked: mocks.trips.length,
      total: mocks.trips.length,
      readyAmount: 0,
    },
    isLoading: false,
    refetch: vi.fn(),
  }),
}));

vi.mock("@shared/permissions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/permissions")>()),
  useRole: () => mocks.role,
}));

vi.mock("@features/help-center", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/help-center")>()),
  useHelpEmptySupport: () => null,
}));

vi.mock("../components/StampingReadinessAlert", () => ({
  StampingReadinessAlert: () => null,
}));

import { FinanceInvoiceablePage } from "./FinanceInvoiceablePage";

const RFC_REASON = "Falta el RFC de Bodega Norte";

function trip(invoicing: Partial<TripInvoicing>): TripListItem {
  return {
    id: "trip-1",
    tripCode: "TRP-1",
    status: TripStatus.COMPLETED,
    operationalOutcome: "standard",
    originCity: "Puebla",
    destinationCity: "Monterrey",
    scheduledDeparture: new Date("2026-12-20T18:00:00.000Z"),
    baseRate: 15000,
    client: { id: "c-1", legalName: "Cliente Demo" },
    invoicing: tripInvoicingFixture(invoicing),
  } as unknown as TripListItem;
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={["/finance/invoiceable?bucket=blocked"]}>
        <FinanceInvoiceablePage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("FinanceInvoiceablePage · falta un RFC de Carta Porte", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.role = ROLES.ADMIN;
    mocks.trips = [trip({ canGenerateInvoice: true, cartaPorteBlockReason: RFC_REASON })];
  });

  it("deja el viaje en la fila con su motivo y sin «Facturar»", async () => {
    renderPage();
    expect(screen.getByText("TRP-1")).toBeInTheDocument();
    expect(screen.getByText(RFC_REASON)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Facturar" })).toBeNull();
    expect(screen.getByText("domicilio, RFC o cargas")).toBeInTheDocument();

    const open = screen.getByRole("button", { name: "Ir a facturación del viaje" });
    expect(open).toHaveAccessibleDescription(RFC_REASON);
    open.focus();
    await userEvent.setup().keyboard("{Enter}");
    expect(mocks.navigate).toHaveBeenCalledWith("/trips/trip-1", expect.anything());
  });

  it("el contador ve el motivo y pide a operación", () => {
    mocks.role = ROLES.ACCOUNTANT;
    renderPage();
    expect(screen.getByText(RFC_REASON)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Facturar" })).toBeNull();
  });

  it("si ya había otro bloqueo, ese motivo va primero", () => {
    mocks.trips = [
      trip({ blockReason: "Completa la ruta", cartaPorteBlockReason: RFC_REASON }),
    ];
    renderPage();
    expect(screen.getByText("Completa la ruta")).toBeInTheDocument();
    expect(screen.queryByText(RFC_REASON)).toBeNull();
  });

  it("una respuesta sin el campo conserva «Facturar»", () => {
    mocks.trips = [trip({ canGenerateInvoice: true })];
    renderPage();
    expect(screen.getByRole("button", { name: "Facturar" })).toBeInTheDocument();
  });
});
