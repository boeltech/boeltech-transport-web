/**
 * QA E6 · pedido 2026-11-25-consola-hoy-y-cobranza — riesgos de dinero de la hoja Registrar pago que la suite
 * del BLD no cubría: fecha futura (F3-4A), doble envío / reintento con la misma clave de idempotencia (F3-3A),
 * clave nueva por apertura, envío bloqueado mientras hay uno en curso y relectura de cobros tras una carrera (409).
 * BLD F5: D-3 (copy y relectura con 409 IDEMPOTENCY_KEY_REUSED sin regenerar la clave) y copy del 422 de D-1.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import type { PlatformCollectionRow } from "../../domain/collections";
import type { PlatformAccountSubscription } from "../../domain/accounts";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { OpsRegisterPaymentSheet } from "./OpsRegisterPaymentSheet";
import { todayMexicoCity } from "./registerPaymentForm";
import { opsRegisterPaymentCopy as copy } from "./opsCollectionsCopy";

const mocks = vi.hoisted(() => ({
  invoices: vi.fn(),
  account: vi.fn(),
  mutate: vi.fn(),
  refetch: vi.fn(),
  pending: { value: false },
  toast: vi.fn(),
  mutationOptions: null as null | { onSuccess?: (r: unknown) => void; onError?: (e: unknown) => void },
}));

vi.mock("../../application/hooks/usePlatformCollections", () => ({
  useAccountPaymentPreview: () => ({ data: undefined, isPlaceholderData: false }),
  usePlatformAccountOpenInvoices: (...a: unknown[]) => mocks.invoices(...a),
  useRecordAccountPayment: (opts: { onSuccess?: (r: unknown) => void; onError?: (e: unknown) => void }) => {
    mocks.mutationOptions = opts;
    return { mutate: mocks.mutate, isPending: mocks.pending.value };
  },
}));
vi.mock("../../application/hooks/usePlatformAccounts", () => ({
  usePlatformAccount: (...a: unknown[]) => mocks.account(...a),
}));
vi.mock("@shared/hooks", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@shared/hooks")>();
  return { ...actual, useToast: () => ({ toast: mocks.toast }) };
});

const ROW = {
  id: "inv-a",
  tenantId: "t-tx",
  periodKey: "2026-09",
  status: "open",
  totalCents: 612000,
  amountDueCents: 612000,
  dueDate: "2026-10-15T06:00:00.000Z",
  daysOverdue: 34,
  folio: "TLX-2609-0031",
  account: { id: "acc-1", name: "Logística Altiplano" },
  productCode: "tlamx",
} as unknown as PlatformCollectionRow;

function setData() {
  mocks.invoices.mockReturnValue({
    data: { data: [ROW], pagination: { page: 1, limit: 100, total: 1, totalPages: 1 } },
    isLoading: false,
    isError: false,
    refetch: mocks.refetch,
  });
  mocks.account.mockReturnValue({
    data: {
      id: "acc-1",
      displayName: "Logística Altiplano",
      rfc: "LAL120505QW3",
      subscriptions: [
        { id: "t-tx", productCode: "tlamx", accessStatus: "active", activeUsers: 3, suspendReasonCode: null },
      ] as unknown as PlatformAccountSubscription[],
    },
  });
}

function sheet(open = true) {
  return (
    <MemoryRouter>
      <div className="platform-ops">
        <OpsRegisterPaymentSheet accountId="acc-1" accountLabel="Logística Altiplano" invoiceIds={["inv-a"]} open={open} onOpenChange={vi.fn()} />
      </div>
    </MemoryRouter>
  );
}

const submitButton = () => screen.getByTestId("ops-pay-submit");
const keyOf = (call: number) =>
  (mocks.mutate.mock.calls[call]![0] as { payload: { idempotencyKey: string } }).payload.idempotencyKey;

/** «2026-11-25» + n días (cadena de fecha, sin zona). */
function addDays(isoDate: string, n: number): string {
  const d = new Date(`${isoDate}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

describe("QA E6 · Registrar pago — fecha, doble envío e idempotencia", () => {
  beforeAll(() => {
    Element.prototype.hasPointerCapture ??= () => false;
    Element.prototype.releasePointerCapture ??= () => {};
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.pending.value = false;
    setData();
  });

  it("F3-4A: una fecha futura bloquea el envío y lo dice; el campo tope es hoy (CDMX)", async () => {
    const user = userEvent.setup();
    render(sheet());
    const date = screen.getByLabelText(copy.paidAt);
    expect(date).toHaveAttribute("max", todayMexicoCity());
    fireEvent.change(date, { target: { value: addDays(todayMexicoCity(), 1) } });
    await user.click(screen.getByLabelText(copy.methods.manual));
    await user.click(submitButton());
    expect(mocks.mutate).not.toHaveBeenCalled();
    expect(screen.getByText(copy.paidAtFuture)).toBeInTheDocument();

    // Hoy sí se acepta.
    fireEvent.change(date, { target: { value: todayMexicoCity() } });
    await user.click(submitButton());
    expect(mocks.mutate).toHaveBeenCalledTimes(1);
  });

  it("F3-3A: dos envíos de la misma apertura (doble clic o reintento tras un error) mandan la misma clave", async () => {
    const user = userEvent.setup();
    render(sheet());
    await user.click(screen.getByLabelText(copy.methods.manual));
    await user.click(submitButton());
    await user.click(submitButton());
    expect(mocks.mutate).toHaveBeenCalledTimes(2);
    expect(keyOf(0)).toMatch(/^[0-9a-f-]{36}$/);
    expect(keyOf(1)).toBe(keyOf(0));
  });

  it("F3-3A: cerrar y volver a abrir la hoja genera una clave nueva", async () => {
    const user = userEvent.setup();
    const { rerender } = render(sheet(true));
    await user.click(screen.getByLabelText(copy.methods.manual));
    await user.click(submitButton());
    rerender(sheet(false));
    rerender(sheet(true));
    await user.click(screen.getByLabelText(copy.methods.manual));
    await user.click(submitButton());
    expect(mocks.mutate).toHaveBeenCalledTimes(2);
    expect(keyOf(1)).not.toBe(keyOf(0));
  });

  it("con un envío en curso el botón queda deshabilitado y Enter no vuelve a enviar", async () => {
    mocks.pending.value = true;
    const user = userEvent.setup();
    render(sheet());
    expect(submitButton()).toBeDisabled();
    await user.click(screen.getByLabelText(copy.methods.manual));
    await user.click(submitButton());
    await user.type(screen.getByLabelText(copy.amount), "{Enter}");
    expect(mocks.mutate).not.toHaveBeenCalled();
  });

  it("409 PAYMENT_CONFLICT (otro pago ganó la carrera): avisa y vuelve a leer los cobros abiertos", async () => {
    render(sheet());
    mocks.mutationOptions!.onError!(
      new ApiError("Otro movimiento cambió estos cobros", 409, "PAYMENT_CONFLICT"),
    );
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: copy.errorTitle, description: copy.errors.PAYMENT_CONFLICT, variant: "error" }),
    );
    expect(mocks.refetch).toHaveBeenCalledTimes(1);
  });

  it("D-3 · 409 IDEMPOTENCY_KEY_REUSED: copy legible, relee los cobros y NO cambia la clave (sin pago doble)", async () => {
    const user = userEvent.setup();
    render(sheet());
    await user.click(screen.getByLabelText(copy.methods.manual));
    await user.click(submitButton());
    mocks.mutationOptions!.onError!(
      new ApiError("La clave de idempotencia ya se usó con otros cobros", 409, "IDEMPOTENCY_KEY_REUSED"),
    );
    expect(copy.errors.IDEMPOTENCY_KEY_REUSED).toBe(
      "Este pago ya se registró con otros cobros. Vuelve a abrir Registrar pago.",
    );
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: copy.errorTitle,
        description: copy.errors.IDEMPOTENCY_KEY_REUSED,
        variant: "error",
      }),
    );
    expect(mocks.refetch).toHaveBeenCalledTimes(1);

    // Un nuevo envío en la misma apertura reusa la clave: el API vuelve a responder 409, nunca un segundo pago.
    await user.click(submitButton());
    expect(mocks.mutate).toHaveBeenCalledTimes(2);
    expect(keyOf(1)).toBe(keyOf(0));
  });

  it("D-1 · 422 PAID_AT_IN_FUTURE del API se muestra con la copy de la hoja", () => {
    render(sheet());
    mocks.mutationOptions!.onError!(
      new ApiError("La fecha del pago no puede ser posterior a hoy", 422, "PAID_AT_IN_FUTURE"),
    );
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ description: copy.errors.PAID_AT_IN_FUTURE, variant: "error" }),
    );
    expect(mocks.refetch).not.toHaveBeenCalled();
  });
});
