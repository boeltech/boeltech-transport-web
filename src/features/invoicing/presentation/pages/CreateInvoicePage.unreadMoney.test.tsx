/** QA-70: un importe que no se entiende no puede guardar el borrador ni timbrarlo. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryRouter, RouterProvider } from "react-router-dom";

import { invoicingCopy } from "../copy/invoicingCopy";
import { CreateInvoicePage } from "./CreateInvoicePage";

const updateInvoice = vi.hoisted(() => vi.fn());
const invoice = vi.hoisted(() => ({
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
  subtotal: 1000,
  discount: 100,
  totalTax: 144,
  retainedTax: 0,
  total: 1044,
  notes: null,
  customerNotes: null,
  trips: [],
  concepts: [
    {
      id: "c-1",
      conceptType: "service",
      claveProdServ: "78101800",
      claveUnidad: "E48",
      unidad: "Servicio",
      description: "Maniobras",
      quantity: 1,
      unitPrice: 1000,
      amount: 1000,
      objectImp: "02",
      ivaRate: 0.16,
      retainedIvaRate: 0,
    },
  ],
}));

vi.mock("@shared/permissions", async () =>
  (await import("@/test/mocks/permissions")).permissionsModuleMock(),
);
vi.mock("@features/invoicing/application", () => {
  const idle = () => ({ data: undefined, isLoading: false, isError: false });
  const mutation = () => ({ mutate: vi.fn(), isPending: false });
  const loaded = { data: invoice, isLoading: false, isError: false, refetch: vi.fn() };
  return {
    armCartaPorteReadinessRefreshOnReturn: vi.fn(),
    invalidateCartaPorteReadinessQueries: vi.fn(),
    useCartaPorteReadiness: idle,
    useCreateInvoice: mutation,
    useDeleteInvoice: mutation,
    useInvoice: () => loaded,
    useInvoicePrefill: idle,
    useInvoiceReceiverClientType: () => ({ clientType: undefined, isResolving: false }),
    useRefreshCartaPorteReadinessOnReturn: vi.fn(),
    useStampInvoice: mutation,
    useStampingReadiness: idle,
    useUpdateInvoice: () => ({ mutate: updateInvoice, isPending: false }),
  };
});
vi.mock("@features/trips", () => {
  const idle = () => ({ data: undefined, isLoading: false, refetch: vi.fn() });
  return { useTrip: idle, useTripCargos: idle, useTripRevenueSplit: idle };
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

function renderDraft() {
  const router = createMemoryRouter(
    [{ path: "/invoices/:id/edit", element: <CreateInvoicePage /> }],
    { initialEntries: ["/invoices/inv-1/edit"] },
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

const discount = () =>
  screen.getByRole("textbox", { name: invoicingCopy.label.discount });
const saveDraft = () => screen.getByRole("button", { name: invoicingCopy.edit.submit });

describe("CreateInvoicePage · descuento", () => {
  beforeEach(() => {
    updateInvoice.mockReset();
    Object.assign(invoice, { paymentMethod: "PPD" });
  });

  it("HS-52: de contado con 99 guarda el borrador, pero no lo timbra", async () => {
    Object.assign(invoice, { paymentMethod: "PUE" });
    const user = userEvent.setup();
    renderDraft();
    await waitFor(() => expect(discount()).toHaveValue("100.00"));

    await user.click(
      screen.getByRole("button", { name: invoicingCopy.create.stampSubmit }),
    );
    expect(
      await screen.findByText(/Elige con qué forma se paga la factura/),
    ).toBeInTheDocument();
    expect(updateInvoice).not.toHaveBeenCalled();

    await user.clear(discount());
    await user.type(discount(), "150");
    await user.click(saveDraft());
    await waitFor(() => expect(updateInvoice).toHaveBeenCalledTimes(1));
    expect(updateInvoice.mock.calls[0]![0].payload).toMatchObject({
      paymentMethod: "PUE",
      paymentForm: "99",
      totalTax: 136,
      total: 986,
    });
  });

  it("dudoso no guarda el borrador; corregido se guarda", async () => {
    const user = userEvent.setup();
    renderDraft();
    await waitFor(() => expect(discount()).toHaveValue("100.00"));

    await user.clear(discount());
    await user.type(discount(), "1.500,25");
    await user.click(saveDraft());
    expect(updateInvoice).not.toHaveBeenCalled();
    expect(discount()).toHaveFocus();
    expect(discount()).toHaveValue("1.500,25");

    await user.clear(discount());
    await user.type(discount(), "150.25");
    await user.click(saveDraft());
    await waitFor(() => expect(updateInvoice).toHaveBeenCalledTimes(1));
    expect(updateInvoice.mock.calls[0]![0].payload).toMatchObject({ discount: 150.25 });
  });

  it("descartar los cambios vuelve a mostrar el descuento borrado", async () => {
    const user = userEvent.setup();
    renderDraft();
    await waitFor(() => expect(discount()).toHaveValue("100.00"));
    await user.clear(discount());
    await user.tab();
    expect(discount()).toHaveValue("");
    await user.click(
      screen.getByRole("button", { name: invoicingCopy.edit.discardChanges }),
    );
    expect(discount()).toHaveValue("100.00");
  });
});
