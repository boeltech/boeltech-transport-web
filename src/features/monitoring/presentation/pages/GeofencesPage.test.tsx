import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import {
  monitoringQueryKeys,
  type FleetVehiclePosition,
  type Geofence,
} from "../../domain";
import {
  VISIT_ROWS,
  visitsEnvelope,
} from "../../infrastructure/geofenceVisits.fixture";
import { mapGeofenceVisitsList } from "../../infrastructure/mappers";
import type { GeofenceMapViewProps } from "../components/GeofenceMapView";
import { GeofencesPage } from "./GeofencesPage";

const { api, session, env, map } = vi.hoisted(() => ({
  api: {
    getGeofences: vi.fn(),
    getFleetPositions: vi.fn(),
    getGeofenceVisits: vi.fn(),
  },
  session: { canEdit: true },
  env: { token: "pk.test", isMobile: false },
  map: { mounts: 0, props: null as unknown },
}));

vi.mock("@features/monitoring/infrastructure", () => ({ monitoringApi: api }));
vi.mock("@features/billing", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/billing")>()),
  useEntitlement: () => ({ state: "active" }),
}));
vi.mock("@shared/permissions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/permissions")>()),
  usePermissions: () => ({
    hasPermission: (_: string, action: string) =>
      action === "read" || session.canEdit,
  }),
}));
vi.mock("@shared/config", () => ({
  config: {
    geolocation: {
      get mapboxPublicToken() {
        return env.token;
      },
    },
    api: { baseUrl: "http://localhost:3000/api/v1", timeout: 30000, headers: {} },
  },
}));
vi.mock("../components/GeofenceMapView", async () => {
  const { useEffect } = await import("react");
  return {
    GeofenceMapView: (props: GeofenceMapViewProps) => {
      map.props = props;
      useEffect(() => {
        map.mounts += 1;
      }, []);
      return <div data-testid="map" />;
    },
  };
});

const mapProps = () => map.props as GeofenceMapViewProps;

function geofence(
  id: string,
  name: string,
  overrides: Partial<Geofence> = {},
): Geofence {
  return {
    id,
    name,
    type: "client",
    latitude: 25.54,
    longitude: -100.95,
    radiusM: 200,
    version: 1,
    sourceAddress: null,
    createdAt: "2027-01-11T18:00:00Z",
    createdByName: "Rosa Arce",
    updatedAt: "2027-01-11T18:00:00Z",
    updatedByName: "Rosa Arce",
    ...overrides,
  };
}
const planta = geofence("g1", "Planta Sur");
const almacen = geofence("g2", "Almacén Cobalto", { radiusM: 1000 });
const patio = geofence("g3", "Patio Norte", { type: "yard" });

const unit = (id: string, overrides: Partial<FleetVehiclePosition> = {}) =>
  ({
    vehicleId: id,
    vehicleEconomicNumber: id,
    latitude: 25.5405,
    longitude: -100.9493,
    recordedAt: new Date().toISOString(),
    status: "online",
    movementStatus: "stopped",
    geofenceIds: ["g1"],
    ...overrides,
  }) as FleetVehiclePosition;

const fleet = (positions: FleetVehiclePosition[]) => ({
  positions,
  summary: {},
  fetchedAt: new Date().toISOString(),
});

const visits = (rows: typeof VISIT_ROWS) =>
  mapGeofenceVisitsList(visitsEnvelope(rows));

let queryClient: QueryClient;

function renderPage(entry = "/monitoring/geofences") {
  // Misma forma que `routes.tsx`: una página con lista y ficha como rutas hijas.
  const router = createMemoryRouter(
    [
      {
        path: "/monitoring/geofences",
        element: <GeofencesPage />,
        children: [{ index: true }, { path: ":geofenceId" }],
      },
    ],
    { initialEntries: [entry] },
  );
  queryClient = createTestQueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
const rows = () =>
  screen.getAllByTestId(/^geofence-row-/).map((el) => el.textContent);
const originalMatchMedia = window.matchMedia;

describe("GeofencesPage", () => {
  beforeEach(() => {
    session.canEdit = true;
    env.token = "pk.test";
    env.isMobile = false;
    map.mounts = 0;
    api.getGeofences.mockReset().mockResolvedValue({
      geofences: [planta, patio, almacen],
      limit: 200,
    });
    api.getFleetPositions.mockReset().mockResolvedValue(fleet([unit("ECO-203")]));
    api.getGeofenceVisits.mockReset().mockResolvedValue(visits([]));
    window.matchMedia = (query: string) => ({
      ...originalMatchMedia(query),
      matches: query.includes("max-width") === env.isMobile,
    });
  });
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  it("lista en orden alfabético, con conteo por tipo y búsqueda sin acentos", async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId("geofence-row-g1");
    expect(rows()).toEqual([
      "Almacén CobaltoCliente · 1,000 m",
      "Patio NortePatio · 200 m",
      "Planta SurCliente · 200 m",
    ]);
    expect(
      screen.getByText("3 geocercas · 2 clientes, 1 patio"),
    ).toBeInTheDocument();

    await user.type(screen.getByTestId("geofence-search"), "almacen");
    expect(rows()).toEqual(["Almacén CobaltoCliente · 1,000 m"]);

    await user.clear(screen.getByTestId("geofence-search"));
    await user.type(screen.getByTestId("geofence-search"), "zzz");
    expect(
      screen.getByText(
        (_, el) =>
          el?.tagName === "H2" &&
          el.textContent === "Ninguna geocerca coincide con “zzz”",
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Limpiar" }));
    expect(rows()).toHaveLength(3);
  });

  it("elegir abre su ficha y dirección sin recargar el mapa; Esc la cierra y regresa el foco", async () => {
    const user = userEvent.setup();
    const router = renderPage();
    await user.click(await screen.findByTestId("geofence-row-g1"));
    expect(router.state.location.pathname).toBe("/monitoring/geofences/g1");
    const detail = screen.getByTestId("geofence-detail");
    expect(detail).toHaveTextContent("Cliente · 200 m");
    expect(detail).toHaveTextContent("Aquí no se avisa por parada prolongada.");
    expect(detail).toHaveTextContent("Creada por Rosa Arce el 11 ene 2027");
    expect(mapProps().selection).toMatchObject({ geofenceId: "g1" });

    await user.click(screen.getByTestId("geofence-row-g3"));
    expect(router.state.location.pathname).toBe("/monitoring/geofences/g3");
    await user.keyboard("{Escape}");
    expect(router.state.location.pathname).toBe("/monitoring/geofences");
    expect(screen.queryByTestId("geofence-detail")).toBeNull();
    expect(screen.getByTestId("geofence-row-g3")).toHaveFocus();
    expect(map.mounts).toBe(1);
  });

  it("«Aquí ahora» separa las detenidas de la última posición conocida", async () => {
    api.getFleetPositions.mockResolvedValue(
      fleet([
        unit("ECO-203"),
        unit("ECO-205"),
        unit("ECO-218", {
          status: "stale",
          recordedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
        }),
      ]),
    );
    renderPage("/monitoring/geofences/g1");
    const here = await screen.findByTestId("geofence-here-now");
    await waitFor(() => expect(here).toHaveTextContent("2 unidades detenidas"));
    expect(screen.getByTestId("geofence-last-known")).toHaveTextContent(
      "1 más tiene aquí su última posición conocida, de hace 3 h. No sabemos si sigue.",
    );
    expect(here).not.toHaveTextContent("3 unidades");
  });

  describe("entradas y salidas en la ficha", () => {
    it("muestra tres y lleva a la página con el lugar elegido", async () => {
      api.getGeofenceVisits.mockResolvedValue(
        visits([VISIT_ROWS[1]!, VISIT_ROWS[4]!, VISIT_ROWS[8]!]),
      );
      renderPage("/monitoring/geofences/g1");
      const recent = await screen.findByTestId("geofence-recent-visits");
      await waitFor(() =>
        expect(within(recent).getAllByRole("listitem")).toHaveLength(3),
      );
      expect(within(recent).getAllByRole("listitem")[0]).toHaveTextContent(
        /^V-14 · entró .*10:05 · sigue dentro$/,
      );
      expect(
        within(recent).getByRole("link", {
          name: "Ver todas las entradas y salidas de Planta Sur",
        }),
      ).toHaveAttribute(
        "href",
        "/monitoring/geofences/visits?geofence_id=g1",
      );
      const query = api.getGeofenceVisits.mock.lastCall?.[0];
      expect(query).toMatchObject({ geofenceId: "g1", pageSize: 3 });
      // 31 días contando ambos extremos: el máximo que acepta el API.
      expect(
        (Date.parse(query.to) - Date.parse(query.from)) / 86_400_000,
      ).toBe(30);
    });

    it("sin visitas el bloque no aparece; el acceso de la franja sí", async () => {
      renderPage("/monitoring/geofences/g1");
      await screen.findByTestId("geofence-detail");
      await waitFor(() =>
        expect(screen.queryByTestId("geofence-recent-visits")).toBeNull(),
      );
      expect(screen.getByTestId("geofences-view-visits")).toHaveAttribute(
        "href",
        "/monitoring/geofences/visits",
      );
    });

    it("si falla no dice que está vacío y conserva «Ver todas»", async () => {
      api.getGeofenceVisits.mockRejectedValue(new Error("500"));
      renderPage("/monitoring/geofences/g1");
      const recent = await screen.findByTestId("geofence-recent-visits");
      await waitFor(() =>
        expect(recent).toHaveTextContent(
          "No se pudieron cargar las entradas y salidas",
        ),
      );
      expect(within(recent).getByRole("link")).toBeInTheDocument();
    });
  });

  it("si no se pudieron leer las geocercas de la flota, no da cifras", async () => {
    api.getFleetPositions.mockResolvedValue(
      fleet([unit("ECO-203", { geofenceIds: null })]),
    );
    renderPage("/monitoring/geofences/g1");
    expect(
      await screen.findByText("No sabemos qué unidades están aquí ahora."),
    ).toBeInTheDocument();
    expect(screen.getByTestId("geofence-here-now")).not.toHaveTextContent(/\d/);
  });

  it("rastreo caído: la lista sirve, sin cifras y sin unidades en el mapa", async () => {
    renderPage("/monitoring/geofences/g1");
    expect(await screen.findByText("1 unidad detenida")).toBeInTheDocument();
    expect(mapProps().units).toHaveLength(1);

    api.getFleetPositions.mockRejectedValue(new Error("502"));
    await act(() =>
      queryClient.refetchQueries({
        queryKey: monitoringQueryKeys.fleetPositions(),
      }),
    );
    expect(
      await screen.findByText(
        "El rastreo no responde. No sabemos qué unidades están aquí ahora.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText("1 unidad detenida")).toBeNull();
    expect(screen.getByTestId("fleet-panel-notice")).toBeInTheDocument();
    expect(mapProps().units).toEqual([]);
    expect(rows()).toHaveLength(3);
  });

  it("rastreo que nunca respondió: aviso con reintento y T13 en la ficha", async () => {
    api.getFleetPositions.mockRejectedValue(new Error("502"));
    const user = userEvent.setup();
    renderPage("/monitoring/geofences/g1");
    expect(
      await screen.findByText(
        "El rastreo no responde. No sabemos qué unidades están aquí ahora.",
      ),
    ).toBeInTheDocument();
    const notice = screen.getByTestId("fleet-panel-notice");
    expect(notice).toHaveTextContent("El rastreo no responde");
    expect(rows()).toHaveLength(3);
    expect(mapProps().units).toEqual([]);

    api.getFleetPositions.mockResolvedValue(fleet([unit("ECO-203")]));
    await user.click(within(notice).getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByText("1 unidad detenida")).toBeInTheDocument();
    expect(mapProps().units).toHaveLength(1);
  });

  it("vacío según el permiso, con el botón para crear la primera", async () => {
    api.getGeofences.mockResolvedValue({ geofences: [], limit: 200 });
    renderPage();
    expect(await screen.findByTestId("geofences-empty")).toHaveTextContent(
      "Aún no tienes geocercasMarca tus patios y clientes para saber dónde está detenida cada unidad.",
    );
    const empty = screen.getByTestId("geofences-empty");
    expect(
      within(empty).getByRole("button", { name: "Nueva geocerca" }),
    ).toBeEnabled();
  });

  it("quien solo consulta lee quién las crea y no ve avisos de edición", async () => {
    session.canEdit = false;
    api.getGeofences.mockResolvedValue({ geofences: [], limit: 200 });
    api.getFleetPositions.mockResolvedValue(fleet([]));
    renderPage();
    expect(await screen.findByTestId("geofences-empty")).toHaveTextContent(
      "Aún no hay geocercasLas crea un administrador o gerente.",
    );
    expect(screen.queryByTestId("geofence-no-vehicles")).toBeNull();
    expect(screen.queryByRole("button", { name: "Nueva geocerca" })).toBeNull();
  });

  it("sin equipos GPS invita a preparar las geocercas", async () => {
    api.getFleetPositions.mockResolvedValue(fleet([]));
    renderPage();
    const hint = await screen.findByTestId("geofence-no-vehicles");
    expect(hint).toHaveTextContent(/^Aún no hay unidades con GPS\./);
    expect(within(hint).getByRole("link")).toHaveAttribute("href", "/vehicles");
  });

  it("si la lista falla dice que falló, nunca que está vacía", async () => {
    api.getGeofences.mockRejectedValue(new Error("500"));
    const user = userEvent.setup();
    renderPage();
    expect(
      await screen.findByText("No se pudieron cargar las geocercas"),
    ).toBeInTheDocument();
    expect(screen.queryByTestId("geofences-empty")).toBeNull();

    api.getGeofences.mockResolvedValue({ geofences: [planta], limit: 200 });
    await user.click(screen.getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByTestId("geofence-row-g1")).toBeInTheDocument();
  });

  it("una geocerca que ya no existe lo dice y regresa a la lista", async () => {
    const user = userEvent.setup();
    const router = renderPage("/monitoring/geofences/otra");
    expect(await screen.findByTestId("geofence-missing")).toHaveTextContent(
      "Esta geocerca ya no existe. Alguien la eliminó.",
    );
    await user.click(screen.getByRole("button", { name: "Volver a geocercas" }));
    expect(router.state.location.pathname).toBe("/monitoring/geofences");
    expect(screen.queryByTestId("geofence-missing")).toBeNull();
  });

  it("sin mapa la lista y la ficha sirven", async () => {
    env.token = "";
    renderPage("/monitoring/geofences/g1");
    expect(await screen.findByTestId("geofence-detail")).toBeInTheDocument();
    expect(screen.getByTestId("geofence-map-unavailable")).toHaveTextContent(
      "No se pudo cargar el mapa. Para crear o cambiar una geocerca necesitas verlo.",
    );
    expect(screen.getByRole("button", { name: "Nueva geocerca" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Editar" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Más" })).toBeEnabled();
  });

  it("en celular solo consulta: quien puede editar lee dónde hacerlo", async () => {
    env.isMobile = true;
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByTestId("geofence-row-g1"));
    expect(screen.getByTestId("fleet-bottom-sheet")).toHaveAccessibleName(
      "Geocercas",
    );
    expect(screen.getByTestId("geofence-detail")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Para crear o cambiar geocercas usa una computadora o tableta.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Editar" })).toBeNull();
  });
});
