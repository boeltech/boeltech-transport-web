import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";

import { CloneTripSheet } from "./CloneTripSheet";
import { cloneTripCopy } from "../copy/cloneTripCopy";

const mockMutateAsync = vi.fn();
const mockNavigate = vi.fn();
const mockToast = vi.fn();
const fleet = vi.hoisted(() => ({
  role: "manager",
  vehicle: undefined as unknown,
  driver: undefined as unknown,
  useVehicle: vi.fn(),
  useDriver: vi.fn(),
}));

vi.mock("@features/auth", () => ({
  useAuth: () => ({ user: { role: fleet.role } }),
}));

vi.mock("@features/vehicles/application", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@features/vehicles/application")>()),
  useVehicle: (...args: unknown[]) => {
    fleet.useVehicle(...args);
    return { data: fleet.vehicle };
  },
}));

vi.mock("@features/drivers/application", () => ({
  useDriver: (...args: unknown[]) => {
    fleet.useDriver(...args);
    return { data: fleet.driver };
  },
}));

vi.mock("react-router-dom", async () => {
  const actual = await vi.importActual<typeof import("react-router-dom")>(
    "react-router-dom",
  );
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock("@shared/hooks", async () => {
  const actual = await vi.importActual<typeof import("@shared/hooks")>(
    "@shared/hooks",
  );
  return {
    ...actual,
    useToast: () => ({ toast: mockToast }),
  };
});

vi.mock("@features/trips/application", () => ({
  useCloneTrip: () => ({
    mutateAsync: mockMutateAsync,
    isPending: false,
  }),
}));

function renderSheet(open = true) {
  const onOpenChange = vi.fn();
  render(
    <MemoryRouter>
      <CloneTripSheet
        tripId="src-trip-1"
        tripCode="TR-001"
        open={open}
        onOpenChange={onOpenChange}
      />
    </MemoryRouter>,
  );
  return { onOpenChange };
}

async function fillScheduleAndSubmit(user: ReturnType<typeof userEvent.setup>) {
  const form = document.getElementById("clone-trip-form");
  expect(form).toBeTruthy();
  const todayButtons = within(form as HTMLElement).getAllByRole("button", {
    name: cloneTripCopy.preset.todayAtEight,
  });
  const tomorrowButtons = within(form as HTMLElement).getAllByRole("button", {
    name: cloneTripCopy.preset.tomorrowAtEight,
  });

  await user.click(todayButtons[0]!);
  await user.click(tomorrowButtons[1] ?? tomorrowButtons[0]!);
  await user.click(
    screen.getByRole("button", { name: cloneTripCopy.action.submit }),
  );
}

const VALID_DOCS = {
  insurancePolicy: "POL-1",
  insuranceExpiry: "2099-01-01",
  sctPermitNumber: "SCT-1",
  sctPermitExpiry: "2099-01-01",
};
const unit = (docs: Partial<Record<keyof typeof VALID_DOCS, string | null>>) => ({
  status: "on_trip",
  documentation: { ...VALID_DOCS, ...docs },
});
const VALID_DRIVER = {
  status: "available",
  isFederalLicenseExpired: false,
  isStateLicenseExpired: false,
};
const EXPIRED_DRIVER = { ...VALID_DRIVER, isFederalLicenseExpired: true };
const EXPIRED_UNIT = unit({ insuranceExpiry: "2020-01-01" });

const sheet = (open: boolean) => (
  <MemoryRouter>
    <CloneTripSheet
      tripId="src-trip-1"
      tripCode="TR-001"
      open={open}
      onOpenChange={vi.fn()}
      vehicleId="veh-1"
      driverId="drv-1"
    />
  </MemoryRouter>
);
const checkbox = () =>
  screen.queryByRole("checkbox", { name: cloneTripCopy.label.allowExpiredDocs });

describe("CloneTripSheet · documentación vencida (HS-16)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fleet.role = "manager";
    fleet.vehicle = unit({});
    fleet.driver = VALID_DRIVER;
    mockMutateAsync.mockResolvedValue({
      trip: { id: "new-trip-9" },
      summary: { tripCode: "TR-009" },
    });
  });

  it.each([
    ["seguro vencido", EXPIRED_UNIT, VALID_DRIVER],
    ["permiso SCT vencido", unit({ sctPermitExpiry: "2020-01-01" }), VALID_DRIVER],
    ["licencia vencida", unit({}), EXPIRED_DRIVER],
  ])("%s: ofrece la casilla, apagada y con su ayuda", (_name, vehicle, driver) => {
    fleet.vehicle = vehicle;
    fleet.driver = driver;
    render(sheet(true));

    expect(checkbox()).not.toBeChecked();
    expect(checkbox()).toHaveAccessibleDescription(
      cloneTripCopy.hint.allowExpiredDocs,
    );
    expect(fleet.useVehicle).toHaveBeenCalledWith("veh-1", { enabled: true });
    expect(fleet.useDriver).toHaveBeenCalledWith("drv-1", { enabled: true });
  });

  it.each([
    ["documentos vigentes", unit({}), VALID_DRIVER],
    ["sin fecha de seguro", unit({ insuranceExpiry: null }), VALID_DRIVER],
    [
      "un documento vencido y otro sin fecha",
      unit({ insuranceExpiry: "2020-01-01", sctPermitExpiry: null }),
      VALID_DRIVER,
    ],
    ["consultas sin respuesta", undefined, undefined],
  ])("%s: no ofrece la casilla y deja clonar", (_name, vehicle, driver) => {
    fleet.vehicle = vehicle;
    fleet.driver = driver;
    render(sheet(true));

    expect(checkbox()).toBeNull();
    expect(
      screen.getByRole("button", { name: cloneTripCopy.action.submit }),
    ).toBeEnabled();
  });

  it("el rol operator no la ve ni consulta la flota", () => {
    fleet.role = "operator";
    fleet.vehicle = EXPIRED_UNIT;
    fleet.driver = EXPIRED_DRIVER;
    render(sheet(true));

    expect(checkbox()).toBeNull();
    expect(fleet.useVehicle).toHaveBeenCalledWith("veh-1", { enabled: false });
    expect(fleet.useDriver).toHaveBeenCalledWith("drv-1", { enabled: false });
  });

  it("manda el permiso solo si está marcada", async () => {
    const user = userEvent.setup();
    fleet.vehicle = EXPIRED_UNIT;
    mockMutateAsync.mockRejectedValueOnce(new Error("El seguro expiró"));
    render(sheet(true));

    await fillScheduleAndSubmit(user);
    expect(await screen.findByText("El seguro expiró")).toBeInTheDocument();
    expect(mockMutateAsync.mock.calls[0]![0].input).not.toHaveProperty(
      "allowExpiredDocs",
    );

    await user.click(checkbox()!);
    await user.click(
      screen.getByRole("button", { name: cloneTripCopy.action.submit }),
    );
    await waitFor(() => expect(mockMutateAsync).toHaveBeenCalledTimes(2));
    expect(mockMutateAsync.mock.calls[1]![0].input).toMatchObject({
      allowExpiredDocs: true,
    });
  });

  it("no se queda encendida al reabrir", async () => {
    const user = userEvent.setup();
    fleet.vehicle = EXPIRED_UNIT;
    const { rerender } = render(sheet(true));
    await user.click(checkbox()!);
    expect(checkbox()).toBeChecked();

    rerender(sheet(false));
    rerender(sheet(true));
    expect(checkbox()).not.toBeChecked();
  });
});

describe("CloneTripSheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockMutateAsync.mockResolvedValue({
      trip: { id: "new-trip-9" },
      summary: {
        tripId: "new-trip-9",
        tripCode: "TR-009",
        stopsCreated: 2,
        cargosCreated: 1,
        expensesCreated: 0,
        finalStatus: "draft",
      },
    });
  });

  it("shows title and required schedule fields when open", () => {
    renderSheet(true);
    expect(
      screen.getByRole("heading", { name: cloneTripCopy.sheet.title }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(cloneTripCopy.sheet.description("TR-001")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(cloneTripCopy.label.scheduledDeparture),
    ).toBeInTheDocument();
    expect(
      screen.getByText(cloneTripCopy.label.scheduledArrival),
    ).toBeInTheDocument();
  });

  it("requires both dates before submitting", async () => {
    const user = userEvent.setup();
    renderSheet(true);

    await user.click(
      screen.getByRole("button", { name: cloneTripCopy.action.submit }),
    );

    expect(mockMutateAsync).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(
        screen.getAllByText(cloneTripCopy.validation.departureRequired).length,
      ).toBeGreaterThan(0);
    });
  });

  it("clones, toasts success and navigates to the new trip", async () => {
    const user = userEvent.setup();
    const { onOpenChange } = renderSheet(true);

    await fillScheduleAndSubmit(user);

    await waitFor(() => {
      expect(mockMutateAsync).toHaveBeenCalled();
    });

    const call = mockMutateAsync.mock.calls[0]?.[0] as {
      sourceTripId: string;
      input: { scheduledDeparture: string; scheduledArrival: string };
    };
    expect(call.sourceTripId).toBe("src-trip-1");
    expect(call.input.scheduledDeparture).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(call.input.scheduledArrival).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    expect(mockToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: cloneTripCopy.toast.successTitle,
        variant: "success",
      }),
    );
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(mockNavigate).toHaveBeenCalledWith("/trips/new-trip-9");
  });

  it("«Las citas no se copiaron.» va aparte y no como traslape", async () => {
    mockMutateAsync.mockResolvedValue({
      trip: { id: "new-trip-9" },
      summary: { tripId: "new-trip-9", tripCode: "TR-009" },
      warnings: [
        {
          code: "TRIP_CLONE_APPOINTMENTS_NOT_COPIED",
          message: "Las citas no se copiaron.",
        },
      ],
    });
    const user = userEvent.setup();
    renderSheet(true);
    await fillScheduleAndSubmit(user);
    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith({
        title: "Las citas no se copiaron.",
        variant: "info",
      }),
    );
    expect(mockToast).not.toHaveBeenCalledWith(
      expect.objectContaining({ title: cloneTripCopy.toast.overlapWarningTitle }),
    );
  });

  it("agrupa N warnings en un solo toast (D6)", async () => {
    mockMutateAsync.mockResolvedValue({
      trip: { id: "new-trip-9" },
      summary: {
        tripId: "new-trip-9",
        tripCode: "TR-009",
        stopsCreated: 2,
        cargosCreated: 1,
        expensesCreated: 0,
        finalStatus: "draft",
      },
      warnings: [
        { code: "overlap_a", message: "Unidad traslapada" },
        { code: "overlap_b", message: "Operador traslapado" },
      ],
    });

    const user = userEvent.setup();
    renderSheet(true);
    await fillScheduleAndSubmit(user);

    await waitFor(() => {
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({
          title: cloneTripCopy.toast.successTitle,
          variant: "success",
        }),
      );
    });

    const warningCalls = mockToast.mock.calls.filter(
      (call) => call[0]?.variant === "warning",
    );
    expect(warningCalls).toHaveLength(1);
    expect(warningCalls[0]?.[0]).toEqual(
      expect.objectContaining({
        title: cloneTripCopy.toast.overlapWarningTitle,
        description: "1. Unidad traslapada\n2. Operador traslapado",
        variant: "warning",
      }),
    );
  });

  it("muestra Alert inline ante error de API (D4)", async () => {
    mockMutateAsync.mockRejectedValue(new Error("Fallo de clonación"));

    const user = userEvent.setup();
    renderSheet(true);
    await fillScheduleAndSubmit(user);

    await waitFor(() => {
      expect(screen.getByText("Fallo de clonación")).toBeInTheDocument();
    });
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});
