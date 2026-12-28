/** HS-18: guardar el borrador cambia la tarifa del viaje; la pantalla lo dice antes. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";

import { invoicingCopy } from "../copy/invoicingCopy";
import { CreateInvoicePage } from "./CreateInvoicePage";

type TripStub = {
  id: string;
  status: string;
  costs: { baseRate: number };
  invoicing: Record<string, unknown>;
};

const state = vi.hoisted(() => ({
  invoice: undefined as unknown,
  prefill: undefined as unknown,
  trip: undefined as unknown,
  resolvingReceiver: false,
  readiness: undefined as unknown,
}));

vi.mock("@shared/permissions", async () =>
  (await import("@/test/mocks/permissions")).permissionsModuleMock(),
);
vi.mock("@features/invoicing/application", () => {
  const idle = () => ({ data: undefined, isLoading: false, isError: false });
  const mutation = () => ({ mutate: vi.fn(), isPending: false });
  return {
    armCartaPorteReadinessRefreshOnReturn: vi.fn(),
    invalidateCartaPorteReadinessQueries: vi.fn(),
    useCartaPorteReadiness: idle,
    useCreateInvoice: mutation,
    useDeleteInvoice: mutation,
    useTripRateOnDelete: () => ({
      tripId: "trip-1",
      currentRate: 18_000,
      previousRate: 20_000,
      willRestore: true,
      reason: "restored",
    }),
    useInvoice: (id: string) => ({ ...idle(), data: id ? state.invoice : undefined, refetch: vi.fn() }),
    useInvoicePrefill: (tripId: string) => ({ ...idle(), data: tripId ? state.prefill : undefined }),
    useInvoiceReceiverClientType: () => ({ clientType: undefined, isResolving: state.resolvingReceiver }),
    useRefreshCartaPorteReadinessOnReturn: vi.fn(),
    useStampInvoice: mutation,
    useStampingReadiness: () => ({ ...idle(), data: state.readiness }),
    useUpdateInvoice: mutation,
  };
});
vi.mock("@features/trips", () => {
  const idle = () => ({ data: undefined, isLoading: false, refetch: vi.fn() });
  return {
    useTrip: (id: string, options?: { enabled?: boolean }) => ({
      ...idle(),
      data: id && options?.enabled !== false ? state.trip : undefined,
    }),
    useTripCargos: idle, useTripRevenueSplit: idle };
});
vi.mock("@features/vehicles", () => ({ useVehicle: () => ({ data: undefined }) }));
vi.mock("@features/trips/presentation/components/trip-fiscal", () => ({
  AmountFiscalCorrectionSheet: () => null,
  CargoFiscalCorrectionSheet: () => null,
  useTripFiscalSheets: () => ({ openFixSheet: vi.fn(), sheets: null }),
}));
vi.mock("@features/trips/presentation/components/trip-fleet-snapshot", () => ({
  TripFleetSnapshotRefreshSheet: () => null,
}));
vi.mock(
  "@features/trips/presentation/components/trip-fleet-snapshot/useFleetCatalogLabels",
  () => ({ useFleetCatalogLabels: () => ({}) }),
);
vi.mock("@features/settings/application/hooks/useBillingServiceConcepts", () => ({
  useBillingServiceConcepts: () => ({ data: [], isLoading: false }),
}));
vi.mock("../components/InvoiceReceiverEditSheet", () => ({
  InvoiceReceiverEditSheet: () => null,
}));
vi.mock("../components/InvoiceFiscalComprobanteCard", () => ({
  InvoiceFiscalComprobanteCard: () => null,
}));
vi.mock("../components/InvoiceCreateContextCards", () => ({
  InvoiceCreateContextCards: () => null,
}));


const flete = (amount: number) => ({
  id: "c-1",
  conceptType: "flete",
  claveProdServ: "78101800",
  claveUnidad: "E48",
  unidad: "Servicio",
  description: "Flete",
  quantity: 1,
  unitPrice: amount,
  amount,
  objectImp: "02",
  ivaRate: 0.16,
  retainedIvaRate: 0,
});

function draft(billingScope: string, amount: number, over = {}) {
  return {
    id: "inv-1",
    serie: "F",
    folio: 12,
    status: "draft",
    invoiceType: "ingreso",
    receiverRfc: "AAA010101AAA",
    receiverName: "CLIENTE DEMO",
    receiverTaxRegime: "601",
    receiverPostalCode: "64000",
    cfdiUsage: "G03",
    paymentForm: "99",
    paymentMethod: "PPD",
    currency: "MXN",
    issueLocation: "64000",
    subtotal: amount,
    discount: 0,
    totalTax: 0,
    retainedTax: 0,
    total: amount,
    notes: null,
    customerNotes: null,
    trips: [{ tripId: "trip-1", tripCode: "TRP-1", billingScope }],
    concepts: [flete(amount)],
    ...over,
  };
}

const trip = (baseRate: number, status = "in_progress"): TripStub => ({
  id: "trip-1",
  status,
  costs: { baseRate },
  invoicing: {
    canGenerateInvoice: true,
    canGenerateSplitShareInvoice: true,
    canGenerateAccessoryInvoice: true,
  },
});

function renderAt(url: string) {
  const router = createMemoryRouter(
    [
      { path: "/invoices/new", element: <CreateInvoicePage /> },
      { path: "/invoices/:id/edit", element: <CreateInvoicePage /> },
    ],
    { initialEntries: [url] },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

const EDIT = "/invoices/inv-1/edit";
const willUpdate = (from: string, to: string) =>
  `Al guardar, la tarifa del viaje cambiará de ${from} a ${to}.`;
const anyWillUpdate = () => screen.queryByText(/la tarifa del viaje cambiará/);
const formReady = () =>
  screen.findByRole("textbox", { name: invoicingCopy.label.discount });

describe("CreateInvoicePage · aviso de tarifa del viaje", () => {
  beforeEach(() => {
    state.invoice = undefined;
    state.prefill = undefined;
    state.trip = undefined;
    state.resolvingReceiver = false;
    state.readiness = undefined;
  });

  it("HS-47: bloqueado por el plan dice la causa y no manda a Datos para facturar", async () => {
    state.invoice = draft("primary_transport", 18_000);
    state.readiness = {
      preparation: {
        identity: "ready",
        certificate: "ready",
        certificateDaysRemaining: 200,
        numbering: "ready",
        finkokEmitter: "ready",
        pacPing: "ok",
      },
      stamps: null,
      canStamp: false,
      blockReasons: ["STAMP_QUOTA_BLOCKED", "TRIAL_ENDED"],
    };
    renderAt(EDIT);
    expect(
      await screen.findByText("Tu prueba llegó a su fecha de fin"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: invoicingCopy.createReadiness.goBilling }),
    ).not.toBeInTheDocument();
  });

  it("al editar un borrador, con la tarifa actual y la nueva", async () => {
    state.invoice = draft("primary_transport", 18_000);
    state.trip = trip(20_000);
    renderAt(EDIT);
    expect(
      await screen.findByText(willUpdate("$20,000.00", "$18,000.00")),
    ).toBeInTheDocument();
  });

  it("al eliminar el borrador, el diálogo dice que la tarifa regresa", async () => {
    const user = userEvent.setup();
    state.invoice = draft("primary_transport", 18_000);
    state.trip = trip(18_000);
    renderAt(EDIT);
    await formReady();
    await user.click(
      screen.getByRole("button", { name: invoicingCopy.edit.deleteDraft }),
    );
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("La tarifa del viaje volverá a $20,000.00.");
    expect(dialog).toHaveTextContent(invoicingCopy.edit.deleteBody);
  });

  it("al editar el borrador de una sustituta", async () => {
    state.invoice = draft("primary_transport", 18_000, {
      parentInvoiceId: "inv-0",
    });
    state.trip = trip(20_000, "completed");
    renderAt(EDIT);
    expect(
      await screen.findByText(willUpdate("$20,000.00", "$18,000.00")),
    ).toBeInTheDocument();
  });

  it("con tarifa en $0", async () => {
    state.invoice = draft("primary_transport", 18_000);
    state.trip = trip(0);
    renderAt(EDIT);
    expect(
      await screen.findByText(willUpdate("$0.00", "$18,000.00")),
    ).toBeInTheDocument();
  });

  it("al crear, contra la tarifa del viaje y no contra el importe sugerido", async () => {
    state.prefill = {
      tripId: "trip-1",
      subtotal: 18_000,
      taxRate: 0.16,
      paymentMethod: "PPD",
      suggestedConcepts: [flete(18_000)],
    };
    state.trip = trip(20_000);
    renderAt("/invoices/new?trip_id=trip-1");
    expect(
      await screen.findByText(willUpdate("$20,000.00", "$18,000.00")),
    ).toBeInTheDocument();
  });

  it.each<[string, () => void]>([
    ["importes iguales", () => { state.trip = trip(18_000); }],
    ["viaje cancelado", () => { state.trip = trip(20_000, "cancelled"); }],
    ["viaje sin cargar", () => { state.trip = undefined; }],
    ["borrador aún sin pasar al formulario", () => {
      state.trip = trip(20_000);
      state.resolvingReceiver = true;
    }],
    ["solo servicios", () => {
      state.invoice = draft("accessory", 18_000);
      state.trip = trip(20_000);
    }],
    ["varios viajes", () => {
      const invoice = draft("primary_transport", 18_000);
      state.invoice = { ...invoice, trips: [...invoice.trips, { ...invoice.trips[0], tripId: "trip-2" }] };
      state.trip = trip(20_000);
    }],
  ])("no sale: %s", async (_case, arrange) => {
    state.invoice = draft("primary_transport", 18_000);
    arrange();
    renderAt(EDIT);
    await formReady();
    expect(anyWillUpdate()).not.toBeInTheDocument();
  });

  it("al crear un reparto sigue el texto de que difiere", async () => {
    state.prefill = {
      tripId: "trip-1",
      subtotal: 8_000,
      taxRate: 0.16,
      paymentMethod: "PPD",
      suggestedConcepts: [flete(8_000)],
    };
    state.trip = trip(20_000);
    renderAt("/invoices/new?trip_id=trip-1&scope=split_share&leg_id=leg-1");
    expect(
      await screen.findByText(
        invoicingCopy.concepts.fleteBaseRateWarning(20_000, 8_000),
      ),
    ).toBeInTheDocument();
    expect(anyWillUpdate()).not.toBeInTheDocument();
  });
});
