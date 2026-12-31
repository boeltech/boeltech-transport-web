import { describe, expect, it } from "vitest";
import { ApiError } from "@shared/api/interceptors/error-handler";
import type { BillingArrearsInvoice } from "../../domain/entities";
import {
  cleanTrackingKey,
  eligibleInvoices,
  formatReceiptSize,
  isReceiptAccepted,
  receiptActionFor,
  resolveTransferNoticeFailure,
  validateTransferNotice,
  type TransferNoticeFormValues,
} from "./transferNoticeForm";

const TODAY = "2026-12-10";
const KEY = "2026120940014BMOV000041234567";
const MB = 1024 * 1024;

function values(
  over: Partial<TransferNoticeFormValues> = {},
): TransferNoticeFormValues {
  return {
    invoiceIds: ["inv-1"],
    paidOn: "2026-12-09",
    trackingKey: KEY,
    receipt: { kind: "none" },
    ...over,
  };
}

function invoice(
  id: string,
  over: Partial<BillingArrearsInvoice> = {},
): BillingArrearsInvoice {
  return {
    id,
    periodKey: "2026-11",
    status: "open",
    totalCents: 100,
    amountDueCents: 100,
    dueDate: null,
    daysOverdue: 0,
    issuedAt: null,
    ...over,
  };
}

describe("eligibleInvoices", () => {
  const list = [
    invoice("propio", { transferNotice: { id: "n-1", status: "in_review" } }),
    invoice("libre"),
    invoice("ajeno", { transferNotice: { id: "n-2", status: "not_found" } }),
    invoice("deposito", { paymentUnderReview: true }),
  ];

  it("al avisar, solo los que nadie ha avisado", () => {
    expect(eligibleInvoices(list, null).map((item) => item.id)).toEqual([
      "libre",
    ]);
  });

  it("al corregir se suman los del aviso, en el orden de la tabla", () => {
    expect(eligibleInvoices(list, "n-1").map((item) => item.id)).toEqual([
      "propio",
      "libre",
    ]);
  });
});

describe("validateTransferNotice", () => {
  it("dice todo lo que falta", () => {
    expect(
      validateTransferNotice(
        values({ invoiceIds: [], paidOn: "", trackingKey: " " }),
        TODAY,
      ),
    ).toEqual({
      charges: "Marca al menos un cargo.",
      paidOn: "Elige la fecha de la transferencia.",
      evidence: "Escribe la clave de rastreo o sube el comprobante.",
    });
  });

  it("acepta hoy y rechaza mañana", () => {
    expect(validateTransferNotice(values({ paidOn: TODAY }), TODAY)).toEqual({});
    expect(
      validateTransferNotice(values({ paidOn: "2026-12-11" }), TODAY).paidOn,
    ).toBe("La fecha no puede ser posterior a hoy.");
  });

  it.each([
    ["A".repeat(17), false],
    ["A".repeat(18), true],
    ["A".repeat(30), true],
    ["A".repeat(31), false],
    ["ABC-23DEF456GHI789", false],
    ["abc123 def456 ghi789", true],
  ])("clave %s: %s", (trackingKey, valid) => {
    expect(
      Boolean(validateTransferNotice(values({ trackingKey }), TODAY).trackingKey),
    ).toBe(!valid);
  });

  it("una clave mal escrita no pasa aunque haya comprobante", () => {
    const receipt = { kind: "sent", name: "a.pdf", size: 1 } as const;
    expect(
      validateTransferNotice(values({ trackingKey: "123", receipt }), TODAY),
    ).toHaveProperty("trackingKey");
    expect(
      validateTransferNotice(values({ trackingKey: "", receipt }), TODAY),
    ).toEqual({});
  });
});

describe("comprobante", () => {
  it.each([
    [{ name: "a.pdf", type: "application/pdf", size: 10 * MB }, true],
    [{ name: "a.pdf", type: "application/pdf", size: 10 * MB + 1 }, false],
    [{ name: "a.pdf", type: "application/pdf", size: 0 }, false],
    [{ name: "a.jpeg", type: "", size: 1 }, true],
    [{ name: "a.webp", type: "image/webp", size: 1 }, false],
  ])("%j: %s", (file, accepted) => {
    expect(isReceiptAccepted(file)).toBe(accepted);
  });

  it("tamaño y acción", () => {
    expect(formatReceiptSize(188416)).toBe("184 KB");
    expect(formatReceiptSize(2.4 * MB)).toBe("2.4 MB");
    expect(receiptActionFor({ kind: "sent", name: "a", size: 1 })).toBe("keep");
    expect(receiptActionFor({ kind: "none" })).toBe("remove");
    expect(cleanTrackingKey(" ab 12\t")).toBe("AB12");
  });
});

describe("resolveTransferNoticeFailure", () => {
  const fail = (
    code: string,
    details?: Record<string, unknown>,
    enabled = true,
  ) =>
    resolveTransferNoticeFailure(
      new ApiError("Texto de la API", 409, code, details),
      enabled,
    );

  it.each([
    ["SAAS_TRANSFER_EVIDENCE_REQUIRED", "evidence", "Escribe la clave de rastreo o sube el comprobante."],
    ["SAAS_TRANSFER_KEY_INVALID", "trackingKey", "La clave tiene de 18 a 30 letras y números. Si tu comprobante no la trae, deja el campo vacío y sube el comprobante."],
    ["SAAS_TRANSFER_DATE_IN_FUTURE", "paidOn", "La fecha no puede ser posterior a hoy."],
    ["SAAS_TRANSFER_RECEIPT_INVALID", "receipt", "Usa un PDF, JPG o PNG de hasta 10 MB."],
    ["SAAS_TRANSFER_RECEIPT_UPLOAD_FAILED", "receipt", "No pudimos subir el comprobante. Intenta de nuevo o escribe la clave de rastreo."],
  ])("%s va en su campo", (code, field, message) => {
    expect(fail(code)).toEqual({ kind: "field", field, message });
  });

  it.each([
    ["SAAS_TRANSFER_CHARGE_NOT_OPEN", "Este cargo ya no está pendiente."],
    ["SAAS_TRANSFER_ALREADY_REPORTED", "Este cargo ya tiene una transferencia en revisión."],
    ["SAAS_CHARGE_PAUSED", "Estamos revisando un pago de este cargo. Por ahora no se cobrará a tu tarjeta."],
    ["SAAS_CHARGE_IN_FLIGHT", "Estamos confirmando un pago con tarjeta de este cargo. Espera el resultado antes de avisar."],
  ])("%s va en sus cargos", (code, message) => {
    expect(fail(code, { invoice_ids: ["inv-1"] })).toEqual({
      kind: "charges",
      invoiceIds: ["inv-1"],
      message,
    });
  });

  it.each([
    ["SAAS_TRANSFER_NOTICE_CHANGED", "Este aviso cambió mientras lo tenías abierto. Revísalo antes de continuar."],
    ["SAAS_TRANSFER_NOTICE_WITHDRAWN", "Este aviso ya se retiró. Si hiciste la transferencia, avisa de nuevo con «Ya transferí»."],
    ["SAAS_TRANSFER_NOTICE_NOT_FOUND", "No encontramos este aviso. Actualiza la página. Si ya transferiste y no lo ves, escríbenos."],
    ["SAAS_TRANSFER_NOTICE_KEY_REUSED", "Ya recibimos este aviso con los datos que enviaste antes. Si falta cambiar algo, usa «Corregir aviso»."],
    ["SAAS_TRANSFER_NOTICE_DISABLED", "Por ahora no se puede avisar desde aquí. Escríbenos."],
    ["SAAS_TRANSFER_NOTICE_RESOLVED", "Texto de la API"],
  ])("%s no deja reenviar", (code, message) => {
    expect(fail(code)).toEqual({ kind: "blocked", message });
  });

  it("retirado, con los avisos apagados, no manda a «Ya transferí»", () => {
    expect(fail("SAAS_TRANSFER_NOTICE_WITHDRAWN", undefined, false)).toEqual({
      kind: "blocked",
      message:
        "Este aviso ya se retiró. Si hiciste la transferencia, escríbenos.",
    });
  });

  it.each(["VALIDATION_ERROR", "RATE_LIMIT_EXCEEDED", "NETWORK_ERROR"])(
    "%s se puede reintentar",
    (code) => {
      expect(fail(code)).toEqual({ kind: "retry" });
    },
  );
});
