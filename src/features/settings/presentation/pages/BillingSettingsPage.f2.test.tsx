import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { UseFormReturn } from "react-hook-form";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { billingSettingsCopy } from "../copy/billingSettingsCopy";
import type { BillingSettingsFormData } from "../validation/billingSettingsSchema";
import { BillingSettingsPage } from "./BillingSettingsPage";

const { mockHasPermission, mockHasRole, updateSettings, payment } = vi.hoisted(() => ({
  payment: { defaultFormaPago: "03", defaultMetodoPago: "PUE" },
  updateSettings: vi.fn(),
  mockHasPermission: vi.fn(() => true),
  mockHasRole: vi.fn((role: string) => role === "admin"),
}));

vi.mock("@shared/permissions", () => ({
  usePermissions: () => ({
    hasPermission: mockHasPermission,
    hasRole: mockHasRole,
  }),
}));

vi.mock("../../application/hooks", () => ({
  useBillingSettings: () => ({
    data: {
      id: "bill-1",
      tenantId: "tenant-1",
      pacProvider: "finkok",
      pacUsername: "",
      pacPasswordConfigured: false,
      certificateConfigured: false,
      certificateExpiry: null,
      certificateKind: null,
      certificateSerial: null,
      certificateFingerprintSha256: null,
      certificateClassifiedAt: null,
      defaultUsoCfdi: "G03",
      ...payment,
      serieFactura: "A",
      folioInicial: 1,
      testMode: true,
      claveProductoServicio: "78101800",
      claveUnidad: "E48",
      moneda: "MXN",
      tasaIva: 0.16,
      nextFolio: 1,
      hasIssuedInvoices: false,
      finkokRegistrationEnabled: false,
      finkokEmitter: null,
      createdAt: new Date("2026-01-01T00:00:00Z"),
      updatedAt: new Date("2026-01-01T00:00:00Z"),
    },
    isLoading: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useCompanySettings: () => ({
    data: {
      legalName: "Transportes ABC",
      rfc: "TAB123456XYZ",
      regimenFiscal: "601",
      lugarExpedicion: "03100",
      fiscalAddress: { postalCode: "03100" },
    },
    isSuccess: true,
  }),
  useUpdateBillingSettings: () => ({ mutate: updateSettings, isPending: false }),
  useTestPacConnection: () => ({
    mutate: vi.fn(),
    isPending: false,
    data: undefined,
  }),
  useUploadCertificate: () => ({ mutate: vi.fn(), isPending: false }),
  useVerifyFinkokEmitter: () => ({ mutate: vi.fn(), isPending: false }),
  useRegisterFinkokEmitter: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@shared/ui/page-shells", () => ({
  SettingsPageShell: ({ children }: { children: ReactNode }) => (
    <div>{children}</div>
  ),
}));

vi.mock("../components/BillingReadinessCard", () => ({
  BillingReadinessCard: () => <div>readiness</div>,
  BILLING_ANCHORS: {
    certificate: "sello",
    numbering: "folio",
    diagnostics: "diag",
  },
}));

vi.mock("../components/BillingCertificateCard", () => ({
  BillingCertificateCard: () => <div>csd</div>,
}));

vi.mock("../components/BillingNumberingCard", () => ({
  BillingNumberingCard: () => <div>numeracion</div>,
}));

vi.mock("../components/BillingDefaultsCard", () => ({
  BillingDefaultsCard: ({
    form,
  }: {
    form: UseFormReturn<BillingSettingsFormData>;
  }) => (
    <div>
      defaults
      <input aria-label="serie" {...form.register("serieFactura")} />
      <input aria-label="metodo" {...form.register("defaultMetodoPago")} />
      <input aria-label="forma" {...form.register("defaultFormaPago")} />
    </div>
  ),
}));

vi.mock("../components/BillingStampingCard", () => ({
  BillingStampingCard: () => <div>stamping</div>,
}));

vi.mock("../components/BillingMoreConfigCard", () => ({
  BillingMoreConfigCard: () => <div>more-config</div>,
}));

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      {
        path: "/settings/billing",
        element: (
          <QueryClientProvider client={client}>
            <BillingSettingsPage />
          </QueryClientProvider>
        ),
      },
    ],
    { initialEntries: ["/settings/billing"] },
  );
  return render(<RouterProvider router={router} />);
}

describe("BillingSettingsPage hub operate", () => {
  beforeEach(() => {
    updateSettings.mockReset();
    Object.assign(payment, { defaultFormaPago: "03", defaultMetodoPago: "PUE" });
    mockHasPermission.mockReturnValue(true);
    mockHasRole.mockImplementation((role: string) => role === "admin");
  });

  it("monta sticky Guardar; defaults en form; Timbrado y Más config fuera del form", () => {
    const { container } = renderPage();
    const form = container.querySelector("form");

    expect(form).not.toBeNull();
    expect(container.querySelector(".sticky.bottom-0")).not.toBeNull();
    expect(
      screen.getByRole("button", { name: billingSettingsCopy.action.cancel }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: billingSettingsCopy.action.save }),
    ).toBeDisabled();

    expect(screen.getByText("readiness")).toBeInTheDocument();
    expect(screen.getByText("defaults")).toBeInTheDocument();
    expect(screen.getByText("stamping")).toBeInTheDocument();
    expect(screen.getByText("more-config")).toBeInTheDocument();

    expect(form?.textContent).toContain("defaults");
    expect(form?.textContent).not.toContain("stamping");
    expect(form?.textContent).not.toContain("more-config");
    expect(form?.textContent).not.toContain("readiness");
  });

  it("HS-15: guardar no manda el modo de prueba", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.clear(screen.getByLabelText("serie"));
    await user.type(screen.getByLabelText("serie"), "B");
    await user.click(
      screen.getByRole("button", { name: billingSettingsCopy.action.save }),
    );

    await waitFor(() => expect(updateSettings).toHaveBeenCalledTimes(1));
    const dto = updateSettings.mock.calls[0]![0];
    expect(dto).toMatchObject({ serieFactura: "B", pacProvider: "finkok" });
    expect(dto).not.toHaveProperty("testMode");
  });

  it("HS-52: contado con 99 se ve vacío y guardar no manda la forma", async () => {
    Object.assign(payment, { defaultFormaPago: "99" });
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByLabelText("forma")).toHaveValue("");

    await user.type(screen.getByLabelText("serie"), "B");
    await user.click(
      screen.getByRole("button", { name: billingSettingsCopy.action.save }),
    );
    await waitFor(() => expect(updateSettings).toHaveBeenCalledTimes(1));
    expect(updateSettings.mock.calls[0]![0].defaultFormaPago).toBeUndefined();
  });

  it("HS-52: pasar de crédito a contado pide la forma antes de guardar", async () => {
    Object.assign(payment, { defaultFormaPago: "99", defaultMetodoPago: "PPD" });
    const user = userEvent.setup();
    renderPage();
    await user.clear(screen.getByLabelText("metodo"));
    await user.type(screen.getByLabelText("metodo"), "PUE");
    await user.clear(screen.getByLabelText("forma"));
    await user.click(
      screen.getByRole("button", { name: billingSettingsCopy.action.save }),
    );
    expect(
      await screen.findByText(/Elige con qué forma se paga la factura/),
    ).toBeInTheDocument();
    expect(updateSettings).not.toHaveBeenCalled();
  });
});
