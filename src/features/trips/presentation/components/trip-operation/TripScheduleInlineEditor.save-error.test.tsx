import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { TripStatus, type Trip } from "@features/trips/domain";
import { mockToast } from "@/test/mocks/toast";
import { operationCopy } from "../../copy";
import { tripChangeCopy } from "../../copy/tripChangeCopy";
import { TripScheduleInlineEditor } from "./TripScheduleInlineEditor";

const SAVE_ERROR_MESSAGE = "Solo se pueden editar viajes en Reserva o Programados";

const { updateMutateAsync, pendingRequest, engineOn } = vi.hoisted(() => ({
  updateMutateAsync: vi.fn(),
  pendingRequest: {
    current: null as null | {
      expectedUpdatedAt: string;
      execute: (meta: Record<string, unknown>) => Promise<unknown>;
    },
  },
  engineOn: { current: true },
}));

vi.mock("@features/trips/application", async () => {
  const { useState } = await vi.importActual<typeof import("react")>("react");

  const mutationWithOnError = (
    mutateAsync: typeof updateMutateAsync,
    options?: {
      onError?: (
        error: unknown,
        variables: unknown,
        onMutateResult: unknown,
        context: unknown,
      ) => unknown;
    },
  ) => ({
    mutateAsync: async (variables: unknown) => {
      try {
        return await mutateAsync(variables);
      } catch (error) {
        await options?.onError?.(error, variables, undefined, undefined);
        throw error;
      }
    },
    isPending: false,
  });

  return {
    useUpdateTrip: (
      options?: Parameters<typeof mutationWithOnError>[1],
    ) => mutationWithOnError(updateMutateAsync, options),
    useReplaceTripStops: (
      _tripId: string,
      options?: Parameters<typeof mutationWithOnError>[1],
    ) => mutationWithOnError(vi.fn().mockResolvedValue({}), options),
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
        engineOn: engineOn.current,
        dialog,
        run: async (request: {
          diffs: Array<{ label: string; before: string; after: string }>;
          expectedUpdatedAt: string;
          execute: (meta: Record<string, unknown>) => Promise<unknown>;
        }) => {
          if (!engineOn.current) {
            await request.execute({});
            return true;
          }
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

vi.mock("@shared/hooks", async () =>
  (await import("@/test/mocks/toast")).toastHooksMock(),
);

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
    ...overrides,
  } as Trip;
}

function stampedTrip(): Trip {
  return makeTrip({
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
  } as Partial<Trip>);
}

function scheduleErrorNotices() {
  return mockToast.toast.mock.calls.filter(
    ([options]) => options.title === operationCopy.toast.scheduleUpdateError,
  );
}

async function dirtyAndSave(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getAllByRole("button", { name: "Mañana 08:00" })[0]!);
  await user.click(
    screen.getByRole("button", { name: operationCopy.action.saveSchedule }),
  );
}

describe("TripScheduleInlineEditor · menor 15 aviso único al fallar el guardado", () => {
  beforeEach(() => {
    updateMutateAsync.mockReset();
    updateMutateAsync.mockRejectedValue(new Error(SAVE_ERROR_MESSAGE));
    pendingRequest.current = null;
    engineOn.current = true;
    mockToast.toast.mockClear();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date("2026-12-17T18:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("al confirmar un guardado fallido muestra un solo aviso de error", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<TripScheduleInlineEditor trip={stampedTrip()} readOnly={false} />);

    await dirtyAndSave(user);
    await user.click(
      screen.getByRole("button", { name: tripChangeCopy.dialog.confirm }),
    );

    await waitFor(() => {
      expect(scheduleErrorNotices().length).toBeGreaterThan(0);
    });

    expect(scheduleErrorNotices()).toHaveLength(1);
    expect(scheduleErrorNotices()[0]?.[0]?.description).toContain(
      SAVE_ERROR_MESSAGE,
    );
    expect(
      mockToast.toast.mock.calls.some(
        ([options]) => options.title === operationCopy.toast.scheduleUpdated,
      ),
    ).toBe(false);
  });

  it("si el PUT falla sin diálogo, también deja un solo aviso y no traga el error", async () => {
    engineOn.current = false;
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<TripScheduleInlineEditor trip={makeTrip()} readOnly={false} />);

    await dirtyAndSave(user);

    await waitFor(() => {
      expect(scheduleErrorNotices().length).toBeGreaterThan(0);
    });

    expect(scheduleErrorNotices()).toHaveLength(1);
    expect(scheduleErrorNotices()[0]?.[0]?.description).toContain(
      SAVE_ERROR_MESSAGE,
    );
  });
});
