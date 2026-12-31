import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import {
  EXIT_UNCONFIRMED_ROW,
  fixtureId,
  PLACES,
  unitId,
  VISIT_FILTERS,
  VISIT_ROWS,
  visitsEnvelope,
  VISITS_NOW,
} from "../../infrastructure/geofenceVisits.fixture";
import {
  mapGeofenceVisitFilters,
  mapGeofenceVisitsList,
  type ApiGeofenceVisitsEnvelope,
} from "../../infrastructure/mappers";
import { GeofenceVisitsPage } from "./GeofenceVisitsPage";

const { api, env } = vi.hoisted(() => ({
  api: { getGeofenceVisits: vi.fn(), getGeofenceVisitFilters: vi.fn() },
  env: { width: 1440, canEdit: true },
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
      action === "read" || env.canEdit,
  }),
}));
// El calendario no deja elegir fechas vacías ni futuras; aquí se escriben.
vi.mock("@shared/ui/form", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/ui/form")>()),
  DateField: ({
    onChange,
    error,
    ...props
  }: {
    onChange: (value: string) => void;
    error?: boolean;
  }) => (
    <input
      {...props}
      type="text"
      aria-invalid={error}
      onChange={(e) => onChange(e.target.value)}
    />
  ),
}));

const PATH = "/monitoring/geofences/visits";
const V14 = unitId("V-14");
const OLMO = PLACES.olmo.geofence_id;
const PLANTA_SUR = PLACES.plantaSur.geofence_id;
const answer = (
  rows = VISIT_ROWS,
  overrides: Partial<ApiGeofenceVisitsEnvelope> = {},
) => mapGeofenceVisitsList(visitsEnvelope(rows, overrides));

function renderPage(search = "") {
  const router = createMemoryRouter(
    [
      { path: PATH, element: <GeofenceVisitsPage /> },
      { path: "*", element: null },
    ],
    { initialEntries: [`${PATH}${search}`] },
  );
  render(
    <QueryClientProvider client={createTestQueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}
const lastQuery = () => api.getGeofenceVisits.mock.lastCall?.[0];
const WEEK = { from: "2027-01-06", to: "2027-01-12" };
const originalMatchMedia = window.matchMedia;

async function pick(
  user: ReturnType<typeof userEvent.setup>,
  field: string,
  option: string,
) {
  await user.click(screen.getByRole("combobox", { name: field }));
  await user.click(await screen.findByRole("option", { name: option }));
}
async function fill(
  user: ReturnType<typeof userEvent.setup>,
  field: string,
  value: string,
) {
  const input = screen.getByLabelText(field);
  await user.clear(input);
  if (value) await user.type(input, value);
}

describe("GeofenceVisitsPage", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: Date.parse(VISITS_NOW), toFake: ["Date"] });
    env.width = 1440;
    env.canEdit = true;
    api.getGeofenceVisits.mockReset().mockResolvedValue(answer());
    api.getGeofenceVisitFilters
      .mockReset()
      .mockResolvedValue(mapGeofenceVisitFilters(VISIT_FILTERS));
    window.matchMedia = (query: string) => {
      const max = /max-width: (\d+)px/.exec(query);
      const min = /min-width: (\d+)px/.exec(query);
      return {
        ...originalMatchMedia(query),
        matches:
          (!max || env.width <= Number(max[1])) &&
          (!min || env.width >= Number(min[1])) &&
          Boolean(max ?? min),
      };
    };
    window.scrollTo = vi.fn();
    // jsdom no trae lo que Radix Select usa del puntero.
    Element.prototype.hasPointerCapture = () => false;
    Element.prototype.scrollIntoView = () => {};
  });
  afterEach(() => {
    vi.useRealTimers();
    window.matchMedia = originalMatchMedia;
  });

  it.each([
    ["la tabla", 1440, "visits-table"],
    ["tarjetas", 390, "visits-cards"],
  ])("muestra las 13 filas en %s, en el orden del API", async (_, width, id) => {
    env.width = width;
    renderPage();
    const list = await screen.findByTestId(id);
    expect(
      within(list)
        .getAllByTestId(/^visit-/)
        .map((el) => el.dataset.testid),
    ).toEqual(VISIT_ROWS.map((row) => `visit-${row.id}`));
    expect(within(list).getAllByText("Sigue dentro")).toHaveLength(3);
    expect(screen.getByTestId("visit-6")).toHaveTextContent(
      "Pensión Olmo (eliminada)",
    );
    expect(screen.getByTestId("visit-1")).toHaveTextContent(
      "entre 11:05 y 11:30",
    );
    // La geocerca prueba presencia, no lo que pasó con el viaje.
    expect(document.body).not.toHaveTextContent(
      /lleg[óo]|entregó|terminó|parada|en vivo/i,
    );
    expect(lastQuery()).toMatchObject({ ...WEEK, page: 1, pageSize: 50 });
  });

  it("filtra por unidad, lugar, tipo y periodo, y lo guarda en la dirección", async () => {
    const user = userEvent.setup();
    const router = renderPage();
    await screen.findByTestId("visits-table");
    await waitFor(() =>
      expect(api.getGeofenceVisitFilters).toHaveBeenCalledTimes(1),
    );
    await pick(user, "Unidad", "V-14");
    await pick(user, "Lugar", "Pensión Olmo (eliminada)");
    await pick(user, "Tipo", "Cliente");
    await user.click(screen.getByRole("button", { name: "30 días" }));
    await waitFor(() =>
      expect(lastQuery()).toMatchObject({
        vehicleId: V14,
        geofenceId: OLMO,
        type: "client",
        from: "2026-12-14",
        to: "2027-01-12",
      }),
    );
    expect(router.state.location.search).toBe(
      `?vehicle_id=${V14}&geofence_id=${OLMO}&type=client&period=30`,
    );
    expect(screen.getByRole("button", { name: "30 días" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await pick(user, "Unidad", "Todas");
    await waitFor(() => expect(lastQuery().vehicleId).toBeUndefined());
    // Son muchos clics: con la máquina cargada pasa de los 5 s normales.
  }, 15_000);

  it("abre filtrada desde la tarjeta GPS o la ficha del lugar", async () => {
    renderPage(`?vehicle_id=${V14}&geofence_id=${PLANTA_SUR}`);
    await screen.findByTestId("visits-table");
    expect(api.getGeofenceVisits.mock.calls[0]?.[0]).toMatchObject({
      vehicleId: V14,
      geofenceId: PLANTA_SUR,
      ...WEEK,
    });
    await waitFor(() =>
      expect(screen.getByRole("combobox", { name: "Unidad" })).toHaveTextContent(
        "V-14",
      ),
    );
    expect(screen.getByRole("combobox", { name: "Lugar" })).toHaveTextContent(
      "Planta Sur",
    );
  });

  it.each([
    ["Desde", "", "2027-01-12", "Elige una fecha."],
    ["Hasta", "2027-01-01", "", "Elige una fecha."],
    ["Hasta", "2027-01-10", "2027-01-13", "La fecha no puede ser futura."],
    [
      "Hasta",
      "2027-01-12",
      "2027-01-11",
      "La fecha final no puede ser anterior a la inicial.",
    ],
    ["Hasta", "2026-12-12", "2027-01-12", "Elige 31 días o menos."],
  ])("«Personalizado», %s (%s a %s): %s y no consulta", async (field, from, to, message) => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId("visits-table");
    const calls = api.getGeofenceVisits.mock.calls.length;
    await user.click(screen.getByRole("button", { name: "Personalizado" }));
    await fill(user, "Desde", from);
    await fill(user, "Hasta", to);
    await user.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(screen.getByRole("alert")).toHaveTextContent(message);
    const input = screen.getByLabelText(field);
    expect(input).toHaveAccessibleDescription(message);
    expect(input).toHaveFocus();
    expect(api.getGeofenceVisits).toHaveBeenCalledTimes(calls);
  });

  it.each([
    ["el mismo día", "2027-01-12", "2027-01-12"],
    ["31 días", "2026-12-13", "2027-01-12"],
  ])("«Personalizado» acepta %s", async (_, from, to) => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByTestId("visits-table");
    await user.click(screen.getByRole("button", { name: "Personalizado" }));
    await fill(user, "Desde", from);
    await fill(user, "Hasta", to);
    await user.click(screen.getByRole("button", { name: "Aplicar" }));
    await waitFor(() => expect(lastQuery()).toMatchObject({ from, to }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByLabelText("Desde")).toBeNull();
  });

  it("en celular el panel no consulta hasta «Aplicar» y el renglón dice lo puesto", async () => {
    env.width = 390;
    const user = userEvent.setup();
    renderPage(`?vehicle_id=${V14}`);
    const summary = await screen.findByTestId("visits-filters-summary");
    await waitFor(() => expect(summary).toHaveTextContent("7 días · V-14"));
    const calls = api.getGeofenceVisits.mock.calls.length;

    await user.click(screen.getByRole("button", { name: "Filtros" }));
    await pick(user, "Lugar", "Planta Sur");
    await pick(user, "Tipo", "Cliente");
    await user.click(screen.getByRole("button", { name: "Personalizado" }));
    await fill(user, "Desde", "2026-12-12");
    await user.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Elige 31 días o menos.");
    expect(api.getGeofenceVisits).toHaveBeenCalledTimes(calls);

    await fill(user, "Desde", "2026-12-13");
    await user.click(screen.getByRole("button", { name: "Aplicar" }));
    await waitFor(() =>
      expect(screen.queryByTestId("visits-filters-panel")).toBeNull(),
    );
    expect(screen.getByTestId("visits-filters-summary")).toHaveTextContent(
      "13 dic 2026 a 12 ene 2027 · V-14 · Planta Sur · Tipo: Cliente",
    );
    expect(lastQuery()).toMatchObject({
      vehicleId: V14,
      geofenceId: PLANTA_SUR,
      type: "client",
      from: "2026-12-13",
      to: "2027-01-12",
    });

    await user.click(screen.getByRole("button", { name: "Filtros" }));
    await user.click(screen.getByRole("button", { name: "Limpiar filtros" }));
    await waitFor(() =>
      expect(screen.getByTestId("visits-filters-summary")).toHaveTextContent(
        "7 días · Todos los lugares",
      ),
    );
  }, 15_000);

  it.each([
    [true, "Aún no tienes geocercas"],
    [false, "Aún no hay geocercas"],
  ])("sin geocercas (puede editar: %s): %s", async (canEdit, title) => {
    env.canEdit = canEdit;
    api.getGeofenceVisits.mockResolvedValue(
      answer([], { empty_reason: "no_geofences" }),
    );
    renderPage();
    const empty = await screen.findByTestId("visits-no-geofences");
    expect(within(empty).getByRole("heading")).toHaveTextContent(title);
    expect(
      within(empty).getByRole("link", { name: "Ir a geocercas" }),
    ).toHaveAttribute("href", "/monitoring/geofences");
    expect(screen.queryByTestId("visits-filters")).toBeNull();
  });

  it("sin historial todavía: lo explica y no ofrece filtros", async () => {
    env.width = 390;
    api.getGeofenceVisits.mockResolvedValue(
      answer([], { empty_reason: "no_visits_yet" }),
    );
    renderPage();
    expect(await screen.findByTestId("visits-none-yet")).toHaveTextContent(
      "Aún no hay entradas ni salidas",
    );
    expect(screen.queryByRole("button", { name: "Filtros" })).toBeNull();
    expect(screen.queryByTestId("visits-filters-summary")).toBeNull();
  });

  it("sin resultados: «Limpiar filtros» regresa a los valores iniciales", async () => {
    api.getGeofenceVisits.mockImplementation(({ type }) =>
      Promise.resolve(type ? answer([]) : answer()),
    );
    const user = userEvent.setup();
    const router = renderPage("?type=yard&period=30");
    const empty = await screen.findByTestId("visits-no-results");
    expect(empty).toHaveTextContent("Sin entradas ni salidas en este periodo");
    await user.click(
      within(empty).getByRole("button", { name: "Limpiar filtros" }),
    );
    expect(await screen.findByTestId("visits-table")).toBeInTheDocument();
    expect(router.state.location.search).toBe("");
  });

  it.each([
    [
      "2027-01-12T20:15:00.000Z",
      "El rastreo no responde. Ves lo guardado hasta las 14:15.",
    ],
    [
      "2027-01-11T20:15:00.000Z",
      "El rastreo no responde. Ves lo guardado hasta el 11 ene, 14:15.",
    ],
    [null, "El rastreo no responde. Ves lo guardado."],
  ])("rastreo caído (%s): avisa y conserva lo guardado", async (data_until, text) => {
    api.getGeofenceVisits.mockResolvedValue(
      answer(VISIT_ROWS, { tracking: { available: false, data_until } }),
    );
    renderPage();
    const notice = await screen.findByTestId("visits-tracking-down");
    expect(notice.textContent?.replaceAll("\u00a0", " ")).toBe(text);
    expect(screen.getAllByTestId(/^visit-/)).toHaveLength(13);
  });

  it("si la consulta falla lo dice, nunca que está vacío, y reintenta", async () => {
    api.getGeofenceVisits.mockRejectedValue(new Error("500"));
    const user = userEvent.setup();
    renderPage();
    const error = await screen.findByTestId("visits-error");
    expect(error).toHaveTextContent(
      "No se pudieron cargar las entradas y salidas",
    );
    expect(screen.queryByTestId("visits-none-yet")).toBeNull();
    expect(screen.queryByTestId("visits-no-results")).toBeNull();

    api.getGeofenceVisits.mockResolvedValue(answer());
    await user.click(within(error).getByRole("button", { name: "Reintentar" }));
    expect(await screen.findByTestId("visits-table")).toBeInTheDocument();
    expect(screen.queryByTestId("visits-error")).toBeNull();
  });

  it("sin el módulo contratado no ofrece reintentar", async () => {
    api.getGeofenceVisits.mockRejectedValue(
      new ApiError("x", 403, "MODULE_NOT_ENTITLED"),
    );
    renderPage();
    const error = await screen.findByTestId("visits-error");
    expect(within(error).queryByRole("button")).toBeNull();
  });

  it("si fallan las opciones, la lista sirve y se pueden volver a pedir", async () => {
    api.getGeofenceVisitFilters.mockRejectedValue(new Error("500"));
    const user = userEvent.setup();
    renderPage(`?vehicle_id=${fixtureId(998)}`);
    const error = await screen.findByTestId("visits-options-error");
    expect(error).toHaveTextContent(
      "No se pudieron cargar todas las opciones de Unidad y Lugar.",
    );
    expect(await screen.findByTestId("visits-table")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Unidad" })).toHaveTextContent(
      "Unidad no disponible",
    );
    api.getGeofenceVisitFilters.mockResolvedValue(
      mapGeofenceVisitFilters(VISIT_FILTERS),
    );
    await user.click(within(error).getByRole("button", { name: "Reintentar" }));
    await waitFor(() =>
      expect(screen.queryByTestId("visits-options-error")).toBeNull(),
    );
  });

  it("un id mal escrito en la dirección se ignora: lista completa, sin error", async () => {
    renderPage("?vehicle_id=no-es-id&geofence_id=123");
    await screen.findByTestId("visits-table");
    expect(lastQuery()).toMatchObject(WEEK);
    expect(lastQuery().vehicleId).toBeUndefined();
    expect(lastQuery().geofenceId).toBeUndefined();
    expect(screen.getByRole("combobox", { name: "Unidad" })).toHaveTextContent(
      "Todas",
    );
    expect(screen.getByRole("combobox", { name: "Lugar" })).toHaveTextContent(
      "Todos",
    );
  });

  it("en celular el renglón dice qué filtro ya no existe", async () => {
    env.width = 390;
    renderPage(`?vehicle_id=${fixtureId(998)}&geofence_id=${fixtureId(999)}`);
    await waitFor(() =>
      expect(screen.getByTestId("visits-filters-summary")).toHaveTextContent(
        "7 días · Unidad no disponible · Lugar no disponible",
      ),
    );
  });

  it.each([1440, 390])(
    "salida sin confirmar, a %i px: sin dato y su nota, nunca «Sigue dentro»",
    async (width) => {
      env.width = width;
      api.getGeofenceVisits.mockResolvedValue(answer([EXIT_UNCONFIRMED_ROW]));
      renderPage();
      const row = await screen.findByTestId("visit-3");
      expect(row).toHaveTextContent("Sin dato");
      expect(row).toHaveTextContent("2 h, al último dato");
      expect(row).toHaveTextContent(
        "El último dato fue fuera. Falta confirmar la salida.",
      );
      expect(row).not.toHaveTextContent("Sigue dentro");
    },
  );

  it("registro apagado y sin historial: no promete que aparecerán", async () => {
    api.getGeofenceVisits.mockResolvedValue(
      answer([], { empty_reason: "no_visits_yet", recording_enabled: false }),
    );
    renderPage();
    expect(
      await screen.findByTestId("visits-recording-off-empty"),
    ).toHaveTextContent(/^El registro de entradas y salidas no está activo$/);
    expect(screen.queryByText(/Aún no hay|Aparecen cuando/)).toBeNull();
  });

  it("registro apagado con historial: la lista sigue y lo avisa una vez", async () => {
    api.getGeofenceVisits.mockResolvedValue(
      answer(VISIT_ROWS, {
        recording_enabled: false,
        tracking: { available: false, data_until: null },
      }),
    );
    renderPage();
    expect(await screen.findByTestId("visits-recording-off")).toHaveTextContent(
      "El registro no está activo. Ves lo guardado.",
    );
    expect(screen.queryByTestId("visits-tracking-down")).toBeNull();
    expect(screen.getAllByTestId(/^visit-/)).toHaveLength(13);
  });

  it.each([
    ["no_geofences", "visits-no-geofences"],
    ["no_results", "visits-no-results"],
  ] as const)("registro apagado y %s: sin cambio", async (empty_reason, id) => {
    api.getGeofenceVisits.mockResolvedValue(
      answer([], { empty_reason, recording_enabled: false }),
    );
    renderPage();
    expect(await screen.findByTestId(id)).toBeInTheDocument();
    expect(screen.queryByTestId("visits-recording-off")).toBeNull();
  });

  it("cambia de página, y una página que ya no existe lleva a la última", async () => {
    const pages = (page: number) =>
      answer(page > 2 ? [] : VISIT_ROWS, {
        pagination: { page, page_size: 50, total: 60, total_pages: 2 },
      });
    api.getGeofenceVisits.mockImplementation(({ page }) =>
      Promise.resolve(pages(page)),
    );
    const user = userEvent.setup();
    const router = renderPage("?type=client&page=9");
    await screen.findByTestId("visits-table");
    expect(router.state.location.search).toBe("?type=client&page=2");
    await user.click(screen.getByRole("button", { name: /anterior/i }));
    await waitFor(() =>
      expect(router.state.location.search).toBe("?type=client"),
    );
    await pick(user, "Tipo", "Patio");
    await waitFor(() => expect(lastQuery()).toMatchObject({ page: 1 }));
  });
});
