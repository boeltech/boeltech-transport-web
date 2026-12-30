import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type {
  AdjustmentAmounts,
  AdjustmentContext,
  AdjustmentPreview,
} from "../../../domain/settlementAdjustments";
import { adjustmentCopy } from "../../copy/adjustmentCopy";
import { AdjustPaymentSheet } from "./AdjustPaymentSheet";

const getContext = vi.fn();
const preview = vi.fn();
const create = vi.fn();
const toast = vi.fn();

vi.mock("../../../infrastructure/settlementsApi", () => ({
  settlementsApi: {
    getAdjustmentContext: (...args: unknown[]) => getContext(...args),
    previewAdjustment: (...args: unknown[]) => preview(...args),
    createAdjustment: (...args: unknown[]) => create(...args),
  },
}));
vi.mock("@features/notifications/infrastructure", () => ({
  notificationsApi: { getUnreadCount: vi.fn().mockResolvedValue(0) },
}));
vi.mock("@shared/hooks", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/hooks")>()),
  useToast: () => ({ toast }),
}));

const context: AdjustmentContext = {
  settlement: {
    id: "set-1",
    settlementNumber: "LIQ-202611-0004",
    periodStart: "2026-11-23",
    periodEnd: "2026-11-29",
    netAmount: 3000,
  },
  baselineRevision: "rev-1",
  currentNet: 3000,
  lines: [
    {
      itemId: "sueldo",
      itemType: "base_salary",
      concept: "Sueldo base",
      tripId: null,
      tripCode: null,
      isDeduction: false,
      originalAmount: 3000,
      currentAmount: 3000,
      editable: true,
      lockedReason: null,
    },
  ],
  adjustments: [],
  inProcess: null,
  overpayBalance: 0,
  deductionNotice: { code: "employee_110_I", version: "v1" },
  nextCut: { available: true, reason: null },
};

function answer(amounts: AdjustmentAmounts): AdjustmentPreview {
  const corrected = amounts.lines[0]?.correctedAmount ?? 3000;
  return {
    delta: corrected - 3000,
    correctedNet: corrected,
    offsetAmount: 0,
    resolution: amounts.resolution,
    deductionPlan: [],
    otherOpenBalances: { count: 0, total: 0 },
    startsInLaterCut: false,
  };
}

function renderSheet() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AdjustPaymentSheet
          original={{ id: "set-1", settlementNumber: "LIQ-202611-0004" }}
          operatorName="Rosa Méndez"
          onClose={onClose}
        />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { onClose };
}

const salary = () => screen.findByLabelText(/Debió ser.*Sueldo base/);
const write = async (value: string) => {
  const input = await salary();
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
};
const result = () => screen.getByTestId("adjust-payment-result");
const send = () => screen.getByRole("button", { name: adjustmentCopy.footer.submit });
const fillReason = () =>
  fireEvent.change(screen.getByLabelText(/3\. Motivo/), {
    target: { value: "Se capturó mal el sueldo" },
  });

async function readyOwed() {
  await write("3400");
  fillReason();
  await waitFor(() => expect(result()).toHaveTextContent("Le faltaron $400.00 a Rosa"));
}

const conflict = (code: string) => new ApiError(`Mensaje ${code}`, 409, code);

describe("AdjustPaymentSheet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getContext.mockResolvedValue(context);
    preview.mockImplementation((_id: string, amounts: AdjustmentAmounts) =>
      Promise.resolve(answer(amounts)),
    );
  });

  it("de más: aviso legal a la vista, «Completo» sin preseleccionar y aviso visto al enviar", async () => {
    create.mockResolvedValue({ status: "pending_approval", settlementNumber: "LIQ-9" });
    renderSheet();
    await write("1800");

    const notice = await screen.findByTestId("deduction-notice");
    expect(notice).toHaveTextContent("Ley Federal del Trabajo (art. 110, fracción I)");
    expect(notice.closest("details, [role='tooltip']")).toBeNull();
    expect(within(notice).queryByRole("button")).toBeNull();
    expect(screen.getByRole("radio", { name: /En partes/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /Todo en su siguiente corte/ })).not.toBeChecked();

    fillReason();
    await waitFor(() => expect(result()).toHaveTextContent("$1,200.00 de más"));
    fireEvent.click(send());
    expect(await screen.findByText(adjustmentCopy.errors.cap)).toBeInTheDocument();
    expect(create).not.toHaveBeenCalled();

    const cap = screen.getByLabelText(adjustmentCopy.deduct.cap);
    fireEvent.focus(cap);
    fireEvent.change(cap, { target: { value: "500" } });
    fireEvent.blur(cap);
    await waitFor(() => expect(send()).toBeEnabled());
    await waitFor(() =>
      expect(preview).toHaveBeenLastCalledWith(
        "set-1",
        expect.objectContaining({ periodDeductionCap: 500 }),
      ),
    );
    await waitFor(() => expect(send()).toBeEnabled());
    fireEvent.click(send());
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0]![1]).toMatchObject({
      resolution: "deduct",
      periodDeductionCap: 500,
      deductionNoticeSeen: { code: "employee_110_I", version: "v1" },
      submitForApproval: true,
    });
  });

  describe("un solo saldo por corte (ST-8)", () => {
    const step = (periodStart: string, periodEnd: string, amount: number) => ({
      periodStart,
      periodEnd,
      amount,
      estimatedNetBefore: null,
      estimatedNetAfter: null,
    });
    const mockPlan = (plan: Partial<AdjustmentPreview>) =>
      preview.mockImplementation((_id: string, amounts: AdjustmentAmounts) =>
        Promise.resolve({ ...answer(amounts), ...plan }),
      );
    const openWith = async (plan: Partial<AdjustmentPreview>) => {
      mockPlan(plan);
      renderSheet();
      await write("1800");
      await waitFor(() => expect(result()).toHaveTextContent("$1,200.00 de más"));
    };

    it("con un anticipo abierto lo avisa y no promete el siguiente corte", async () => {
      await openWith({
        otherOpenBalances: { count: 1, total: 1500 },
        startsInLaterCut: true,
        deductionPlan: [step("2026-12-21", "2026-12-27", 1200)],
      });
      expect(screen.getByText(adjustmentCopy.deduct.singleBalance)).toBeInTheDocument();
      expect(
        screen.getByRole("radio", { name: /Todo en un corte posterior, 21 – 27 dic/ }),
      ).toBeInTheDocument();
      expect(screen.queryByText(/siguiente corte, /)).not.toBeInTheDocument();
    });

    it("sin otro saldo no aparece el aviso", async () => {
      await openWith({ deductionPlan: [step("2026-12-14", "2026-12-20", 1200)] });
      expect(
        screen.getByRole("radio", { name: /Todo en su siguiente corte, 14 – 20 dic/ }),
      ).toBeInTheDocument();
      expect(screen.queryByText(adjustmentCopy.deduct.singleBalance)).not.toBeInTheDocument();
    });

    it("un corte en $0.00 no cuenta como descuento", async () => {
      await openWith({
        startsInLaterCut: true,
        deductionPlan: [
          step("2026-12-14", "2026-12-20", 0),
          step("2026-12-21", "2026-12-27", 500),
          step("2027-01-04", "2027-01-10", 500),
        ],
      });
      expect(screen.getByRole("radio", { name: /corte posterior, 21 – 27 dic/ })).toBeInTheDocument();
      expect(screen.getByText(adjustmentCopy.deduct.fullSplit(2))).toBeInTheDocument();

      const cap = screen.getByLabelText(adjustmentCopy.deduct.cap);
      fireEvent.focus(cap);
      fireEvent.change(cap, { target: { value: "500" } });
      fireEvent.blur(cap);
      await waitFor(() =>
        expect(screen.getByTestId("adjust-plan")).toHaveTextContent(
          "2 pagos: 21 – 27 dic y 4 – 10 ene. Quedan $200.00 para los siguientes.",
        ),
      );
    });

    it("sin ningún corte que le toque, no pone fecha", async () => {
      await openWith({ otherOpenBalances: { count: 1, total: 90000 }, startsInLaterCut: true });
      expect(screen.getByRole("radio", { name: /^Todo en un corte posterior(?!,)/ })).toBeInTheDocument();
      expect(screen.getByText(adjustmentCopy.deduct.fullUnknown)).toBeInTheDocument();
    });
  });

  it("una vista previa que llega tarde no pisa la de los importes actuales", async () => {
    const late: Array<() => void> = [];
    preview.mockImplementation((_id: string, amounts: AdjustmentAmounts) =>
      amounts.lines[0]?.correctedAmount === 3400
        ? new Promise((resolve) => late.push(() => resolve(answer(amounts))))
        : Promise.resolve(answer(amounts)),
    );
    renderSheet();
    await write("3400");
    await waitFor(() => expect(late).toHaveLength(1));
    expect(result()).toHaveTextContent(adjustmentCopy.result.calculating);

    await write("3700");
    await waitFor(() => expect(result()).toHaveTextContent("Le faltaron $700.00"));
    late[0]!();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(result()).toHaveTextContent("Le faltaron $700.00");
  });

  it("sin respuesta: dice que no se sabe y reenvía con la misma llave", async () => {
    create.mockRejectedValue(new ApiError("Sin conexión", 0, "NETWORK_ERROR"));
    renderSheet();
    await readyOwed();
    fireEvent.click(send());
    expect(await screen.findByText(adjustmentCopy.errors.uncertain)).toBeInTheDocument();
    await waitFor(() => expect(send()).toBeEnabled());
    fireEvent.click(send());
    await waitFor(() => expect(create).toHaveBeenCalledTimes(2));
    expect(create.mock.calls[0]![2]).toMatch(/^[0-9a-f-]{36}$/);
    expect(create.mock.calls[1]![2]).toBe(create.mock.calls[0]![2]);
  });

  it("409 por total cambiado: se actualiza, conserva lo escrito y recalcula con la huella nueva", async () => {
    create.mockRejectedValue(conflict("ADJUSTMENT_BASELINE_CHANGED"));
    const { onClose } = renderSheet();
    await readyOwed();
    fireEvent.click(send());
    expect(await screen.findByText(adjustmentCopy.errors.changedTitle)).toBeInTheDocument();

    getContext.mockResolvedValue({
      ...context,
      baselineRevision: "rev-2",
      currentNet: 3100,
      lines: [{ ...context.lines[0]!, currentAmount: 3100 }],
    });
    fireEvent.click(screen.getByRole("button", { name: adjustmentCopy.errors.refresh }));
    await waitFor(() =>
      expect(preview).toHaveBeenLastCalledWith(
        "set-1",
        expect.objectContaining({
          baselineRevision: "rev-2",
          lines: [{ itemId: "sueldo", correctedAmount: 3400 }],
        }),
      ),
    );
    expect(screen.queryByText(adjustmentCopy.errors.changedTitle)).not.toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("409 por ajuste en proceso: lleva a ese ajuste sin borrar lo escrito", async () => {
    create.mockRejectedValue(conflict("ADJUSTMENT_IN_PROCESS"));
    renderSheet();
    await readyOwed();
    getContext.mockResolvedValue({
      ...context,
      inProcess: { id: "adj-7", settlementNumber: "LIQ-202612-0007", status: "draft" },
    });
    fireEvent.click(send());
    expect(
      await screen.findByRole("link", { name: adjustmentCopy.errors.openInProcess }),
    ).toHaveAttribute("href", expect.stringContaining("adj-7"));
    expect(await salary()).toBeInTheDocument();
  });

  it("un 422 del cálculo muestra el mensaje del API y no ofrece reintentar", async () => {
    preview.mockRejectedValue(
      new ApiError("No puede pasar de lo que recibió", 422, "ADJUSTMENT_EXCEEDS_PAYMENT"),
    );
    renderSheet();
    await write("0");
    const alert = await screen.findByTestId("adjust-payment-error");
    expect(alert).toHaveTextContent("No puede pasar de lo que recibió");
    expect(within(alert).queryByRole("button")).toBeNull();
  });

  it("a quien ningún corte paga no se le ofrece el siguiente corte, y dice por qué", async () => {
    getContext.mockResolvedValue({
      ...context,
      nextCut: { available: false, reason: "contractor" },
    });
    renderSheet();
    await readyOwed();
    const nextCut = screen.getByRole("radio", { name: /En su siguiente corte/ });
    expect(nextCut).toBeDisabled();
    expect(screen.getByRole("radio", { name: /Ahora, en un pago aparte/ })).toBeChecked();
    expect(screen.getByText(adjustmentCopy.pay.nextCutUnavailable.contractor)).toBeInTheDocument();
  });

  it("422 porque dejó de tener corte: queda «pago aparte» y se conserva lo escrito", async () => {
    create.mockRejectedValue(
      new ApiError("Ningún corte le paga a este operador", 422, "ADJUSTMENT_NEXT_CUT_UNAVAILABLE"),
    );
    renderSheet();
    await readyOwed();
    fireEvent.click(screen.getByRole("radio", { name: /En su siguiente corte/ }));
    await waitFor(() =>
      expect(preview).toHaveBeenLastCalledWith(
        "set-1",
        expect.objectContaining({ resolution: "next_cut" }),
      ),
    );
    await waitFor(() => expect(result()).toHaveTextContent("Le faltaron $400.00 a Rosa"));
    getContext.mockResolvedValue({ ...context, nextCut: { available: false, reason: "inactive" } });
    fireEvent.click(send());
    expect(await screen.findByText("Ningún corte le paga a este operador")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("radio", { name: /En su siguiente corte/ })).toBeDisabled(),
    );
    expect(screen.getByRole("radio", { name: /Ahora, en un pago aparte/ })).toBeChecked();
    await waitFor(() => expect(result()).toHaveTextContent("Le faltaron $400.00 a Rosa"));
  });
});
