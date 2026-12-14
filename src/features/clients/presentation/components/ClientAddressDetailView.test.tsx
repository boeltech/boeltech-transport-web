import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ClientAddress } from "../../domain";
import { ClientAddressDetailView } from "./ClientAddressDetailView";

const themeState = vi.hoisted(() => ({
  resolvedTheme: "light" as "light" | "dark",
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useTheme: () => ({
      resolvedTheme: themeState.resolvedTheme,
      mode: themeState.resolvedTheme,
      isDark: themeState.resolvedTheme === "dark",
      isLight: themeState.resolvedTheme === "light",
      setMode: vi.fn(),
      toggleTheme: vi.fn(),
      cycleMode: vi.fn(),
    }),
    useToast: () => ({ toast: vi.fn() }),
  };
});

vi.mock("@shared/config", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/config")>();
  return {
    ...actual,
    config: {
      ...actual.config,
      geolocation: {
        ...actual.config.geolocation,
        mapboxPublicToken: "test-mapbox-token",
      },
    },
  };
});

vi.mock("../hooks/useClientAddressLocationLabels", () => ({
  useClientAddressLocationLabels: () => ({
    isLoading: false,
    stateLabel: "Nuevo León",
    stateAbbreviation: "NL",
    municipalityLabel: "Monterrey",
  }),
}));

const addressWithPin: ClientAddress = {
  id: "addr-1",
  tenantId: "tenant-1",
  clientId: "client-1",
  addressType: "warehouse",
  isPrimary: false,
  isActive: true,
  locationName: "Bodega Norte",
  street: "Av Industrial",
  exteriorNumber: "100",
  postalCode: "64000",
  satCountryCode: "MEX",
  satStateCode: "NLE",
  latitude: 25.6866,
  longitude: -100.3161,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("ClientAddressDetailView static map theme", () => {
  beforeEach(() => {
    themeState.resolvedTheme = "light";
  });

  it("uses streets-v12 Static style in light theme", () => {
    const { container } = render(
      <ClientAddressDetailView address={addressWithPin} readOnly />,
    );

    const img = container.querySelector("img");
    expect(img).not.toBeNull();
    expect(img?.getAttribute("src")).toContain(
      "/styles/v1/mapbox/streets-v12/static/",
    );
    expect(img?.getAttribute("src")).not.toContain("dark-v11");
  });

  it("uses dark-v11 Static style in dark theme", () => {
    themeState.resolvedTheme = "dark";
    const { container } = render(
      <ClientAddressDetailView address={addressWithPin} readOnly />,
    );

    const img = container.querySelector("img");
    expect(img).not.toBeNull();
    expect(img?.getAttribute("src")).toContain(
      "/styles/v1/mapbox/dark-v11/static/",
    );
    expect(img?.getAttribute("src")).not.toContain("streets-v12");
  });

  it("keeps placeholder without pin (no Static img)", () => {
    const withoutPin: ClientAddress = {
      ...addressWithPin,
      latitude: undefined,
      longitude: undefined,
    };
    const { container } = render(
      <ClientAddressDetailView address={withoutPin} readOnly />,
    );

    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByLabelText("Punto en el mapa")).toBeTruthy();
  });
});
