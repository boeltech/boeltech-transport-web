/** QA-70: un límite de crédito que no se entiende no puede crear al cliente sin límite. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { forwardRef, useEffect, useImperativeHandle } from "react";
import { MemoryRouter } from "react-router-dom";

import { ClientCreatePage } from "./ClientCreatePage";

const createClient = vi.hoisted(() => vi.fn());

vi.mock("@features/invoicing/application", () => ({
  useInvoice: () => ({ data: undefined, isPending: false, isError: false }),
}));
vi.mock("@features/settings/application", () => ({
  useFiscalPolicy: () => ({ data: undefined }),
}));
vi.mock("@features/settings/application/hooks/useBillingSchemes", () => ({
  useBillingSchemes: () => ({ data: [], isLoading: false, isError: false }),
}));
vi.mock("@features/catalogs", () => ({ RegimenFiscalSelect: () => null }));
vi.mock("@features/catalogs/application", () => ({
  useReceiverFiscalCatalogLabels: () => ({
    taxRegimeLabel: (code?: string | null) => code ?? "",
    cfdiUsageLabel: (code?: string | null) => code ?? "",
  }),
}));
vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({ hasPermission: () => true }),
}));
vi.mock("../../application", () => ({
  useCreateClient: () => ({ mutate: createClient, isPending: false }),
}));
vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  useUnsavedChangesGuard: () => ({
    blocker: { state: "unblocked" },
    allowLeave: vi.fn(),
    resetAllowLeave: vi.fn(),
  }),
}));
vi.mock("@shared/ui/form", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/ui/form")>()),
  UnsavedChangesDialog: () => null,
}));

vi.mock("../components", async () => {
  const { ClientForm: RealClientForm } = await vi.importActual<
    typeof import("../components/ClientForm")
  >("../components/ClientForm");
  type RealProps = React.ComponentProps<typeof RealClientForm>;
  return {
    ClientForm: forwardRef<never, RealProps>(function PrefilledClientForm(props, ref) {
      return (
        <RealClientForm
          {...props}
          ref={ref}
          defaultValues={{
            type: "company",
            legalName: "Transportes Demo",
            cfdiReceptorProfile: "comercial_only",
            paymentTerms: "credit",
            creditDays: 30,
          }}
        />
      );
    }),
    ClientAddressForm: forwardRef(function AddressStub(
      { onChange }: { onChange: (data: object, valid: boolean) => void },
      ref,
    ) {
      useImperativeHandle(ref, () => ({
        triggerValidation: async () => true,
        clearApiFieldErrors: () => undefined,
      }));
      useEffect(() => onChange({}, true), [onChange]);
      return <p>Paso de dirección</p>;
    }),
    ClientCreateReviewSummary: () => null,
  };
});

describe("ClientCreatePage · límite de crédito", () => {
  beforeEach(() => {
    createClient.mockReset();
    window.scrollTo = vi.fn();
  });

  it("no pasa del paso hasta corregirlo; corregido llega al alta", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/clients/new"]}>
        <ClientCreatePage />
      </MemoryRouter>,
    );
    const limit = screen.getByRole("textbox", { name: "Límite de Crédito" });
    const next = () => screen.getByRole("button", { name: /Siguiente/i });

    await user.type(limit, "50.000,00");
    await user.click(next());
    expect(screen.queryByText("Paso de dirección")).not.toBeInTheDocument();
    expect(limit).toHaveFocus();
    expect(limit).toHaveValue("50.000,00");

    await user.clear(limit);
    await user.type(limit, "50,000.00");
    await user.click(next());
    await screen.findByText("Paso de dirección");
    await user.click(next());
    await user.click(await screen.findByRole("button", { name: /Crear Cliente/i }));
    await waitFor(() => expect(createClient).toHaveBeenCalledTimes(1));
    expect(createClient.mock.calls[0]![0].client).toMatchObject({ creditLimit: 50000 });
  });
});
