import { describe, expect, it } from "vitest";
import type {
  BillingArrears,
  BillingArrearsInvoice,
  BillingCollection,
} from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";
import { resolveChargeNotice } from "./chargeNotice";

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

function invoice(
  over: Partial<BillingArrearsInvoice> & { collection?: BillingCollection },
): BillingArrearsInvoice {
  return {
    id: "inv-1",
    periodKey: "2026-11",
    status: "open",
    totalCents: 259028,
    amountDueCents: 259028,
    dueDate: "2026-12-15T05:59:59.999Z",
    daysOverdue: 0,
    issuedAt: "2026-12-01T16:00:00.000Z",
    collection: COLLECTION_NONE,
    ...over,
  };
}

function arrears(
  invoices: BillingArrearsInvoice[],
  cardRail: BillingArrears["cardRail"] = {
    enabled: true,
    hasSavedCard: true,
  },
): BillingArrears {
  return {
    currency: "MXN",
    openCount: invoices.length,
    totalOpenCents: invoices.reduce((sum, item) => sum + item.amountDueCents, 0),
    oldestDueDate: invoices[0]?.dueDate ?? null,
    maxDaysOverdue: 0,
    invoices,
    cardRail,
  };
}

describe("resolveChargeNotice", () => {
  it("S1: aviso de reintento y Pagar ahora", () => {
    const result = resolveChargeNotice({
      arrears: arrears([
        invoice({
          collection: {
            ...COLLECTION_NONE,
            state: "retry",
            nextAttemptAt: "2026-12-04T18:00:00.000Z",
            attemptedAt: "2026-12-01T18:00:00.000Z",
          },
        }),
      ]),
      canUpdate: true,
    });
    expect(result.banner?.title).toBe(billingCopy.arrears.notice.s1Title);
    expect(result.banner?.body).toContain("4 dic");
    expect(result.rows[0]?.action).toBe("pay");
    expect(result.rows[0]?.primary).toBe(true);
    expect(result.rows[0]?.showRail).toBe(true);
    expect(result.grace).toBe("full");
    expect(result.howYouPay.cardNote).toMatch(/rechazada el/);
  });

  it("S2 vencida: Cambiar tarjeta y sin Pagar ahora", () => {
    const result = resolveChargeNotice({
      arrears: arrears([
        invoice({
          collection: {
            ...COLLECTION_NONE,
            state: "new_card",
            chargesOnCardUpdate: true,
            card: {
              brand: "visa",
              last4: "4242",
              expMonth: 11,
              expYear: 2026,
              expired: true,
            },
          },
        }),
      ]),
      canUpdate: true,
    });
    expect(result.banner?.body).toMatch(/ya venció/);
    expect(result.rows[0]?.action).toBe("change_card");
    expect(result.howYouPay.hideActions).toBe(true);
    expect(result.howYouPay.cardNote).toBe("Venció 11/26");
    expect(result.howYouPay.saveHint).toBe(
      billingCopy.paymentMethods.chargeOnSave,
    );
  });

  it("S3: Confirmar pago; S4 gana reloj y gracia corta", () => {
    const s3 = resolveChargeNotice({
      arrears: arrears([
        invoice({
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
      ]),
      canUpdate: true,
    });
    expect(s3.banner?.title).toBe(billingCopy.arrears.notice.s3Title);
    expect(s3.rows[0]?.action).toBe("confirm");
    expect(s3.howYouPay.cardNote).toBeNull();

    const s4 = resolveChargeNotice({
      arrears: arrears([
        invoice({
          collection: { ...COLLECTION_NONE, state: "confirming" },
        }),
      ]),
      canUpdate: true,
    });
    expect(s4.banner?.icon).toBe("clock");
    expect(s4.rows[0]?.action).toBe("confirming");
    expect(s4.rows[0]?.showRail).toBe(false);
    expect(s4.rows[0]?.omitDueStatus).toBe(true);
    expect(s4.grace).toBe("short");
    expect(s4.howYouPay.hideActions).toBe(true);
    expect(s4.howYouPay.description).toBe(
      billingCopy.paymentMethods.descriptionConfirming,
    );
  });

  it("varios cargos: nombra el mes y prioriza S3 sobre S1", () => {
    const result = resolveChargeNotice({
      arrears: arrears([
        invoice({
          id: "retry",
          periodKey: "2026-10",
          collection: { ...COLLECTION_NONE, state: "retry" },
        }),
        invoice({
          id: "auth",
          periodKey: "2026-11",
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
      ]),
      canUpdate: true,
    });
    expect(result.banner?.invoiceId).toBe("auth");
    expect(result.banner?.title).toMatch(/^Noviembre 2026:/);
    expect(result.rows.find((row) => row.invoiceId === "auth")?.primary).toBe(
      true,
    );
    expect(result.rows.find((row) => row.invoiceId === "retry")?.primary).toBe(
      false,
    );
    expect(result.rows.find((row) => row.invoiceId === "retry")?.action).toBe(
      "pay",
    );
  });

  it("contador no ve botones; S5 sin riel ni tarjeta", () => {
    const read = resolveChargeNotice({
      arrears: arrears([
        invoice({
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
      ]),
      canUpdate: false,
    });
    expect(read.rows[0]?.action).toBe("none");
    expect(read.banner?.title).toBe(billingCopy.arrears.notice.s3TitleRead);

    const s5 = resolveChargeNotice({
      arrears: arrears(
        [invoice({})],
        { enabled: false, hasSavedCard: false },
      ),
      canUpdate: true,
    });
    expect(s5.banner).toBeNull();
    expect(s5.rows[0]?.action).toBe("none");
    expect(s5.transferFooter).toBe(true);
    expect(s5.howYouPay.hideCard).toBe(true);
    expect(s5.howYouPay.description).toBe(
      billingCopy.paymentMethods.descriptionTransfer,
    );
  });

  it("W-03: fuera de lista con confirming muestra S4 y no pide transferir", () => {
    const result = resolveChargeNotice({
      arrears: arrears(
        [
          invoice({
            collection: { ...COLLECTION_NONE, state: "confirming" },
          }),
        ],
        { enabled: false, hasSavedCard: true },
      ),
      canUpdate: true,
    });
    expect(result.banner?.title).toBe(billingCopy.arrears.notice.s4Title);
    expect(result.rows[0]?.action).toBe("confirming");
    expect(result.transferFooter).toBe(false);
    expect(result.howYouPay.description).toBe(
      billingCopy.paymentMethods.descriptionConfirming,
    );
    expect(result.grace).toBe("short");
  });

  it("W-01: la espera local no pisa retry cuando ya se quitó la marca", () => {
    const waiting = resolveChargeNotice({
      arrears: arrears([
        invoice({
          collection: { ...COLLECTION_NONE, state: "retry" },
        }),
      ]),
      canUpdate: true,
      overlay: { waitInvoiceIds: ["inv-1"] },
    });
    expect(waiting.banner?.title).toBe(billingCopy.arrears.notice.s4Title);

    const settled = resolveChargeNotice({
      arrears: arrears([
        invoice({
          collection: { ...COLLECTION_NONE, state: "retry" },
        }),
      ]),
      canUpdate: true,
    });
    expect(settled.banner?.title).toBe(billingCopy.arrears.notice.s1Title);
    expect(settled.rows[0]?.action).toBe("pay");
  });

  it("4b y 4c tras payment-sync; banco abierto quita gracia", () => {
    const abandon = resolveChargeNotice({
      arrears: arrears([
        invoice({
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
      ]),
      canUpdate: true,
      overlay: { localAuth: { invoiceId: "inv-1", kind: "abandon" } },
    });
    expect(abandon.banner?.title).toBe(billingCopy.arrears.notice.abandonTitle);

    const failed = resolveChargeNotice({
      arrears: arrears([
        invoice({
          collection: {
            ...COLLECTION_NONE,
            state: "authentication",
            authenticationFailed: true,
          },
        }),
      ]),
      canUpdate: true,
    });
    expect(failed.banner?.title).toBe(
      billingCopy.arrears.notice.authFailedTitle,
    );

    const bank = resolveChargeNotice({
      arrears: arrears([
        invoice({
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
      ]),
      canUpdate: true,
      overlay: { bankOpen: true, bankInvoiceId: "inv-1" },
    });
    expect(bank.banner?.title).toBe(billingCopy.arrears.notice.bankTitle);
    expect(bank.banner?.icon).toBe("card");
    expect(bank.grace).toBe("none");
    expect(bank.rows[0]?.action).toBe("opening_bank");
  });

  it("W-06: con dos cargos el banco solo marca el que se paga", () => {
    const result = resolveChargeNotice({
      arrears: arrears([
        invoice({
          id: "oct",
          periodKey: "2026-10",
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
        invoice({
          id: "nov",
          periodKey: "2026-11",
          collection: { ...COLLECTION_NONE, state: "authentication" },
        }),
      ]),
      canUpdate: true,
      overlay: { bankOpen: true, bankInvoiceId: "nov" },
    });
    expect(result.banner?.invoiceId).toBe("nov");
    expect(result.banner?.title).toMatch(/^Noviembre 2026:/);
    expect(result.rows.find((row) => row.invoiceId === "nov")?.action).toBe(
      "opening_bank",
    );
    expect(result.rows.find((row) => row.invoiceId === "oct")?.action).toBe(
      "confirm",
    );
  });

  it("W-12: sin card_rail oculta tarjeta y acciones", () => {
    const result = resolveChargeNotice({
      arrears: arrears([invoice({})], null),
      canUpdate: true,
    });
    expect(result.howYouPay.hideCard).toBe(true);
    expect(result.howYouPay.hideActions).toBe(true);
    expect(result.rows[0]?.action).toBe("none");
    expect(result.transferFooter).toBe(false);
  });

  it("W-14: la nota de rechazo solo sale si la tarjeta visible coincide", () => {
    const retry = invoice({
      collection: {
        ...COLLECTION_NONE,
        state: "retry",
        attemptedAt: "2026-12-01T18:00:00.000Z",
        card: {
          brand: "visa",
          last4: "4242",
          expMonth: 12,
          expYear: 2030,
          expired: false,
        },
      },
    });
    const same = resolveChargeNotice({
      arrears: arrears([retry]),
      canUpdate: true,
      currentCard: { brand: "visa", last4: "4242" },
    });
    expect(same.howYouPay.cardNote).toMatch(/rechazada el/);

    const changed = resolveChargeNotice({
      arrears: arrears([retry]),
      canUpdate: true,
      currentCard: { brand: "visa", last4: "4444" },
    });
    expect(changed.howYouPay.cardNote).toBeNull();
  });
});

describe("resolveChargeNotice · cargos en revisión", () => {
  const NOTICE = { id: "n-1", status: "in_review" } as const;

  it.each([
    ["aviso en revisión", { transferNotice: NOTICE }],
    [
      "llegó otro monto",
      { transferNotice: { id: "n-1", status: "other_amount" as const } },
    ],
    ["depósito en revisión", { paymentUnderReview: true }],
  ])("%s: con tarjeta y sin collection no hay botón", (_label, over) => {
    const result = resolveChargeNotice({
      arrears: arrears([invoice({ ...over, collection: undefined })]),
      canUpdate: true,
    });
    expect(result.rows[0]).toMatchObject({
      action: "none",
      underReview: true,
      omitDueStatus: true,
      showRail: false,
    });
    expect(result.banner).toBeNull();
    expect(result.grace).toBe("short");
  });

  it("not_found: el botón vuelve", () => {
    const result = resolveChargeNotice({
      arrears: arrears([
        invoice({ transferNotice: { id: "n-1", status: "not_found" } }),
      ]),
      canUpdate: true,
    });
    expect(result.rows[0]).toMatchObject({ action: "pay", underReview: false });
  });

  it("si otro cargo necesita la tarjeta, el mensaje nombra su mes", () => {
    const result = resolveChargeNotice({
      arrears: arrears([
        invoice({
          id: "inv-oct",
          periodKey: "2026-10",
          transferNotice: NOTICE,
          collection: { ...COLLECTION_NONE, state: "new_card" },
        }),
        invoice({
          collection: {
            ...COLLECTION_NONE,
            state: "retry",
            nextAttemptAt: "2026-12-04T18:00:00.000Z",
            attemptedAt: "2026-12-01T18:00:00.000Z",
          },
        }),
      ]),
      canUpdate: true,
    });
    expect(result.primaryInvoiceId).toBe("inv-1");
    expect(result.banner?.title).toMatch(/noviembre 2026/i);
    expect(result.banner?.title).not.toMatch(/octubre/i);
    expect(result.rows.map((row) => row.action)).toEqual(["none", "pay"]);
  });

  it("todo en revisión y sin tarjeta: no manda a los datos bancarios", () => {
    const result = resolveChargeNotice({
      arrears: arrears([invoice({ transferNotice: NOTICE })], {
        enabled: false,
        hasSavedCard: false,
      }),
      canUpdate: true,
    });
    expect(result.transferFooter).toBe(false);
  });
});
