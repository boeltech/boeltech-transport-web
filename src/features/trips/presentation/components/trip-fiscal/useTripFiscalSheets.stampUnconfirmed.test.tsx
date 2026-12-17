import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { useTripFiscalSheets } from "./useTripFiscalSheets";

type StampOptions = {
  onSuccess?: () => void;
  onError?: (error: unknown, invoiceId: string) => void;
};

const stampMock = vi.fn();
const toastMock = vi.fn();
let stampOptions: StampOptions = {};
let stampPending = false;

vi.mock("@features/invoicing/application", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@features/invoicing/application")>();
  return {
    ...actual,
    useStampInvoice: (options: StampOptions) => {
      stampOptions = options;
      return { mutate: stampMock, isPending: stampPending };
    },
    useUpdateInvoice: () => ({ mutate: vi.fn(), isPending: false }),
  };
});

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({
      toast: toastMock,
      success: vi.fn(),
      error: vi.fn(),
      warning: vi.fn(),
      info: vi.fn(),
      promise: vi.fn(),
      dismiss: vi.fn(),
    }),
  };
});

function Harness() {
  const fiscal = useTripFiscalSheets({});
  return (
    <>
      <button type="button" onClick={() => fiscal.retryStamp("inv-1")}>
        Reintentar
      </button>
      {fiscal.sheets}
    </>
  );
}

function renderHarness() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <Harness />
    </QueryClientProvider>,
  );
}

describe("useTripFiscalSheets — M2-0 timbrado sin confirmar", () => {
  beforeEach(() => {
    stampMock.mockReset();
    toastMock.mockReset();
    stampOptions = {};
    stampPending = false;
  });

  it("retryStamp timbra la misma factura sin revisión previa", async () => {
    const user = userEvent.setup();
    renderHarness();

    await user.click(screen.getByRole("button", { name: "Reintentar" }));

    expect(stampMock).toHaveBeenCalledTimes(1);
    expect(stampMock).toHaveBeenCalledWith("inv-1");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("409 INVOICE_STAMP_UNCONFIRMED con plazo: aviso con minutos redondeados hacia arriba, sin error genérico ni código", () => {
    renderHarness();

    act(() => {
      stampOptions.onError?.(
        new ApiError(
          "Timbrado sin confirmar",
          409,
          "INVOICE_STAMP_UNCONFIRMED",
          { retry_after_seconds: 61 },
        ),
        "inv-1",
      );
    });

    expect(toastMock).toHaveBeenCalledTimes(1);
    const toast = toastMock.mock.calls[0][0] as {
      variant: string;
      title: string;
      description?: string;
    };
    expect(toast.variant).toBe("warning");
    expect(toast.title).toBe("El PAC todavía no confirma esta factura.");
    expect(toast.description).toBe("Vuelve a consultar en 2 minutos.");
    expect(JSON.stringify(toast)).not.toMatch(
      /INVOICE_STAMP_UNCONFIRMED|stamping|409/,
    );
  });

  it("409 INVOICE_STAMP_UNCONFIRMED sin plazo: remite a soporte, sin frase de minutos", () => {
    renderHarness();

    act(() => {
      stampOptions.onError?.(
        new ApiError("sin confirmar", 409, "INVOICE_STAMP_UNCONFIRMED"),
        "inv-1",
      );
    });

    const toast = toastMock.mock.calls[0][0] as {
      title: string;
      description?: string;
    };
    expect(toast.title).toBe("El PAC todavía no confirma esta factura.");
    expect(toast.description).not.toMatch(/Vuelve a consultar/);
    expect(toast.description).toMatch(/soporte|administración/);
  });

  it("otro error de timbrado sigue sin usar el aviso de timbre sin confirmar", () => {
    renderHarness();

    act(() => {
      stampOptions.onError?.(
        new ApiError("Algo falló al timbrar", 500, "INTERNAL"),
        "inv-1",
      );
    });

    const calls = toastMock.mock.calls.map(
      (call) => (call[0] as { title?: string }).title,
    );
    expect(calls).not.toContain("El PAC todavía no confirma esta factura.");
  });
});
