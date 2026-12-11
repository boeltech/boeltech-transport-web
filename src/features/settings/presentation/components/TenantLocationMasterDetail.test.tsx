import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type {
  ClientAddress,
  ClientAddressListItem,
} from "@features/clients/domain";

import { TenantLocationMasterDetail } from "./TenantLocationMasterDetail";
import { tenantLocationsCopy } from "../copy/tenantLocationsCopy";
import { addressCatalogCopy } from "@features/clients/presentation/copy/addressCatalogCopy";

const locationId = "loc-1";

const listItem: ClientAddressListItem = {
  id: locationId,
  addressType: "warehouse",
  isPrimary: false,
  isActive: true,
  locationName: "Almacén Tecnológico de Monterrey",
  postalCode: "01389",
  satStateCode: "CMX",
};

const detail: ClientAddress = {
  id: locationId,
  tenantId: "tenant-1",
  clientId: "",
  addressType: "warehouse",
  isPrimary: false,
  isActive: true,
  locationName: "Almacén Tecnológico de Monterrey, Santa Fé",
  street: "Av Carlos Lazo",
  exteriorNumber: "100",
  postalCode: "01389",
  satCountryCode: "MEX",
  satStateCode: "CMX",
  latitude: 19.359138,
  longitude: -99.260651,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const detailQueryState = vi.hoisted(() => ({
  data: undefined as ClientAddress | undefined,
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
}));

const locationsQueryState = vi.hoisted(() => ({
  data: [] as ClientAddressListItem[],
  isLoading: false,
  isError: false,
  refetch: vi.fn(),
}));

vi.mock("@shared/hooks", () => ({
  useMediaQuery: () => false,
  useToast: () => ({ toast: vi.fn() }),
  useTheme: () => ({
    resolvedTheme: "light",
    mode: "light",
    isDark: false,
    isLight: true,
    setMode: vi.fn(),
    toggleTheme: vi.fn(),
    cycleMode: vi.fn(),
  }),
}));

vi.mock("../../application/hooks/useTenantLocations", () => ({

  useTenantLocations: () => ({
    data: locationsQueryState.data,
    isLoading: locationsQueryState.isLoading,
    isError: locationsQueryState.isError,
    refetch: locationsQueryState.refetch,
  }),
  useTenantLocation: (id: string | undefined) => ({
    data: id === locationId ? detailQueryState.data : undefined,
    isLoading: detailQueryState.isLoading,
    isError: detailQueryState.isError,
    refetch: detailQueryState.refetch,
  }),
  useCreateTenantLocation: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useUpdateTenantLocation: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
  useDeleteTenantLocation: () => ({
    mutateAsync: vi.fn(),
    isPending: false,
  }),
}));

vi.mock(
  "@features/clients/presentation/hooks/useClientAddressLocationLabels",
  () => ({
    useClientAddressLocationLabels: () => ({
      isLoading: false,
      stateLabel: "Ciudad de México",
      stateAbbreviation: "CDMX",
      municipalityLabel: null,
    }),
    resolveAddressCatalogLabel: () => null,
  }),
);

vi.mock("@features/clients/presentation", async () => {
  const actual = await vi.importActual<
    typeof import("@features/clients/presentation")
  >("@features/clients/presentation");
  return {
    ...actual,
    ClientAddressForm: ({
      locationOwnerTypes,
      defaultValues,
      catalogScope,
      layout,
    }: {
      locationOwnerTypes?: string[];
      defaultValues?: { street?: string };
      catalogScope?: string;
      layout?: string;
    }) => (
      <div
        data-testid="tenant-location-form"
        data-owner-types={(locationOwnerTypes ?? []).join(",")}
        data-street={defaultValues?.street ?? ""}
        data-catalog-scope={catalogScope ?? ""}
        data-layout={layout ?? ""}
      />
    ),
  };
});

describe("TenantLocationMasterDetail", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    locationsQueryState.data = [listItem];
    locationsQueryState.isLoading = false;
    locationsQueryState.isError = false;
    detailQueryState.data = detail;
    detailQueryState.isLoading = false;
    detailQueryState.isError = false;
  });

  it("abre edición de la primera ubicación sin click previo en la lista", async () => {
    const user = userEvent.setup();
    render(<TenantLocationMasterDetail />);

    expect(
      screen.getByText("Almacén Tecnológico de Monterrey, Santa Fé"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(tenantLocationsCopy.list.emptyTitle),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Editar/i }));

    expect(
      screen.getByText(addressCatalogCopy.sheet.editTitleTenant),
    ).toBeInTheDocument();
    expect(screen.getByTestId("tenant-location-form")).toBeInTheDocument();
    expect(screen.getByTestId("tenant-location-form")).toHaveAttribute(
      "data-owner-types",
      "tenant",
    );
    expect(screen.getByTestId("tenant-location-form")).toHaveAttribute(
      "data-street",
      "Av Carlos Lazo",
    );
    expect(screen.getByTestId("tenant-location-form")).toHaveAttribute(
      "data-catalog-scope",
      "tenant",
    );
    expect(screen.getByTestId("tenant-location-form")).toHaveAttribute(
      "data-layout",
      "catalog",
    );
    expect(
      screen.queryByText(tenantLocationsCopy.list.emptyTitle),
    ).not.toBeInTheDocument();
  });

  it("en edición no muestra form vacío si el detalle desaparece (race)", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<TenantLocationMasterDetail />);

    await user.click(screen.getByRole("button", { name: /Editar/i }));
    expect(screen.getByTestId("tenant-location-form")).toHaveAttribute(
      "data-street",
      "Av Carlos Lazo",
    );

    detailQueryState.data = undefined;
    detailQueryState.isLoading = true;
    rerender(<TenantLocationMasterDetail />);

    expect(
      screen.getByText(addressCatalogCopy.sheet.editTitleTenant),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("tenant-location-form")).not.toBeInTheDocument();
    expect(document.querySelector("[aria-busy='true']")).toBeTruthy();

    detailQueryState.data = detail;
    detailQueryState.isLoading = false;
    rerender(<TenantLocationMasterDetail />);

    await waitFor(() => {
      expect(screen.getByTestId("tenant-location-form")).toBeInTheDocument();
    });
    expect(screen.getByTestId("tenant-location-form")).toHaveAttribute(
      "data-street",
      "Av Carlos Lazo",
    );
  });

  it("al Abrir Agregar con selección, conserva el detalle y no parpadea a Editar al Cancelar", async () => {
    const user = userEvent.setup();
    render(<TenantLocationMasterDetail />);

    expect(
      screen.getByText("Almacén Tecnológico de Monterrey, Santa Fé"),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: tenantLocationsCopy.list.add }),
    );

    expect(
      await screen.findByTestId("tenant-location-form"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Almacén Tecnológico de Monterrey, Santa Fé"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: addressCatalogCopy.sheet.createTitleTenant,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", {
        name: addressCatalogCopy.sheet.editTitleTenant,
      }),
    ).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("button", {
        name: addressCatalogCopy.sheet.cancel,
      }),
    );

    expect(
      screen.queryByRole("heading", {
        name: addressCatalogCopy.sheet.editTitleTenant,
      }),
    ).not.toBeInTheDocument();
    expect(document.querySelector("[aria-busy='true']")).toBeNull();

    await waitFor(
      () => {
        expect(
          screen.queryByRole("heading", {
            name: addressCatalogCopy.sheet.createTitleTenant,
          }),
        ).not.toBeInTheDocument();
      },
      { timeout: 1000 },
    );
    expect(
      screen.getByText("Almacén Tecnológico de Monterrey, Santa Fé"),
    ).toBeInTheDocument();
  });
});
