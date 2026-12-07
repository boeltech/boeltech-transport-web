import { beforeEach, describe, expect, it, vi } from "vitest";
import { forwardRef } from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { clientCreateFromInvoiceCopy } from "../copy/clientCreateFromInvoiceCopy";
import { ClientCreatePage } from "./ClientCreatePage";

const INVOICE_ID = "0f8fad5b-d9cb-469f-a165-70867728950e";

const mockUseInvoice = vi.fn();
const mockGuard = vi.fn((_opts: { isDirty: boolean }) => ({
  blocker: { state: "unblocked" },
  allowLeave: vi.fn(),
  resetAllowLeave: vi.fn(),
}));

vi.mock("@features/invoicing/application", () => ({
  useInvoice: (...args: unknown[]) => mockUseInvoice(...args),
}));

vi.mock("@features/settings/application", () => ({
  useFiscalPolicy: () => ({ data: undefined }),
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({ hasPermission: () => true }),
}));

vi.mock("../../application", () => ({
  useCreateClient: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useUnsavedChangesGuard: (opts: { isDirty: boolean }) => mockGuard(opts),
  };
});

vi.mock("@shared/ui/form", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/ui/form")>();
  return { ...actual, UnsavedChangesDialog: () => null };
});

vi.mock("../components", () => ({
  ClientForm: forwardRef(function ClientFormStub(
    props: { defaultValues?: unknown },
    _ref,
  ) {
    return (
      <pre data-testid="client-form-defaults">
        {JSON.stringify(props.defaultValues ?? null)}
      </pre>
    );
  }),
  ClientAddressForm: forwardRef(function ClientAddressFormStub(
    props: { defaultValues?: unknown },
    _ref,
  ) {
    return (
      <pre data-testid="address-form-defaults">
        {JSON.stringify(props.defaultValues ?? null)}
      </pre>
    );
  }),
  ClientCreateReviewSummary: () => null,
}));

const invoice = {
  id: INVOICE_ID,
  serie: "A",
  folio: 120,
  receiverRfc: "L&O950913MSA",
  receiverName: "LUCES & OBRAS SA DE CV",
  receiverTaxRegime: "601",
  receiverPostalCode: "44100",
};

function renderPage(search = `?fromInvoice=${INVOICE_ID}`) {
  return render(
    <MemoryRouter initialEntries={[`/clients/new${search}`]}>
      <ClientCreatePage />
    </MemoryRouter>,
  );
}

function lastGuardDirty(): boolean {
  const calls = mockGuard.mock.calls;
  return calls[calls.length - 1]![0].isDirty;
}

describe("ClientCreatePage · alta precargada desde factura (P10)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("no monta el formulario hasta resolver la lectura de la factura", () => {
    mockUseInvoice.mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
    });
    renderPage();
    expect(
      screen.getByTestId("client-create-prefill-loading"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("client-form-defaults")).not.toBeInTheDocument();
    expect(mockUseInvoice).toHaveBeenCalledWith(INVOICE_ID, {
      pausePolling: true,
      enabled: true,
    });
  });

  it("con la factura: monta con defaults del receptor, aviso con folio y cuenta como cambios", () => {
    mockUseInvoice.mockReturnValue({
      data: invoice,
      isPending: false,
      isError: false,
    });
    renderPage();
    const defaults = JSON.parse(
      screen.getByTestId("client-form-defaults").textContent ?? "null",
    );
    expect(defaults).toEqual({
      type: "company",
      taxId: "L&O950913MSA",
      legalName: "LUCES & OBRAS SA DE CV",
      taxRegime: "601",
      cfdiReceptorProfile: "receptor_cfdi",
    });
    const notice = screen.getByTestId("client-create-prefill-notice");
    expect(notice).toHaveTextContent(clientCreateFromInvoiceCopy.prefillTitle);
    expect(notice).toHaveTextContent(
      clientCreateFromInvoiceCopy.prefillBody("A-120"),
    );
    expect(
      screen.queryByTestId("client-create-prefill-error"),
    ).not.toBeInTheDocument();
    expect(lastGuardDirty()).toBe(true);
  });

  it("error al leer (404/403/red): alta vacía + aviso no bloqueante", () => {
    mockUseInvoice.mockReturnValue({
      data: undefined,
      isPending: false,
      isError: true,
    });
    renderPage();
    expect(screen.getByTestId("client-form-defaults")).toHaveTextContent("null");
    expect(
      screen.getByTestId("client-create-prefill-error"),
    ).toHaveTextContent(clientCreateFromInvoiceCopy.prefillLoadError);
    expect(
      screen.queryByTestId("client-create-prefill-notice"),
    ).not.toBeInTheDocument();
    expect(lastGuardDirty()).toBe(false);
  });

  it("id inválido: no consulta, alta vacía + aviso de error", () => {
    mockUseInvoice.mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
    });
    renderPage("?fromInvoice=L%26O950913MSA");
    expect(mockUseInvoice).toHaveBeenCalledWith("", {
      pausePolling: true,
      enabled: false,
    });
    expect(screen.getByTestId("client-form-defaults")).toHaveTextContent("null");
    expect(
      screen.getByTestId("client-create-prefill-error"),
    ).toBeInTheDocument();
  });

  it("sin parámetro: alta como hoy, sin avisos ni cambios", () => {
    mockUseInvoice.mockReturnValue({
      data: undefined,
      isPending: true,
      isError: false,
    });
    renderPage("");
    expect(screen.getByTestId("client-form-defaults")).toHaveTextContent("null");
    expect(
      screen.queryByTestId("client-create-prefill-error"),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("client-create-prefill-notice"),
    ).not.toBeInTheDocument();
    expect(lastGuardDirty()).toBe(false);
  });

  it("factura con receptor genérico: sin precarga ni aviso", () => {
    mockUseInvoice.mockReturnValue({
      data: { ...invoice, receiverRfc: "XAXX010101000" },
      isPending: false,
      isError: false,
    });
    renderPage();
    expect(screen.getByTestId("client-form-defaults")).toHaveTextContent("null");
    expect(
      screen.queryByTestId("client-create-prefill-notice"),
    ).not.toBeInTheDocument();
  });
});
