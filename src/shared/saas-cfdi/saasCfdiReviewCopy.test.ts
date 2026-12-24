import { describe, expect, it } from "vitest";
import { saasCfdiAttentionText, saasCfdiReviewText } from "./saasCfdiReviewCopy";

const SUPPORT =
  "Falta un dato del cobro que no se corrige desde aquí. Pide a soporte técnico que lo revise.";

describe("saasCfdiReviewText", () => {
  it.each([
    ["config", "PLATFORM_EMITTER_INCOMPLETE", "Faltan datos o el certificado del emisor."],
    ["config", "PLATFORM_CSD_MISSING", "Faltan datos o el certificado del emisor."],
    ["auth", "300", "Faltan datos o el certificado del emisor."],
    ["config", "RECEIVER_INCOMPLETE", "Faltan datos fiscales del cliente."],
    ["config", "PAYMENT_FORM_UNKNOWN", SUPPORT],
    ["config", "PRODUCT_SERIES_KEY_MISSING", SUPPORT],
    ["config", "SAAS_CFDI_PLAN_NAME_REQUIRED", SUPPORT],
    ["config", "SAAS_CFDI_PERIOD_KEY_INVALID", SUPPORT],
    ["config", "SAAS_CFDI_CONCEPT_XSD", SUPPORT],
    ["config", "SAAS_INVOICE_NOT_FOUND", SUPPORT],
    [
      "unknown",
      "SAAS_CFDI_STAMP_UNCONFIRMED",
      "El PAC no confirmó si la factura quedó timbrada. Reintenta para consultarlo; no se timbra otra vez hasta saberlo.",
    ],
    [
      "unknown",
      "SAAS_CFDI_SIGNED_XML_UNREADABLE",
      "No pudimos leer el archivo guardado de esta factura. Reintenta en unos minutos.",
    ],
  ])("%s + %s", (kind, code, text) => {
    expect(saasCfdiReviewText("I", { kind, code })).toBe(text);
  });

  it.each(["config", "unknown", "funding"])(
    "código sin texto (%s): mensaje neutro, sin emisor",
    (kind) => {
      const text = saasCfdiReviewText("E", { kind, code: "CODIGO_NUEVO" });
      expect(text).toMatch(/^No se pudo timbrar la nota de crédito\./);
      expect(text).not.toMatch(/emisor/i);
    },
  );

  it.each([
    ["I", "de esta factura"],
    ["P", "de este complemento"],
    ["E", "de esta nota"],
  ] as const)("rechazo del PAC sin causa conocida (%s)", (documentKind, of) => {
    const error = { kind: "validation", code: "CRP20101" };
    expect(saasCfdiReviewText(documentKind, error)).toBe(
      `El PAC rechazó los datos ${of}. Corrige los datos fiscales del cliente o del emisor, según el mensaje, y después reintenta; si se repite, pide a soporte técnico que lo revise.`,
    );
    expect(saasCfdiAttentionText({ documentKind, reason: "in_review", error })).toMatch(
      / está en revisión · el PAC rechazó los datos$/,
    );
  });

  it("la nota que no cabe en su factura pide soporte", () => {
    const error = { kind: "validation", code: "EGRESO_AMOUNT_EXCEEDS_REMAINING" };
    expect(saasCfdiReviewText("E", error)).toBe(
      "No se pudo timbrar la nota de crédito. Pide a soporte técnico que lo revise.",
    );
    expect(saasCfdiAttentionText({ documentKind: "E", reason: "in_review", error })).toBe(
      "Una nota de crédito está en revisión · no se pudo timbrar",
    );
  });

  it.each([
    ["I", "de la factura"],
    ["P", "del complemento de pago"],
    ["E", "de la nota de crédito"],
  ] as const)("cancelación sin completar (%s)", (documentKind, of) => {
    expect(
      saasCfdiReviewText(documentKind, { kind: "transport", code: "CANCEL_RETRY_EXHAUSTED" }),
    ).toBe(`La cancelación ${of} no se completó. Pide a soporte técnico que lo revise.`);
  });

  it("nombra el comprobante correcto", () => {
    expect(
      saasCfdiReviewText("P", { kind: "unknown", code: "SAAS_CFDI_STAMP_UNCONFIRMED" }),
    ).toContain("el complemento de pago quedó timbrado");
  });
});

describe("saasCfdiAttentionText", () => {
  it.each([
    ["I", "La factura de C-1"],
    ["P", "El complemento de pago de C-1"],
    ["E", "La nota de crédito de C-1"],
    [null, "La factura de C-1"],
  ])("tipo %s", (documentKind, head) => {
    const base = { documentKind, chargeFolio: "C-1" };
    expect(saasCfdiAttentionText({ ...base, reason: "waiting_receiver" })).toBe(
      `${head} espera datos fiscales`,
    );
    expect(saasCfdiAttentionText({ ...base, reason: "retrying" })).toBe(
      `${head} aún no se timbra · se reintenta en automático`,
    );
    expect(saasCfdiAttentionText({ ...base, reason: "pending" })).toBe(`${head} está por emitirse`);
    expect(
      saasCfdiAttentionText({
        ...base,
        reason: "in_review",
        error: { kind: "config", code: "CODIGO_NUEVO" },
      }),
    ).toBe(`${head} está en revisión · no se pudo timbrar`);
  });

  it.each([
    ["CANCEL_REJECTED_BY_RECEIVER", "el cliente no aceptó la cancelación"],
    ["CANCEL_PENDING_TIMEOUT", "el cliente no respondió a la cancelación"],
    ["CANCEL_RETRY_EXHAUSTED", "no se pudo enviar la cancelación"],
  ])("%s no habla de timbrado ni de emisor", (code, reason) => {
    expect(
      saasCfdiAttentionText({ reason: "in_review", error: { kind: "transport", code } }),
    ).toBe(`Una factura sigue vigente · ${reason}`);
  });
});
