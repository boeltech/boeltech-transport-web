import { act, renderHook } from "@testing-library/react";
import { MemoryRouter, useSearchParams } from "react-router-dom";
import { describe, expect, it } from "vitest";
import { useOpsUrlFilterParams } from "./useOpsUrlFilterParams";

function wrapper(initialEntry: string) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <MemoryRouter initialEntries={[initialEntry]}>{children}</MemoryRouter>;
  };
}

describe("useOpsUrlFilterParams", () => {
  it("set de filtro borra page y no toca claves ajenas", () => {
    const { result } = renderHook(() => useOpsUrlFilterParams({ replace: true }), {
      wrapper: wrapper("/platform/tenants?view=all&module=gps_tracking&page=3&search=foo"),
    });

    act(() => {
      result.current.setParam("stage", "active");
    });

    expect(result.current.searchParams.get("stage")).toBe("active");
    expect(result.current.searchParams.get("page")).toBeNull();
    expect(result.current.searchParams.get("view")).toBe("all");
    expect(result.current.searchParams.get("module")).toBe("gps_tracking");
    expect(result.current.searchParams.get("search")).toBe("foo");
  });

  it("delete (null) de clave limpia el param y resetea page", () => {
    const { result } = renderHook(() => useOpsUrlFilterParams(), {
      wrapper: wrapper("/x?access=suspended&page=2&view=trialing"),
    });

    act(() => {
      result.current.setParam("access", null);
    });

    expect(result.current.searchParams.get("access")).toBeNull();
    expect(result.current.searchParams.get("page")).toBeNull();
    expect(result.current.searchParams.get("view")).toBe("trialing");
  });

  it("set de page no se auto-borra", () => {
    const { result } = renderHook(() => useOpsUrlFilterParams({ replace: true }), {
      wrapper: wrapper("/x?search=a&page=1"),
    });

    act(() => {
      result.current.setParam("page", "2");
    });

    expect(result.current.searchParams.get("page")).toBe("2");
    expect(result.current.searchParams.get("search")).toBe("a");
  });

  it("string vacío borra la clave (mismo que null)", () => {
    const { result } = renderHook(
      () => {
        const filters = useOpsUrlFilterParams({ replace: true });
        const [params] = useSearchParams();
        return { filters, params };
      },
      { wrapper: wrapper("/x?q=SAAS-1&page=4") },
    );

    act(() => {
      result.current.filters.setParam("q", "");
    });

    expect(result.current.params.get("q")).toBeNull();
    expect(result.current.params.get("page")).toBeNull();
  });
});
