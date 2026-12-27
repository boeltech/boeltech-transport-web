/**
 * QA-64 con los hooks reales y solo el API simulado: «Próximo pago» se actualiza cuando
 * cambia lo que define el corte, sin esperar a que venza el caché de 5 minutos.
 */
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createTestQueryClient } from "@/test/createTestQueryClient";
import {
  useBatchCreateTemplateAssignments,
  useCancelScheduledAssignment,
  useRescheduleAssignment,
} from "@features/compensation/application/hooks/useAssignments";
import {
  useActivateCompensationTemplate,
  useDeactivateCompensationTemplate,
} from "@features/compensation/application/hooks/useTemplates";
import { useUpdateEmployee } from "@features/employees/application/hooks/useEmployees";
import { formatOperatorNextPay } from "../utils/operatorPaySchedule";
import { useOperatorPaySchedule } from "./useOperatorPaySchedule";

const { settlements, compensation, updateEmployee } = vi.hoisted(() => ({
  settlements: { getSettings: vi.fn(), listPayRuns: vi.fn(), getPayRun: vi.fn() },
  compensation: {
    batchCreateAssignments: vi.fn(),
    cancelScheduledAssignment: vi.fn(),
    rescheduleAssignment: vi.fn(),
    activateTemplate: vi.fn(),
    deactivateTemplate: vi.fn(),
  },
  updateEmployee: vi.fn(),
}));

vi.mock("../../infrastructure/settlementsApi", () => ({ settlementsApi: settlements }));
vi.mock("@features/compensation/infrastructure/compensationApi", () => ({
  compensationApi: compensation,
}));
vi.mock("@features/employees/infrastructure/employeeRepository", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  updateEmployee,
}));
vi.mock("@features/employees/infrastructure/mappers", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  mapEmployee: (raw: unknown) => raw,
}));

/** Lo que el servidor sabe: si el operador ya tiene una tarifa que cubra el periodo. */
let covered: boolean;
const change = async () => {
  covered = !covered;
  return { id: "tpl-1", familyId: "tpl-1", createdCount: 1, conflicts: [] };
};

beforeEach(() => {
  vi.resetAllMocks();
  covered = false;
  settlements.getSettings.mockResolvedValue({ paySchedule: null });
  settlements.listPayRuns.mockResolvedValue([{ salaryPeriod: "weekly" }]);
  settlements.getPayRun.mockImplementation(async () => ({
    payDate: "2026-12-28",
    groups: {
      attention: [
        {
          employeeId: "emp-1",
          lines: [
            {
              periodStart: "2026-12-21",
              isArrears: false,
              effect: covered ? "includable" : "excluded",
              primaryReason: covered ? null : "no_payable_template",
              warnings: [],
            },
          ],
        },
      ],
      ready: [],
      excluded: [],
    },
  }));
  for (const mock of [...Object.values(compensation), updateEmployee]) {
    mock.mockImplementation(change);
  }
});

function setup() {
  // Como en la app: 5 minutos frescos.
  const client = createTestQueryClient({
    defaultOptions: { queries: { staleTime: 5 * 60 * 1000 } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return renderHook(
    () => ({
      pay: useOperatorPaySchedule(),
      assign: useBatchCreateTemplateAssignments(),
      cancel: useCancelScheduledAssignment(),
      cancelToReplace: useCancelScheduledAssignment({ beforeReplace: true }),
      reschedule: useRescheduleAssignment(),
      activate: useActivateCompensationTemplate(),
      deactivate: useDeactivateCompensationTemplate(),
      employee: useUpdateEmployee("emp-1"),
    }),
    { wrapper },
  );
}
type Hooks = ReturnType<typeof setup>["result"]["current"];
const label = ({ pay }: Hooks) => formatOperatorNextPay(pay.schedule.get("emp-1")).text;

describe("useOperatorPaySchedule · se actualiza con cada cambio (QA-64)", () => {
  it.each<[string, (hooks: Hooks) => Promise<unknown>]>([
    [
      "asignar o cambiar la tarifa",
      ({ assign }) =>
        assign.mutateAsync({
          templateId: "tpl-1",
          employeeIds: ["emp-1"],
          effectiveFrom: "2026-12-21",
        }),
    ],
    ["cancelar el cambio programado", ({ cancel }) => cancel.mutateAsync({ id: "asg-1" })],
    [
      "mover el cambio programado",
      ({ reschedule }) => reschedule.mutateAsync({ id: "asg-1", effectiveFrom: "2026-12-21" }),
    ],
    ["activar la tarifa", ({ activate }) => activate.mutateAsync({ id: "tpl-1" })],
    ["guardar el empleado", ({ employee }) => employee.mutateAsync({})],
    [
      "«Actualizar»",
      async ({ pay }) => {
        await change();
        await pay.refresh();
      },
    ],
  ])("%s: de «—» a la fecha, con una sola recarga", async (_name, run) => {
    const { result } = setup();
    await waitFor(() => expect(result.current.pay.isLoading).toBe(false));
    expect(label(result.current)).toBe("—");

    await act(async () => {
      await run(result.current);
    });
    await waitFor(() => expect(label(result.current)).toBe("Lun 28 dic"));
    expect(settlements.listPayRuns).toHaveBeenCalledTimes(2);
    expect(settlements.getPayRun).toHaveBeenCalledTimes(2);
  });

  it("desactivar la tarifa: de la fecha a «—»", async () => {
    covered = true;
    const { result } = setup();
    await waitFor(() => expect(label(result.current)).toBe("Lun 28 dic"));
    await act(async () => {
      await result.current.deactivate.mutateAsync("tpl-1");
    });
    await waitFor(() => expect(label(result.current)).toBe("—"));
  });

  it("cancelar para reemplazar no recarga hasta crear la nueva", async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.pay.isLoading).toBe(false));
    compensation.cancelScheduledAssignment.mockResolvedValue(undefined);
    await act(async () => {
      await result.current.cancelToReplace.mutateAsync({ id: "asg-1" });
    });
    expect(settlements.getPayRun).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.assign.mutateAsync({
        templateId: "tpl-1",
        employeeIds: ["emp-1"],
        effectiveFrom: "2026-12-21",
      });
    });
    await waitFor(() => expect(label(result.current)).toBe("Lun 28 dic"));
    expect(settlements.getPayRun).toHaveBeenCalledTimes(2);
  });
});

describe("useOperatorPaySchedule · carga (QA-65)", () => {
  it("sigue cargando hasta tener los ajustes y el detalle del corte", async () => {
    let release = (_settings: object) => {};
    settlements.getSettings.mockReturnValue(new Promise((resolve) => (release = resolve)));
    const { result } = setup();
    expect(result.current.pay).toMatchObject({ enabled: false, isLoading: true });
    expect(settlements.listPayRuns).not.toHaveBeenCalled();

    await act(async () => release({ paySchedule: null }));
    await waitFor(() => expect(result.current.pay.isLoading).toBe(false));
    expect(result.current.pay).toMatchObject({ enabled: true, failed: false });
    expect(label(result.current)).toBe("—");
  });
});
