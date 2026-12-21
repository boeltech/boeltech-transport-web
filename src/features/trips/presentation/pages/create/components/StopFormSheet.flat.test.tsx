import type { ComponentProps } from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { ApiError } from "@shared/api/interceptors/error-handler";
import { mockToast } from "@/test/mocks/toast";

import { wizardCopy } from "../../../copy";
import { StopFormSheet } from "./StopFormSheet";
import type { StopFormData } from "./stopDialogAddressMapper";

const stopForm = wizardCopy.route.stopForm;

vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  ...(await import("@/test/mocks/toast")).toastHooksMock(),
}));

vi.mock("@shared/permissions", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/permissions")>();
  return {
    ...actual,
    usePermissions: () => ({ hasPermission: () => false }),
  };
});

vi.mock("@features/clients/application/hooks/useClients", () => ({
  useActiveClients: () => ({ data: [] }),
}));

vi.mock("@features/clients/application/hooks/useClientAddresses", () => ({
  useClientAddress: () => ({ data: undefined }),
}));

vi.mock("@features/clients/application/hooks/useUpdateClientAddress", () => ({
  useUpdateClientAddress: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("@features/clients/application/hooks/useCreateClientAddress", () => ({
  useCreateClientAddress: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock("@features/partners", () => ({
  PartnerSnapshotPicker: () => null,
}));

vi.mock("@shared/ui/address-input/AddressInput", () => ({
  default: ({ namePrefix }: { namePrefix?: string }) => (
    <input id={`${namePrefix ?? ""}-postal-code`} aria-label="Código postal" />
  ),
}));

vi.mock("@shared/ui/address-input", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/ui/address-input")>();
  return {
    ...actual,
    AddressGeocodingSectionContent: () => (
      <div data-testid="geocoding-stub" />
    ),
    EntityAddressForm: () => null,
  };
});

vi.mock("@shared/ui/location", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/ui/location")>();
  return {
    ...actual,
    LocationField: () => <div data-testid="location-field-stub" />,
  };
});

vi.mock("../validation/tripStopAddressValidation", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("../validation/tripStopAddressValidation")
    >();
  return {
    ...actual,
    validateTripStopAddressComplete: async () => ({ ok: true as const }),
  };
});

const DESTINATION_READY: StopFormData = {
  stopCategory: "destination",
  stopType: ["destination", "delivery"],
  locationName: "CEDIS Sur",
  street: "Av Cliente",
  exteriorNumber: "1",
  postalCode: "44100",
  satCountryCode: "MEX",
  satStateCode: "JAL",
  satMunicipalityCode: "039",
  cityName: "Guadalajara",
  latitude: 20.67,
  longitude: -103.35,
  estimatedArrival: "2026-05-28T18:00:00",
  rfcRemitenteDestinatario: "EKU9003173C9",
  nombreRemitenteDestinatario: "Destino SA",
  contactName: "Marta Ruiz",
  contactPhone: "871 555 0142",
};

const ORIGIN_READY: StopFormData = {
  stopCategory: "origin",
  stopType: ["origin", "pickup"],
  locationName: "Bodega Alpha",
  street: "Av Cliente",
  exteriorNumber: "1",
  postalCode: "44100",
  satCountryCode: "MEX",
  satStateCode: "JAL",
  satMunicipalityCode: "039",
  cityName: "Guadalajara",
  latitude: 20.67,
  longitude: -103.35,
  rfcRemitenteDestinatario: "EKU9003173C9",
  nombreRemitenteDestinatario: "Origen SA",
};

function renderSheet(
  props: Partial<ComponentProps<typeof StopFormSheet>> = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const onOpenChange = vi.fn();
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  render(
    <QueryClientProvider client={client}>
      <StopFormSheet
        open
        variant="inline"
        onOpenChange={onOpenChange}
        onSubmit={onSubmit}
        initialData={DESTINATION_READY}
        {...props}
      />
    </QueryClientProvider>,
  );
  return { onOpenChange, onSubmit };
}

function foldButton(title: string) {
  return screen.getByRole("button", {
    name: (accessibleName) => accessibleName.includes(title),
  });
}

describe("StopFormSheet anatomy cards (wizard default)", () => {
  it("sin anatomy muestra títulos numerados y no el grupo Opcional", async () => {
    renderSheet({ initialData: ORIGIN_READY });

    expect(await screen.findByText(stopForm.section.location)).toBeInTheDocument();
    expect(
      screen.getByText(stopForm.section.counterparty.origin),
    ).toBeInTheDocument();
    expect(
      screen.getByText(stopForm.section.contactPlanning),
    ).toBeInTheDocument();
    expect(screen.queryByText(stopForm.flat.optionalGroup)).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: stopForm.action.save }),
    ).toBeInTheDocument();
  });
});

describe("StopFormSheet anatomy flat", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("muestra plegables cerrados con resumen y chip Falta al timbrar", async () => {
    renderSheet({
      anatomy: "flat",
      hideChromeHeader: true,
      keepBillingCollapsed: true,
      onChangeLocation: vi.fn(),
      initialData: {
        ...DESTINATION_READY,
        rfcRemitenteDestinatario: "",
        nombreRemitenteDestinatario: "",
        contactName: "",
        contactPhone: "",
        estimatedArrival: undefined,
      },
    });

    expect(await screen.findByText(stopForm.flat.optionalGroup)).toBeInTheDocument();
    expect(screen.queryByText(stopForm.section.location)).not.toBeInTheDocument();
    expect(screen.getByTestId("stop-form-place-card")).toBeInTheDocument();
    expect(foldButton(stopForm.flat.foldWhoReceives)).toBeInTheDocument();
    expect(foldButton(stopForm.flat.foldContact)).toBeInTheDocument();
    expect(foldButton(stopForm.flat.foldNotes)).toBeInTheDocument();
    expect(screen.getAllByText(stopForm.flat.summaryEmpty).length).toBeGreaterThan(
      0,
    );
    expect(screen.getByText(stopForm.flat.missingAtStamp)).toBeInTheDocument();
    expect(
      screen.queryByLabelText(stopForm.label.legalName),
    ).not.toBeInTheDocument();
  });

  it("abre un plegable y actualiza el resumen de contacto", async () => {
    const user = userEvent.setup();
    renderSheet({
      anatomy: "flat",
      hideChromeHeader: true,
      keepBillingCollapsed: true,
    });

    expect(foldButton(stopForm.flat.foldContact)).toHaveTextContent("Marta Ruiz");
    await user.click(foldButton(stopForm.flat.foldContact));
    expect(
      screen.getByLabelText(stopForm.label.contactName),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(stopForm.label.legalName),
    ).not.toBeInTheDocument();
  });

  it("Ver abre el plegable de la hora estimada faltante", async () => {
    const user = userEvent.setup();
    renderSheet({
      anatomy: "flat",
      hideChromeHeader: true,
      keepBillingCollapsed: true,
      initialData: {
        ...DESTINATION_READY,
        estimatedArrival: undefined,
      },
    });

    expect(
      await screen.findByRole("button", { name: stopForm.flat.footerSee }),
    ).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: stopForm.flat.footerSee }),
    );
    expect(
      await screen.findByText(stopForm.label.estimatedArrivalDestination),
    ).toBeInTheDocument();
  });

  it("Ver lleva al código postal cuando ese es el primer faltante", async () => {
    const user = userEvent.setup();
    renderSheet({
      anatomy: "flat",
      hideChromeHeader: true,
      keepBillingCollapsed: true,
      requireDestinationEstimatedArrival: false,
      initialData: {
        ...DESTINATION_READY,
        postalCode: "",
      },
    });

    await user.click(
      await screen.findByRole("button", { name: stopForm.flat.footerSee }),
    );
    await waitFor(() => {
      expect(screen.getByLabelText("Código postal")).toHaveFocus();
    });
  });

  it("Guardar con faltantes deja el resumen Revisa la parada arriba del cuerpo", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderSheet({
      anatomy: "flat",
      hideChromeHeader: true,
      keepBillingCollapsed: true,
      initialData: {
        ...DESTINATION_READY,
        postalCode: "",
        estimatedArrival: undefined,
      },
    });

    await user.click(
      screen.getByRole("button", { name: stopForm.action.save }),
    );

    expect(await screen.findByText(stopForm.flat.reviewStop)).toBeInTheDocument();
    expect(screen.getByText(stopForm.flat.postalRequired)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
    const summary = screen.getByText(stopForm.flat.reviewStop);
    const locationName = document.getElementById("stop-locationName");
    expect(locationName).not.toBeNull();
    expect(
      summary.compareDocumentPosition(locationName!) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("submit conserva el payload de domicilio, pin y nombre", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderSheet({
      anatomy: "flat",
      hideChromeHeader: true,
      keepBillingCollapsed: true,
      requireDestinationEstimatedArrival: false,
    });

    await user.click(
      screen.getByRole("button", { name: stopForm.action.save }),
    );

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    expect(onSubmit.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        locationName: "CEDIS Sur",
        postalCode: "44100",
        street: "Av Cliente",
        latitude: 20.67,
        longitude: -103.35,
        rfcRemitenteDestinatario: "EKU9003173C9",
        nombreRemitenteDestinatario: "Destino SA",
      }),
    );
  });

  it("5xx muestra el Alert firmado, Reintentar y no dispara toast", async () => {
    const user = userEvent.setup();
    const onSubmit = vi
      .fn()
      .mockRejectedValue(new ApiError("Error interno", 500));
    renderSheet({
      anatomy: "flat",
      hideChromeHeader: true,
      keepBillingCollapsed: true,
      requireDestinationEstimatedArrival: false,
      initialData: ORIGIN_READY,
      onSubmit,
    });

    await user.click(
      screen.getByRole("button", { name: stopForm.action.save }),
    );

    expect(
      await screen.findByText(stopForm.flat.saveFailedTitle),
    ).toBeInTheDocument();
    expect(screen.getByText(stopForm.flat.saveFailedBody)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: stopForm.flat.retry }),
    ).toBeInTheDocument();
    expect(mockToast.toast).not.toHaveBeenCalled();
  });

  it("submitError del padre muestra el Alert sin toast", async () => {
    renderSheet({
      anatomy: "flat",
      hideChromeHeader: true,
      submitError: stopForm.flat.saveFailedBody,
    });

    expect(
      await screen.findByText(stopForm.flat.saveFailedTitle),
    ).toBeInTheDocument();
    expect(screen.getByText(stopForm.flat.saveFailedBody)).toBeInTheDocument();
    expect(mockToast.toast).not.toHaveBeenCalled();
  });

  it("el foco inicial cae en Nombre del lugar aunque venga lleno", async () => {
    renderSheet({
      anatomy: "flat",
      hideChromeHeader: true,
    });

    await waitFor(() => {
      expect(document.getElementById("stop-locationName")).toHaveFocus();
    });
  });
});
