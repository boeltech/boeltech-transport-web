import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Invoice, InvoiceConcept } from "@features/invoicing/domain";
import { tripQueryKeys } from "@features/trips/domain";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { AmountFiscalCorrectionSheet } from "./AmountFiscalCorrectionSheet";
import { tripFiscalCopy } from "../../copy/tripFiscalCopy";

const patchMutate = vi.fn();
let patchOptions:
  | { onError?: (error: unknown) => void; onSuccess?: (result: unknown) => void }
  | undefined;

const overlayState = vi.hoisted(() => ({
  submissionError: null as string | null,
  showOverlayError: vi.fn((msg: string) => {
    overlayState.submissionError = msg;
  }),
  clearOverlayError: vi.fn(() => {
    overlayState.submissionError = null;
  }),
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: () => true,
  }),
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
  useOverlayMutationFeedback: () => ({
    get submissionError() {
      return overlayState.submissionError;
    },
    showOverlayError: overlayState.showOverlayError,
    clearOverlayError: overlayState.clearOverlayError,
  }),
}));

vi.mock("@features/trips/application", () => ({
  usePatchAmountFiscal: (_tripId: string, options?: typeof patchOptions) => {
    patchOptions = options;
    return {
      mutate: patchMutate,
      isPending: false,
    };
  },
}));

const copy = tripFiscalCopy.postClose.correctAmount;

function concept(partial: Partial<InvoiceConcept> & Pick<InvoiceConcept, "description" | "conceptType" | "amount">): InvoiceConcept {
  return {
    id: "c1",
    lineNumber: 1,
    satProductCode: "78101800",
    satUnitCode: "E48",
    quantity: 1,
    unitPrice: partial.amount,
    discount: 0,
    objectImp: "02",
    ivaRate: 0.16,
    retainedIvaRate: 0.04,
    ...partial,
  } as InvoiceConcept;
}

function draft(concepts: InvoiceConcept[]): Invoice {
  return {
    id: "inv-draft",
    serie: "F",
    folio: 1218,
    status: "draft",
    discount: 0,
    totalTax: 4760,
    retainedTax: 1140,
    total: 33370,
    concepts,
  } as Invoice;
}

function renderSheet(props: Partial<React.ComponentProps<typeof AmountFiscalCorrectionSheet>> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AmountFiscalCorrectionSheet
          tripId="trip-1"
          tripCode="TLX-2398"
          currentBaseRate={28500}
          expectedUpdatedAt="2026-01-01T00:00:00.000Z"
          draftInvoice={null}
          open
          onOpenChange={vi.fn()}
          {...props}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("AmountFiscalCorrectionSheet", () => {
  beforeEach(() => {
    patchMutate.mockReset();
    patchOptions = undefined;
    overlayState.submissionError = null;
    overlayState.showOverlayError.mockClear();
    overlayState.clearOverlayError.mockClear();
  });

  it("muestra antes y tabla con borrador de una línea flete", () => {
    renderSheet({
      draftInvoice: draft([
        concept({
          description: "Flete",
          conceptType: "flete",
          amount: 28500,
        }),
        concept({
          description: "Maniobra de carga",
          conceptType: "service",
          amount: 1250,
          id: "c2",
        }),
      ]),
    });
    expect(screen.getByText(copy.title)).toBeInTheDocument();
    expect(
      screen.getByText(copy.beforeHint("$28,500.00")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(copy.draftTableTitle("F-1218")),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.impactNoOperatorPay)).toBeInTheDocument();
  });

  it("HS-58: «Hoy» es lo guardado y «Después» ya resta el descuento del IVA", () => {
    renderSheet({
      currentBaseRate: 12000,
      draftInvoice: {
        ...draft([
          concept({ description: "Flete", conceptType: "flete", amount: 12000 }),
        ]),
        discount: 1000,
        totalTax: 1920,
        retainedTax: 480,
        total: 12440,
      },
    });
    expect(screen.getByText(/12,440\.00/)).toBeInTheDocument();
    expect(screen.getByText(/12,320\.00/)).toBeInTheDocument();
  });

  it("sin borrador: no muestra tabla", () => {
    renderSheet({ draftInvoice: null });
    expect(
      screen.queryByText(/Así queda el borrador/),
    ).not.toBeInTheDocument();
  });

  it("dos líneas de flete: aviso y Abrir borrador, sin Guardar", () => {
    renderSheet({
      draftInvoice: draft([
        concept({
          description: "Flete A",
          conceptType: "flete",
          amount: 1000,
        }),
        concept({
          description: "Flete B",
          conceptType: "flete",
          amount: 2000,
          id: "c2",
        }),
      ]),
    });
    expect(screen.getByText(copy.ambiguousTitle)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: copy.openDraft }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: copy.submit }),
    ).not.toBeInTheDocument();
  });

  describe("M-1: versión y «Antes» fijados al abrir", () => {
    const V0 = "2026-01-01T00:00:00.000Z";
    const V1 = "2026-01-01T00:10:00.000Z";
    const REASON = "Tarifa mal capturada en el cierre";

    function newClient() {
      const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      queryClient.setQueryDefaults(tripQueryKeys.detail("trip-1"), {
        queryFn: async () => ({ updatedAt: V1, costs: { baseRate: 33000 } }),
      });
      queryClient.setQueryData(tripQueryKeys.detail("trip-1"), {
        updatedAt: V0,
        costs: { baseRate: 28500 },
      });
      return queryClient;
    }

    function sheetUi(
      queryClient: QueryClient,
      props: Partial<
        React.ComponentProps<typeof AmountFiscalCorrectionSheet>
      > = {},
    ) {
      return (
        <QueryClientProvider client={queryClient}>
          <MemoryRouter>
            <AmountFiscalCorrectionSheet
              tripId="trip-1"
              tripCode="TLX-2398"
              currentBaseRate={28500}
              expectedUpdatedAt={V0}
              draftInvoice={null}
              open
              onOpenChange={vi.fn()}
              {...props}
            />
          </MemoryRouter>
        </QueryClientProvider>
      );
    }

    async function fillRateAndReason(
      user: ReturnType<typeof userEvent.setup>,
      rate: string,
    ) {
      const input = screen.getByLabelText(copy.fieldLabel);
      await user.clear(input);
      await user.type(input, rate);
      await user.type(screen.getByLabelText(/Motivo/i), REASON);
    }

    it("props recargados con el panel abierto: manda la versión de apertura y «Antes» no cambia solo", async () => {
      const user = userEvent.setup({ delay: null });
      const queryClient = newClient();
      const { rerender } = render(sheetUi(queryClient));

      rerender(
        sheetUi(queryClient, { expectedUpdatedAt: V1, currentBaseRate: 33000 }),
      );

      expect(screen.getByText(copy.beforeHint("$28,500.00"))).toBeInTheDocument();
      await fillRateAndReason(user, "32000");
      await user.click(screen.getByRole("button", { name: copy.submit }));

      expect(patchMutate).toHaveBeenCalledTimes(1);
      expect(patchMutate.mock.calls[0]?.[0]).toEqual({
        baseRate: 32000,
        reason: REASON,
        expectedUpdatedAt: V0,
      });
    });

    it("«Ver datos actuales» actualiza versión y «Antes» y conserva lo capturado", async () => {
      const user = userEvent.setup({ delay: null });
      const queryClient = newClient();
      const { rerender } = render(sheetUi(queryClient));

      await fillRateAndReason(user, "32000");
      act(() => {
        patchOptions?.onError?.(
          new ApiError("Viaje cambió", 409, "TRIP_CHANGED_CONCURRENTLY"),
        );
      });
      rerender(
        sheetUi(queryClient, { expectedUpdatedAt: V1, currentBaseRate: 33000 }),
      );
      expect(screen.getByText(copy.beforeHint("$28,500.00"))).toBeInTheDocument();

      await user.click(
        screen.getByRole("button", {
          name: tripFiscalCopy.postClose.concurrent.reload,
        }),
      );
      await waitFor(() =>
        expect(
          screen.getByText(copy.beforeHint("$33,000.00")),
        ).toBeInTheDocument(),
      );
      expect(screen.getByLabelText(copy.fieldLabel)).toHaveValue("32000");

      await user.click(screen.getByRole("button", { name: copy.submit }));
      expect(patchMutate).toHaveBeenCalledTimes(1);
      expect(patchMutate.mock.calls[0]?.[0]).toMatchObject({
        baseRate: 32000,
        expectedUpdatedAt: V1,
      });
    });

    it("tras un guardado propio el panel se cierra y al reabrir toma la versión viva", async () => {
      const user = userEvent.setup({ delay: null });
      const queryClient = newClient();
      const onOpenChange = vi.fn();
      const { rerender } = render(sheetUi(queryClient, { onOpenChange }));

      await fillRateAndReason(user, "32000");
      await user.click(screen.getByRole("button", { name: copy.submit }));
      act(() => {
        patchOptions?.onSuccess?.({ draft: null });
      });
      expect(onOpenChange).toHaveBeenCalledWith(false);

      rerender(sheetUi(queryClient, { open: false, onOpenChange }));
      rerender(
        sheetUi(queryClient, {
          open: true,
          expectedUpdatedAt: V1,
          currentBaseRate: 32000,
          onOpenChange,
        }),
      );

      expect(screen.getByText(copy.beforeHint("$32,000.00"))).toBeInTheDocument();
      await fillRateAndReason(user, "31000");
      await user.click(screen.getByRole("button", { name: copy.submit }));
      expect(patchMutate).toHaveBeenCalledTimes(2);
      expect(patchMutate.mock.calls[1]?.[0]).toMatchObject({
        baseRate: 31000,
        expectedUpdatedAt: V1,
      });
    });
  });
});
