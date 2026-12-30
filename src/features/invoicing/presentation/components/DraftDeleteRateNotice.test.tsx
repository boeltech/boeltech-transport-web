/** HS-18: el diálogo de eliminar dice qué pasa con la tarifa, con datos recién pedidos. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TripRateOnDelete } from "@features/invoicing/domain";
import { DraftDeleteRateNotice } from "./DraftDeleteRateNotice";

const getById = vi.hoisted(() => vi.fn());
vi.mock("@features/invoicing/infrastructure", () => ({ invoicingApi: { getById } }));

const rate = (over: Partial<TripRateOnDelete>) => ({
  id: "inv-1",
  tripRateOnDelete: {
    tripId: "trip-1",
    currentRate: 18_500,
    previousRate: 20_000,
    willRestore: false,
    reason: "not_changed",
    ...over,
  },
});
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });
const open = (queryClient = client()) =>
  render(
    <QueryClientProvider client={queryClient}>
      <DraftDeleteRateNotice invoiceId="inv-1" />
    </QueryClientProvider>,
  );
const settle = (queryClient: QueryClient) =>
  waitFor(() => {
    expect(getById).toHaveBeenCalled();
    expect(queryClient.isFetching()).toBe(0);
  });

describe("DraftDeleteRateNotice", () => {
  beforeEach(() => getById.mockReset());

  it.each<[string, Partial<TripRateOnDelete>, string]>([
    [
      "restored",
      { reason: "restored", willRestore: true, currentRate: 2_000 },
      "La tarifa del viaje volverá a $20,000.00.",
    ],
    [
      "changed_later",
      { reason: "changed_later" },
      "La tarifa del viaje se queda en $18,500.00 porque se cambió después de guardar este borrador.",
    ],
    [
      "closed_with_rate",
      { reason: "closed_with_rate", currentRate: 2_000 },
      "La tarifa del viaje se queda en $2,000.00 porque el viaje ya está completado.",
    ],
  ])("%s", async (_reason, over, text) => {
    getById.mockResolvedValue(rate(over));
    open();
    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it.each<[string, unknown]>([
    ["not_changed", rate({ reason: "not_changed" })],
    ["trip_cancelled", rate({ reason: "trip_cancelled" })],
    ["sin dato (API anterior)", { id: "inv-1" }],
  ])("%s: sin texto", async (_name, invoice) => {
    getById.mockResolvedValue(invoice);
    const queryClient = client();
    open(queryClient);
    await settle(queryClient);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("al reabrir no repite lo anterior mientras vuelve a pedir la factura", async () => {
    const queryClient = client();
    getById.mockResolvedValueOnce(rate({ reason: "restored" }));
    const first = open(queryClient);
    await screen.findByText(/volverá a/);
    first.unmount();

    let resolve!: (value: unknown) => void;
    getById.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    open(queryClient);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    resolve(rate({ reason: "changed_later" }));
    expect(await screen.findByText(/se queda en \$18,500\.00/)).toBeInTheDocument();
    expect(screen.queryByText(/volverá a/)).toBeNull();
  });

  it("si falla al reabrir, no afirma nada", async () => {
    const queryClient = client();
    getById.mockResolvedValueOnce(rate({ reason: "restored" }));
    const first = open(queryClient);
    await screen.findByText(/volverá a/);
    first.unmount();

    getById.mockRejectedValueOnce(new Error("500"));
    open(queryClient);
    await waitFor(() => expect(getById).toHaveBeenCalledTimes(2));
    await settle(queryClient);
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });
});
