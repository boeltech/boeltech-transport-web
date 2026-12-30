import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { BillingArrears, BillingCollection } from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";
import { formatBillingPeriodKeyLong } from "../utils/billingFormatters";
import { formatDate } from "@shared/utils/dateUtils";
import { BillingArrearsCard } from "./BillingArrearsCard";

const COLLECTION_NONE: BillingCollection = {
  state: "none",
  attemptedAt: null,
  nextAttemptAt: null,
  attemptsExhausted: false,
  card: null,
  waitingSince: null,
  delayed: false,
  authenticationFailed: false,
  chargesOnCardUpdate: false,
};

const ARREARS: BillingArrears = {
  currency: "MXN",
  openCount: 1,
  totalOpenCents: 215424,
  oldestDueDate: "2026-08-15T05:59:59.999Z",
  maxDaysOverdue: 0,
  cardRail: { enabled: true, hasSavedCard: true },
  invoices: [
    {
      id: "inv-july",
      periodKey: "2026-07",
      status: "open",
      totalCents: 215424,
      amountDueCents: 215424,
      dueDate: "2026-08-15T05:59:59.999Z",
      daysOverdue: 0,
      issuedAt: "2026-08-01T16:00:00.000Z",
      collection: COLLECTION_NONE,
    },
  ],
};

describe("BillingArrearsCard", () => {
  it("shows total open amount, July period and Por pagar (not overdue)", () => {
    render(<BillingArrearsCard data={ARREARS} canUpdate />);

    expect(screen.getByText(billingCopy.arrears.title)).toBeInTheDocument();
    expect(screen.getByText(billingCopy.arrears.totalLabel)).toBeInTheDocument();
    expect(screen.getAllByText(/\$2,154\.24/).length).toBeGreaterThanOrEqual(1);
    expect(
      screen.getByText(formatBillingPeriodKeyLong("2026-07")),
    ).toBeInTheDocument();
    expect(screen.getByText("Vence el")).toBeInTheDocument();
    expect(screen.getByText(/Por pagar/)).toBeInTheDocument();
    expect(screen.queryByText(/Al corriente/)).not.toBeInTheDocument();
  });

  it("sin plan operativo quita la frase de seguir operando y conserva lo demás", () => {
    const OPERATE = /Puedes seguir operando y facturando con normalidad/;
    const { rerender } = render(
      <BillingArrearsCard data={ARREARS} graceDeadlineLabel="15 dic 2026" />,
    );
    expect(screen.getByText(OPERATE)).toBeInTheDocument();
    rerender(
      <BillingArrearsCard
        data={ARREARS}
        graceDeadlineLabel="15 dic 2026"
        canOperate={false}
      />,
    );
    expect(screen.queryByText(OPERATE)).toBeNull();
    expect(screen.getByText("Vence el")).toBeInTheDocument();
  });

  it("shows overdue wording when daysOverdue > 0", () => {
    render(
      <BillingArrearsCard
        canUpdate
        data={{
          ...ARREARS,
          maxDaysOverdue: 3,
          invoices: [{ ...ARREARS.invoices[0], daysOverdue: 3 }],
        }}
      />,
    );

    expect(screen.getByText("Venció el")).toBeInTheDocument();
    expect(screen.getByText(/3 días de atraso/)).toBeInTheDocument();
    expect(screen.queryByText(/Por pagar/)).not.toBeInTheDocument();
  });

  it("shows loading copy while resolving", () => {
    render(<BillingArrearsCard data={ARREARS} isLoading />);
    expect(screen.getByText(billingCopy.arrears.loading)).toBeInTheDocument();
  });

  it("shows Pagar ahora when the rail is enabled and a card is saved", async () => {
    const user = userEvent.setup();
    const onPayInvoice = vi.fn().mockResolvedValue(undefined);

    render(
      <BillingArrearsCard
        data={ARREARS}
        canUpdate
        onPayInvoice={onPayInvoice}
      />,
    );

    const payBtn = screen.getByRole("button", {
      name: billingCopy.arrears.payNow,
    });
    await user.click(payBtn);
    expect(onPayInvoice).toHaveBeenCalledWith("inv-july");
  });

  it("hides card actions without card_rail", () => {
    render(
      <BillingArrearsCard
        data={{ ...ARREARS, cardRail: null }}
        canUpdate
        onPayInvoice={vi.fn()}
      />,
    );

    expect(screen.queryByText(billingCopy.arrears.payNow)).not.toBeInTheDocument();
  });

  it("shows grace deadline orientation when label is provided", () => {
    render(
      <BillingArrearsCard
        data={ARREARS}
        graceDeadlineLabel="15 sep 2026"
      />,
    );

    expect(
      screen.getByText(billingCopy.arrears.graceOperate("15 sep 2026")),
    ).toBeInTheDocument();
  });

  it("S3: Confirmar pago, aviso de banco y un solo sólido", () => {
    render(
      <BillingArrearsCard
        canUpdate
        data={{
          ...ARREARS,
          invoices: [
            {
              ...ARREARS.invoices[0],
              collection: { ...COLLECTION_NONE, state: "authentication" },
            },
          ],
        }}
        onConfirmInvoice={vi.fn()}
      />,
    );

    expect(
      screen.getByText(billingCopy.arrears.notice.s3Title),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: billingCopy.arrears.confirmPay }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: billingCopy.arrears.payNow }),
    ).not.toBeInTheDocument();
    expect(screen.getByTestId("billing-charge-notice")).toHaveAttribute(
      "role",
      "status",
    );
  });

  it("S4: Confirmando pago, sin Por pagar ni Regulariza", () => {
    render(
      <BillingArrearsCard
        canUpdate
        graceDeadlineLabel="15 sep 2026"
        data={{
          ...ARREARS,
          invoices: [
            {
              ...ARREARS.invoices[0],
              collection: { ...COLLECTION_NONE, state: "confirming" },
            },
          ],
        }}
      />,
    );

    expect(
      screen.getByText(billingCopy.arrears.notice.s4Title),
    ).toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.arrears.confirmingPay),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Por pagar/)).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Regulariza el pago/),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(billingCopy.arrears.graceOperateShort),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: billingCopy.arrears.payNow }),
    ).not.toBeInTheDocument();
  });

  it("S2: Cambiar tarjeta y ningún Pagar ahora", async () => {
    const user = userEvent.setup();
    const onChangeCard = vi.fn();
    render(
      <BillingArrearsCard
        canUpdate
        onChangeCard={onChangeCard}
        data={{
          ...ARREARS,
          invoices: [
            {
              ...ARREARS.invoices[0],
              collection: {
                ...COLLECTION_NONE,
                state: "new_card",
                card: {
                  brand: "visa",
                  last4: "4242",
                  expMonth: 11,
                  expYear: 2026,
                  expired: true,
                },
              },
            },
          ],
        }}
      />,
    );

    expect(
      screen.queryByRole("button", { name: billingCopy.arrears.payNow }),
    ).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: billingCopy.arrears.changeCard }),
    );
    expect(onChangeCard).toHaveBeenCalled();
  });

  it("P1-2: el riel ámbar marca el único cargo", () => {
    const { container } = render(
      <BillingArrearsCard
        canUpdate
        onConfirmInvoice={vi.fn()}
        data={{
          ...ARREARS,
          invoices: [
            {
              ...ARREARS.invoices[0],
              collection: { ...COLLECTION_NONE, state: "authentication" },
            },
          ],
        }}
      />,
    );

    const rail = container.querySelector('[data-rail="true"]');
    expect(rail).not.toBeNull();
    expect(rail?.className).toMatch(/inset_3px_0_0_var\(--warning\)/);
  });

  it("P1-3 y P1-4: el aviso distingue título y Confirmando pago no se parte", () => {
    render(
      <BillingArrearsCard
        canUpdate
        data={{
          ...ARREARS,
          invoices: [
            {
              ...ARREARS.invoices[0],
              collection: { ...COLLECTION_NONE, state: "confirming" },
            },
          ],
        }}
      />,
    );

    const title = screen.getByText(billingCopy.arrears.notice.s4Title);
    expect(title.className).toMatch(/font-semibold/);
    expect(title.className).toMatch(/leading-5/);
    const confirming = screen.getByText(billingCopy.arrears.confirmingPay);
    expect(confirming.className).toMatch(/whitespace-nowrap/);
    expect(confirming.className).toMatch(/font-semibold/);
    expect(confirming.className).toMatch(/text-foreground/);
    expect(screen.getByTestId("billing-charge-notice").className).not.toMatch(
      /min-h-\[66px\]/,
    );
  });

  it("F4: I+P+E downloads with Folio de cobro and aria-labels", () => {
    render(
      <BillingArrearsCard
        canUpdate
        data={{
          ...ARREARS,
          invoices: [
            {
              ...ARREARS.invoices[0],
              folio: "SAAS-2607-0001",
              cfdi: {
                statusView: "credit_open",
                series: "TLX",
                folio: 1,
                hasPdf: true,
                hasXml: true,
                repCount: 1,
                creditNote: false,
                id: "cfdi-i",
                documents: [
                  {
                    id: "cfdi-i",
                    kind: "I",
                    series: "TLX",
                    folio: 1,
                    uuid: "u-i",
                    stampedAt: "2026-08-01T16:00:00.000Z",
                    hasPdf: true,
                    hasXml: true,
                  },
                  {
                    id: "cfdi-p",
                    kind: "P",
                    series: "TLX",
                    folio: 2,
                    uuid: "u-p",
                    stampedAt: "2026-08-10T16:00:00.000Z",
                    hasPdf: true,
                    hasXml: true,
                  },
                  {
                    id: "cfdi-e",
                    kind: "E",
                    series: "TLX",
                    folio: 3,
                    uuid: "u-e",
                    stampedAt: "2026-08-12T16:00:00.000Z",
                    hasPdf: true,
                    hasXml: false,
                  },
                ],
              },
            },
          ],
        }}
      />,
    );

    expect(
      screen.getByText(billingCopy.saasInvoiceHistory.chargeFolioLabel, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("SAAS-2607-0001")).toBeInTheDocument();
    expect(screen.getByText("Ingreso")).toBeInTheDocument();
    expect(screen.getByText("Complemento de pago")).toBeInTheDocument();
    expect(screen.getByText("Nota de crédito")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadPdf} · Ingreso`,
      }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadXml} · Complemento de pago`,
      }),
    ).toBeEnabled();
    expect(
      screen.getByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadPdf} · Nota de crédito`,
      }),
    ).toBeEnabled();
    expect(
      screen.queryByRole("button", {
        name: `${billingCopy.saasInvoiceHistory.downloadXml} · Nota de crédito`,
      }),
    ).not.toBeInTheDocument();
  });
});

const originalGetBoundingClientRect = HTMLElement.prototype.getBoundingClientRect;

function mockPlanWidth(width: number) {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function mockRect(this: HTMLElement) {
      if (this.classList.contains("@container")) {
        return {
          width,
          height: 40,
          top: 0,
          left: 0,
          bottom: 40,
          right: width,
          x: 0,
          y: 0,
          toJSON() {
            return {};
          },
        };
      }
      return originalGetBoundingClientRect.call(this);
    },
  );
}

describe("BillingArrearsCard · 390", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("parte la gracia entre frases y no dentro de la fecha", () => {
    mockPlanWidth(350);
    render(
      <BillingArrearsCard
        data={ARREARS}
        graceDeadlineLabel="15 dic 2026"
      />,
    );

    const first = screen.getByText(
      "Puedes seguir operando y facturando con normalidad.",
    );
    const second = screen.getByText(/Regulariza el pago antes del/);
    expect(first.className).toMatch(/block/);
    expect(second.className).toMatch(/block/);
    expect(first.closest("p")?.className).not.toMatch(/whitespace-nowrap/);
    expect(screen.getByText("15 dic 2026").className).toMatch(
      /whitespace-nowrap/,
    );
    expect(
      screen.queryByRole("columnheader", {
        name: billingCopy.arrears.columns.period,
      }),
    ).not.toBeInTheDocument();
  });

  it("vencida en angosto: parte entre frases y no dentro de la fecha", () => {
    mockPlanWidth(350);
    render(
      <BillingArrearsCard data={ARREARS} graceDeadlineLabel="15 dic 2026" graceStatus="overdue" />,
    );
    const second = screen.getByText(/Tu pago venció el/);
    expect(second).toHaveTextContent(
      "Tu pago venció el 15 dic 2026; regularízalo lo antes posible.",
    );
    expect(second.className).toMatch(/block/);
    expect(screen.getByText("15 dic 2026").className).toMatch(/whitespace-nowrap/);
    expect(screen.queryByText(/antes del/)).toBeNull();
  });

  it("vencida en escritorio: puede ocupar dos líneas", () => {
    render(
      <BillingArrearsCard data={ARREARS} graceDeadlineLabel="15 dic 2026" graceStatus="overdue" />,
    );
    expect(
      screen.getByText(
        "Puedes seguir operando y facturando con normalidad. Tu pago venció el 15 dic 2026; regularízalo lo antes posible.",
      ).className,
    ).not.toMatch(/whitespace-nowrap/);
  });

  it("vencida con un cobro en curso: conserva la variante corta", () => {
    render(
      <BillingArrearsCard
        canUpdate
        data={{
          ...ARREARS,
          invoices: [
            {
              ...ARREARS.invoices[0]!,
              collection: {
                ...COLLECTION_NONE,
                state: "confirming",
                waitingSince: "2026-08-20T16:00:00.000Z",
              },
            },
          ],
        }}
        graceDeadlineLabel="15 dic 2026"
        graceStatus="overdue"
      />,
    );
    expect(screen.getByText(billingCopy.arrears.graceOperateShort)).toBeInTheDocument();
    expect(screen.queryByText(/Tu pago venció/)).toBeNull();
  });

  it("en escritorio la gracia sigue en una línea", () => {
    render(
      <BillingArrearsCard
        data={ARREARS}
        graceDeadlineLabel="15 dic 2026"
      />,
    );

    const grace = screen.getByText(
      billingCopy.arrears.graceOperate("15 dic 2026"),
    );
    expect(grace.className).toMatch(/whitespace-nowrap/);
  });

  it("a 390 el bloque apilado usa 13 px y «Vence el …» va en una línea", () => {
    mockPlanWidth(350);
    render(<BillingArrearsCard data={ARREARS} canUpdate />);
    const stacked = screen.getByTestId("billing-arrears-stacked");
    expect(stacked.className).toMatch(/text-\[13px\]/);
    expect(stacked.className).toMatch(/leading-5/);
    const due = formatDate(ARREARS.invoices[0]!.dueDate);
    const line = screen.getByText(`Vence el ${due}`);
    expect(line.className).toMatch(/whitespace-nowrap/);
    expect(screen.queryByText("Vence el")).not.toBeInTheDocument();
  });
});

describe("BillingArrearsCard · pie de transferencia", () => {
  const TRANSFER_ARREARS: BillingArrears = {
    ...ARREARS,
    cardRail: { enabled: false, hasSavedCard: false },
  };

  it("con datos enlaza a Cómo pagas", () => {
    render(
      <BillingArrearsCard data={TRANSFER_ARREARS} transferDetailsReady />,
    );
    expect(
      screen.getByRole("link", {
        name: billingCopy.arrears.transferWithDataLink,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(billingCopy.arrears.transferHint),
    ).not.toBeInTheDocument();
  });

  it("mientras cargan los datos no muestra el pie de hoy", () => {
    render(
      <BillingArrearsCard
        data={TRANSFER_ARREARS}
        transferDetailsSettled={false}
      />,
    );
    expect(
      screen.queryByText(billingCopy.arrears.transferHint),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", {
        name: billingCopy.arrears.transferWithDataLink,
      }),
    ).not.toBeInTheDocument();
  });

  it("sin configurar conserva el pie de hoy", () => {
    render(<BillingArrearsCard data={TRANSFER_ARREARS} />);
    expect(screen.getByText(billingCopy.arrears.transferHint)).toBeInTheDocument();
  });
});
