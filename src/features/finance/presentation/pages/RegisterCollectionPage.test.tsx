import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

import { registerCollectionCopy } from "../copy/registerCollectionCopy";
import { RegisterCollectionPage } from "./RegisterCollectionPage";

const { useInvoiceMock, formMock, permissions } = vi.hoisted(() => ({
  useInvoiceMock: vi.fn(),
  formMock: vi.fn(),
  permissions: { canCreate: true },
}));

vi.mock("@features/invoicing/application", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/invoicing/application")>()),
  useInvoice: (...args: unknown[]) => useInvoiceMock(...args),
}));
vi.mock("@shared/permissions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/permissions")>()),
  usePermissions: () => ({ hasPermission: () => permissions.canCreate }),
}));
vi.mock("../components/WithInvoiceCollectionForm", () => ({
  WithInvoiceCollectionForm: (props: unknown) => {
    formMock(props);
    return <div data-testid="formulario" />;
  },
}));

const invoice = (over = {}) => ({
  id: "inv-1",
  serie: "F",
  folio: 1214,
  paymentMethod: "PUE",
  balanceDue: 3480,
  totalPaid: 0,
  ...over,
});
const loaded = (over = {}) =>
  useInvoiceMock.mockReturnValue({
    data: invoice(over),
    isLoading: false,
    refetch: vi.fn(),
  });

const open = (search = "&invoiceId=inv-1&receiverRfc=CBA010520QX1") =>
  render(
    <MemoryRouter
      initialEntries={[`/finance/collections/new?channel=with_invoice${search}`]}
    >
      <Routes>
        <Route
          path="/finance/collections/new"
          element={<RegisterCollectionPage />}
        />
        <Route path="/forbidden" element={<div>sin permiso</div>} />
      </Routes>
    </MemoryRouter>,
  );

describe("RegisterCollectionPage · una sola factura", () => {
  beforeEach(() => {
    formMock.mockReset();
    useInvoiceMock.mockReset();
    permissions.canCreate = true;
  });

  it("de contado abre el modo PUE; a crédito sigue como antes", () => {
    loaded();
    const { unmount } = open();
    expect(formMock.mock.lastCall?.[0]).toMatchObject({
      pueInvoice: { id: "inv-1" },
    });
    unmount();

    loaded({ paymentMethod: "PPD" });
    open();
    expect(formMock.mock.lastCall?.[0]).toMatchObject({
      receiverRfc: "CBA010520QX1",
      premarkedInvoiceIds: ["inv-1"],
    });
    expect(formMock.mock.lastCall?.[0]).not.toHaveProperty("pueInvoice");
  });

  it("mientras carga no muestra el formulario", () => {
    useInvoiceMock.mockReturnValue({ data: undefined, isLoading: true });
    open();
    expect(formMock).not.toHaveBeenCalled();
  });

  it.each([
    [{ balanceDue: 0, totalPaid: 3480 }, registerCollectionCopy.pue.notCollectable.paidTitle],
    [{ balanceDue: 2480, totalPaid: 1000 }, registerCollectionCopy.pue.notCollectable.partialTitle],
  ])("con cobros previos no hay formulario: %j", (over, title) => {
    loaded(over);
    open();
    expect(formMock).not.toHaveBeenCalled();
    expect(screen.getByText(title)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Ver factura" })).toHaveAttribute(
      "href",
      "/invoices/inv-1",
    );
  });

  it("exige permiso para registrar cobros con factura", () => {
    permissions.canCreate = false;
    loaded();
    open();
    expect(screen.getByText("sin permiso")).toBeInTheDocument();
  });

  it("desde el cliente no carga la factura", () => {
    open("&invoiceId=inv-1&clientId=c1");
    expect(useInvoiceMock).not.toHaveBeenCalled();
    expect(formMock).toHaveBeenCalled();
  });
});
