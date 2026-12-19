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

vi.mock("@shared/ui/address-input", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/ui/address-input")>();
  return {
    ...actual,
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
};

function renderSheet(
  props: Partial<ComponentProps<typeof StopFormSheet>> = {},
) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const onOpenChange = vi.fn();
  const onSubmit = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <StopFormSheet
        open
        variant="inline"
        keepBillingCollapsed
        onOpenChange={onOpenChange}
        onSubmit={onSubmit}
        initialData={ORIGIN_READY}
        {...props}
      />
    </QueryClientProvider>,
  );
  return { onOpenChange, onSubmit };
}

describe("StopFormSheet J-3 pending", () => {
  it("TRIP_CHANGE_DIALOG_PENDING no cierra ni muestra overlay", async () => {
    const user = userEvent.setup();
    const pending = Object.assign(new Error(""), {
      code: "TRIP_CHANGE_DIALOG_PENDING",
    });
    const onSubmit = vi.fn().mockRejectedValue(pending);
    const { onOpenChange } = renderSheet({ onSubmit });

    await user.click(
      screen.getByRole("button", {
        name: wizardCopy.route.stopForm.action.save,
      }),
    );

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(
      screen.queryByText(wizardCopy.route.stopForm.toast.saveErrorTitle),
    ).not.toBeInTheDocument();
  });

  it("guardado ok sí cierra", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const { onOpenChange } = renderSheet({ onSubmit });

    await user.click(
      screen.getByRole("button", {
        name: wizardCopy.route.stopForm.action.save,
      }),
    );

    await waitFor(() => {
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
