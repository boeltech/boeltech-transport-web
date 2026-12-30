import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
  onlineManager,
  useMutation,
} from "@tanstack/react-query";
import { ApiError } from "./interceptors/error-handler";
import {
  SEND_ONCE,
  UNCONFIRMED_REQUEST_COPY,
  describeSendOnceError,
} from "./sendOnce";

describe("SEND_ONCE", () => {
  afterEach(() => onlineManager.setOnline(true));

  function setup(options: object) {
    const send = vi.fn().mockRejectedValue(new Error("sin red"));
    const client = new QueryClient({
      defaultOptions: { mutations: { retry: 1, retryDelay: 0 } },
    });
    client.mount();
    const view = renderHook(() => useMutation({ mutationFn: send, ...options }), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    return { send, ...view };
  }

  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

  it("sin el ajuste, la petición se guarda y sale sola al volver la red", async () => {
    onlineManager.setOnline(false);
    const { send, result, unmount } = setup({});
    act(() => result.current.mutate("inv-1"));
    await settle();
    expect(send).not.toHaveBeenCalled();
    unmount();
    onlineManager.setOnline(true);
    await waitFor(() => expect(send).toHaveBeenCalled());
  });

  it("con el ajuste falla al momento, sin reintento ni envío posterior", async () => {
    onlineManager.setOnline(false);
    const { send, result, unmount } = setup(SEND_ONCE);
    act(() => result.current.mutate("inv-1"));
    await waitFor(() => expect(result.current.isError).toBe(true));
    unmount();
    onlineManager.setOnline(true);
    await settle();
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("describeSendOnceError", () => {
  it.each([
    new ApiError("Error de conexión.", 0, "NETWORK_ERROR"),
    new ApiError("La solicitud tardó demasiado.", 0, "TIMEOUT"),
  ])("sin respuesta ($code): no afirma si se completó", (error) => {
    expect(describeSendOnceError(error, "No se pudo timbrar")).toEqual(
      UNCONFIRMED_REQUEST_COPY,
    );
  });

  it("con respuesta del servidor conserva el título y su mensaje", () => {
    expect(
      describeSendOnceError(
        new ApiError("El RFC no existe.", 422, "PAC_VALIDATION_ERROR"),
        "No se pudo timbrar",
      ),
    ).toEqual({ title: "No se pudo timbrar", description: "El RFC no existe." });
  });
});
