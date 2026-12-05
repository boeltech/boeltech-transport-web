import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import type { ClientInvoicePaymentListItem } from "@features/finance/domain";
import { financeCopy } from "../copy";
import {
  formatPortalPaymentFormLabel,
  PortalClientPaymentsTable,
} from "./PortalClientPaymentsTable";

vi.mock("@features/invoicing/application", () => ({
  useOpenRepPdf: () => ({ mutate: vi.fn(), isPending: false }),
  useDownloadRepXml: () => ({ mutate: vi.fn(), isPending: false }),
}));

const portalCopy = financeCopy.page.portal;

function payment(
  overrides: Partial<ClientInvoicePaymentListItem> = {},
): ClientInvoicePaymentListItem {
  return {
    id: "pay-1",
    invoiceId: "inv-1",
    invoiceFolioLabel: "F-1204",
    amount: 4000,
    currency: "MXN",
    paymentDate: "2026-11-12",
    paymentForm: "03",
    reference: null,
    repStatus: "not_required",
    repCfdiUuid: null,
    createdAt: "2026-11-12T12:00:00.000Z",
    ...overrides,
  };
}

describe("PortalClientPaymentsTable (W4)", () => {
  it("forma de pago como etiqueta", () => {
    expect(formatPortalPaymentFormLabel("03")).toBe("Transferencia");
    expect(formatPortalPaymentFormLabel("")).toBe("—");
  });

  it("sin enums ni UUID; Referencia oculta si todas vacías", () => {
    render(
      <MemoryRouter>
        <PortalClientPaymentsTable
          payments={[
            payment(),
            payment({
              id: "pay-2",
              repStatus: "stamped",
              repCfdiUuid: "c9b54a4b-c44f-4fd6-afeb-a6889f4ad073",
            }),
          ]}
          isLoading={false}
        />
      </MemoryRouter>,
    );
    expect(screen.queryByText("not_required")).not.toBeInTheDocument();
    expect(
      screen.queryByText("c9b54a4b-c44f-4fd6-afeb-a6889f4ad073"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(portalCopy.paymentsColumns.reference),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: portalCopy.paymentRepPdfAria("F-1204") }),
    ).toBeInTheDocument();
  });

  it("muestra Referencia si alguna fila la trae", () => {
    render(
      <MemoryRouter>
        <PortalClientPaymentsTable
          payments={[payment({ reference: "SPEI 123" })]}
          isLoading={false}
        />
      </MemoryRouter>,
    );
    expect(
      screen.getAllByText(portalCopy.paymentsColumns.reference).length,
    ).toBeGreaterThan(0);
  });
});
