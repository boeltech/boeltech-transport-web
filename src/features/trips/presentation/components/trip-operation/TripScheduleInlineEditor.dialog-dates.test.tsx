import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { TripStatus, type Trip } from "@features/trips/domain";
import {
  formatDateTimeFromLocalInput,
  localInputToUtcIso,
  utcIsoToLocalInput,
} from "@shared/utils/dateUtils";
import { mexicoTomorrowAt } from "@shared/ui/form";
import { operationCopy } from "../../copy";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import { TripScheduleInlineEditor } from "./TripScheduleInlineEditor";

const { updateMutateAsync, pendingRequest } = vi.hoisted(() => ({
  updateMutateAsync: vi.fn().mockResolvedValue({}),
  pendingRequest: {
    current: null as null | {
      diffs: Array<{ label: string; before: string; after: string }>;
      expectedUpdatedAt: string;
      execute: (meta: Record<string, unknown>) => Promise<unknown>;
    },
  },
}));

vi.mock("@features/trips/application", async () => {
  const { useState } = await vi.importActual<typeof import("react")>("react");

  return {
    useUpdateTrip: () => ({
      mutateAsync: updateMutateAsync,
      isPending: false,
    }),
    useReplaceTripStops: () => ({
      mutateAsync: vi.fn().mockResolvedValue({}),
      isPending: false,
    }),
    useTripChange: () => {
      const [dialog, setDialog] = useState({
        open: false,
        kind: "schedule" as const,
        diffs: [] as Array<{ label: string; before: string; after: string }>,
        preview: null,
        previewFailed: false,
        requiresReason: false,
        reason: "",
        confirming: false,
        reasonError: null,
      });
      return {
        engineOn: true,
        dialog,
        run: async (request: {
          diffs: Array<{ label: string; before: string; after: string }>;
          expectedUpdatedAt: string;
          execute: (meta: Record<string, unknown>) => Promise<unknown>;
        }) => {
          pendingRequest.current = request;
          setDialog((prev) => ({
            ...prev,
            open: true,
            diffs: request.diffs,
          }));
          return false;
        },
        confirm: async () => {
          const pending = pendingRequest.current;
          if (!pending) return false;
          await pending.execute({
            expectedUpdatedAt: pending.expectedUpdatedAt,
          });
          pendingRequest.current = null;
          setDialog((prev) => ({ ...prev, open: false, diffs: [] }));
          return true;
        },
        cancel: () => setDialog((prev) => ({ ...prev, open: false })),
        setReason: (reason: string) =>
          setDialog((prev) => ({ ...prev, reason })),
        invalidate: vi.fn(),
        snapshot: vi.fn(),
      };
    },
  };
});

vi.mock("../trip-change", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../trip-change")>();
  return {
    ...actual,
    TripChangeControlBanner: () => null,
  };
});

vi.mock("@shared/hooks", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

function makeTrip(overrides: Partial<Trip> = {}): Trip {
  return {
    id: "trip-1",
    tenantId: "tenant-1",
    tripCode: "VJ-001",
    status: TripStatus.DRAFT,
    scheduledDeparture: new Date("2026-11-20T14:00:00.000Z"),
    scheduledArrival: new Date("2026-12-20T20:00:00.000Z"),
    updatedAt: new Date("2026-11-20T07:00:00.000Z"),
    actualDeparture: null,
    actualArrival: null,
    mileage: { start: 100_000, end: null },
    invoicing: {
      invoiceFolio: "A-79",
      invoiceStatus: "stamped",
    },
    changePolicy: {
      invoice: {
        id: "inv-1",
        folio: "A-79",
        state: "stamped",
        stampingState: null,
      },
      types: {},
    },
    ...overrides,
  } as Trip;
}

const RAW_LOCAL_DATETIME = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

describe("TripScheduleInlineEditor · menor 14 formato del diálogo", () => {
  beforeEach(() => {
    updateMutateAsync.mockClear();
    pendingRequest.current = null;
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-12-17T18:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("muestra el cambio con fecha-hora legible y no el valor T del formulario", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const trip = makeTrip();
    const beforeLocal = utcIsoToLocalInput(trip.scheduledDeparture.toISOString());
    const afterLocal = mexicoTomorrowAt("08:00");

    expect(beforeLocal).toBe("2026-11-20T08:00");
    expect(afterLocal).toBe("2026-12-18T08:00");

    render(<TripScheduleInlineEditor trip={trip} readOnly={false} />);

    await user.click(screen.getAllByRole("button", { name: "Mañana 08:00" })[0]!);
    await user.click(
      screen.getByRole("button", { name: operationCopy.action.saveSchedule }),
    );

    const dialog = await screen.findByRole("alertdialog");
    expect(
      within(dialog).getByText(tripChangeCopy.dialog.title.schedule),
    ).toBeInTheDocument();

    expect(dialog.textContent ?? "").not.toMatch(RAW_LOCAL_DATETIME);
    expect(dialog.textContent ?? "").not.toContain("2026-11-20T08:00");
    expect(dialog.textContent ?? "").not.toContain("2026-12-18T08:00");
    expect(dialog.textContent ?? "").toContain(
      formatDateTimeFromLocalInput(beforeLocal),
    );
    expect(dialog.textContent ?? "").toContain(
      formatDateTimeFromLocalInput(afterLocal),
    );
    expect(updateMutateAsync).not.toHaveBeenCalled();
  });

  it("al confirmar sigue enviando ISO UTC, no el texto legible del diálogo", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const trip = makeTrip();
    const afterLocal = mexicoTomorrowAt("08:00");

    render(<TripScheduleInlineEditor trip={trip} readOnly={false} />);

    await user.click(screen.getAllByRole("button", { name: "Mañana 08:00" })[0]!);
    await user.click(
      screen.getByRole("button", { name: operationCopy.action.saveSchedule }),
    );
    await user.click(
      screen.getByRole("button", { name: tripChangeCopy.dialog.confirm }),
    );

    expect(updateMutateAsync).toHaveBeenCalledTimes(1);
    const payload = updateMutateAsync.mock.calls[0]?.[0]?.data as {
      scheduledDeparture?: string;
    };
    expect(payload.scheduledDeparture).toBe(localInputToUtcIso(afterLocal));
    expect(payload.scheduledDeparture).toMatch(/Z$/);
    expect(payload.scheduledDeparture).not.toBe(
      formatDateTimeFromLocalInput(afterLocal),
    );
  });
});
