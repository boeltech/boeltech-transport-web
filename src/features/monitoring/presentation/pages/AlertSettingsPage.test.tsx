import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import type { GpsAlertSettings } from "../../domain";
import { AlertSettingsPage } from "./AlertSettingsPage";

const mockGetSettings = vi.fn();
const mockPutSettings = vi.fn();

vi.mock("@features/monitoring/infrastructure", () => ({
  monitoringApi: {
    getAlertSettings: (...args: unknown[]) => mockGetSettings(...args),
    putAlertSettings: (...args: unknown[]) => mockPutSettings(...args),
  },
}));

vi.mock("@features/billing", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@features/billing")>();
  return {
    ...actual,
    useEntitlement: () => ({
      state: "active",
      isSuccess: true,
      isLoading: false,
      isFetching: false,
      isError: false,
    }),
  };
});

vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  ...(await import("@/test/mocks/toast")).toastHooksMock(),
}));

const sampleSettings: GpsAlertSettings = {
  geofenceCount: 0,
  settings: [
    {
      alertType: "overspeed",
      enabled: true,
      thresholdValue: 100,
      thresholdUnit: "kmh",
      configurable: true,
      status: "active",
    },
    {
      alertType: "long_stop",
      enabled: true,
      thresholdValue: 60,
      thresholdUnit: "min",
      configurable: true,
      status: "active",
    },
    {
      alertType: "geofence_exit",
      enabled: false,
      thresholdValue: null,
      thresholdUnit: null,
      configurable: true,
      status: "unconfigured",
      unconfiguredReason: "no_geofences",
    },
  ],
};

function renderPage() {
  const queryClient = createTestQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <AlertSettingsPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe("AlertSettingsPage", () => {
  beforeEach(() => {
    mockGetSettings.mockReset();
    mockGetSettings.mockResolvedValue(sampleSettings);
  });

  it("«Parada prolongada» explica dónde avisa y qué necesitan los equipos, aunque ya esté encendida", async () => {
    renderPage();

    const card = await screen.findByTestId("alert-settings-card-long_stop");
    expect(card).toHaveTextContent(
      "Cuando la unidad lleva detenida más del límite fuera de tus patios y clientes.",
    );
    expect(within(card).getByRole("note")).toHaveTextContent(
      /^Esta alerta necesita que tus equipos GPS reporten cada 5 min/,
    );
    expect(screen.getAllByRole("note")).toHaveLength(1);
    expect(
      screen.getByText(
        "Límites de tu empresa. Aplican a todas las unidades con GPS.",
      ),
    ).toBeInTheDocument();
  });

  it("oculta «Salida de geocerca» y no la guarda", async () => {
    mockPutSettings.mockResolvedValue({ data: sampleSettings });
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId("alert-settings-card-overspeed");
    expect(
      screen.queryByTestId("alert-settings-card-geofence_exit"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/geocerca/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() =>
      expect(mockPutSettings).toHaveBeenCalledWith([
        { alertType: "overspeed", enabled: true, thresholdValue: 100 },
        { alertType: "long_stop", enabled: true, thresholdValue: 60 },
      ]),
    );
  });
});
