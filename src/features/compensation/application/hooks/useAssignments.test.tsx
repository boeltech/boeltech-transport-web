import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { focusManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { BatchTemplateAssignmentPayload } from "../../domain/entities";
import { compensationQueryKeys } from "../../domain";
import {
  useBatchAssignmentPreview,
  useBatchCreateTemplateAssignments,
  useFixedAllowanceOverrides,
  useUpsertFixedAllowanceOverride,
} from "./useAssignments";

const SETTLEMENTS_PREVIEW_KEY = ["settlements", "preview"] as const;
const SETTLEMENTS_WORKBENCH_KEY = ["settlements", "workbench"] as const;
const SETTLEMENTS_OPERATORS_KEY = ["settlements", "operators"] as const;

const { mockApi } = vi.hoisted(() => ({
  mockApi: {
    batchCreateAssignments: vi.fn(),
    previewBatchAssignments: vi.fn(),
    listFixedAllowanceOverrides: vi.fn(),
    upsertFixedAllowanceOverride: vi.fn(),
  },
}));

vi.mock("../../infrastructure/compensationApi", () => ({ compensationApi: mockApi }));

function createWrapper(queries: { staleTime?: number } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, ...queries }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return { queryClient, wrapper };
}

const emptyPreview = {
  wouldCreateCount: 0,
  wouldSkipCount: 0,
  employees: [],
  conflicts: [],
  closures: [],
};

describe("useBatchCreateTemplateAssignments — invalidación (api#63 C15)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  const previewKey = compensationQueryKeys.assignmentBatchPreview({ templateId: "tpl-v2" });
  const templatesKey = compensationQueryKeys.templatesList({ page: 1 });
  const listKey = compensationQueryKeys.assignmentsList({ templateId: "tpl-v1", pageSize: 100 });

  function seed(queryClient: QueryClient) {
    queryClient.setQueryData(previewKey, emptyPreview);
    queryClient.setQueryData(templatesKey, { data: [] });
    queryClient.setQueryData(SETTLEMENTS_OPERATORS_KEY, { data: [] });
  }

  it("batch create invalida asignaciones, plantillas y Operadores", async () => {
    mockApi.batchCreateAssignments.mockResolvedValue({ createdCount: 1, skippedCount: 0 });
    const { queryClient, wrapper } = createWrapper();
    seed(queryClient);
    queryClient.setQueryData(listKey, { data: [] });
    const { result } = renderHook(() => useBatchCreateTemplateAssignments(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        templateId: "tpl-v2",
        employeeIds: ["emp-1"],
        effectiveFrom: "2026-09-01",
        closePreviousAssignment: true,
      });
    });

    expect(queryClient.getQueryState(listKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(templatesKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(SETTLEMENTS_OPERATORS_KEY)?.isInvalidated).toBe(true);
  });

  it("si el lote falla también invalida la vista previa y el corte (ST-6)", async () => {
    mockApi.batchCreateAssignments.mockRejectedValue(new Error("Network Error"));
    const payRunsKey = ["settlements", "pay-runs", "weekly"];
    const { queryClient, wrapper } = createWrapper();
    seed(queryClient);
    queryClient.setQueryData(payRunsKey, {});
    const { result } = renderHook(() => useBatchCreateTemplateAssignments(), { wrapper });

    await act(async () => {
      await result.current
        .mutateAsync({ templateId: "tpl-v2", employeeIds: ["emp-1"], effectiveFrom: "2026-09-01" })
        .catch(() => {});
    });

    expect(queryClient.getQueryState(previewKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(payRunsKey)?.isInvalidated).toBe(true);
  });
});

describe("useUpsertFixedAllowanceOverride — Comp→Set (H-U07-Q02)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("upsert invalida preview, workbench y Operadores", async () => {
    mockApi.upsertFixedAllowanceOverride.mockResolvedValue({ id: "ovr-1" });
    const { queryClient, wrapper } = createWrapper();
    queryClient.setQueryData(SETTLEMENTS_PREVIEW_KEY, { data: [] });
    queryClient.setQueryData(SETTLEMENTS_WORKBENCH_KEY, { data: [] });
    queryClient.setQueryData(SETTLEMENTS_OPERATORS_KEY, { data: [] });
    const { result } = renderHook(() => useUpsertFixedAllowanceOverride(), {
      wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({
        employeeId: "emp-1",
        allowanceId: "all-1",
        periodStart: "2026-09-01",
        periodEnd: "2026-09-15",
        isSuspended: true,
      });
    });

    expect(queryClient.getQueryState(SETTLEMENTS_PREVIEW_KEY)?.isInvalidated).toBe(
      true,
    );
    expect(queryClient.getQueryState(SETTLEMENTS_WORKBENCH_KEY)?.isInvalidated).toBe(
      true,
    );
    expect(queryClient.getQueryState(SETTLEMENTS_OPERATORS_KEY)?.isInvalidated).toBe(
      true,
    );
  });
});

describe("useFixedAllowanceOverrides — lista vigente al abrir otra versión (QA-29)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("al volver a montarse pide la lista de nuevo, aunque el staleTime global sea de 5 min", async () => {
    const own = { id: "ovr-1", allowanceId: "all-v2", isSuspended: true };
    const inherited = { ...own, allowanceId: "all-v3" };
    mockApi.listFixedAllowanceOverrides
      .mockResolvedValueOnce([own])
      .mockResolvedValue([own, inherited]);
    const { wrapper } = createWrapper({ staleTime: 5 * 60 * 1000 });
    const params = {
      employeeId: "emp-1",
      periodStart: "2026-09-07",
      periodEnd: "2026-09-13",
    };

    const first = renderHook(() => useFixedAllowanceOverrides(params), { wrapper });
    await waitFor(() => expect(first.result.current.data).toEqual([own]));
    first.unmount();

    const second = renderHook(() => useFixedAllowanceOverrides(params), { wrapper });
    await waitFor(() => expect(second.result.current.data).toEqual([own, inherited]));
    expect(mockApi.listFixedAllowanceOverrides).toHaveBeenCalledTimes(2);
  });
});

describe("useBatchAssignmentPreview (api#63 G)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi.previewBatchAssignments.mockResolvedValue(emptyPreview);
  });

  const base: BatchTemplateAssignmentPayload = {
    templateId: "tpl-v2",
    employeeIds: ["emp-1", "emp-2", "emp-1"],
    effectiveFrom: "2026-09-01",
    closePreviousAssignment: true,
    reason: "",
  };

  it("pide la vista previa tras la espera, con ids únicos y sin el motivo", async () => {
    const { wrapper } = createWrapper();
    const { result } = renderHook(() => useBatchAssignmentPreview(base), { wrapper });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(mockApi.previewBatchAssignments).toHaveBeenCalledTimes(1);
    expect(mockApi.previewBatchAssignments).toHaveBeenCalledWith({
      templateId: "tpl-v2",
      employeeIds: ["emp-1", "emp-2"],
      effectiveFrom: "2026-09-01",
      effectiveTo: null,
      closePreviousAssignment: true,
    });
  });

  it("escribir el motivo no vuelve a pedirla; marcar la casilla sí", async () => {
    const { wrapper } = createWrapper();
    const { result, rerender } = renderHook(
      (payload: BatchTemplateAssignmentPayload) => useBatchAssignmentPreview(payload),
      { wrapper, initialProps: base },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    rerender({ ...base, reason: "Cambio de versión" });
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(mockApi.previewBatchAssignments).toHaveBeenCalledTimes(1);

    rerender({ ...base, closePreviousAssignment: false });
    await waitFor(() => expect(mockApi.previewBatchAssignments).toHaveBeenCalledTimes(2));
    expect(mockApi.previewBatchAssignments).toHaveBeenLastCalledWith(
      expect.objectContaining({ closePreviousAssignment: false }),
    );
  });

  it.each([
    ["sin operadores", { employeeIds: [] }],
    ["más de 100 operadores", { employeeIds: Array.from({ length: 101 }, (_, i) => `emp-${i}`) }],
    ["fecha incompleta", { effectiveFrom: "2026-09" }],
    ["«hasta» antes de «desde»", { effectiveTo: "2026-08-31" }],
    ["sin plantilla", { templateId: "" }],
  ])("no la pide %s", async (_label, overrides) => {
    const { wrapper } = createWrapper();
    renderHook(() => useBatchAssignmentPreview({ ...base, ...overrides }), { wrapper });

    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(mockApi.previewBatchAssignments).not.toHaveBeenCalled();
  });

  it("al volver a abrir y al volver a la ventana la pide de nuevo (ST-15)", async () => {
    const { wrapper } = createWrapper({ staleTime: 5 * 60 * 1000 });
    const first = renderHook(() => useBatchAssignmentPreview(base), { wrapper });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    first.unmount();

    renderHook(() => useBatchAssignmentPreview(base), { wrapper });
    await waitFor(() => expect(mockApi.previewBatchAssignments).toHaveBeenCalledTimes(2));

    act(() => focusManager.setFocused(false));
    act(() => focusManager.setFocused(true));
    await waitFor(() => expect(mockApi.previewBatchAssignments).toHaveBeenCalledTimes(3));
    focusManager.setFocused(undefined);
  });

  it("no la pide con el sheet cerrado (enabled = false)", async () => {
    const { wrapper } = createWrapper();
    renderHook(() => useBatchAssignmentPreview(base, { enabled: false }), { wrapper });

    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(mockApi.previewBatchAssignments).not.toHaveBeenCalled();
  });
});
