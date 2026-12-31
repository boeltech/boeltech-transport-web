import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type { LocationSearchResult } from "@shared/ui/location";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import type { FleetVehiclePosition, Geofence } from "../../domain";
import type { GeofenceMapViewProps } from "../components/GeofenceMapView";
import { GeofencesPage } from "./GeofencesPage";

const { api, session, env, map, search, toast } = vi.hoisted(() => ({
  api: {
    getGeofences: vi.fn(),
    getFleetPositions: vi.fn(),
    createGeofence: vi.fn(),
    updateGeofence: vi.fn(),
    deleteGeofence: vi.fn(),
  },
  session: { canEdit: true },
  env: {
    isMobile: false,
    /** Sustituye la consulta al abrir «Eliminar»: cada llamada responde por su cuenta. */
    refetch: null as null | (() => Promise<{ isError: boolean }>),
  },
  map: { mounts: 0, props: null as unknown },
  search: { results: [] as unknown[], mapboxError: null as Error | null },
  toast: vi.fn(),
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
vi.mock("@shared/ui/location", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/ui/location")>()),
  useLocationSearch: ({ enabled }: { enabled: boolean }) => ({
    results: enabled ? search.results : [],
    isLoading: false,
    isFetching: false,
    internalError: null,
    mapboxError: search.mapboxError,
    searchConfidence: null,
  }),
}));
vi.mock("../hooks/useFleetTracking", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../hooks/useFleetTracking")>();
  return {
    ...actual,
    useFleetTracking: () => {
      const tracking = actual.useFleetTracking();
      return env.refetch ? { ...tracking, refetch: env.refetch } : tracking;
    },
  };
});
vi.mock("../components/GeofenceMapView", async () => {
  const { useEffect } = await import("react");
  return {
    GeofenceMapView: (props: GeofenceMapViewProps) => {
      map.props = props;
      const { onReady } = props;
      useEffect(() => {
        map.mounts += 1;
        onReady?.();
        // Solo al montar, como el mapa real.
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return <div data-testid="map" />;
    },
  };
});

const mapProps = () => map.props as GeofenceMapViewProps;
const clickMap = (latitude: number, longitude: number) =>
  act(() => mapProps().onPointChange?.({ latitude, longitude }));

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
    version: 3,
    sourceAddress: null,
    createdAt: "2027-01-11T18:00:00Z",
    createdByName: "Rosa Arce",
    updatedAt: "2027-01-11T18:00:00Z",
    updatedByName: "Rosa Arce",
    ...overrides,
  };
}
const planta = geofence("g1", "Planta Sur", {
  sourceAddress: { id: "a1", label: "Cobalto SA" },
});
const patio = geofence("g3", "Patio Norte", { type: "yard", latitude: 25.7 });

function address(
  id: string,
  overrides: Record<string, unknown> = {},
): LocationSearchResult {
  return {
    id: `internal-${id}`,
    source: "internal",
    label: "Bodega Arroyo",
    description: "Calle 5",
    internal: {
      id,
      ownerType: "client",
      ownerLabel: "Arroyo SA",
      addressType: "delivery",
      latitude: 25.6,
      longitude: -100.9,
      ...overrides,
    },
  } as unknown as LocationSearchResult;
}
const fromMapbox = (label: string, featureTypes: string[]) =>
  ({
    id: `mapbox-${label}`,
    source: "mapbox",
    label,
    description: "",
    mapbox: {
      label,
      featureTypes,
      position: { latitude: 25.42, longitude: -101 },
    },
  }) as unknown as LocationSearchResult;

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
const list = (geofences: Geofence[], limit = 200) => ({ geofences, limit });
const apiError = (
  status: number,
  code: string,
  details?: Record<string, unknown>,
) => new ApiError("x", status, code, details);

const LIST = "/monitoring/geofences";
const NEW = `${LIST}/new`;
const EDIT = `${LIST}/g1/edit`;

function renderPage(entry: string) {
  const router = createMemoryRouter(
    [
      {
        path: LIST,
        element: <GeofencesPage />,
        children: [
          { index: true },
          { path: "new" },
          { path: ":geofenceId/edit" },
          { path: ":geofenceId" },
        ],
      },
    ],
    { initialEntries: [entry] },
  );
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
const path = (router: ReturnType<typeof renderPage>) =>
  router.state.location.pathname;
const save = () => screen.getByRole("button", { name: "Guardar geocerca" });
const field = (name: string) => screen.getByLabelText(name);
const openForm = async (entry: string) => {
  const router = renderPage(entry);
  await screen.findByTestId("geofence-form");
  return router;
};
const pickPlace = async (
  user: ReturnType<typeof userEvent.setup>,
  result: LocationSearchResult,
) => {
  search.results = [result];
  await user.clear(field("Buscar lugar"));
  await user.type(field("Buscar lugar"), "bodega");
  await user.click(await screen.findByRole("option"));
};
const originalMatchMedia = window.matchMedia;

describe("GeofencesPage: crear, editar y eliminar", () => {
  beforeEach(() => {
    session.canEdit = true;
    env.isMobile = false;
    env.refetch = null;
    map.mounts = 0;
    search.results = [];
    search.mapboxError = null;
    toast.mockReset();
    api.getGeofences.mockReset().mockResolvedValue(list([planta, patio]));
    api.getFleetPositions.mockReset().mockResolvedValue(fleet([unit("ECO-203")]));
    api.createGeofence.mockReset();
    api.updateGeofence.mockReset();
    api.deleteGeofence.mockReset();
    window.matchMedia = (query: string) => ({
      ...originalMatchMedia(query),
      matches: query.includes("max-width") === env.isMobile,
    });
  });
  afterEach(() => {
    window.matchMedia = originalMatchMedia;
  });

  describe("crear", () => {
    it("clic en el mapa, nombre, tipo y radio: guarda y abre la ficha sin recargar el mapa", async () => {
      const user = userEvent.setup();
      const saved = geofence("g9", "Bodega Arroyo", { latitude: 25.3 });
      api.createGeofence.mockResolvedValue(saved);
      const router = renderPage(LIST);
      await screen.findByTestId("geofence-row-g1");
      await user.click(screen.getByRole("button", { name: "Nueva geocerca" }));
      expect(path(router)).toBe(NEW);
      expect(
        screen.getByRole("heading", { level: 1, name: "Nueva geocerca" }),
      ).toBeInTheDocument();
      expect(field("Buscar lugar")).toHaveFocus();
      expect(save()).toBeDisabled();

      clickMap(25.3, -100.8);
      expect(field("Coordenadas")).toHaveValue("25.30000, -100.80000");
      expect(save()).toBeEnabled();
      await user.type(field("Nombre"), "Bodega Arroyo");
      await user.click(screen.getByRole("radio", { name: /Cliente/ }));
      await user.click(screen.getByRole("button", { name: "Subir 50 m" }));
      expect(mapProps().form).toMatchObject({
        point: { latitude: 25.3, longitude: -100.8 },
        radiusM: 250,
        previous: null,
      });

      api.getGeofences.mockResolvedValue(list([planta, patio, saved]));
      await user.click(save());
      await waitFor(() => expect(path(router)).toBe(`${LIST}/g9`));
      expect(api.createGeofence).toHaveBeenCalledExactlyOnceWith({
        name: "Bodega Arroyo",
        type: "client",
        latitude: 25.3,
        longitude: -100.8,
        radiusM: 250,
        sourceAddressId: null,
      });
      expect(toast).toHaveBeenCalledWith({
        title: "Geocerca creada",
        variant: "success",
      });
      await waitFor(() =>
        expect(screen.getByTestId("geofence-detail")).toHaveFocus(),
      );
      expect(map.mounts).toBe(1);
    });

    it("con errores «Guardar» sigue activo, los marca y lleva al primero", async () => {
      const user = userEvent.setup();
      await openForm(NEW);
      clickMap(25.3, -100.8);
      await user.clear(field("Radio (m)"));
      await user.type(field("Radio (m)"), "20");
      await user.click(save());
      expect(await screen.findByText("Escribe un nombre.")).toBeInTheDocument();
      expect(screen.getByText("Elige un tipo.")).toBeInTheDocument();
      expect(
        screen.getByText("El radio debe estar entre 100 y 1,000 m."),
      ).toBeInTheDocument();
      expect(field("Nombre")).toHaveFocus();
      expect(save()).toBeEnabled();
      expect(mapProps().form).toMatchObject({ radiusM: 200, isRadiusValid: false });
      expect(api.createGeofence).not.toHaveBeenCalled();
    });

    it("domicilio propio: pone punto, nombre y tipo, y pide revisar; mover el pin quita el aviso", async () => {
      const user = userEvent.setup();
      api.createGeofence.mockResolvedValue(geofence("g9", "Bodega Arroyo"));
      await openForm(NEW);
      await pickPlace(user, address("a9", { addressType: "billing" }));
      expect(field("Nombre")).toHaveValue("Bodega Arroyo");
      expect(screen.getByRole("radio", { name: /Cliente/ })).toBeChecked();
      expect(field("Coordenadas")).toHaveValue("25.60000, -100.90000");
      expect(mapProps().form?.focus).toEqual({ kind: "circle" });
      expect(screen.getByTestId("geofence-point-notice")).toHaveTextContent(
        "Revisa el punto. Muévelo a la entrada o al patio de maniobras si no está ahí.",
      );
      expect(screen.getByTestId("geofence-billing-notice")).toHaveTextContent(
        "Domicilio de facturación: confirma que ahí se carga o descarga.",
      );
      expect(
        screen.getByText("Mover el punto aquí no cambia el domicilio de Arroyo SA."),
      ).toBeInTheDocument();

      clickMap(25.601, -100.9);
      expect(screen.queryByTestId("geofence-point-notice")).toBeNull();
      await user.click(save());
      await waitFor(() =>
        expect(api.createGeofence).toHaveBeenCalledWith(
          expect.objectContaining({ latitude: 25.601, sourceAddressId: "a9" }),
        ),
      );
    });

    it("otro domicilio no sustituye el nombre que escribió la persona", async () => {
      const user = userEvent.setup();
      await openForm(NEW);
      await user.type(field("Nombre"), "Mi patio");
      await pickPlace(user, address("a9", { ownerType: "branch" }));
      expect(field("Nombre")).toHaveValue("Mi patio");
      expect(screen.getByRole("radio", { name: /Patio/ })).toBeChecked();
    });

    it("domicilio sin punto: lo dice y no deja guardar hasta ponerlo", async () => {
      const user = userEvent.setup();
      await openForm(NEW);
      await pickPlace(user, address("a9", { latitude: null, longitude: null }));
      expect(screen.getByTestId("geofence-point-notice")).toHaveTextContent(
        "Este domicilio no tiene punto en el mapa. Haz clic en el mapa para ponerlo.",
      );
      expect(save()).toBeDisabled();
      clickMap(25.6, -100.9);
      expect(save()).toBeEnabled();
    });

    it("domicilio que ya tiene geocerca: no cambia nada y lleva a ella", async () => {
      const user = userEvent.setup();
      await openForm(NEW);
      await pickPlace(user, address("a1"));
      expect(screen.getByTestId("geofence-address-issue")).toHaveTextContent(
        "Este domicilio ya tiene una geocerca: Planta Sur. Ver geocerca",
      );
      expect(screen.getByRole("link", { name: "Ver geocerca" })).toHaveAttribute(
        "href",
        `${LIST}/g1`,
      );
      expect(field("Nombre")).toHaveValue("");
      expect(mapProps().form?.point).toBeNull();
    });

    it("una ciudad solo mueve el mapa; una dirección sí pone el punto", async () => {
      const user = userEvent.setup();
      await openForm(NEW);
      await pickPlace(user, fromMapbox("Saltillo, Coahuila", ["place"]));
      expect(mapProps().form?.point).toBeNull();
      expect(mapProps().form?.focus).toMatchObject({ kind: "area" });
      await pickPlace(user, fromMapbox("Calle 5, Saltillo", ["address"]));
      expect(mapProps().form?.point).toEqual({ latitude: 25.42, longitude: -101 });
    });

    it("que el mapa no encuentre nada no se cuenta como falla", async () => {
      const user = userEvent.setup();
      search.mapboxError = new Error(
        "No se encontraron resultados para la dirección indicada",
      );
      await openForm(NEW);
      await user.type(field("Buscar lugar"), "zzzz");
      expect(await screen.findByText(/^Sin resultados\./)).toBeInTheDocument();
      await user.keyboard("{Escape}");
      expect(screen.queryByText(/^Sin resultados\./)).toBeNull();
      expect(screen.getByTestId("geofence-form")).toBeInTheDocument();
    });

    it("coordenadas: Enter las lleva al mapa sin guardar; vacías quitan el punto", async () => {
      const user = userEvent.setup();
      await openForm(NEW);
      await user.type(field("Coordenadas"), "25.54, -100.95{Enter}");
      expect(mapProps().form?.point).toEqual({ latitude: 25.54, longitude: -100.95 });
      await user.clear(field("Coordenadas"));
      await user.tab();
      expect(screen.getByText("Pon el punto en el mapa.")).toBeInTheDocument();
      expect(mapProps().form?.point).toBeNull();
      expect(save()).toBeDisabled();
      expect(api.createGeofence).not.toHaveBeenCalled();
    });

    it("coordenadas escritas y directo a «Guardar»: primero muestra dónde quedó", async () => {
      const user = userEvent.setup();
      api.createGeofence.mockResolvedValue(geofence("g9", "Nueva"));
      await openForm(NEW);
      clickMap(25.3, -100.8);
      await user.type(field("Nombre"), "Nueva");
      await user.click(screen.getByRole("radio", { name: /Patio/ }));
      await user.clear(field("Coordenadas"));
      await user.type(field("Coordenadas"), "25.4, -100.7");
      await user.click(save());
      expect(api.createGeofence).not.toHaveBeenCalled();
      expect(mapProps().form?.point).toEqual({ latitude: 25.4, longitude: -100.7 });
      expect(screen.getByTestId("geofence-point-notice")).toBeInTheDocument();
      await user.click(save());
      await waitFor(() => expect(api.createGeofence).toHaveBeenCalledOnce());
    });

    it("traslape: avisa con la regla del tipo y deja guardar", async () => {
      const user = userEvent.setup();
      await openForm(NEW);
      clickMap(25.541, -100.95);
      expect([...(mapProps().form?.crossingIds ?? [])]).toEqual(["g1"]);
      expect(screen.queryByTestId("geofence-crossing")).toBeNull();
      await user.click(screen.getByRole("radio", { name: /Patio/ }));
      expect(screen.getByTestId("geofence-crossing")).toHaveTextContent(
        "Se cruza con Planta Sur. Puedes guardarla; si una unidad está en las dos, se muestra la de tipo Patio.",
      );
      await user.click(screen.getByRole("radio", { name: /Cliente/ }));
      expect(screen.getByTestId("geofence-crossing")).toHaveTextContent(
        "se muestra la más cercana.",
      );
      expect(save()).toBeEnabled();
    });

    it("con 200 no abre el formulario", async () => {
      const user = userEvent.setup();
      api.getGeofences.mockResolvedValue(list([planta, patio], 2));
      const router = renderPage(NEW);
      const notice = await screen.findByTestId("geofence-limit");
      expect(notice).toHaveTextContent(
        "Llegaste al máximo de 2 geocercas. Elimina una que ya no uses para crear otra.",
      );
      expect(screen.queryByTestId("geofence-form")).toBeNull();
      await user.click(
        within(notice).getByRole("button", { name: "Volver a geocercas" }),
      );
      expect(path(router)).toBe(LIST);
    });

    it.each([
      [
        apiError(409, "GPS_GEOFENCE_NAME_TAKEN"),
        "Ya existe una geocerca con ese nombre.",
      ],
      [
        apiError(409, "GPS_GEOFENCE_ADDRESS_TAKEN", { id: "g7", name: "Otra" }),
        /^Este domicilio ya tiene una geocerca: Otra\./,
      ],
      [
        apiError(409, "GPS_GEOFENCE_LIMIT", { limit: 200 }),
        /^Llegaste al máximo de 200 geocercas\./,
      ],
      [
        apiError(422, "GPS_GEOFENCE_ADDRESS_INVALID"),
        "No se puede usar este domicilio para una geocerca.",
      ],
      [
        apiError(400, "VALIDATION_ERROR", {
          fieldErrors: { latitude: ["Punto no válido."] },
        }),
        "Punto no válido.",
      ],
      [
        apiError(500, "INTERNAL"),
        "No se pudo guardar la geocerca. Tus datos siguen aquí; intenta de nuevo.",
      ],
    ])("rechazo del servidor: %s conserva lo escrito", async (error, text) => {
      const user = userEvent.setup();
      api.createGeofence.mockRejectedValue(error);
      const router = await openForm(NEW);
      clickMap(25.3, -100.8);
      await user.type(field("Nombre"), "Nueva");
      await user.click(screen.getByRole("radio", { name: /Patio/ }));
      await user.click(save());
      expect(await screen.findByText(text)).toBeInTheDocument();
      expect(field("Nombre")).toHaveValue("Nueva");
      expect(mapProps().form?.point).not.toBeNull();
      expect(save()).toBeEnabled();
      expect(path(router)).toBe(NEW);
    });

    it("con cambios pregunta antes de salir; sin cambios sale directo", async () => {
      const user = userEvent.setup();
      const router = await openForm(NEW);
      await user.type(field("Nombre"), "Nueva");
      await user.click(screen.getByRole("button", { name: "Cancelar" }));
      const dialog = await screen.findByRole("alertdialog");
      await user.click(
        within(dialog).getByRole("button", { name: "Seguir editando" }),
      );
      expect(path(router)).toBe(NEW);
      expect(field("Nombre")).toHaveValue("Nueva");

      await user.clear(field("Nombre"));
      await user.click(screen.getByRole("button", { name: "Cancelar" }));
      await waitFor(() => expect(path(router)).toBe(LIST));
      expect(screen.queryByRole("alertdialog")).toBeNull();
      expect(
        screen.getByRole("button", { name: "Nueva geocerca" }),
      ).toHaveFocus();
    });

    it("si el mapa falla se conserva lo escrito y no deja guardar", async () => {
      const user = userEvent.setup();
      await openForm(NEW);
      clickMap(25.3, -100.8);
      await user.type(field("Nombre"), "Nueva");
      act(() => mapProps().onUnavailable());
      expect(save()).toBeDisabled();
      expect(field("Nombre")).toHaveValue("Nueva");
      await user.click(screen.getByRole("button", { name: "Reintentar" }));
      await waitFor(() => expect(save()).toBeEnabled());
    });
  });

  describe("editar", () => {
    it("manda la versión y conserva el domicilio sin tocarlo", async () => {
      const user = userEvent.setup();
      api.updateGeofence.mockResolvedValue({ ...planta, name: "Planta 2" });
      const router = renderPage(`${LIST}/g1`);
      await user.click(await screen.findByRole("button", { name: "Editar" }));
      expect(path(router)).toBe(EDIT);
      expect(
        screen.getByRole("heading", { level: 1, name: "Editar Planta Sur" }),
      ).toBeInTheDocument();
      expect(mapProps().form).toMatchObject({ geofenceId: "g1", previous: null });

      await user.clear(field("Nombre"));
      await user.type(field("Nombre"), "Planta 2");
      clickMap(25.545, -100.95);
      expect(mapProps().form?.previous).toMatchObject({ lat: 25.54, radiusM: 200 });
      await user.click(save());
      await waitFor(() => expect(path(router)).toBe(`${LIST}/g1`));
      const [id, payload] = api.updateGeofence.mock.calls[0];
      expect(id).toBe("g1");
      expect(payload).toMatchObject({
        name: "Planta 2",
        latitude: 25.545,
        expectedVersion: 3,
      });
      expect(payload.sourceAddressId).toBeUndefined();
      expect(toast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Geocerca actualizada" }),
      );
    });

    it("quitar el lugar manda `null` y conserva el punto", async () => {
      const user = userEvent.setup();
      api.updateGeofence.mockResolvedValue(planta);
      await openForm(EDIT);
      await user.click(screen.getByRole("button", { name: "Quitar lugar" }));
      expect(mapProps().form?.point).toEqual({ latitude: 25.54, longitude: -100.95 });
      await user.click(save());
      await waitFor(() =>
        expect(api.updateGeofence.mock.calls[0]?.[1]).toMatchObject({
          sourceAddressId: null,
        }),
      );
    });

    it("conflicto: apaga «Guardar» y abre la versión actual", async () => {
      const user = userEvent.setup();
      api.updateGeofence.mockRejectedValue(
        apiError(409, "GPS_GEOFENCE_VERSION_CONFLICT", {
          current_version: 4,
          updated_by_name: "Rosa Arce",
        }),
      );
      await openForm(EDIT);
      await user.type(field("Nombre"), " mía");
      api.getGeofences.mockResolvedValue(
        list([{ ...planta, name: "Planta Rosa", version: 4 }, patio]),
      );
      await user.click(save());
      const notice = await screen.findByTestId("geofence-conflict");
      expect(notice).toHaveTextContent(
        "Rosa Arce cambió esta geocerca mientras la editabas. Tus cambios no se guardaron.",
      );
      expect(save()).toBeDisabled();
      expect(field("Nombre")).toHaveValue("Planta Sur mía");

      await user.click(
        within(notice).getByRole("button", { name: "Ver la versión actual" }),
      );
      await waitFor(() => expect(field("Nombre")).toHaveValue("Planta Rosa"));
      expect(screen.queryByTestId("geofence-conflict")).toBeNull();
      api.updateGeofence.mockResolvedValue(planta);
      await user.click(save());
      await waitFor(() =>
        expect(api.updateGeofence.mock.lastCall?.[1]).toMatchObject({
          expectedVersion: 4,
        }),
      );
    });

    it("si alguien la eliminó, lo dice y regresa a la lista sin preguntar", async () => {
      const user = userEvent.setup();
      api.updateGeofence.mockRejectedValue(
        apiError(404, "GPS_GEOFENCE_NOT_FOUND"),
      );
      const router = await openForm(EDIT);
      await user.type(field("Nombre"), " 2");
      await user.click(save());
      const notice = await screen.findByTestId("geofence-gone");
      expect(save()).toBeDisabled();
      await user.click(within(notice).getByRole("button"));
      await waitFor(() => expect(path(router)).toBe(LIST));
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
  });

  it.each([
    ["en celular", true, true],
    ["sin permiso", false, false],
  ])("%s la dirección de editar solo consulta", async (_, isMobile, canEdit) => {
    env.isMobile = isMobile;
    session.canEdit = canEdit;
    renderPage(EDIT);
    expect(await screen.findByTestId("geofence-detail")).toBeInTheDocument();
    expect(screen.queryByTestId("geofence-form")).toBeNull();
    expect(mapProps().form).toBeNull();
    expect(screen.queryByRole("button", { name: "Más" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Nueva geocerca" })).toBeNull();
  });

  describe("eliminar", () => {
    const openDialog = async (
      user: ReturnType<typeof userEvent.setup>,
      name = "Planta Sur",
    ) => {
      await user.click(await screen.findByRole("button", { name: "Más" }));
      await user.click(await screen.findByRole("menuitem", { name: "Eliminar" }));
      return screen.findByRole("alertdialog", { name: `¿Eliminar ${name}?` });
    };

    it.each([
      ["la misma", "g1", "Planta Sur"],
      ["otra", "g3", "Patio Norte"],
    ])(
      "cerrar y abrir la de %s: la respuesta anterior no la da por consultada",
      async (_, id, name) => {
        const user = userEvent.setup();
        api.getFleetPositions.mockResolvedValue(
          fleet([unit("ECO-203", { geofenceIds: [id] })]),
        );
        const answers: ((value: { isError: boolean }) => void)[] = [];
        env.refetch = () => new Promise((resolve) => answers.push(resolve));
        renderPage(`${LIST}/g1`);
        const first = await openDialog(user);
        await user.click(within(first).getByRole("button", { name: "Cancelar" }));
        await user.click(screen.getByTestId(`geofence-row-${id}`));
        const second = await openDialog(user, name);
        expect(answers).toHaveLength(2);
        await act(async () => answers[0]({ isError: false }));
        expect(second).not.toHaveTextContent(/dentro ahora/);
        await act(async () => answers[1]({ isError: false }));
        expect(second).toHaveTextContent("1 unidad está dentro ahora.");
      },
    );

    it("da las dos cifras por separado, elimina y regresa a la lista", async () => {
      const user = userEvent.setup();
      api.getFleetPositions.mockResolvedValue(
        fleet([
          unit("ECO-203"),
          unit("ECO-205", { movementStatus: "moving" }),
          unit("ECO-218", {
            status: "stale",
            recordedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
          }),
        ]),
      );
      const router = renderPage(`${LIST}/g1`);
      const dialog = await openDialog(user);
      expect(
        await within(dialog).findByText("2 unidades están dentro ahora."),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByTestId("geofence-inside-last-known"),
      ).toHaveTextContent(
        "1 más tiene aquí su última posición conocida, de hace 3 h.",
      );
      expect(dialog).not.toHaveTextContent("3 unidades");
      expect(dialog).toHaveTextContent(
        "Las entradas y salidas ya registradas se conservan.",
      );
      expect(
        within(dialog).getByRole("button", { name: "Cancelar" }),
      ).toHaveFocus();

      api.deleteGeofence.mockResolvedValue(undefined);
      api.getGeofences.mockResolvedValue(list([patio]));
      await user.click(within(dialog).getByRole("button", { name: "Eliminar" }));
      await waitFor(() => expect(path(router)).toBe(LIST));
      expect(api.deleteGeofence.mock.calls[0][0]).toBe("g1");
      expect(screen.queryByTestId("geofence-row-g1")).toBeNull();
      expect(toast).toHaveBeenCalledWith({
        title: "Geocerca eliminada",
        variant: "success",
      });
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Nueva geocerca" }),
        ).toHaveFocus(),
      );
    });

    it("sin cifras mientras consulta; si el rastreo falla lo dice y deja eliminar", async () => {
      const user = userEvent.setup();
      renderPage(`${LIST}/g1`);
      await screen.findByText("1 unidad detenida");
      let fail = (_: Error) => {};
      api.getFleetPositions.mockReturnValue(
        new Promise((_, reject) => {
          fail = reject;
        }),
      );
      const dialog = await openDialog(user);
      expect(dialog).not.toHaveTextContent(/dentro ahora/);
      await act(async () => fail(new Error("502")));
      expect(
        await within(dialog).findByText(
          "No sabemos cuántas unidades están dentro porque el rastreo no responde.",
        ),
      ).toBeInTheDocument();
      expect(
        within(dialog).getByRole("button", { name: "Eliminar" }),
      ).toBeEnabled();
    });

    it("si falla lo dice ahí mismo; al cancelar el foco vuelve a «Más»", async () => {
      const user = userEvent.setup();
      api.deleteGeofence.mockRejectedValue(new Error("500"));
      renderPage(`${LIST}/g1`);
      const dialog = await openDialog(user);
      await user.click(within(dialog).getByRole("button", { name: "Eliminar" }));
      expect(await within(dialog).findByRole("alert")).toHaveTextContent(
        "No se pudo eliminar la geocerca. Intenta de nuevo.",
      );
      await user.click(within(dialog).getByRole("button", { name: "Cancelar" }));
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Más" })).toHaveFocus(),
      );
    });

    it("si ya no existía, avisa y regresa a la lista", async () => {
      const user = userEvent.setup();
      api.deleteGeofence.mockRejectedValue(
        apiError(404, "GPS_GEOFENCE_NOT_FOUND"),
      );
      const router = renderPage(`${LIST}/g1`);
      const dialog = await openDialog(user);
      await user.click(within(dialog).getByRole("button", { name: "Eliminar" }));
      await waitFor(() => expect(path(router)).toBe(LIST));
      expect(toast).toHaveBeenCalledWith({
        title: "Esta geocerca ya no existe. Alguien la eliminó.",
        variant: "info",
      });
    });
  });
});
