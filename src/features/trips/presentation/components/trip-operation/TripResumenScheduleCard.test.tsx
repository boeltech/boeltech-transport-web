import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { TripStatus, type Trip } from "@features/trips/domain";
import { operationCopy } from "../../copy";
import { TripResumenScheduleCard } from "./TripResumenScheduleCard";

vi.mock("@features/trips/application", () => ({
  useUpdateTrip: () => ({
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  }),
  useReplaceTripStops: () => ({
    mutateAsync: vi.fn().mockResolvedValue({}),
    isPending: false,
  }),
  useTripChange: () => ({
    engineOn: false,
    dialog: {
      open: false,
      kind: "schedule",
      diffs: [],
      preview: null,
      previewFailed: false,
      requiresReason: false,
      reason: "",
      confirming: false,
      reasonError: null,
    },
    run: async (request: {
      execute: (meta: Record<string, unknown>) => Promise<unknown>;
    }) => {
      await request.execute({});
      return true;
    },
    confirm: vi.fn(),
    cancel: vi.fn(),
    setReason: vi.fn(),
    invalidate: vi.fn(),
    snapshot: vi.fn(),
  }),
}));

vi.mock("../trip-change", () => ({
  TripChangeConfirmDialog: () => null,
  TripChangeControlBanner: () => null,
}));

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: "trip-1",
    tenantId: "tenant-1",
    tripCode: "VJ-001",
    status: TripStatus.DRAFT,
    scheduledDeparture: new Date("2026-05-28T08:00:00.000Z"),
    scheduledArrival: new Date("2026-05-28T18:00:00.000Z"),
    updatedAt: new Date("2026-05-28T07:00:00.000Z"),
    actualDeparture: null,
    actualArrival: null,
    mileage: { start: 100_000, end: null },
    ...overrides,
  } as Trip;
}

describe("TripResumenScheduleCard", () => {
  it("menor 12: con el formulario sucio no muestra dos botones Cancelar", async () => {
    const user = userEvent.setup();
    render(<TripResumenScheduleCard trip={makeTrip()} canEdit />);

    await user.click(
      screen.getByRole("button", { name: operationCopy.action.editSchedule }),
    );
    await user.click(screen.getAllByRole("button", { name: "Mañana 08:00" })[0]!);

    expect(
      screen.getByRole("button", { name: operationCopy.action.saveSchedule }),
    ).toBeInTheDocument();
    expect(
      screen.getAllByRole("button", { name: operationCopy.action.cancelSchedule }),
    ).toHaveLength(1);
  });

  it("Cancelar de la tarjeta sale de edición y vuelve a la tabla", async () => {
    const user = userEvent.setup();
    render(<TripResumenScheduleCard trip={makeTrip()} canEdit />);

    await user.click(
      screen.getByRole("button", { name: operationCopy.action.editSchedule }),
    );
    await user.click(
      screen.getByRole("button", { name: operationCopy.action.cancelSchedule }),
    );

    expect(
      screen.getByRole("button", { name: operationCopy.action.editSchedule }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: operationCopy.action.cancelSchedule }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("table", { name: operationCopy.scheduleTable.ariaLabel }),
    ).toBeInTheDocument();
  });

  it("F-2: si el editor ya estaba abierto, no se desmonta al pasar a blocked visible", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <TripResumenScheduleCard trip={makeTrip()} canEdit />,
    );

    await user.click(
      screen.getByRole("button", { name: operationCopy.action.editSchedule }),
    );
    expect(
      screen.getByRole("button", { name: operationCopy.action.cancelSchedule }),
    ).toBeInTheDocument();

    rerender(
      <TripResumenScheduleCard
        trip={makeTrip()}
        canEdit={false}
        editBlockedVisible
      />,
    );

    expect(
      screen.getByRole("button", { name: operationCopy.action.cancelSchedule }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(operationCopy.label.scheduledArrival),
    ).toBeInTheDocument();
  });

  it("E-2: bloqueado visible deja Editar programación deshabilitado y no entra a edición", async () => {
    const user = userEvent.setup();
    render(
      <TripResumenScheduleCard
        trip={makeTrip()}
        canEdit={false}
        editBlockedVisible
      />,
    );

    const editSchedule = screen.getByRole("button", {
      name: operationCopy.action.editSchedule,
    });
    expect(editSchedule).toBeDisabled();
    await user.click(editSchedule);
    expect(
      screen.queryByRole("button", { name: operationCopy.action.cancelSchedule }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(operationCopy.label.scheduledArrival),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(
        "La ruta de un viaje completado no se puede cambiar desde aquí.",
      ),
    ).not.toBeInTheDocument();
  });

  it("F-3: Completado muestra la frase junto a Editar programación deshabilitado y no abre el editor", async () => {
    const user = userEvent.setup();
    const completedReason =
      "La ruta de un viaje completado no se puede cambiar desde aquí.";
    render(
      <TripResumenScheduleCard
        trip={makeTrip({ status: TripStatus.COMPLETED })}
        canEdit={false}
        editBlockedVisible
        editBlockedReason={completedReason}
      />,
    );

    const editSchedule = screen.getByRole("button", {
      name: operationCopy.action.editSchedule,
    });
    expect(editSchedule).toBeDisabled();
    expect(screen.getByText(completedReason)).toBeInTheDocument();
    expect(editSchedule).toHaveAttribute(
      "aria-describedby",
      "trip-schedule-completed-blocked-reason",
    );
    await user.click(editSchedule);
    expect(
      screen.queryByRole("button", { name: operationCopy.action.cancelSchedule }),
    ).not.toBeInTheDocument();
  });

  it("F-3: motor off no muestra la frase de Completado", () => {
    render(
      <TripResumenScheduleCard
        trip={makeTrip({ status: TripStatus.COMPLETED })}
        canEdit={false}
      />,
    );

    expect(
      screen.queryByRole("button", { name: operationCopy.action.editSchedule }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(
        "La ruta de un viaje completado no se puede cambiar desde aquí.",
      ),
    ).not.toBeInTheDocument();
  });
});
