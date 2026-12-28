import { describe, expect, it } from "vitest";
import type { SelfApprovalPolicy } from "@features/approvals/domain";
import type { DisbursementBlock } from "../../domain/disbursement";
import { disbursementCopy, payRunDisbursementReasonText } from "../copy/disbursementCopy";
import {
  countSelfRegistered,
  resolveAdvanceDisbursementUi,
  resolveSettlementDisbursementUi,
} from "./disbursementUi";

const policy = (allowed: boolean): SelfApprovalPolicy => {
  const entry = { allowed, activeCounterpartCount: allowed ? 0 : 1 };
  return {
    advanceApprove: entry,
    advanceDisburse: entry,
    settlementApprove: entry,
    settlementDisburse: entry,
    tripExpenseApprove: entry,
  };
};

const block = (over: Partial<DisbursementBlock> = {}): DisbursementBlock => ({
  canAct: false,
  selfAction: false,
  reason: null,
  ...over,
});

function settlementUi(
  disbursement: DisbursementBlock | null | undefined,
  over: { userId?: string; allowed?: boolean; canExecute?: boolean; status?: "approved" | "disbursed" } = {},
) {
  return resolveSettlementDisbursementUi({
    settlement: {
      status: over.status ?? "approved",
      voboRequired: true,
      createdBy: "maker",
      submittedBy: "maker",
      ...(disbursement === undefined ? {} : { disbursement }),
    },
    userId: over.userId ?? "maker",
    policy: policy(over.allowed ?? false),
    canExecute: over.canExecute ?? true,
  });
}

function advanceUi(disbursement: DisbursementBlock | null | undefined, allowed = false) {
  return resolveAdvanceDisbursementUi({
    advance: {
      status: "pending_disbursement",
      createdBy: "maker",
      submittedBy: null,
      ...(disbursement === undefined ? {} : { disbursement }),
    },
    userId: "maker",
    policy: policy(allowed),
    canExecute: true,
  });
}

describe("el bloque del registro manda sobre la capacidad general", () => {
  it("puede registrar lo propio aunque la capacidad general lo bloquee", () => {
    expect(settlementUi(block({ canAct: true, selfAction: true }), { allowed: false })).toEqual({
      kind: "register",
      selfConfirm: true,
    });
    expect(advanceUi(block({ canAct: true, selfAction: true }))).toEqual({
      kind: "register",
      selfConfirm: true,
    });
  });

  it("queda bloqueado aunque la capacidad general lo permita", () => {
    expect(
      settlementUi(block({ reason: "other_can_register" }), { allowed: true }).kind,
    ).toBe("participated");
  });

  it("quien registra lo que hizo otro no ve confirmación", () => {
    expect(settlementUi(block({ canAct: true }), { userId: "admin" })).toEqual({
      kind: "register",
      selfConfirm: false,
    });
  });
});

describe("sin el bloque decide la capacidad general", () => {
  it.each([undefined, null])("disbursement %s", (missing) => {
    expect(settlementUi(missing, { allowed: true })).toEqual({
      kind: "register",
      selfConfirm: true,
    });
    expect(settlementUi(missing)).toEqual({
      kind: "participated",
      reason: "Participaste en este pago: lo registra otra persona.",
    });
    expect(settlementUi(missing, { userId: "other" })).toEqual({
      kind: "register",
      selfConfirm: false,
    });
    expect(advanceUi(missing)).toEqual({
      kind: "participated",
      reason: "Participaste en este anticipo: lo registra otra persona.",
    });
  });

  it("sin permiso o si ya no espera pago no ofrece nada", () => {
    expect(settlementUi(block({ canAct: true }), { canExecute: false })).toEqual({ kind: "none" });
    expect(settlementUi(block({ canAct: true }), { status: "disbursed" })).toEqual({
      kind: "none",
    });
    expect(settlementUi(block({ reason: "missing_permission" }))).toEqual({ kind: "none" });
  });
});

describe("texto de cada motivo", () => {
  it.each([
    [
      "maker_unknown",
      "No se sabe quién armó este pago, por eso no se puede registrar. Cancélalo y créalo de nuevo.",
      "No se sabe quién armó este anticipo, por eso no se puede registrar. Cancélalo y créalo de nuevo.",
    ],
    [
      "no_one_can_register",
      "Participaste en este pago y nadie más puede registrarlo. Hace falta un administrador activo u otra persona con permiso para registrar pagos.",
      "Participaste en este anticipo y nadie más puede registrarlo. Hace falta un administrador activo u otra persona con permiso para registrar anticipos.",
    ],
    [
      "not_eligible",
      "La regla de autorización de tu empresa no te incluye en este paso.",
      "La regla de autorización de tu empresa no te incluye en este paso.",
    ],
    ["valor_nuevo", "No puedes hacer este paso.", "No puedes hacer este paso."],
  ])("%s", (reason, settlement, advance) => {
    expect(settlementUi(block({ reason }))).toEqual({ kind: "blocked", reason: settlement });
    expect(advanceUi(block({ reason }))).toEqual({ kind: "blocked", reason: advance });
  });

  it("en el corte habla de uno o de varios pagos", () => {
    expect(payRunDisbursementReasonText("other_can_register", 1)).toBe(
      "Participaste en este pago: lo registra otra persona.",
    );
    expect(payRunDisbursementReasonText("other_can_register", 3)).toBe(
      "Participaste en estos pagos: los registra otra persona.",
    );
    expect(payRunDisbursementReasonText("counterpart_available", 3)).toBe(
      "Participaste en estos pagos: los registra otra persona.",
    );
    expect(payRunDisbursementReasonText("no_one_can_register", 3)).not.toMatch(/otra persona\./);
  });
});

describe("aviso antes de registrar varios", () => {
  it("cuenta los que marca el API y, sin el bloque, los propios", () => {
    const own = { createdBy: "me", submittedBy: "me" };
    const other = { createdBy: "x", submittedBy: "x" };
    expect(countSelfRegistered([other, own, own], "me")).toBe(2);
    expect(
      countSelfRegistered(
        [
          { ...own, disbursement: block({ canAct: true }) },
          { ...other, disbursement: block({ canAct: true, selfAction: true }) },
        ],
        "me",
      ),
    ).toBe(1);
    expect(countSelfRegistered([other], "me")).toBe(0);
  });

  it("singular y plural", () => {
    expect(disbursementCopy.batchNotice(1)).toBe(
      "Incluye 1 pago en el que participaste. Quedará marcado como «Autorregistrado».",
    );
    expect(disbursementCopy.batchNotice(2)).toBe(
      "Incluye 2 pagos en los que participaste. Quedarán marcados como «Autorregistrado».",
    );
  });
});
