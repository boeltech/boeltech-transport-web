import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { wizardCopy } from "../../../copy";
import { StopFormSheet } from "./StopFormSheet";
import type { StopFormData } from "./stopDialogAddressMapper";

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
  default: () => null,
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

const UNIFIED_ADDRESS_ID = "6cc9d220-c5a4-4671-9f52-68f0af3b32a8";

const DESTINATION_OPERABLE: StopFormData = {
  stopCategory: "destination",
  stopType: ["destination", "delivery"],
  locationName: "CEDIS retorno",
  street: "Av Cliente",
  exteriorNumber: "1",
  postalCode: "44100",
  satCountryCode: "MEX",
  satStateCode: "JAL",
  satMunicipalityCode: "039",
  cityName: "Guadalajara",
  latitude: 20.67,
  longitude: -103.35,
};

const PLAN_RETURN_PROPS = {
  keepBillingCollapsed: true,
  requireDestinationEstimatedArrival: false,
  requireOperableDomicileDespiteAddressId: true,
} as const;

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
        anatomy="flat"
        onOpenChange={onOpenChange}
        onSubmit={onSubmit}
        initialData={DESTINATION_OPERABLE}
        {...props}
      />
    </QueryClientProvider>,
  );
  return { onOpenChange, onSubmit };
}

async function clickSave(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    screen.getByRole("button", {
      name: wizardCopy.route.stopForm.action.save,
    }),
  );
}

/** El pie concatena el conteo, ` · ` y el botón Ver en el mismo `<p>`. */
function footerMissingText(count: number) {
  return (_content: string, node: Element | null) =>
    node?.tagName === "P" &&
    (node.textContent ?? "").includes(
      wizardCopy.route.stopForm.flat.footerMissing(count),
    );
}

/** El pliegue anuncia título + resumen (`Contacto y horarioSin capturar`). */
function contactFoldButton() {
  return screen.getByRole("button", {
    name: new RegExp(wizardCopy.route.stopForm.flat.foldContact),
  });
}

describe("StopFormSheet gate default vs Planear retorno", () => {
  it("destino default sigue pidiendo ETA y, sin collapse, fiscal", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderSheet();

    expect(await screen.findByText(footerMissingText(3))).toBeInTheDocument();

    await user.click(contactFoldButton());
    expect(
      screen.getByText(wizardCopy.route.stopForm.label.estimatedArrivalDestination)
        .closest("label")
        ?.textContent,
    ).toMatch(/\*/);

    await clickSave(user);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("con las props de Planear retorno, lugar operable sin RFC, nombre ni ETA cierra", async () => {
    const user = userEvent.setup();
    const { onSubmit, onOpenChange } = renderSheet({
      ...PLAN_RETURN_PROPS,
    });

    expect(
      await screen.findByText(wizardCopy.route.stopForm.flat.footerReady),
    ).toBeInTheDocument();
    expect(
      screen.getByText(wizardCopy.route.stopForm.flat.missingAtStamp),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(wizardCopy.route.stopForm.validation.estimatedArrival),
    ).not.toBeInTheDocument();

    await user.click(contactFoldButton());
    expect(
      screen.getByText(wizardCopy.route.stopForm.label.estimatedArrivalDestination)
        .closest("label")
        ?.textContent,
    ).not.toMatch(/\*/);

    await clickSave(user);
    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("addressId con CP vacío no marca faltante por default", async () => {
    renderSheet({
      initialData: {
        ...DESTINATION_OPERABLE,
        addressId: UNIFIED_ADDRESS_ID,
        postalCode: "",
        estimatedArrival: "2026-05-28T18:00:00",
        rfcRemitenteDestinatario: "EKU9003173C9",
        nombreRemitenteDestinatario: "Destino SA",
      },
    });

    expect(
      await screen.findByText(wizardCopy.route.stopForm.flat.footerReady),
    ).toBeInTheDocument();
  });

  it("addressId con CP vacío marca faltante solo con la prop de Planear retorno", async () => {
    const user = userEvent.setup();
    const { onSubmit } = renderSheet({
      ...PLAN_RETURN_PROPS,
      initialData: {
        ...DESTINATION_OPERABLE,
        addressId: UNIFIED_ADDRESS_ID,
        postalCode: "",
      },
    });

    expect(await screen.findByText(footerMissingText(1))).toBeInTheDocument();

    await clickSave(user);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
