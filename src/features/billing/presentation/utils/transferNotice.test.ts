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
    version: 1,
    items: [],
    fileSize: 188416,
    responseMessage: null,
    receivedAmountCents: null,
    cardWillResume: false,
    reportedByName: "Rosa Alcántara",
    reportedAt: "2026-12-10T16:00:00.000Z",
    ...over,
  };
}

const IN_REVIEW = { id: "n-1", status: "in_review" } as const;
const OCTOBER = { id: "inv-oct", periodKey: "2026-10" };

function viewTexts(
  view: ReturnType<typeof resolveTransferNoticeViews>[number] | undefined,
): string[] {
  return (view?.paragraphs ?? []).map(
    ({ before, strong, after }) => `${before}${strong ?? ""}${after ?? ""}`,
  );
}

function textOf(
  line: ReturnType<typeof resolveTransferReviewLines>["lines"][number],
): string {
  return `${line.before}${line.amount ?? ""}${line.between}${line.strong}${line.strongLink ? `${line.strongLink}.` : ""}${line.after}`;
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
    expect(viewTexts(view)).toEqual([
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

  it("sin avisos no hay líneas", () => {
    expect(
      resolveTransferReviewLines({
        invoices: [invoice()],
        notices: [],
        canPayRest: true,
      }),
    ).toEqual({ lines: [], payRest: false, checkFirst: false });
  });

  it("no encontrado: antes de pagar se revisa el aviso", () => {
    const lost = { id: "n-1", status: "not_found" } as const;
    const alone = resolveTransferReviewLines({
      invoices: [
        invoice({ transferNotice: lost }),
        invoice({ ...OCTOBER, transferNotice: lost }),
      ],
      notices: [notice({ status: "not_found" })],
      canPayRest: true,
    });
    expect(alone.checkFirst).toBe(true);
    expect(alone.lines.map(textOf)).toEqual([
      "No encontramos tu transferencia de $5,180.56. Antes de pagar, revisa tu aviso en Cómo pagas.",
    ]);
    const { lines } = resolveTransferReviewLines({
      invoices: [invoice(), invoice({ ...OCTOBER, transferNotice: lost })],
      notices: [notice({ status: "not_found", totalCents: 259028 })],
      canPayRest: true,
    });
    expect(lines.map(textOf)).toEqual([
      "No encontramos tu transferencia de $2,590.28 de octubre 2026. Antes de pagar, revisa tu aviso en Cómo pagas.",
    ]);
  });

  it.each([
    ["solo queda uno no encontrado", []],
    ["queda uno no encontrado y otro sin aviso", [invoice({ id: "otro", periodKey: "2026-12" })]],
  ])("«Paga el resto» no sale si %s", (_label, rest) => {
    const { lines, payRest } = resolveTransferReviewLines({
      invoices: [
        ...rest,
        invoice({ transferNotice: { id: "n-2", status: "not_found" } }),
        invoice({ ...OCTOBER, transferNotice: IN_REVIEW }),
      ],
      notices: [
        notice({ totalCents: 259028 }),
        notice({ id: "n-2", status: "not_found", totalCents: 259028 }),
      ],
      canPayRest: true,
    });
    expect(payRest).toBe(false);
    expect(lines.map(textOf).join()).not.toContain("Paga el resto");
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
    expect(viewTexts(transfer)).toEqual([
      "No transfieras de nuevo. Boeltech está buscando tu pago en el banco.",
    ]);
    const [card] = resolveTransferNoticeViews({
      invoices: all,
      notices: [notice()],
      withCard: true,
    });
    expect(viewTexts(card)).toEqual([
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
    expect(viewTexts(view)).toEqual([
      "Octubre 2026, $2,590.28. No la pagues de nuevo.",
    ]);
  });

  it("omite avisos sin cargo abierto y los que cambiaron de estado", () => {
    expect(
      resolveTransferNoticeViews({
        invoices: [
          invoice({ transferNotice: { id: "n-3", status: "other_amount" } }),
        ],
        notices: [notice(), notice({ id: "n-3" })],
        withCard: false,
      }),
    ).toEqual([]);
  });

  it("los meses salen del aviso, aunque uno ya se haya cerrado", () => {
    const input = {
      invoices: [
        invoice(),
        invoice({ ...OCTOBER, transferNotice: IN_REVIEW }),
      ],
      notices: [notice({ items: items(["2026-09", false], ["2026-10", true]) })],
    };
    const [view] = resolveTransferNoticeViews({ ...input, withCard: false });
    expect(viewTexts(view)).toEqual([
      "Septiembre y octubre 2026, $5,180.56. No la pagues de nuevo.",
    ]);
    const { lines } = resolveTransferReviewLines({
      ...input,
      canPayRest: false,
    });
    expect(lines[0]?.between).toBe(" de septiembre y octubre 2026. ");
  });

  it("primero los no encontrados, luego otro monto y al final en revisión", () => {
    const views = resolveTransferNoticeViews({
      invoices: [
        invoice({ transferNotice: IN_REVIEW }),
        invoice({
          ...OCTOBER,
          transferNotice: { id: "n-2", status: "other_amount" },
        }),
        invoice({
          id: "inv-sep",
          periodKey: "2026-09",
          transferNotice: { id: "n-3", status: "not_found" },
        }),
      ],
      notices: [
        notice(),
        notice({ id: "n-2", status: "other_amount" }),
        notice({ id: "n-3", status: "not_found" }),
      ],
      withCard: false,
    });
    expect(views.map((view) => view.notice.id)).toEqual(["n-3", "n-2", "n-1"]);
  });
});

function items(
  ...rows: Array<[periodKey: string, pending: boolean]>
): BillingTransferNotice["items"] {
  return rows.map(([periodKey, pending]) => ({
    id: `inv-${periodKey}`,
    folio: null,
    periodKey,
    amountCents: 259028,
    pending,
  }));
}

describe("no encontramos la transferencia", () => {
  const lost = { id: "n-1", status: "not_found" } as const;
  const message = "No aparece en el banco con esa clave ni con ese monto.";
  const card = (what: string) =>
    `Volveremos a cobrar ${what} a tu tarjeta. Si ya transferiste, corrige el aviso: mientras lo revisamos no cobramos a tu tarjeta.`;

  it.each([
    ["un cargo", items(["2026-10", true]), "este cargo"],
    ["dos, uno ya cerrado", items(["2026-09", false], ["2026-10", true]), "este cargo"],
    ["dos pendientes", items(["2026-10", true], ["2026-11", true]), "estos cargos"],
  ])("la tarjeta se reanuda, con %s", (_label, detail, what) => {
    const [view] = resolveTransferNoticeViews({
      invoices: [invoice({ ...OCTOBER, transferNotice: lost })],
      notices: [
        notice({
          status: "not_found",
          items: detail,
          responseMessage: message,
          cardWillResume: true,
        }),
      ],
      withCard: true,
    });
    expect(view?.title).toBe("No encontramos tu transferencia");
    expect(viewTexts(view)).toEqual([message, card(what)]);
  });

  it.each([
    ["ninguno tiene otro intento", ["new_card", "authentication", "retry"], true, false],
    ["uno todavía se intenta", ["new_card", "retry"], false, true],
    ["uno sigue sin cobrarse", ["new_card", "none"], false, true],
  ] as const)(
    "«Volveremos a cobrar» si %s",
    (_label, states, attemptsExhausted, shown) => {
      const [view] = resolveTransferNoticeViews({
        invoices: states.map((state, index) =>
          invoice({
            id: `inv-${index}`,
            transferNotice: lost,
            collection: {
              state,
              attemptedAt: null,
              nextAttemptAt: null,
              attemptsExhausted: state === "retry" && attemptsExhausted,
              card: null,
              waitingSince: null,
              delayed: false,
              authenticationFailed: false,
              chargesOnCardUpdate: false,
            },
          }),
        ),
        notices: [
          notice({
            status: "not_found",
            responseMessage: message,
            cardWillResume: true,
          }),
        ],
        withCard: true,
      });
      expect(
        viewTexts(view).some((text) => text.startsWith("Volveremos a cobrar")),
      ).toBe(shown);
    },
  );

  it("con otro cargo, antes del mensaje dice el mes y el monto", () => {
    const [view] = resolveTransferNoticeViews({
      invoices: [invoice(), invoice({ ...OCTOBER, transferNotice: lost })],
      notices: [
        notice({
          status: "not_found",
          totalCents: 259028,
          responseMessage: message,
        }),
      ],
      withCard: false,
    });
    expect(viewTexts(view)).toEqual(["Octubre 2026, $2,590.28.", message]);
  });
});

describe("llegó otro monto", () => {
  const two = items(["2026-10", true], ["2026-11", true]);
  const one = items(["2026-10", true]);
  const TWO = "$5,180.56";
  const ONE = "$2,590.28";
  const RETURN_ALL =
    "escríbenos para devolverte ese dinero y que hagas una sola transferencia por";
  const LATER =
    "el saldo baja cuando resolvamos la diferencia y registremos tu pago.";
  const LATER_SAME = "el saldo baja cuando Boeltech registre tu pago.";
  const SAME_BALANCE = "tu saldo sigue igual. Escríbenos para resolverlo.";

  it.each([
    ["de más, dos", two, 550000, false,
      `Recibimos $5,500.00 y tus cargos suman ${TWO}. No transfieras de nuevo: escríbenos para devolverte la diferencia de $319.44.`,
      `Recibimos $5,500.00. No transfieras de nuevo: ${LATER}`],
    ["de menos, dos", two, 500000, false,
      `Recibimos $5,000.00 y tus cargos suman ${TWO}. No transfieras todavía: ${RETURN_ALL} el total.`,
      `Recibimos $5,000.00 y no cubre tus cargos. No transfieras todavía: ${SAME_BALANCE}`],
    ["de más, uno", one, 290000, false,
      `Recibimos $2,900.00 y tu cargo es de ${ONE}. No transfieras de nuevo: escríbenos para devolverte la diferencia de $309.72.`,
      `Recibimos $2,900.00. No transfieras de nuevo: ${LATER}`],
    ["de menos, uno", one, 200000, false,
      `Recibimos $2,000.00 y tu cargo es de ${ONE}. No transfieras todavía: ${RETURN_ALL} el total.`,
      `Recibimos $2,000.00 y no cubre tu cargo. No transfieras todavía: ${SAME_BALANCE}`],
    ["de más, dos y otro cargo", two, 550000, true,
      `Octubre y noviembre 2026: recibimos $5,500.00 y esos cargos suman ${TWO}. No los pagues de nuevo: escríbenos para devolverte la diferencia de $319.44.`,
      `Recibimos $5,500.00 por octubre y noviembre 2026. No pagues esos meses de nuevo: ${LATER}`],
    ["de menos, dos y otro cargo", two, 500000, true,
      `Octubre y noviembre 2026: recibimos $5,000.00 y esos cargos suman ${TWO}. No los pagues todavía: ${RETURN_ALL} ${TWO}.`,
      `Recibimos $5,000.00 y no cubre octubre y noviembre 2026. No pagues esos meses todavía: ${SAME_BALANCE}`],
    ["de más, uno y otro cargo", one, 290000, true,
      `Octubre 2026: recibimos $2,900.00 y el cargo es de ${ONE}. No lo pagues de nuevo: escríbenos para devolverte la diferencia de $309.72.`,
      `Recibimos $2,900.00 por octubre 2026. No pagues ese mes de nuevo: ${LATER}`],
    ["de menos, uno y otro cargo", one, 200000, true,
      `Octubre 2026: recibimos $2,000.00 y el cargo es de ${ONE}. No lo pagues todavía: ${RETURN_ALL} ${ONE}.`,
      `Recibimos $2,000.00 y no cubre octubre 2026. No pagues ese mes todavía: ${SAME_BALANCE}`],
    ["un centavo de más", two, 518057, false,
      `Recibimos $5,180.57 y tus cargos suman ${TWO}. No transfieras de nuevo: ${LATER_SAME}`,
      `Recibimos $5,180.57. No transfieras de nuevo: ${LATER_SAME}`],
    ["un peso de más", two, 518156, false,
      `Recibimos $5,181.56 y tus cargos suman ${TWO}. No transfieras de nuevo: ${LATER_SAME}`,
      `Recibimos $5,181.56. No transfieras de nuevo: ${LATER_SAME}`],
    ["un peso y un centavo de más", two, 518157, false,
      `Recibimos $5,181.57 y tus cargos suman ${TWO}. No transfieras de nuevo: escríbenos para devolverte la diferencia de $1.01.`,
      `Recibimos $5,181.57. No transfieras de nuevo: ${LATER}`],
    ["un peso de más y otro cargo", one, 259128, true,
      `Octubre 2026: recibimos $2,591.28 y el cargo es de ${ONE}. No lo pagues de nuevo: ${LATER_SAME}`,
      `Recibimos $2,591.28 por octubre 2026. No pagues ese mes de nuevo: ${LATER_SAME}`],
  ])("%s", (_label, detail, received, withOther, alert, line) => {
    const input = {
      invoices: [
        ...(withOther ? [invoice({ id: "otro", periodKey: "2026-12" })] : []),
        ...detail.map((item) =>
          invoice({
            id: item.id,
            periodKey: item.periodKey,
            transferNotice: { id: "n-1", status: "other_amount" as const },
          }),
        ),
      ],
      notices: [
        notice({
          status: "other_amount",
          items: detail,
          totalCents: detail.length * 259028,
          receivedAmountCents: received,
          responseMessage: "Mensaje de Boeltech.",
        }),
      ],
    };
    const [view] = resolveTransferNoticeViews({ ...input, withCard: false });
    expect(view?.title).toBe("Llegó otro monto");
    expect(viewTexts(view)).toEqual([alert, "Mensaje de Boeltech."]);
    const { lines } = resolveTransferReviewLines({
      ...input,
      canPayRest: true,
    });
    expect(lines.map(textOf)).toEqual([line]);
  });
});
