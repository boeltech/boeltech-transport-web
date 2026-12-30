import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import {
  TripRouteType,
  TripStatus,
  type Trip,
  type TripChangePolicy,
} from "@features/trips/domain";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { mockToast } from "@/test/mocks/toast";
import { operationCopy } from "../../copy";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import { TripRouteTypeInlineEditor } from "./TripRouteTypeInlineEditor";

Element.prototype.hasPointerCapture ??= () => false;

const { updateMutateAsync, previewTripChange } = vi.hoisted(() => ({
  updateMutateAsync: vi.fn(),
  previewTripChange: vi.fn(),
}));

vi.mock("@features/trips/application", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@features/trips/application")>();

  return {
    ...actual,
    useUpdateTrip: (options?: {
      onSuccess?: (
        data: unknown,
        variables: unknown,
        onMutateResult: unknown,
        context: unknown,
      ) => unknown;
      onError?: (
        error: unknown,
        variables: unknown,
        onMutateResult: unknown,
        context: unknown,
      ) => unknown;
    }) => ({
      mutateAsync: async (variables: unknown) => {
        try {
          const result = await updateMutateAsync(variables);
          await options?.onSuccess?.(result, variables, undefined, undefined);
          return result;
        } catch (error) {
          await options?.onError?.(error, variables, undefined, undefined);
          throw error;
        }
      },
      isPending: false,
    }),
  };
});

vi.mock("@features/trips/infrastructure/api/tripsApi", () => ({
  tripsApi: {
    previewTripChange: (...args: unknown[]) => previewTripChange(...args),
  },
}));

vi.mock("../trip-change", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../trip-change")>();
  return {
    ...actual,
    TripChangeControlBanner: () => null,
  };
});

vi.mock("@shared/hooks", async () =>
  (await import("@/test/mocks/toast")).toastHooksMock(),
);

function enginePolicy(
  status: "none" | "stamped",
  requiresReason: boolean,
): TripChangePolicy {
  return {
    invoice: {
      id: status === "none" ? null : "inv-1",
      folio: status === "none" ? null : "A-79",
      state: status,
      stampingState: null,
    },
    types: {
      route_type: {
        mode: "operational",
        outcome: "allowed",
        requiresReason,
        reasonCode: null,
        action: null,
      },
    },
  };
}

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: "trip-1",
    tenantId: "tenant-1",
    tripCode: "VJ-001",
    status: TripStatus.DRAFT,
    routeType: TripRouteType.LONG_HAUL,
    updatedAt: new Date("2026-05-28T07:00:00.000Z"),
    scheduledDeparture: new Date("2026-05-28T08:00:00.000Z"),
    scheduledArrival: new Date("2026-05-28T18:00:00.000Z"),
    actualDeparture: null,
    actualArrival: null,
    mileage: { start: 100_000, end: null },
    ...overrides,
  } as Trip;
}

function renderEditor(trip: Trip) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <TripRouteTypeInlineEditor trip={trip} readOnly={false} />
    </QueryClientProvider>,
  );
}

async function changeToLocalAndSave(user: ReturnType<typeof userEvent.setup>) {
  await user.click(
    screen.getByRole("button", { name: operationCopy.action.changeRouteType }),
  );
  await user.click(screen.getByRole("combobox"));
  await user.click(screen.getByRole("option", { name: "Local" }));
  await user.click(
    screen.getByRole("button", { name: operationCopy.action.saveRouteType }),
  );
}

describe("TripRouteTypeInlineEditor · F-1 clase de ruta", () => {
  beforeEach(() => {
    updateMutateAsync.mockReset();
    updateMutateAsync.mockResolvedValue({});
    previewTripChange.mockReset();
    mockToast.toast.mockClear();
  });

  it("motor on · En Ruta: Guardar abre Motivo y no llama mutateAsync todavía", async () => {
    const user = userEvent.setup();
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: true,
      effects: [{ kind: "none" }],
    });
    renderEditor(
      makeTrip({
        status: TripStatus.IN_PROGRESS,
        changePolicy: enginePolicy("none", true),
      }),
    );

    await changeToLocalAndSave(user);

    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByRole("heading", {
        name: tripChangeCopy.dialog.title.route_type,
      }),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByLabelText(tripChangeCopy.dialog.reasonLabel),
    ).toBeInTheDocument();
    expect(updateMutateAsync).not.toHaveBeenCalled();
    expect(previewTripChange).toHaveBeenCalledWith("trip-1", {
      type: "route_type",
    });
  });

  it("motor on · En Ruta: confirmar sin motivo ≥5 no llama la api", async () => {
    const user = userEvent.setup();
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: true,
      effects: [{ kind: "none" }],
    });
    renderEditor(
      makeTrip({
        status: TripStatus.IN_PROGRESS,
        changePolicy: enginePolicy("none", true),
      }),
    );

    await changeToLocalAndSave(user);
    await screen.findByRole("alertdialog");
    await user.click(
      screen.getByRole("button", { name: tripChangeCopy.dialog.confirm }),
    );

    expect(
      await screen.findByText(tripChangeCopy.dialog.reasonTooShort),
    ).toBeInTheDocument();
    expect(updateMutateAsync).not.toHaveBeenCalled();
  });

  it("motor on · En Ruta: con motivo, mutateAsync recibe routeType, reason y expectedUpdatedAt", async () => {
    const user = userEvent.setup();
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: true,
      effects: [{ kind: "none" }],
    });
    renderEditor(
      makeTrip({
        status: TripStatus.IN_PROGRESS,
        changePolicy: enginePolicy("none", true),
      }),
    );

    await changeToLocalAndSave(user);
    const dialog = await screen.findByRole("alertdialog");
    await user.type(
      within(dialog).getByLabelText(tripChangeCopy.dialog.reasonLabel),
      "Cambio de clase",
    );
    await user.click(
      within(dialog).getByRole("button", { name: tripChangeCopy.dialog.confirm }),
    );

    await waitFor(() => {
      expect(updateMutateAsync).toHaveBeenCalledTimes(1);
    });
    expect(updateMutateAsync).toHaveBeenCalledWith({
      id: "trip-1",
      data: {
        routeType: TripRouteType.LOCAL,
        reason: "Cambio de clase",
        expectedUpdatedAt: "2026-05-28T07:00:00.000Z",
      },
    });
  });

  it("motor on · Completado: el mismo diálogo y el mismo cuerpo con motivo", async () => {
    const user = userEvent.setup();
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: true,
      effects: [{ kind: "none" }],
    });
    renderEditor(
      makeTrip({
        status: TripStatus.COMPLETED,
        changePolicy: enginePolicy("none", true),
      }),
    );

    await changeToLocalAndSave(user);
    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByLabelText(tripChangeCopy.dialog.reasonLabel),
    ).toBeInTheDocument();
    expect(updateMutateAsync).not.toHaveBeenCalled();

    await user.type(
      within(dialog).getByLabelText(tripChangeCopy.dialog.reasonLabel),
      "Ajuste post-cierre",
    );
    await user.click(
      within(dialog).getByRole("button", { name: tripChangeCopy.dialog.confirm }),
    );

    await waitFor(() => {
      expect(updateMutateAsync).toHaveBeenCalledTimes(1);
    });
    expect(updateMutateAsync).toHaveBeenCalledWith({
      id: "trip-1",
      data: {
        routeType: TripRouteType.LOCAL,
        reason: "Ajuste post-cierre",
        expectedUpdatedAt: "2026-05-28T07:00:00.000Z",
      },
    });
  });

  it.each([TripStatus.IN_PROGRESS, TripStatus.COMPLETED])("motor off · %s: no hay Motivo; guarda con solo { routeType }", async (status) => {
    const user = userEvent.setup();
    renderEditor(makeTrip({ status }));

    await changeToLocalAndSave(user);

    await waitFor(() => {
      expect(updateMutateAsync).toHaveBeenCalledTimes(1);
    });
    expect(updateMutateAsync).toHaveBeenCalledWith({
      id: "trip-1",
      data: { routeType: TripRouteType.LOCAL },
    });
    expect(previewTripChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(tripChangeCopy.dialog.reasonLabel),
    ).not.toBeInTheDocument();
    expect(mockToast.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: operationCopy.toast.routeTypeUpdated }),
    );
  });

  it("liquidación pagada: el motivo se ve con el error tal como lo entrega useUpdateTrip", async () => {
    const user = userEvent.setup();
    const reason = operationCopy.toast.routeTypeLockedBySettlement;
    updateMutateAsync.mockRejectedValue(
      Object.assign(new Error(reason), {
        code: "TRIP_ROUTE_TYPE_LOCKED_BY_SETTLEMENT",
        status: 409,
      }),
    );
    renderEditor(makeTrip({ status: TripStatus.COMPLETED }));

    await changeToLocalAndSave(user);

    await waitFor(() => {
      expect(mockToast.toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: operationCopy.toast.routeTypeUpdateError,
          description: reason,
        }),
      );
    });
  });

  it("sin permiso de editar no hay «Cambiar»", () => {
    render(
      <TripRouteTypeInlineEditor
        trip={makeTrip({ status: TripStatus.COMPLETED })}
        readOnly
      />,
    );

    expect(
      screen.queryByRole("button", { name: operationCopy.action.changeRouteType }),
    ).not.toBeInTheDocument();
  });

  it("motor off · Reserva: Guardar manda { routeType } y toast de éxito", async () => {
    const user = userEvent.setup();
    renderEditor(makeTrip({ status: TripStatus.DRAFT }));

    await changeToLocalAndSave(user);

    await waitFor(() => {
      expect(updateMutateAsync).toHaveBeenCalledTimes(1);
    });
    expect(updateMutateAsync).toHaveBeenCalledWith({
      id: "trip-1",
      data: { routeType: TripRouteType.LOCAL },
    });
    expect(previewTripChange).not.toHaveBeenCalled();
    expect(mockToast.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: operationCopy.toast.routeTypeUpdated,
      }),
    );
  });

  it("motor on · Reserva sin factura: guarda directo con expectedUpdatedAt", async () => {
    const user = userEvent.setup();
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: false,
      effects: [{ kind: "none" }],
    });
    renderEditor(
      makeTrip({
        status: TripStatus.DRAFT,
        changePolicy: enginePolicy("none", false),
      }),
    );

    await changeToLocalAndSave(user);

    await waitFor(() => {
      expect(updateMutateAsync).toHaveBeenCalledTimes(1);
    });
    expect(updateMutateAsync).toHaveBeenCalledWith({
      id: "trip-1",
      data: {
        routeType: TripRouteType.LOCAL,
        expectedUpdatedAt: "2026-05-28T07:00:00.000Z",
      },
    });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("motor on · factura timbrada: el diálogo no dice Atención fiscal", async () => {
    const user = userEvent.setup();
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: true,
      effects: [{ kind: "none" }],
    });
    renderEditor(
      makeTrip({
        status: TripStatus.IN_PROGRESS,
        changePolicy: enginePolicy("stamped", true),
      }),
    );

    await changeToLocalAndSave(user);
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog.textContent ?? "").not.toContain("Atención fiscal");
    expect(
      within(dialog).getByRole("heading", {
        name: tripChangeCopy.dialog.title.route_type,
      }),
    ).toBeInTheDocument();
  });

  it("Cancelar el diálogo conserva la clase capturada y no llama mutateAsync", async () => {
    const user = userEvent.setup();
    previewTripChange.mockResolvedValue({
      outcome: "allowed",
      requiresReason: true,
      effects: [{ kind: "none" }],
    });
    renderEditor(
      makeTrip({
        status: TripStatus.IN_PROGRESS,
        changePolicy: enginePolicy("none", true),
      }),
    );

    await changeToLocalAndSave(user);
    const dialog = await screen.findByRole("alertdialog");
    await user.click(
      within(dialog).getByRole("button", { name: tripChangeCopy.dialog.cancel }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("combobox")).toHaveTextContent("Local");
    expect(updateMutateAsync).not.toHaveBeenCalled();
  });

  it("toast de TRIP_ROUTE_TYPE_LOCKED_BY_SETTLEMENT intacto", async () => {
    const user = userEvent.setup();
    updateMutateAsync.mockRejectedValue(
      new ApiError(
        "locked",
        409,
        "TRIP_ROUTE_TYPE_LOCKED_BY_SETTLEMENT",
      ),
    );
    renderEditor(makeTrip({ status: TripStatus.DRAFT }));

    await changeToLocalAndSave(user);

    await waitFor(() => {
      expect(mockToast.toast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: operationCopy.toast.routeTypeUpdateError,
          description: operationCopy.toast.routeTypeLockedBySettlement,
        }),
      );
    });
  });

  it("E-2: con route_type blocked visible, «Cambiar» sigue visible y deshabilitado", () => {
    render(
      <TripRouteTypeInlineEditor
        trip={makeTrip({
          status: TripStatus.SCHEDULED,
          changePolicy: {
            invoice: {
              id: "inv-1",
              folio: "A-1",
              state: "stamping",
              stampingState: "in_progress",
            },
            types: {
              route_type: {
                mode: "operational",
                outcome: "blocked",
                requiresReason: false,
                reasonCode: "INVOICE_STAMPING",
                action: null,
              },
            },
          },
        })}
        readOnly
      />,
    );

    const change = screen.getByRole("button", {
      name: operationCopy.action.changeRouteType,
    });
    expect(change).toBeDisabled();
  });
});
