import { describe, expect, it } from "vitest";
import type {
  BillingArrearsInvoice,
  BillingTransferNotice,
} from "../../domain/entities";
import {
  earliestDueDate,
  isChargeUnderReview,
  payableInvoices,
  resolveTransferNoticeViews,
  resolveTransferReviewLines,
  sumAmountDueCents,
} from "./transferNotice";

function invoice(
  over: Partial<BillingArrearsInvoice> = {},
): BillingArrearsInvoice {
  return {
    id: "inv-nov",
    periodKey: "2026-11",
    status: "open",
    totalCents: 259028,
    amountDueCents: 259028,
    dueDate: "2026-12-15T05:59:59.999Z",
    daysOverdue: 0,
    issuedAt: "2026-12-01T16:00:00.000Z",
    ...over,
  };
}

function notice(
  over: Partial<BillingTransferNotice> = {},
): BillingTransferNotice {
  return {
    id: "n-1",
    status: "in_review",
    totalCents: 518056,
    paidOn: "2026-12-09",
    trackingKey: "2026120940014BMOV000041234567",
    fileName: "comprobante.pdf",
    reportedByName: "Rosa Alcántara",
    reportedAt: "2026-12-10T16:00:00.000Z",
    ...over,
  };
}

const IN_REVIEW = { id: "n-1", status: "in_review" } as const;
const OCTOBER = { id: "inv-oct", periodKey: "2026-10" };

function textOf(
  line: ReturnType<typeof resolveTransferReviewLines>["lines"][number],
): string {
  return `${line.before}${line.amount ?? ""}${line.between}${line.strong}${line.after}`;
}

describe("isChargeUnderReview", () => {
  it.each([
    ["in_review", true],
    ["other_amount", true],
    ["not_found", false],
  ] as const)("aviso %s: %s", (status, expected) => {
    expect(
      isChargeUnderReview(invoice({ transferNotice: { id: "n-1", status } })),
    ).toBe(expected);
  });

  it("el depósito en revisión cuenta aunque no haya aviso o no se haya encontrado", () => {
    expect(isChargeUnderReview(invoice({ paymentUnderReview: true }))).toBe(
      true,
    );
    expect(
      isChargeUnderReview(
        invoice({
          paymentUnderReview: true,
          transferNotice: { id: "n-1", status: "not_found" },
        }),
      ),
    ).toBe(true);
  });

  it("sin los campos nuevos, el cargo se paga como siempre", () => {
    expect(isChargeUnderReview(invoice())).toBe(false);
  });
});

describe("payableInvoices", () => {
  it("suma lo pendiente solo de los cargos que no están en revisión", () => {
    const payable = payableInvoices([
      invoice({ ...OCTOBER, transferNotice: IN_REVIEW }),
      invoice({ amountDueCents: 100000 }),
    ]);
    expect(payable.map((item) => item.id)).toEqual(["inv-nov"]);
    expect(sumAmountDueCents(payable)).toBe(100000);
  });
});

describe("earliestDueDate", () => {
  it("toma el vencimiento más antiguo; sin fechas, nulo", () => {
    expect(
      earliestDueDate([
        invoice(),
        invoice({ dueDate: "2026-11-15T05:59:59.999Z" }),
        invoice({ dueDate: null }),
      ]),
    ).toBe("2026-11-15T05:59:59.999Z");
    expect(earliestDueDate([invoice({ dueDate: null })])).toBeNull();
  });
});

describe("resolveTransferReviewLines", () => {
  it("todos avisados: una línea por el total del aviso", () => {
    const { lines, payRest } = resolveTransferReviewLines({
      invoices: [
        invoice({ transferNotice: IN_REVIEW }),
        invoice({ ...OCTOBER, transferNotice: IN_REVIEW }),
      ],
      notices: [notice()],
      canPayRest: true,
    });
    expect(lines.map(textOf)).toEqual([
      "Avisaste una transferencia por $5,180.56. No transfieras de nuevo: el saldo baja cuando Boeltech registre tu pago.",
    ]);
    expect(payRest).toBe(false);
  });

  it("sin el detalle del aviso, suma los cargos ligados", () => {
    const { lines } = resolveTransferReviewLines({
      invoices: [
        invoice({ transferNotice: IN_REVIEW }),
        invoice({ ...OCTOBER, transferNotice: IN_REVIEW }),
      ],
      notices: [],
      canPayRest: true,
    });
    expect(lines[0]?.amount).toBe("$5,180.56");
  });

  it("con otro cargo por pagar nombra el mes y manda por el resto", () => {
    const input = {
      invoices: [
        invoice(),
        invoice({ ...OCTOBER, transferNotice: IN_REVIEW }),
      ],
      notices: [notice({ totalCents: 259028 })],
    };
    const withRest = resolveTransferReviewLines({ ...input, canPayRest: true });
    expect(withRest.lines.map(textOf)).toEqual([
      "Avisaste una transferencia por $2,590.28 de octubre 2026. No la hagas de nuevo: el saldo baja cuando Boeltech registre tu pago. Paga el resto con los datos de Cómo pagas.",
    ]);
    expect(withRest.payRest).toBe(true);

    const confirming = resolveTransferReviewLines({
      ...input,
      canPayRest: false,
    });
    expect(confirming.payRest).toBe(false);
    expect(textOf(confirming.lines[0]!)).not.toContain("Paga el resto");
  });

  it("dos avisos: una línea por cada uno, con su mes", () => {
    const { lines } = resolveTransferReviewLines({
      invoices: [
        invoice({ transferNotice: { id: "n-2", status: "in_review" } }),
        invoice({ ...OCTOBER, transferNotice: IN_REVIEW }),
      ],
      notices: [
        notice({ totalCents: 259028 }),
        notice({ id: "n-2", totalCents: 259028 }),
      ],
      canPayRest: true,
    });
    expect(lines.map((line) => line.between)).toEqual([
      " de noviembre 2026. ",
      " de octubre 2026. ",
    ]);
  });

  it("depósito en revisión: no pagues de nuevo, con enlace para escribir", () => {
    const { lines } = resolveTransferReviewLines({
      invoices: [invoice({ paymentUnderReview: true })],
      notices: [],
      canPayRest: true,
    });
    expect(lines).toHaveLength(1);
    expect(textOf(lines[0]!)).toBe(
      "Estamos revisando un pago de este cargo. No pagues de nuevo: por ahora no se cobrará a tu tarjeta. Si tienes dudas, ",
    );
    expect(lines[0]?.contact).toBe(true);
  });

  it("depósito en revisión, con varios cargos: dice de qué mes es", () => {
    const { lines } = resolveTransferReviewLines({
      invoices: [invoice(), invoice({ ...OCTOBER, paymentUnderReview: true })],
      notices: [],
      canPayRest: true,
    });
    expect(lines.map(textOf)).toEqual([
      "Estamos revisando un pago de octubre 2026. No pagues ese mes de nuevo: por ahora no se cobrará a tu tarjeta. Si tienes dudas, ",
    ]);
  });

  it.each([
    [["2026-11", "2026-10"], "octubre y noviembre 2026"],
    [["2026-09", "2026-10", "2026-11"], "septiembre, octubre y noviembre 2026"],
    [["2026-12", "2027-01"], "diciembre 2026 y enero 2027"],
  ])("un aviso de %j y otro cargo por pagar: %s", (months, label) => {
    const invoices = [
      invoice({ id: "otro", periodKey: "2027-02" }),
      ...months.map((periodKey) =>
        invoice({ id: periodKey, periodKey, transferNotice: IN_REVIEW }),
      ),
    ];
    const { lines } = resolveTransferReviewLines({
      invoices,
      notices: [notice()],
      canPayRest: true,
    });
    expect(lines[0]?.between).toBe(` de ${label}. `);
    const [view] = resolveTransferNoticeViews({
      invoices,
      notices: [notice()],
      withCard: false,
    });
    expect(view?.paragraphs).toEqual([
      `${label.charAt(0).toUpperCase()}${label.slice(1)}, $5,180.56. No la pagues de nuevo.`,
    ]);
  });

  it("aviso vivo y depósito en el mismo cargo: solo la línea del aviso", () => {
    const { lines } = resolveTransferReviewLines({
      invoices: [
        invoice({ paymentUnderReview: true, transferNotice: IN_REVIEW }),
      ],
      notices: [notice()],
      canPayRest: true,
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]?.contact).toBe(false);
  });

  it("sin nada en revisión no hay líneas", () => {
    expect(
      resolveTransferReviewLines({
        invoices: [
          invoice(),
          invoice({
            ...OCTOBER,
            transferNotice: { id: "n-1", status: "not_found" },
          }),
        ],
        notices: [notice({ status: "not_found" })],
        canPayRest: true,
      }),
    ).toEqual({ lines: [], payRest: false });
  });
});

describe("resolveTransferNoticeViews", () => {
  const all = [
    invoice({ transferNotice: IN_REVIEW }),
    invoice({ ...OCTOBER, transferNotice: IN_REVIEW }),
  ];

  it("todos avisados: el texto depende de si hay tarjeta", () => {
    const [transfer] = resolveTransferNoticeViews({
      invoices: all,
      notices: [notice()],
      withCard: false,
    });
    expect(transfer?.title).toBe("Transferencia en revisión");
    expect(transfer?.paragraphs).toEqual([
      "No transfieras de nuevo. Boeltech está buscando tu pago en el banco.",
    ]);
    const [card] = resolveTransferNoticeViews({
      invoices: all,
      notices: [notice()],
      withCard: true,
    });
    expect(card?.paragraphs).toEqual([
      "No cobraremos estos cargos a tu tarjeta mientras buscamos tu pago.",
    ]);
  });

  it("uno de dos: nombra el mes y su monto", () => {
    const [view] = resolveTransferNoticeViews({
      invoices: [
        invoice(),
        invoice({ ...OCTOBER, transferNotice: IN_REVIEW }),
      ],
      notices: [notice({ totalCents: 259028 })],
      withCard: false,
    });
    expect(view?.title).toBe("1 transferencia en revisión");
    expect(view?.paragraphs).toEqual([
      "Octubre 2026, $2,590.28. No la pagues de nuevo.",
    ]);
  });

  it("omite avisos sin cargo abierto y los que no están en revisión", () => {
    expect(
      resolveTransferNoticeViews({
        invoices: [
          invoice({ transferNotice: { id: "n-3", status: "other_amount" } }),
        ],
        notices: [notice(), notice({ id: "n-3", status: "other_amount" })],
        withCard: false,
      }),
    ).toEqual([]);
  });
});
