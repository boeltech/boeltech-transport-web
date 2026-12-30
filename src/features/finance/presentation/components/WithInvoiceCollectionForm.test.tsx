/**
 * Unit DOM — formulario «Registrar cobro» con factura (idempotency, excess, chain, saldo).
 */
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

import { ApiError } from "@shared/api/interceptors/error-handler";
import type { UserRole } from "@shared/constants/roles";
import { financeCopy } from "../copy";

import { UNCONFIRMED_REQUEST_COPY } from "@shared/api/sendOnce";
import type { PueInvoice } from "../utils/pueCollectionTerm";
import { WithInvoiceCollectionForm } from "./WithInvoiceCollectionForm";
import { registerCollectionCopy } from "../copy/registerCollectionCopy";

Element.prototype.hasPointerCapture ??= () => false;

const copy = registerCollectionCopy;
const CLIENT_ID = "client-cobro";
const chainCopy = financeCopy.cobros.chainRepair;

const {
  pageState,
  useOpenPpdInvoicesMock,
  useRegisterFinancePaymentMock,
  useClientMock,
  toastMock,
  mutateMock,
  refetchMock,
} = vi.hoisted(() => ({
  pageState: {
    role: "accountant" as UserRole,
  },
  useOpenPpdInvoicesMock: vi.fn(),
  useRegisterFinancePaymentMock: vi.fn(),
  useClientMock: vi.fn(),
  toastMock: vi.fn(),
  mutateMock: vi.fn(),
  refetchMock: vi.fn(),
}));

vi.mock("@shared/permissions", async () => {
  const actual = await vi.importActual<typeof import("@shared/permissions")>(
    "@shared/permissions",
  );
  return {
    ...actual,
    usePermissions: () => ({
      hasPermission: () => true,
      isLoading: false,
      isAuthenticated: true,
      role: pageState.role,
      can: () => true,
      hasRole: () => true,
    }),
    useRole: () => pageState.role,
  };
});

vi.mock("@features/auth", () => ({
  useAuth: () => ({
    user: { id: "u-1", role: pageState.role, tenantId: "t-1" },
    isAuthenticated: true,
    isLoading: false,
  }),
}));

vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return {
    ...actual,
    useToast: () => ({ toast: toastMock }),
    useQueryErrorToast: vi.fn(),
    useUnsavedChangesGuard: () => ({
      blocker: { state: "unblocked" },
      allowLeave: vi.fn(),
      resetAllowLeave: vi.fn(),
      isBlocked: false,
    }),
  };
});

vi.mock("@features/clients/application", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@features/clients/application")>();
  return {
    ...actual,
    useClient: (...args: unknown[]) => useClientMock(...args),
  };
});

vi.mock("@features/catalogs", () => ({
  useFormaPagoLabel: () => ({
    label: "03 - Transferencia electrónica",
    isLoading: false,
  }),
}));

vi.mock("@features/catalogs/presentation/components", () => ({
  FormaPagoSelect: ({
    value,
    onValueChange,
    triggerId,
    excludeCodes,
  }: {
    value?: string;
    onValueChange?: (v: string) => void;
    triggerId?: string;
    excludeCodes?: readonly string[];
  }) => (
    <select
      id={triggerId}
      data-testid="forma-pago"
      data-excluded={excludeCodes?.join()}
      value={value ?? ""}
      onChange={(e) => onValueChange?.(e.target.value)}
    >
      <option value="03">Transferencia</option>
      <option value="01">Efectivo</option>
      <option value="99">Por definir</option>
    </select>
  ),
}));

vi.mock("@features/finance/application", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@features/finance/application")>();
  return {
    ...actual,
    useOpenPpdInvoices: (...args: unknown[]) => useOpenPpdInvoicesMock(...args),
    useRegisterFinancePayment: (
      ...args: Parameters<typeof actual.useRegisterFinancePayment>
    ) => useRegisterFinancePaymentMock(...args),
  };
});

function invoicesData(overrides?: {
  balanceDue?: number;
  second?: boolean;
}) {
  const inv1 = {
    id: "inv-1",
    serie: "A",
    folio: 100,
    issuedAt: "2026-10-01T08:00:00.000Z",
    receiverRfc: "XAXX010101000",
    receiverName: "Cliente Cobro",
    balanceDue: overrides?.balanceDue ?? 5000,
    total: 5000,
    totalPaid: 0,
    tripCodes: ["V-001"],
    paymentMethod: "PPD",
    status: "stamped" as const,
    dispatchSentAt: null,
  };
  const inv2 = {
    id: "inv-2",
    serie: "A",
    folio: 101,
    issuedAt: "2026-10-02T08:00:00.000Z",
    receiverRfc: "XAXX010101000",
    receiverName: "Cliente Cobro",
    balanceDue: 3000,
    total: 3000,
    totalPaid: 0,
    tripCodes: ["V-002"],
    paymentMethod: "PPD",
    status: "stamped" as const,
    dispatchSentAt: null,
  };
  const data = overrides?.second === false ? [inv1] : [inv1, inv2];
  return {
    data,
    meta: { total: data.length, page: 1, limit: 500, totalPages: 1 },
  };
}

function renderForm(options?: {
  premarkedInvoiceIds?: readonly string[];
  clientId?: string;
}) {
  const router = createMemoryRouter(
    [
      {
        path: "/finance/collections/new",
        element: (
          <WithInvoiceCollectionForm
            clientId={options?.clientId ?? CLIENT_ID}
            from="/finance/cobros"
            premarkedInvoiceIds={options?.premarkedInvoiceIds}
          />
        ),
      },
      {
        path: "/finance/cobros",
        element: <div data-testid="cobros-list">cobros</div>,
      },
    ],
    { initialEntries: ["/finance/collections/new"] },
  );
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return {
    router,
    ...render(
      <QueryClientProvider client={qc}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    ),
  };
}

async function typeAmount(
  user: ReturnType<typeof userEvent.setup>,
  value: string,
) {
  const amountInput = screen.getByRole("textbox", {
    name: new RegExp(copy.amount.replace(/[()]/g, "\\$&")),
  });
  await user.clear(amountInput);
  await user.type(amountInput, value);
  amountInput.blur();
  return amountInput;
}

describe("WithInvoiceCollectionForm", () => {
  beforeEach(() => {
    pageState.role = "accountant";
    toastMock.mockReset();
    mutateMock.mockReset();
    refetchMock.mockReset();
    useOpenPpdInvoicesMock.mockReset();
    useRegisterFinancePaymentMock.mockReset();
    useClientMock.mockReset();

    useClientMock.mockReturnValue({
      data: {
        id: CLIENT_ID,
        legalName: "Cliente Cobro SA",
        tradeName: "Cliente Cobro",
        taxId: "XAXX010101000",
      },
      isLoading: false,
      isError: false,
    });

    useOpenPpdInvoicesMock.mockReturnValue({
      data: invoicesData(),
      isLoading: false,
      isError: false,
      dataUpdatedAt: Date.now(),
      refetch: refetchMock,
    });

    useRegisterFinancePaymentMock.mockImplementation(() => ({
      mutate: mutateMock,
      isPending: false,
      isError: false,
    }));
  });

  it("aside usa semántica de elegidos (no AR del cliente)", async () => {
    renderForm();
    await screen.findByRole("heading", { name: copy.title });
    expect(
      screen.getByRole("heading", { name: copy.balanceCard.title }),
    ).toBeInTheDocument();
    expect(screen.getByText(copy.balanceCard.dueToday)).toBeInTheDocument();
    expect(screen.queryByText("Saldo del cliente")).not.toBeInTheDocument();
    expect(screen.queryByText("Por cobrar hoy")).not.toBeInTheDocument();
    expect(screen.queryByText("Abierto del cliente")).not.toBeInTheDocument();
  });

  it("envía idempotencyKey estable en el payload de register payment", async () => {
    const user = userEvent.setup();
    renderForm({ premarkedInvoiceIds: ["inv-1"] });
    await screen.findByRole("heading", { name: copy.title });

    await typeAmount(user, "1000");

    await user.click(
      await screen.findByRole("button", { name: /Registrar \$1,000\.00/ }),
    );

    await waitFor(() => {
      expect(mutateMock).toHaveBeenCalled();
    });

    const payload = mutateMock.mock.calls[0]?.[0] as {
      idempotencyKey?: string;
      amount: number;
      allocations: { ingressInvoiceId: string; amount: number }[];
    };
    expect(payload.amount).toBe(1000);
    expect(payload.idempotencyKey).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
    expect(payload.allocations).toEqual([
      { ingressInvoiceId: "inv-1", amount: 1000 },
    ]);
  });

  it("HS-52: «99» no se ofrece ni se registra; pide la forma real", async () => {
    const user = userEvent.setup();
    renderForm({ premarkedInvoiceIds: ["inv-1"] });
    const form = await screen.findByTestId("forma-pago");
    expect(form).toHaveAttribute("data-excluded", "99");

    await typeAmount(user, "1000");
    await user.selectOptions(form, "99");
    await user.click(
      await screen.findByRole("button", { name: /Registrar \$1,000\.00/ }),
    );
    expect(
      (await screen.findAllByText(copy.validation.paymentFormRequired)).length,
    ).toBeGreaterThan(0);
    expect(mutateMock).not.toHaveBeenCalled();
  });

  it("excedente (monto > saldo elegidos) muestra Alert y no envía", async () => {
    const user = userEvent.setup();
    renderForm({ premarkedInvoiceIds: ["inv-1", "inv-2"] });
    await screen.findByRole("heading", { name: copy.title });

    // Saldo elegidos = 8,000; monto 10,000 → excedente live.
    await typeAmount(user, "10000");

    const excessText = copy.excessAlert("$2,000.00", "$8,000.00");
    expect(await screen.findByText(excessText)).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: /Registrar \$10,000\.00/ }),
    );

    expect(mutateMock).not.toHaveBeenCalled();
    expect(screen.getByText(excessText)).toBeInTheDocument();
  });

  it("unallocated: no envía si el reparto no cuadra con el monto", async () => {
    const user = userEvent.setup();
    renderForm({ premarkedInvoiceIds: ["inv-1", "inv-2"] });
    await screen.findByRole("heading", { name: copy.title });

    await typeAmount(user, "5000");

    const abono1 = await screen.findByLabelText("Abono a A-100");
    await waitFor(() => {
      expect(
        String(
          abono1.getAttribute("value") ?? (abono1 as HTMLInputElement).value,
        ),
      ).not.toBe("");
    });

    await user.clear(abono1);
    await user.type(abono1, "1000");
    abono1.blur();

    // Forzar que el segundo abono quede en 0 → unallocated = 4000.
    const abono2 = screen.getByLabelText("Abono a A-101");
    await user.clear(abono2);
    await user.type(abono2, "0");
    abono2.blur();

    await user.click(
      screen.getByRole("button", { name: /Registrar \$5,000\.00/ }),
    );

    expect(mutateMock).not.toHaveBeenCalled();
    expect(
      await screen.findByText(copy.validation.unallocatedShort("$4,000.00")),
    ).toBeInTheDocument();
  });

  it("manda 12:00 por omisión y, si la hora es futura, muestra el motivo en el campo Hora", async () => {
    const user = userEvent.setup();
    const message = "La hora del pago no puede ser posterior a la hora actual.";
    useRegisterFinancePaymentMock.mockImplementation(() => ({
      mutate: (payload: unknown, opts?: { onError?: (err: Error) => void }) => {
        mutateMock(payload);
        opts?.onError?.(new ApiError(message, 422, "PAYMENT_TIME_IN_FUTURE"));
      },
      isPending: false,
      isError: false,
    }));

    renderForm({ premarkedInvoiceIds: ["inv-1"] });
    await screen.findByRole("heading", { name: copy.title });
    await typeAmount(user, "1000");
    await user.click(
      await screen.findByRole("button", { name: /Registrar \$1,000\.00/ }),
    );

    expect(mutateMock).toHaveBeenCalledWith(
      expect.objectContaining({ paymentTime: "12:00:00" }),
    );
    expect((await screen.findAllByText(message)).length).toBeGreaterThan(0);
    expect(screen.getByLabelText(copy.paymentTime)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("chain-repair reutiliza la misma idempotencyKey", async () => {
    const user = userEvent.setup();
    useRegisterFinancePaymentMock.mockImplementation(() => ({
      mutate: (
        payload: unknown,
        opts?: { onError?: (err: Error) => void },
      ) => {
        mutateMock(payload);
        const call = mutateMock.mock.calls.length;
        if (call === 1) {
          opts?.onError?.(
            new ApiError("Reorder", 409, "CHAIN_REORDER_REQUIRED", {
              repair_plan: {
                invoices: [{ serie: "A", folio: 100 }],
              },
              replacement_count: 2,
            }),
          );
        }
      },
      isPending: false,
      isError: false,
    }));

    renderForm({ premarkedInvoiceIds: ["inv-1"] });
    await screen.findByRole("heading", { name: copy.title });
    await typeAmount(user, "1000");

    await user.click(
      await screen.findByRole("button", { name: /Registrar \$1,000\.00/ }),
    );

    expect(await screen.findByText(chainCopy.title)).toBeInTheDocument();
    expect(
      screen.getByText(/Se van a sustituir 2 comprobantes de pago/),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole("button", { name: chainCopy.confirm }),
    );

    await waitFor(() => {
      expect(mutateMock).toHaveBeenCalledTimes(2);
    });

    const first = mutateMock.mock.calls[0]?.[0] as {
      idempotencyKey: string;
      confirmChainRepair?: boolean;
    };
    const second = mutateMock.mock.calls[1]?.[0] as {
      idempotencyKey: string;
      confirmChainRepair?: boolean;
    };
    expect(first.confirmChainRepair).toBeUndefined();
    expect(second.confirmChainRepair).toBe(true);
    expect(second.idempotencyKey).toBe(first.idempotencyKey);
  });

  describe("cobro repetido (HS-50)", () => {
    const dup = copy.duplicatePayment;
    const duplicateError = (...ids: string[]) =>
      new ApiError("Ya hay un cobro igual", 409, "PAYMENT_POSSIBLE_DUPLICATE", {
        duplicate_payment_ids: ids,
        total: ids.length,
        payments: ids.map((id) => ({
          id,
          invoices: [{ invoice_id: "inv-1", label: "A-100", amount: 1000 }],
          currency: "MXN",
          payment_date: "2026-11-12",
          payment_form: "03",
          payment_form_name: "Transferencia",
          reference: null,
          created_by_name: null,
          created_at: "2026-11-12T19:11:00.000Z",
        })),
      });
    type Sent = {
      idempotencyKey: string;
      confirmedDuplicatePaymentIds?: string[];
      confirmChainRepair?: boolean;
    };
    const sent = (n: number) => mutateMock.mock.calls[n]?.[0] as Sent;

    /** Cada envío consume una respuesta; sin error, queda en curso. */
    async function submitWith(...responses: (Error | null)[]) {
      const user = userEvent.setup();
      useRegisterFinancePaymentMock.mockImplementation(() => ({
        mutate: (payload: unknown, opts?: { onError?: (e: Error) => void }) => {
          mutateMock(payload);
          const error = responses[mutateMock.mock.calls.length - 1];
          if (error) opts?.onError?.(error);
        },
        isPending: false,
        isError: false,
      }));
      renderForm({ premarkedInvoiceIds: ["inv-1"] });
      await screen.findByRole("heading", { name: copy.title });
      await user.type(screen.getByLabelText(copy.reference), "SPEI 1");
      await typeAmount(user, "1000");
      await user.click(
        await screen.findByRole("button", { name: /Registrar \$1,000\.00/ }),
      );
      return user;
    }

    it("«Volver y revisar» conserva lo capturado y no confirma nada", async () => {
      const user = await submitWith(duplicateError("p-1"), null);
      await user.click(await screen.findByRole("button", { name: dup.back }));

      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(screen.getByLabelText(copy.reference)).toHaveValue("SPEI 1");
      const submit = screen.getByRole("button", { name: /Registrar \$1,000\.00/ });
      await waitFor(() => expect(submit).toHaveFocus());

      await user.click(submit);
      expect(mutateMock).toHaveBeenCalledTimes(2);
      expect(sent(1).confirmedDuplicatePaymentIds).toBeUndefined();
      expect(sent(1).idempotencyKey).toBe(sent(0).idempotencyKey);
    });

    it("«Registrar otro cobro» reenvía lo mismo, con la misma llave, una sola vez", async () => {
      const user = await submitWith(duplicateError("p-1", "p-2"), null);
      const confirm = await screen.findByRole("button", { name: dup.confirm });
      await user.dblClick(confirm);

      expect(mutateMock).toHaveBeenCalledTimes(2);
      expect(sent(1)).toEqual({
        ...sent(0),
        confirmedDuplicatePaymentIds: ["p-1", "p-2"],
      });
    });

    it("si entra otro igual, vuelve a preguntar con la lista completa", async () => {
      const user = await submitWith(
        duplicateError("p-1"),
        duplicateError("p-2", "p-1"),
        null,
      );
      await user.click(await screen.findByRole("button", { name: dup.confirm }));
      expect(await screen.findByText(dup.title(2))).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: dup.confirm }));
      expect(sent(2).confirmedDuplicatePaymentIds).toEqual(["p-2", "p-1"]);
    });

    it("después pide actualizar comprobantes y conserva la primera confirmación", async () => {
      const chain = new ApiError("Reorder", 409, "CHAIN_REORDER_REQUIRED", {});
      const user = await submitWith(
        duplicateError("p-1"),
        chain,
        duplicateError("p-2", "p-1"),
      );
      await user.click(await screen.findByRole("button", { name: dup.confirm }));
      expect(await screen.findByText(chainCopy.title)).toBeInTheDocument();
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: chainCopy.confirm }));
      expect(sent(2)).toMatchObject({
        confirmChainRepair: true,
        confirmedDuplicatePaymentIds: ["p-1"],
        idempotencyKey: sent(0).idempotencyKey,
      });
      // Nunca dos avisos abiertos.
      expect(await screen.findByText(dup.title(2))).toBeInTheDocument();
      expect(screen.queryByText(chainCopy.title)).not.toBeInTheDocument();
    });

    it("con otro error cierra el aviso y lo informa en el formulario", async () => {
      const user = await submitWith(
        duplicateError("p-1"),
        new ApiError("Exceeds", 422, "ALLOCATION_EXCEEDS_BALANCE"),
      );
      await user.click(await screen.findByRole("button", { name: dup.confirm }));
      expect(await screen.findByText(copy.balanceChangedAlert)).toBeInTheDocument();
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    });
  });

  it("ALLOCATION_EXCEEDS_BALANCE muestra alert y refetch open-ppd", async () => {
    const user = userEvent.setup();
    useRegisterFinancePaymentMock.mockImplementation(() => ({
      mutate: (
        _payload: unknown,
        opts?: { onError?: (err: Error) => void },
      ) => {
        mutateMock(_payload);
        opts?.onError?.(
          new ApiError(
            "Allocation exceeds",
            422,
            "ALLOCATION_EXCEEDS_BALANCE",
          ),
        );
      },
      isPending: false,
      isError: false,
    }));

    renderForm({ premarkedInvoiceIds: ["inv-1"] });
    await screen.findByRole("heading", { name: copy.title });
    await typeAmount(user, "1000");

    await user.click(
      await screen.findByRole("button", { name: /Registrar \$1,000\.00/ }),
    );

    expect(
      await screen.findByText(copy.balanceChangedAlert),
    ).toBeInTheDocument();
    expect(refetchMock).toHaveBeenCalled();
    expect(toastMock).not.toHaveBeenCalledWith(
      expect.objectContaining({ variant: "error" }),
    );
  });

  it("refetch (dataUpdatedAt) no borra abonos editados", async () => {
    const user = userEvent.setup();
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    function Harness() {
      const [dataUpdatedAt, setDataUpdatedAt] = useState(1_000);
      useOpenPpdInvoicesMock.mockReturnValue({
        data: invoicesData({ second: false }),
        isLoading: false,
        isError: false,
        dataUpdatedAt,
        refetch: refetchMock,
      });
      return (
        <>
          <button
            type="button"
            data-testid="simulate-refetch"
            onClick={() => setDataUpdatedAt((t) => t + 1)}
          >
            refetch
          </button>
          <WithInvoiceCollectionForm
            clientId={CLIENT_ID}
            from="/finance/cobros"
            premarkedInvoiceIds={["inv-1"]}
          />
        </>
      );
    }

    const router = createMemoryRouter(
      [{ path: "/", element: <Harness /> }],
      { initialEntries: ["/"] },
    );

    render(
      <QueryClientProvider client={qc}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    await screen.findByRole("heading", { name: copy.title });
    await typeAmount(user, "2000");

    const abono = await screen.findByLabelText("Abono a A-100");
    await waitFor(() => {
      expect(
        String(
          abono.getAttribute("value") ?? (abono as HTMLInputElement).value,
        ),
      ).toMatch(/2[,.]?000/);
    });

    await user.clear(abono);
    await user.type(abono, "1500");
    abono.blur();

    await waitFor(() => {
      expect(
        String(
          abono.getAttribute("value") ?? (abono as HTMLInputElement).value,
        ),
      ).toMatch(/1[,.]?500/);
    });

    await user.click(screen.getByTestId("simulate-refetch"));

    await waitFor(() => {
      const after = screen.getByLabelText("Abono a A-100");
      expect(
        String(
          after.getAttribute("value") ?? (after as HTMLInputElement).value,
        ),
      ).toMatch(/1[,.]?500/);
    });
    expect(
      screen.getByRole("button", { name: copy.resetSuggest }),
    ).toBeInTheDocument();
  });

  // Pedido 2026-12-07-cobro-fecha-emision-y-conform-facturacion (Q1 = solo PPD · Q2 = día CDMX).
  describe("cobro con fecha anterior a la emisión", () => {
    it("bloquea en línea si la fecha es anterior a la emisión más reciente y nombra la factura", async () => {
      const user = userEvent.setup();
      const data = invoicesData();
      // Emisión posterior a hoy: la fecha por omisión (hoy) queda antes.
      data.data[1] = { ...data.data[1]!, issuedAt: "2099-01-01T18:00:00.000Z" };
      useOpenPpdInvoicesMock.mockReturnValue({
        data,
        isLoading: false,
        isError: false,
        dataUpdatedAt: Date.now(),
        refetch: refetchMock,
      });

      renderForm({ premarkedInvoiceIds: ["inv-1", "inv-2"] });
      await screen.findByRole("heading", { name: copy.title });
      await typeAmount(user, "8000");

      await user.click(
        await screen.findByRole("button", { name: /Registrar \$8,000\.00/ }),
      );

      expect(mutateMock).not.toHaveBeenCalled();
      expect(
        (
          await screen.findAllByText(
            /La fecha del cobro no puede ser anterior a la emisión de la factura A-101 \(01 ene\.? 2099\)\./,
          )
        ).length,
      ).toBeGreaterThan(0);
    });

    it("PAYMENT_DATE_BEFORE_ISSUANCE de la API va al campo Fecha, sin toast de error", async () => {
      const user = userEvent.setup();
      const apiMessage =
        "La fecha del cobro no puede ser anterior a la emisión de la factura A-100 (01 oct 2026).";
      useRegisterFinancePaymentMock.mockImplementation(() => ({
        mutate: (
          payload: unknown,
          opts?: { onError?: (err: Error) => void },
        ) => {
          mutateMock(payload);
          opts?.onError?.(
            new ApiError(apiMessage, 422, "PAYMENT_DATE_BEFORE_ISSUANCE", {
              payment_date: apiMessage,
            }),
          );
        },
        isPending: false,
        isError: false,
      }));

      renderForm({ premarkedInvoiceIds: ["inv-1"] });
      await screen.findByRole("heading", { name: copy.title });
      await typeAmount(user, "1000");

      await user.click(
        await screen.findByRole("button", { name: /Registrar \$1,000\.00/ }),
      );

      expect((await screen.findAllByText(apiMessage)).length).toBeGreaterThan(0);
      expect(toastMock).not.toHaveBeenCalledWith(
        expect.objectContaining({ variant: "error" }),
      );
    });
  });
});

describe("WithInvoiceCollectionForm · factura de contado (HS-51)", () => {
  beforeEach(() => {
    pageState.role = "accountant";
    toastMock.mockReset();
    mutateMock.mockReset();
    refetchMock.mockReset();
    useOpenPpdInvoicesMock.mockReset();
    useRegisterFinancePaymentMock.mockReset();
    useClientMock.mockReset();

    useClientMock.mockReturnValue({
      data: {
        id: CLIENT_ID,
        legalName: "Cliente Cobro SA",
        tradeName: "Cliente Cobro",
        taxId: "XAXX010101000",
      },
      isLoading: false,
      isError: false,
    });

    useOpenPpdInvoicesMock.mockReturnValue({
      data: invoicesData(),
      isLoading: false,
      isError: false,
      dataUpdatedAt: Date.now(),
      refetch: refetchMock,
    });

    useRegisterFinancePaymentMock.mockImplementation(() => ({
      mutate: mutateMock,
      isPending: false,
      isError: false,
    }));
  });

  const reloadMock = vi.fn();
  const DEADLINE = "2026-11-30";
  const pue = (over: Partial<PueInvoice> = {}): PueInvoice => ({
    id: "pue-1",
    serie: "F",
    folio: 1214,
    issuedAt: "2026-11-11T18:00:00.000Z",
    receiverRfc: "CBA010520QX1",
    receiverName: "Cementos Bajío SA de CV",
    paymentForm: "03",
    paymentMethod: "PUE",
    total: 3480,
    totalPaid: 0,
    balanceDue: 3480,
    pueCollection: { phase: "in_term", deadline: "2099-12-31" },
    ...over,
  });
  const closed = (over: Partial<PueInvoice> = {}) =>
    pue({
      pueCollection: { phase: "overdue_unpaid", deadline: DEADLINE },
      ...over,
    });

  function renderPue(invoice: PueInvoice) {
    reloadMock.mockReset();
    const router = createMemoryRouter(
      [
        {
          path: "/finance/collections/new",
          element: (
            <WithInvoiceCollectionForm
              premarkedInvoiceIds={[invoice.id]}
              pueInvoice={invoice}
              onReloadPueInvoice={reloadMock}
            />
          ),
        },
        { path: "/invoices/:id", element: <div data-testid="detalle" /> },
      ],
      { initialEntries: ["/finance/collections/new"] },
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    return router;
  }

  const submit = () =>
    screen.findByRole("button", { name: /Registrar \$3,480\.00 en 1 factura/ });

  const failWith = (err: Error) =>
    useRegisterFinancePaymentMock.mockImplementation(() => ({
      mutate: (payload: unknown, opts?: { onError?: (e: Error) => void }) => {
        mutateMock(payload);
        opts?.onError?.(err);
      },
      isPending: false,
      isError: false,
    }));

  it("en plazo: cobra el saldo completo con la forma de la factura, sin pedir la lista a crédito", async () => {
    const user = userEvent.setup();
    renderPue(pue());

    const amount = screen.getByRole("textbox", { name: copy.amount });
    expect(amount).toHaveValue("3,480.00");
    expect(amount).toHaveAttribute("readonly");
    expect(amount).toBeEnabled();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.getByText(copy.pue.coverageSubtitle)).toBeInTheDocument();
    expect(screen.getByText(copy.effects.noRep)).toBeInTheDocument();
    expect(screen.getByText("F-1214 queda saldada")).toBeInTheDocument();
    expect(screen.queryByText(copy.paymentTimeHint)).not.toBeInTheDocument();
    expect(useOpenPpdInvoicesMock).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: false }),
    );

    await user.click(await submit());
    expect(mutateMock.mock.calls[0]?.[0]).toMatchObject({
      receiverRfc: "CBA010520QX1",
      amount: 3480,
      paymentForm: "03",
      allocations: [{ ingressInvoiceId: "pue-1", amount: 3480 }],
    });
  });

  it("otra forma de pago: no deja registrar, oculta «Al registrar» y lleva a sustituir", async () => {
    const user = userEvent.setup();
    pageState.role = "admin";
    const router = renderPue(pue());
    await user.selectOptions(screen.getByTestId("forma-pago"), "01");

    expect(
      screen.getByText(copy.pue.paymentForm.mismatchTitle),
    ).toBeInTheDocument();
    expect(await submit()).toBeDisabled();
    expect(screen.queryByText(copy.zoneEffects)).not.toBeInTheDocument();

    await user.click(
      screen.getByRole("link", { name: copy.pue.paymentForm.substitute }),
    );
    expect(router.state.location.pathname).toBe("/invoices/pue-1");
    expect(router.state.location.state).toMatchObject({
      openSubstituteRealForm: true,
    });
  });

  it("«99» con el mes cerrado: explica qué hacer y al contador no le da el enlace", async () => {
    renderPue(closed({ paymentForm: "99" }));

    expect(
      screen.getByText(copy.pue.paymentForm.undefinedBody("30 nov", true)),
    ).toBeInTheDocument();
    expect(
      screen.getByText(copy.pue.paymentForm.askAdmin),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: copy.pue.paymentForm.substitute }),
    ).not.toBeInTheDocument();
    expect(await submit()).toBeDisabled();
  });

  it("mes cerrado: la fecha empieza vacía y es obligatoria", async () => {
    const user = userEvent.setup();
    renderPue(closed());
    expect(
      screen.getByText(copy.pue.paymentDateHint("30 nov 2026")),
    ).toBeInTheDocument();

    await user.click(await submit());
    expect(
      (await screen.findAllByText(copy.validation.paymentDateRequired)).length,
    ).toBeGreaterThan(0);
    expect(mutateMock).not.toHaveBeenCalled();
  });

  it.each([
    ["paymentDate", "PUE_PAYMENT_DATE_AFTER_DEADLINE", "payment_date"],
    ["reference", "PUE_LATE_REFERENCE_REQUIRED", "reference"],
    ["paymentForm", "PUE_PAYMENT_FORM_MISMATCH", "payment_form"],
  ])("muestra en %s el error %s de la API", async (field, code, key) => {
    const user = userEvent.setup();
    failWith(new ApiError("general", 422, code, { [key]: "motivo del campo" }));
    renderPue(pue());
    await user.click(await submit());

    expect(document.getElementById(`${field}-error`)).toHaveTextContent(
      "motivo del campo",
    );
    expect(toastMock).not.toHaveBeenCalled();
    expect(reloadMock).toHaveBeenCalled();
  });

  it("si el saldo cambió, avisa y vuelve a leer la factura", async () => {
    const user = userEvent.setup();
    failWith(new ApiError("saldo", 422, "PUE_FULL_BALANCE_REQUIRED"));
    renderPue(pue());
    await user.click(await submit());
    expect(
      await screen.findByText(copy.balanceChangedAlert),
    ).toBeInTheDocument();
    expect(reloadMock).toHaveBeenCalled();
    expect(refetchMock).not.toHaveBeenCalled();
  });

  it("al registrar no agrega la factura a «Cobros de hoy» ni habla del complemento", () => {
    sessionStorage.clear();
    type Options = { onSuccess: (d: unknown, v: unknown) => void };
    let options: Options | undefined;
    useRegisterFinancePaymentMock.mockImplementation((o: Options) => {
      options = o;
      return {
        mutate: (payload: unknown) => {
          options?.onSuccess({ id: "p-1", repStatus: "not_required" }, payload);
        },
        isPending: false,
        isError: false,
      };
    });
    renderPue(pue());
    fireEvent.submit(document.querySelector("form")!);
    return waitFor(() => {
      expect(toastMock).toHaveBeenCalledWith({
        title: copy.toast.successTitle,
        description: "$3,480.00 en F-1214.",
      });
      expect(sessionStorage.length).toBe(0);
    });
  });

  it("sin respuesta del servidor no afirma que el cobro no se registró (HS-49)", async () => {
    const user = userEvent.setup();
    failWith(new ApiError("Sin conexión", 0, "NETWORK_ERROR"));
    renderPue(pue());
    await user.click(await submit());
    expect(toastMock).toHaveBeenCalledWith({
      variant: "error",
      ...UNCONFIRMED_REQUEST_COPY,
    });
  });
});
