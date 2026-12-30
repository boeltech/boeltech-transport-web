import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import type { Geofence, GpsAlertSettings } from "../../domain";
import { GeofencesPage } from "./GeofencesPage";

const { api, session, offer: offerFlag, toast } = vi.hoisted(() => ({
  api: {
    getGeofences: vi.fn(),
    getFleetPositions: vi.fn(),
    getAlertSettings: vi.fn(),
    putAlertSettings: vi.fn(),
  },
  session: { role: "admin", userId: "u1", isMobile: false },
  /** Sin valor manda la constante real. */
  offer: { isShown: undefined as boolean | undefined },
  toast: vi.fn(),
}));

vi.mock("@features/monitoring/infrastructure", () => ({ monitoringApi: api }));
vi.mock("@features/billing", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/billing")>()),
  useEntitlement: () => ({ state: "active" }),
}));
vi.mock("@features/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/auth")>()),
  useAuth: () => ({ user: { id: session.userId, tenant: { id: "t1" } } }),
}));
vi.mock("@shared/permissions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/permissions")>()),
  usePermissions: () => ({
    hasPermission: (_: string, action: string) =>
      action === "read" ||
      session.role === "admin" ||
      (session.role === "manager" && action === "execute"),
  }),
}));
vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast }),
}));
vi.mock("@shared/config", () => ({
  config: {
    geolocation: { mapboxPublicToken: "pk.test" },
    api: { baseUrl: "http://localhost:3000/api/v1", timeout: 30000, headers: {} },
  },
}));
vi.mock("../utils/longStopOffer", async (importOriginal) => {
  const real = await importOriginal<typeof import("../utils/longStopOffer")>();
  return {
    get SHOW_LONG_STOP_OFFER() {
      return offerFlag.isShown ?? real.SHOW_LONG_STOP_OFFER;
    },
  };
});
vi.mock("../components/GeofenceMapView", () => ({
  GeofenceMapView: () => <div data-testid="map" />,
}));

const geofence = (id: string, name: string, type: Geofence["type"]) =>
  ({
    id,
    name,
    type,
    latitude: 25.54,
    longitude: -100.95,
    radiusM: 200,
    version: 1,
    sourceAddress: null,
    createdAt: "2027-01-11T18:00:00Z",
    createdByName: "Rosa Arce",
    updatedAt: "2027-01-11T18:00:00Z",
    updatedByName: "Rosa Arce",
  }) satisfies Geofence;
const planta = geofence("g1", "Planta Sur", "client");
const patio = geofence("g3", "Patio Norte", "yard");

const settings = (enabled: boolean): GpsAlertSettings => ({
  geofenceCount: 2,
  settings: [
    {
      alertType: "long_stop",
      enabled,
      thresholdValue: 90,
      thresholdUnit: "min",
      configurable: true,
      status: enabled ? "active" : "disabled",
    },
  ],
});

function renderPage() {
  const router = createMemoryRouter(
    [
      {
        path: "/monitoring/geofences",
        element: <GeofencesPage />,
        children: [{ index: true }, { path: ":geofenceId" }],
      },
    ],
    { initialEntries: ["/monitoring/geofences"] },
  );
  return render(
    <QueryClientProvider client={createTestQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}
const originalMatchMedia = window.matchMedia;

describe("Geocercas · oferta de «Parada prolongada»", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    Object.assign(session, { role: "admin", userId: "u1", isMobile: false });
    offerFlag.isShown = true;
    api.getGeofences.mockResolvedValue({ geofences: [planta, patio], limit: 200 });
    api.getFleetPositions.mockResolvedValue({
      positions: [],
      summary: {},
      fetchedAt: new Date().toISOString(),
    });
    api.getAlertSettings.mockResolvedValue(settings(false));
    window.matchMedia = (query: string) => ({
      ...originalMatchMedia(query),
      matches: query.includes("max-width") === session.isMobile,
    });
  });
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it.each(["admin", "manager"])("por omisión está oculta para %s", async (role) => {
    offerFlag.isShown = undefined;
    session.role = role;
    renderPage();
    await screen.findByTestId("geofence-row-g3");
    expect(api.getAlertSettings).not.toHaveBeenCalled();
    expect(screen.queryByTestId("long-stop-offer")).toBeNull();
  });

  it("administrador: lee la advertencia y enciende solo esa alerta con su límite", async () => {
    const user = userEvent.setup();
    api.putAlertSettings.mockImplementation(() => {
      api.getAlertSettings.mockResolvedValue(settings(true));
      return Promise.resolve({ data: settings(true) });
    });
    renderPage();
    const offer = await screen.findByTestId("long-stop-offer");
    expect(screen.getByTestId("geofence-list")).toContainElement(offer);
    expect(offer).toHaveTextContent("lleva más de 90 min detenida");
    const warning = within(offer).getByRole("note");
    expect(warning).toHaveTextContent(/reporten cada 5 min/);
    const turnOn = within(offer).getByRole("button", { name: "Encender" });
    expect(warning.compareDocumentPosition(turnOn)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(api.putAlertSettings).not.toHaveBeenCalled();

    await user.click(turnOn);
    await waitFor(() =>
      expect(screen.queryByTestId("long-stop-offer")).toBeNull(),
    );
    expect(api.putAlertSettings).toHaveBeenCalledExactlyOnceWith([
      { alertType: "long_stop", enabled: true, thresholdValue: 90 },
    ]);
    expect(toast).toHaveBeenCalledWith({
      title: "Parada prolongada encendida",
      variant: "success",
    });
    expect(screen.getByTestId("geofence-row-g3")).toHaveFocus();
  });

  it("si no se pudo encender, la oferta sigue y lo dice", async () => {
    const user = userEvent.setup();
    api.putAlertSettings.mockRejectedValue(new Error("500"));
    renderPage();
    await user.click(await screen.findByRole("button", { name: "Encender" }));
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith({
        title: "No se pudo guardar la configuración",
        variant: "destructive",
      }),
    );
    expect(screen.getByRole("button", { name: "Encender" })).toBeEnabled();
  });

  it("«Ahora no» la oculta para esa persona en ese navegador", async () => {
    const user = userEvent.setup();
    const first = renderPage();
    await user.click(await screen.findByRole("button", { name: "Ahora no" }));
    expect(screen.queryByTestId("long-stop-offer")).toBeNull();
    expect(screen.getByTestId("geofence-row-g3")).toHaveFocus();
    expect(api.putAlertSettings).not.toHaveBeenCalled();
    first.unmount();

    const second = renderPage();
    await waitFor(() => expect(api.getAlertSettings).toHaveBeenCalledTimes(2));
    await screen.findByTestId("geofence-row-g3");
    expect(screen.queryByTestId("long-stop-offer")).toBeNull();
    second.unmount();

    session.userId = "u2";
    renderPage();
    expect(await screen.findByTestId("long-stop-offer")).toBeInTheDocument();
  });

  it("gerente: mismos textos, sin botones", async () => {
    session.role = "manager";
    renderPage();
    const offer = await screen.findByTestId("long-stop-offer");
    expect(offer).toHaveTextContent("Pídelo a un administrador.");
    expect(within(offer).getByRole("note")).toBeInTheDocument();
    expect(within(offer).queryByRole("button")).toBeNull();
  });

  it("ya encendida: no se ofrece", async () => {
    api.getAlertSettings.mockResolvedValue(settings(true));
    renderPage();
    await waitFor(() => expect(api.getAlertSettings).toHaveBeenCalled());
    await screen.findByTestId("geofence-row-g3");
    expect(screen.queryByTestId("long-stop-offer")).toBeNull();
  });

  it.each([
    ["sin un patio", () => api.getGeofences.mockResolvedValue({ geofences: [planta], limit: 200 })],
    ["quien solo consulta", () => (session.role = "dispatcher")],
    ["en celular", () => (session.isMobile = true)],
  ])("%s ni se consulta", async (_, arrange) => {
    arrange();
    renderPage();
    await screen.findByTestId("geofence-row-g1");
    expect(api.getAlertSettings).not.toHaveBeenCalled();
    expect(screen.queryByTestId("long-stop-offer")).toBeNull();
  });
});
