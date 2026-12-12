import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Invoice, InvoiceConcept } from "@features/invoicing/domain";
import { AmountFiscalCorrectionSheet } from "./AmountFiscalCorrectionSheet";
import { tripFiscalCopy } from "../../copy/tripFiscalCopy";

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: () => true,
  }),
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
  useOverlayMutationFeedback: () => ({
    submissionError: null,
    showOverlayError: vi.fn(),
    clearOverlayError: vi.fn(),
  }),
}));

vi.mock("@features/trips/application", () => ({
  usePatchAmountFiscal: () => ({
    mutate: vi.fn(),
    isPending: false,
  }),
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
});
