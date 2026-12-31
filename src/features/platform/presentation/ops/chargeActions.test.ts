import { describe, expect, it } from "vitest";
import type { SaasCfdiVoidBlock } from "@shared/saas-cfdi";
import {
  chargeActions,
  hasStampedInvoice,
  hidesCardCharge,
  onlyCancelledInvoices,
  otherActiveOfPeriod,
  wasInvoiced,
  type ChargeActionsInput,
} from "./chargeActions";

const run = (over: Partial<ChargeActionsInput>) =>
  Object.fromEntries(
    chargeActions({ status: "open", canMutate: true, voidBlock: null, ...over }).map((a) => [
      a.id,
      a.blockedBy,
    ]),
  );

const OPEN = {
  register_payment: null,
  correct_amount: null,
  change_due_date: null,
  correct_data: null,
  void: null,
};

describe("chargeActions", () => {
  it("borrador: emitir y anular", () => {
    expect(run({ status: "draft" })).toEqual({ issue: null, void: null });
  });

  it("abierto sin bloqueo: todo habilitado, con y sin factura timbrada", () => {
    expect(run({ hasStampedInvoice: true })).toEqual(OPEN);
    expect(run({ hasStampedInvoice: false })).toEqual(OPEN);
  });

  it("sin void_block ofrece la acción y decide el API", () => {
    expect(run({ voidBlock: undefined, hasStampedInvoice: true })).toEqual(OPEN);
  });

  it("cobrar con tarjeta solo si aplica", () => {
    expect(run({ canChargeCard: true })).toEqual({ ...OPEN, charge_card: null });
  });

  it.each<SaasCfdiVoidBlock>(["cancelling", "substitute_original_cancelled"])(
    "%s bloquea corregir y deja anular",
    (voidBlock) => {
      expect(run({ voidBlock, hasStampedInvoice: true })).toEqual({
        ...OPEN,
        correct_amount: voidBlock,
        correct_data: voidBlock,
      });
    },
  );

  it.each<SaasCfdiVoidBlock>([
    "stamp_in_queue",
    "stamp_in_review",
    "substitute_pending",
    "original_not_cancelled",
    "cancel_unresolved",
    "external",
  ])("%s bloquea corregir y anular", (voidBlock) => {
    expect(run({ voidBlock, hasStampedInvoice: true })).toEqual({
      ...OPEN,
      correct_amount: voidBlock,
      correct_data: voidBlock,
      void: voidBlock,
    });
  });

  it("corregir datos sigue habilitada cuando abre la ficha fiscal", () => {
    expect(run({ voidBlock: "stamp_in_queue", hasStampedInvoice: false }).correct_data).toBeNull();
    expect(run({ hasStampedInvoice: false, hasAccount: false }).correct_data).toBe("no_account");
  });

  it("tarjeta confirmándose: con factura timbrada bloquea monto y datos; sin ella, solo monto", () => {
    expect(run({ cardConfirming: true, hasStampedInvoice: true })).toEqual({
      ...OPEN,
      correct_amount: "card_confirming",
      correct_data: "card_confirming",
    });
    expect(run({ cardConfirming: true, hasStampedInvoice: false })).toEqual({
      ...OPEN,
      correct_amount: "card_confirming",
    });
  });

  it("sin cuenta no se puede registrar el pago; si no se sabe, se ofrece", () => {
    expect(run({ hasAccount: false }).register_payment).toBe("no_account");
    expect(run({ hasAccount: undefined }).register_payment).toBeNull();
  });

  it("si falló la consulta del cliente, no dice que le falta la cuenta", () => {
    const unknown = { hasAccount: false, accountUnknown: true } as const;
    expect(run({ ...unknown, hasStampedInvoice: false })).toEqual({
      ...OPEN,
      register_payment: "account_unknown",
      correct_data: "account_unknown",
    });
    expect(run({ ...unknown, hasStampedInvoice: true })).toEqual({
      ...OPEN,
      register_payment: "account_unknown",
    });
  });

  it("pagado: ninguna", () => {
    expect(run({ status: "paid" })).toEqual({});
  });

  it("anulado: ver el corregido, o volver a emitir solo si el mes no tiene otro cobro", () => {
    const free = { status: "void", periodHasOtherActive: false, periodWasInvoiced: false } as const;
    expect(run({ ...free, hasReplacement: true })).toEqual({ view_replacement: null });
    expect(run(free)).toEqual({ reissue: null });
    expect(run({ ...free, periodHasOtherActive: true })).toEqual({});
    expect(run({ ...free, periodHasOtherActive: undefined })).toEqual({});
    expect(run({ ...free, periodWasInvoiced: true })).toEqual({});
    expect(run({ ...free, periodWasInvoiced: undefined })).toEqual({});
  });

  it.each(["draft", "open", "paid", "void"] as const)("support no recibe acciones: %s", (status) => {
    expect(
      run({ status, canMutate: false, canChargeCard: true, hasReplacement: true }),
    ).toEqual({});
  });
});

describe("reglas de apoyo", () => {
  it("otro cobro activo del mes; sin lista no se sabe", () => {
    const list = [
      { periodKey: "2026-10", status: "void" },
      { periodKey: "2026-11", status: "open" },
    ];
    const paid = { periodKey: "2026-10", status: "paid" };
    expect(otherActiveOfPeriod(list, "2026-10")).toBeNull();
    expect(otherActiveOfPeriod([...list, paid], "2026-10")).toBe(paid);
    expect(otherActiveOfPeriod(undefined, "2026-10")).toBeUndefined();
  });

  it("el mes tuvo factura si alguna del cobro tiene UUID; sin comprobantes cargados no se sabe", () => {
    expect(wasInvoiced([{ kind: "I", uuid: "u" }])).toBe(true);
    expect(wasInvoiced([{ kind: "I", uuid: null }, { kind: "P", uuid: "u" }])).toBe(false);
    expect(wasInvoiced([])).toBe(false);
    expect(wasInvoiced(undefined)).toBeUndefined();
  });

  it("facturas canceladas: solo si no queda otra, y no se afirma sin comprobantes cargados", () => {
    const cancelled = { kind: "I", status: "cancelled" };
    expect(onlyCancelledInvoices([cancelled, { kind: "P", status: "stamped" }])).toBe(true);
    expect(onlyCancelledInvoices([cancelled, { kind: "I", status: "in_review" }])).toBe(false);
    expect(onlyCancelledInvoices([{ kind: "P", status: "cancelled" }])).toBe(false);
    expect(onlyCancelledInvoices([])).toBe(false);
    expect(onlyCancelledInvoices(undefined)).toBe(false);
  });

  it("la factura cuenta como timbrada si ya tiene folio fiscal, aunque esté en revisión", () => {
    const cfdi = { series: null, folio: null, paymentMethodSat: null, note: null };
    expect(hasStampedInvoice({ ...cfdi, statusView: "in_review", uuid: "u" })).toBe(true);
    expect(hasStampedInvoice({ ...cfdi, statusView: "in_review", uuid: null })).toBe(false);
    expect(hasStampedInvoice(null)).toBe(false);
  });

  it("la tarjeta no se cobra fuera del riel ni con un cobro en curso", () => {
    expect(hidesCardCharge({ state: "confirming" })).toBe(true);
    expect(hidesCardCharge({ state: "none", cardRailEnabled: false })).toBe(true);
    expect(hidesCardCharge({ state: "retry", cardRailEnabled: true })).toBe(false);
  });
});
