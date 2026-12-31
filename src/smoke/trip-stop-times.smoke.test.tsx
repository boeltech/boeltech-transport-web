/**
 * Smoke — horas de una parada: corregir, resolver y qué ve cada rol.
 * API simulada con la forma del contrato; no requiere backend.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { TripStatus } from "@features/trips/domain";
import { TripTrackingTab } from "@features/trips/presentation/components/TripTrackingTab";
import type { ApiTrackingTimelineResponse } from "@features/trips/infrastructure/api/tracking-types";
import type { ApiStopTimes } from "@features/trips/infrastructure/api/stop-times-mappers";
import {
  apiCorrection,
  apiEvent,
  apiTimeline,
  EMPTY_TIME,
  inRouteEvents,
  inRouteTimes,
  mx,
  pendingReport,
  registeredTime,
  REPORT_IDS,
  STOP_IDS,
  TRIP_ID,
} from "@features/trips/test/stopTimesFixture";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type { UserRole } from "@shared/constants/roles";
import { renderWithProviders } from "@/test/renderWithProviders";
import { mockToast } from "@/test/mocks/toast";

const api = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  role: "dispatcher" as string,
}));

vi.mock("@shared/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/api")>();
  return { ...actual, apiClient: { ...actual.apiClient, ...api } };
});
vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  ...(await import("@/test/mocks/toast")).toastHooksMock(),
}));
vi.mock("@shared/permissions", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/permissions")>()),
  usePermissions: () => ({
    hasPermission: () => !["accountant", "client"].includes(api.role),
  }),
  useRole: () => api.role,
}));
vi.mock("@features/trips/presentation/components/TripTrackingMap", () => ({
  TripTrackingMap: () => null,
}));

let timeline: ApiTrackingTimelineResponse;

async function renderTab(
  role: UserRole = "dispatcher",
  status: "in_progress" | "completed" = "in_progress",
) {
  api.role = role;
  const view = renderWithProviders(
    <TripTrackingTab
      tripId={TRIP_ID}
      tripCode="TRP-270112-0001"
      status={status as typeof TripStatus.IN_PROGRESS}
    />,
  );
  await screen.findAllByText("Planta Cobre");
  return view;
}

const link = (name: string) => screen.getByRole("button", { name });
const sheet = () => within(screen.getByRole("dialog"));
const setClock = (clock: string) =>
  fireEvent.change(sheet().getByLabelText("Hora", { selector: "input" }), {
    target: { value: clock },
  });
const setTimes = (patch: Partial<ReturnType<typeof inRouteTimes>>) => {
  timeline = apiTimeline({ times: { ...inRouteTimes(), ...patch } });
};

beforeEach(() => {
  vi.clearAllMocks();
  timeline = apiTimeline();
  api.get.mockImplementation(async () => ({ data: timeline }));
});

describe("corregir y resolver", () => {
  it("corrige la hora que estorba y usa la del conductor sin perder lo escrito", async () => {
    const user = userEvent.setup();
    await renderTab();

    expect(
      screen.getByText("Llegada por revisar: 10:15.").parentElement,
    ).toHaveTextContent(
      "La mandó el conductor, pero es anterior a la salida de Bodega Lindero (10:30).",
    );

    // 3A: dos horas del mismo peso y nada que usar mientras choque.
    await user.click(link("Revisar hora de llegada a Almacén Sauce"));
    expect(sheet().getByText("Almacén Sauce · parada 3 de 4")).toBeInTheDocument();
    expect(sheet().getByText("Irene Salas")).toBeInTheDocument();
    expect(sheet().queryByRole("button", { name: /^Usar/ })).toBeNull();
    await user.click(
      sheet().getByRole("button", {
        name: "Corregir hora de salida de Bodega Lindero",
      }),
    );

    // 2A: hora registrada y límite a la vista.
    expect(sheet().getByText("Corregir salida de Bodega Lindero")).toBeInTheDocument();
    expect(sheet().getByText("No puede ser anterior a las 09:25 ni futura.")).toBeInTheDocument();
    expect(sheet().getByText(/, por Irene Salas/)).toHaveTextContent(
      "Registrada: 10:30, por Irene Salas",
    );

    // 2B: motivo corto y rechazo de la API; lo escrito se queda.
    setClock("07:10");
    const reason = sheet().getByLabelText("Motivo");
    await user.type(reason, "Mal");
    const save = sheet().getByRole("button", { name: "Guardar corrección" });
    await user.click(save);
    expect(
      sheet().getByText("El motivo debe tener al menos 5 caracteres."),
    ).toBeInTheDocument();
    expect(api.post).not.toHaveBeenCalled();
    expect(reason).toHaveFocus();

    api.post.mockRejectedValueOnce(
      new ApiError(
        "La salida no puede ser anterior a la llegada a esta parada (09:25).",
        400,
        "TRIP_TIME_BEFORE_PREVIOUS",
      ),
    );
    await user.type(reason, " capturada");
    await user.click(save);
    expect(
      await sheet().findByText(
        "La salida no puede ser anterior a la llegada a esta parada (09:25).",
      ),
    ).toBeInTheDocument();
    expect(reason).toHaveValue("Mal capturada");
    expect(
      sheet().getByText("No puede ser anterior a las 09:25 ni futura."),
    ).toBeInTheDocument();

    // Se guarda y vuelve a «Revisar hora», ya sin choque (3B).
    api.post.mockImplementationOnce(async () => {
      const times = inRouteTimes();
      setTimes({
        second: {
          ...times.second,
          departure: registeredTime("09:50", "Irene Salas"),
        },
        third: {
          arrival: {
            ...EMPTY_TIME,
            report: pendingReport({
              can_accept: true,
              conflict: null,
              correction: apiCorrection({
                carta_porte_notice: true,
                min_at: mx("09:50"),
                min_from: {
                  stop_id: STOP_IDS.second,
                  stop_name: "Bodega Lindero",
                  kind: "departure",
                },
              }),
            }),
          },
          departure: EMPTY_TIME,
        },
      });
      return { message: "Hora corregida", data: { event: null, stop: {} } };
    });
    setClock("09:50");
    await user.click(save);
    expect(await screen.findByText("Ya no choca con otra hora.")).toBeInTheDocument();
    expect(api.post).toHaveBeenLastCalledWith(
      `/trips/${TRIP_ID}/stops/${STOP_IDS.second}/time-corrections`,
      {
        kind: "departure",
        corrected_at: mx("09:50"),
        reason: "Mal capturada",
        expected_at: mx("10:30"),
        report_id: null,
      },
    );
    expect(mockToast.toast).toHaveBeenLastCalledWith({
      title: "Hora corregida",
      variant: "success",
    });
    expect(sheet().getByText(/La Carta Porte conserva la hora/)).toBeInTheDocument();
    expect(sheet().getByText("09:50")).toBeInTheDocument();

    api.post.mockImplementationOnce(async () => {
      setTimes({
        third: {
          arrival: registeredTime("10:15", "Darío Montes"),
          departure: EMPTY_TIME,
        },
      });
      return { message: "Hora registrada", data: { event: null, stop: {} } };
    });
    await user.click(sheet().getByRole("button", { name: "Usar 10:15" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.post).toHaveBeenLastCalledWith(
      `/trips/${TRIP_ID}/stops/${STOP_IDS.third}/time-reports/${REPORT_IDS.pending}/resolve`,
      { action: "accept" },
    );
    expect(screen.queryByText("Llegada por revisar: 10:15.")).toBeNull();
    expect(
      link("Corregir hora de llegada a Almacén Sauce"),
    ).toBeInTheDocument();
  }, 20_000);

  it("deja la hora registrada cuando el conductor mandó otra", async () => {
    const user = userEvent.setup();
    await renderTab();
    await user.click(link("Revisar hora de llegada a Bodega Lindero"));
    expect(
      sheet().getByText("El conductor mandó 09:05; está registrada 09:25."),
    ).toBeInTheDocument();
    expect(sheet().getByRole("button", { name: "Corregir hora" })).toBeEnabled();
    // La registrada va primero.
    expect(
      sheet().getAllByRole("listitem").map((row) => row.textContent?.slice(0, 5)),
    ).toEqual(["09:25", "09:05"]);

    api.post.mockImplementationOnce(async () => {
      const { second } = inRouteTimes();
      setTimes({
        second: { ...second, arrival: { ...second.arrival, report: null } },
      });
      return { message: "Se dejó la hora registrada", data: {} };
    });
    await user.click(sheet().getByRole("button", { name: "Dejar 09:25" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.post).toHaveBeenCalledWith(
      expect.stringContaining(`/time-reports/${REPORT_IDS.repeated}/resolve`),
      { action: "keep" },
    );
    expect(screen.queryByText(/El conductor mandó/)).toBeNull();
  });

  it("corrige directamente la hora por revisar y manda su reporte", async () => {
    const user = userEvent.setup();
    await renderTab();
    await user.click(link("Revisar hora de llegada a Almacén Sauce"));
    await user.click(
      sheet().getByRole("button", {
        name: "Corregir hora de llegada a Almacén Sauce",
      }),
    );
    expect(sheet().getByText(/, la mandó el conductor/)).toHaveTextContent(
      "Por revisar: 10:15, la mandó el conductor",
    );
    expect(
      sheet().getByText("No puede ser anterior a las 10:30 ni futura."),
    ).toBeInTheDocument();

    api.post.mockImplementationOnce(async () => {
      setTimes({
        third: {
          arrival: registeredTime("10:40", "Irene Salas"),
          departure: EMPTY_TIME,
        },
      });
      return { message: "Hora registrada", data: {} };
    });
    setClock("10:40");
    await user.type(sheet().getByLabelText("Motivo"), "Avisó por radio");
    await user.click(sheet().getByRole("button", { name: "Guardar corrección" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(api.post).toHaveBeenCalledWith(
      `/trips/${TRIP_ID}/stops/${STOP_IDS.third}/time-corrections`,
      expect.objectContaining({
        expected_at: mx("10:15"),
        corrected_at: mx("10:40"),
        report_id: REPORT_IDS.pending,
      }),
    );
  });

  it("si la hora cambió mientras tanto, avisa y conserva lo escrito", async () => {
    const user = userEvent.setup();
    await renderTab();
    await user.click(link("Corregir hora de llegada a Bodega Lindero"));
    setClock("09:05");
    await user.type(sheet().getByLabelText("Motivo"), "Se capturó tarde");

    const message =
      "Esta hora cambió mientras la corregías. Revísala de nuevo.";
    api.post.mockImplementationOnce(async () => {
      const { second } = inRouteTimes();
      setTimes({
        second: { ...second, arrival: registeredTime("09:10", "Tomás Vega") },
      });
      throw new ApiError(message, 409, "TRIP_TIME_CHANGED");
    });
    const scrollIntoView = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    await user.click(sheet().getByRole("button", { name: "Guardar corrección" }));
    expect(await sheet().findByRole("alert")).toHaveTextContent(message);
    // Lo último que se trae a la vista es el aviso, no el campo.
    expect(scrollIntoView.mock.contexts.at(-1)).toContainElement(
      sheet().getByRole("alert"),
    );
    Element.prototype.scrollIntoView = original;
    await waitFor(() =>
      expect(sheet().getByText(/, por Tomás Vega/)).toHaveTextContent("09:10"),
    );
    expect(sheet().getByLabelText("Hora", { selector: "input" })).toHaveValue("09:05");
    expect(sheet().getByLabelText("Motivo")).toHaveValue("Se capturó tarde");
  });

  it.each([
    ["sin conexión", 0, "Error de conexión."],
    ["falla del servidor", 503, "Error interno"],
  ])("%s: dice que se puede intentar de nuevo", async (_name, status, raw) => {
    const user = userEvent.setup();
    await renderTab();
    await user.click(link("Corregir hora de llegada a Bodega Lindero"));
    setClock("09:05");
    await user.type(sheet().getByLabelText("Motivo"), "Se capturó tarde");
    api.post.mockImplementationOnce(async () => {
      throw new ApiError(raw, status, "X");
    });
    await user.click(sheet().getByRole("button", { name: "Guardar corrección" }));
    expect(await sheet().findByRole("alert")).toHaveTextContent(
      "No se pudo guardar la hora. Inténtalo de nuevo.",
    );
    expect(sheet().getByLabelText("Motivo")).toHaveValue("Se capturó tarde");
  });

  it("timbrando, explica la espera y no deja guardar", async () => {
    const user = userEvent.setup();
    const { second } = inRouteTimes();
    setTimes({
      second: {
        ...second,
        arrival: registeredTime("09:25", "Irene Salas", {
          correction: apiCorrection({
            allowed: false,
            blocked_reason: "stamping",
            min_at: mx("07:30"),
            max_at: mx("10:30"),
          }),
        }),
      },
    });
    await renderTab();
    await user.click(link("Corregir hora de llegada a Bodega Lindero"));
    expect(sheet().getByText("Espera a que termine el timbrado.")).toBeInTheDocument();
    const save = sheet().getByRole("button", { name: "Guardar corrección" });
    expect(save).toBeDisabled();
    expect(save).toHaveAccessibleDescription("Espera a que termine el timbrado.");
    expect(sheet().getByText("Debe quedar entre 07:30 y 10:30.")).toBeInTheDocument();
  });

  it("timbrando, «Usar» queda deshabilitado y explicado", async () => {
    const user = userEvent.setup();
    setTimes({
      third: {
        arrival: {
          ...EMPTY_TIME,
          report: pendingReport({
            // Así lo manda la API: timbrando niega las dos.
            can_accept: false,
            can_resolve: false,
            conflict: null,
            correction: apiCorrection({
              allowed: false,
              blocked_reason: "stamping",
            }),
          }),
        },
        departure: EMPTY_TIME,
      },
    });
    await renderTab();
    await user.click(link("Revisar hora de llegada a Almacén Sauce"));
    const use = sheet().getByRole("button", { name: "Usar 10:15" });
    expect(use).toBeDisabled();
    expect(use).toHaveAccessibleDescription("Espera a que termine el timbrado.");
  });

  it("timbrando, la repetida se puede revisar y «Dejar» queda explicado", async () => {
    const user = userEvent.setup();
    const { second } = inRouteTimes();
    setTimes({
      second: {
        ...second,
        arrival: registeredTime("09:25", "Irene Salas", {
          correction: apiCorrection({
            allowed: false,
            blocked_reason: "stamping",
          }),
          report: pendingReport({
            id: REPORT_IDS.repeated,
            status: "repeated",
            reported_at: mx("09:05"),
            conflict: null,
            can_resolve: false,
            correction: null,
          }),
        }),
      },
    });
    await renderTab();
    await user.click(link("Revisar hora de llegada a Bodega Lindero"));
    const keep = sheet().getByRole("button", { name: "Dejar 09:25" });
    expect(keep).toBeDisabled();
    expect(keep).toHaveAccessibleDescription("Espera a que termine el timbrado.");
  });

  it("con el teclado del celular abierto, la hoja ocupa solo lo visible", async () => {
    const user = userEvent.setup();
    const viewport = Object.assign(new EventTarget(), {
      height: 844,
      offsetTop: 0,
      scale: 1,
    });
    vi.stubGlobal("visualViewport", viewport);
    vi.stubGlobal("innerHeight", 844);
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    const scrollIntoView = vi.fn();
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      await renderTab();
      await user.click(link("Corregir hora de llegada a Bodega Lindero"));
      const dialog = screen.getByRole("dialog");
      expect(dialog.style.height).toBe("");
      await user.click(sheet().getByLabelText("Motivo"));
      scrollIntoView.mockClear();
      viewport.height = 553;
      act(() => void viewport.dispatchEvent(new Event("resize")));
      expect(dialog.style.height).toBe("553px");
      expect(scrollIntoView.mock.contexts[0]).toContainElement(
        sheet().getByLabelText("Motivo"),
      );
      viewport.height = 844;
      act(() => void viewport.dispatchEvent(new Event("resize")));
      expect(dialog.style.height).toBe("");
    } finally {
      Element.prototype.scrollIntoView = original;
      vi.unstubAllGlobals();
    }
  });

  it("al cancelar, el foco vuelve al enlace", async () => {
    const user = userEvent.setup();
    await renderTab();
    const opener = link("Corregir hora de llegada a Bodega Lindero");
    await user.click(opener);
    await user.click(sheet().getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(opener).toHaveFocus());
  });
});

describe("qué ve cada rol", () => {
  /** Recorte del contrato para quien no resuelve. */
  const readOnlyTimes = (keepsCorrection: boolean) => {
    const times = inRouteTimes();
    const strip = (time: ApiStopTimes["arrival"]) => ({
      ...time,
      correction:
        keepsCorrection && time.registered_by_name === "Tomás Vega"
          ? time.correction
          : null,
      report: time.report
        ? { ...time.report, can_resolve: false, can_accept: false, correction: null }
        : null,
    });
    return Object.fromEntries(
      Object.entries(times).map(([key, value]) => [
        key,
        { arrival: strip(value.arrival), departure: strip(value.departure) },
      ]),
    ) as ReturnType<typeof inRouteTimes>;
  };
  const correctLinks = () =>
    screen
      .queryAllByRole("button", { name: /^Corregir hora/ })
      .map((node) => node.getAttribute("aria-label"));

  it("oficina: corrige cada hora registrada", async () => {
    await renderTab("manager");
    expect(correctLinks()).toEqual([
      "Corregir hora de llegada a Planta Cobre",
      "Corregir hora de salida de Planta Cobre",
      "Corregir hora de llegada a Bodega Lindero",
      "Corregir hora de salida de Bodega Lindero",
    ]);
  });

  it("operador: solo la hora que registró, y a quién pedir lo demás", async () => {
    setTimes(readOnlyTimes(true));
    await renderTab("operator");
    expect(correctLinks()).toEqual(["Corregir hora de salida de Planta Cobre"]);
    expect(
      screen.getByText("Pídelo a un administrador, gerente o despachador"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Revisar hora")).toBeNull();
  });

  it("contador: el aviso, sin enlaces", async () => {
    setTimes(readOnlyTimes(false));
    await renderTab("accountant");
    expect(screen.getByText("Llegada por revisar: 10:15.")).toBeInTheDocument();
    expect(correctLinks()).toEqual([]);
    expect(screen.queryByText(/Pídelo/)).toBeNull();
    expect(screen.queryByText("Revisar hora")).toBeNull();
  });

  it("conductor: su hora por revisar, sin choque ni enlaces", async () => {
    const times = readOnlyTimes(false);
    times.third.arrival.report = {
      id: REPORT_IDS.pending,
      status: "pending",
      reported_at: mx("10:15"),
    };
    setTimes(times);
    await renderTab("driver");
    expect(
      screen.getByText("Llegada por revisar: 10:15.").parentElement,
    ).toHaveTextContent(/^Llegada por revisar: 10:15\.$/);
    expect(correctLinks()).toEqual([]);
  });

  it("cliente: por confirmar, sin hora, autor ni aviso", async () => {
    const times = readOnlyTimes(false);
    const visible = ({ at, source }: ApiStopTimes["arrival"]) => ({ at, source });
    setTimes({
      origin: {
        arrival: visible(times.origin.arrival),
        departure: visible(times.origin.departure),
      },
      second: {
        arrival: visible(times.second.arrival),
        departure: { at: null, source: null, report: { status: "pending" } },
      },
      third: {
        arrival: { at: null, source: null, report: { status: "pending" } },
        departure: EMPTY_TIME,
      },
    });
    await renderTab("client");
    expect(screen.getByText("Llegada por confirmar")).toBeInTheDocument();
    expect(screen.getByText("Salida por confirmar")).toBeInTheDocument();
    expect(screen.queryByText(/10:15|por revisar/)).toBeNull();
    expect(screen.queryByText("Irene Salas")).toBeNull();
  });
});

describe("otros estados", () => {
  it("viaje cerrado: cada hora dice de dónde salió y nada se corrige", async () => {
    const closed = (
      clock: string,
      source: "calculated_at_close" | "trip_close",
    ) => registeredTime(clock, "", { source, correction: null });
    const registered = (clock: string) =>
      registeredTime(clock, "Irene Salas", { correction: null });
    timeline = apiTimeline({
      status: "completed",
      events: [],
      times: {
        origin: { arrival: registered("07:50"), departure: registered("08:15") },
        second: {
          arrival: {
            ...EMPTY_TIME,
            report: pendingReport({
              status: "unconfirmed",
              reported_at: mx("08:05"),
              can_resolve: false,
              correction: null,
            }),
          },
          departure: EMPTY_TIME,
        },
        third: {
          arrival: closed("10:25", "calculated_at_close"),
          departure: EMPTY_TIME,
        },
        destination: {
          arrival: closed("18:30", "trip_close"),
          departure: EMPTY_TIME,
        },
      },
    });
    await renderTab("admin", "completed");
    expect(screen.getByText("Llegada sin confirmar: 08:05")).toBeInTheDocument();
    expect(screen.getByText("Calculada al cerrar 10:25")).toBeInTheDocument();
    expect(screen.getByText("Hora del cierre 18:30")).toBeInTheDocument();
    expect(screen.queryByText(/Corregir hora|Revisar hora/)).toBeNull();
    expect(screen.queryByText(/Llega ~/)).toBeNull();
  });

  it("la bitácora dice quién corrigió y por qué", async () => {
    timeline = apiTimeline({
      events: [
        apiEvent({
          id: "event-fix",
          occurred_at: mx("09:05"),
          correction: {
            previous_occurred_at: mx("09:25"),
            from: "event",
            reason: "Se capturó tarde",
          },
        }),
        ...inRouteEvents().map((event) =>
          event.id === "event-09:25" ? { ...event, replaced: true } : event,
        ),
      ],
    });
    await renderTab();
    expect(
      screen.getByText("Llegada a Bodega Lindero corregida: 09:25 → 09:05"),
    ).toBeInTheDocument();
    expect(screen.getByText("Irene Salas · Se capturó tarde")).toBeInTheDocument();
    expect(screen.getByText("Hora reemplazada")).toHaveClass("sr-only");
    expect(screen.getByText(/Llega ~15:20/)).toBeInTheDocument();
  });

  it("sin times, Paradas y bitácora se ven como antes", async () => {
    timeline = {
      ...timeline,
      stops: timeline.stops.map((stop) => {
        const legacy = { ...stop };
        delete legacy.times;
        return legacy;
      }),
    };
    await renderTab();
    expect(screen.getByText(/Llegada plan — · real 09:25/)).toBeInTheDocument();
    expect(screen.queryByText(/Corregir hora|Revisar hora|por revisar/)).toBeNull();
    expect(screen.queryByText("Irene Salas")).toBeNull();
    expect(screen.getByText("Llegada — Origen")).toBeInTheDocument();
  });

  it("origen sin salida: muestra la programada", async () => {
    setTimes({ origin: { arrival: EMPTY_TIME, departure: EMPTY_TIME } });
    await renderTab();
    expect(screen.getByText("Salida programada 07:00")).toBeInTheDocument();
  });
});
