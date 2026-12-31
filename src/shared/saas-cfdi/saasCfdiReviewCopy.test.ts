import { describe, expect, it } from "vitest";
import { saasCfdiAttentionText, saasCfdiHoldText, saasCfdiReviewText } from "./saasCfdiReviewCopy";

const SUPPORT =
  "Falta un dato del cobro que no se corrige desde aquí. Pide a soporte técnico que lo revise.";

describe("saasCfdiReviewText", () => {
  it.each([
    ["config", "PLATFORM_EMITTER_INCOMPLETE", "Faltan datos o el certificado del emisor."],
    ["config", "PLATFORM_CSD_MISSING", "Faltan datos o el certificado del emisor."],
    ["auth", "300", "Faltan datos o el certificado del emisor."],
    ["config", "RECEIVER_INCOMPLETE", "Faltan datos fiscales del cliente."],
    [
      "config",
      "RECEIVER_RFC_CHANGED",
      "Esta factura sustituye a otra emitida con otro RFC y no se timbró. Si el RFC de la cuenta está mal, corrígelo; se timbra sola únicamente si la factura anterior sigue vigente en el SAT. Si el equivocado era el anterior, tu contador cancela la original con motivo 02, espera a que el SAT la muestre cancelada y emite la nueva a mano, con relación 04 a la original. Después, usa «Cerrar sin timbrar», aunque el cobro no esté pagado; no cambies el RFC antes de cerrarla. Si el cliente cambió de RFC, la factura anterior era correcta y sigue vigente en el SAT, vuelve a poner el RFC anterior hasta que se cancele. Mientras tanto, las demás facturas de la cuenta también saldrían con ese RFC.",
    ],
    [
      "config",
      "ORIGINAL_CANCELLED_UNCONFIRMED",
      "Esta factura está detenida y no se timbrará sola: la anterior ya está cancelada en el SAT. Antes de seguir, revisa en el Portal del SAT con qué motivo se canceló y si ya existe otra factura de este cobro.",
    ],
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

  it("tasa de IVA del complemento: basta reintentar, sin código", () => {
    const error = { kind: "validation", code: "CRP20260" };
    expect(saasCfdiReviewText("P", error)).toBe(
      "El SAT rechazó la tasa de IVA de este complemento de pago. Los datos del cliente están bien: pulsa «Reintentar ahora» para generarlo de nuevo. Si se repite, pide a soporte técnico que lo revise.",
    );
    expect(saasCfdiAttentionText({ documentKind: "P", reason: "in_review", error })).toMatch(
      / · el SAT rechazó la tasa de IVA; basta reintentar$/,
    );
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
    ["CANCEL_NOT_REFLECTED", "el SAT no muestra la solicitud de cancelación"],
  ])("%s no habla de timbrado ni de emisor", (code, reason) => {
    expect(
      saasCfdiAttentionText({ reason: "in_review", error: { kind: "transport", code } }),
    ).toBe(`Una factura sigue vigente · ${reason}`);
  });

  it("complemento detenido por datos distintos: motivo largo por renglones y motivo corto", () => {
    const error = { kind: "config", code: "COMPLEMENT_RECEIVER_DATA_DIFFERS" };
    expect(saasCfdiReviewText("P", error, "stamp").split("\n")).toEqual([
      "Las facturas de este pago son del mismo RFC, con datos fiscales distintos, y ese RFC ya no es el de la cuenta. No registres el pago otra vez.",
      "Si el RFC de la cuenta se cambió por error: corrígelo, revisa sus demás datos y reencola el timbrado.",
      "Si el cliente sí cambió de RFC: no reencoles. Pídele la constancia vigente del RFC de las facturas y avisa al propietario de la consola.",
      "El complemento vence el día 5 del mes siguiente al pago.",
    ]);
    const withDate = saasCfdiReviewText("P", error, "stamp", true);
    expect(withDate.split("\n")).toHaveLength(3);
    expect(withDate).not.toContain("día 5");
    expect(
      saasCfdiAttentionText({ documentKind: "P", chargeFolio: "C-1", reason: "in_review", error }),
    ).toBe(
      "El complemento de pago de C-1 está en revisión · sus facturas tienen datos fiscales distintos y su RFC ya no es el de la cuenta",
    );
    expect(
      saasCfdiAttentionText({
        documentKind: "P",
        reason: "in_review",
        error: { kind: "config", code: "RECEIVER_INCOMPLETE" },
      }),
    ).toBe("Un complemento de pago está en revisión · faltan datos fiscales del cliente");
  });

  it("sustituta detenida por cambio de RFC", () => {
    expect(
      saasCfdiAttentionText({
        chargeFolio: "C-1",
        reason: "in_review",
        error: { kind: "config", code: "RECEIVER_RFC_CHANGED" },
      }),
    ).toBe(
      "La factura de C-1 está en revisión · el RFC de la cuenta no es el de la factura que sustituye",
    );
  });

  it.each([true, false])("sustituta detenida: mismo motivo, con fecha límite a la vista o no (%s)", (showsDeadline) => {
    const error = { kind: "config", code: "ORIGINAL_CANCELLED_UNCONFIRMED" };
    expect(saasCfdiReviewText("I", error, "stamp", showsDeadline)).toBe(
      "Esta factura está detenida y no se timbrará sola: la anterior ya está cancelada en el SAT. Antes de seguir, revisa en el Portal del SAT con qué motivo se canceló y si ya existe otra factura de este cobro.",
    );
  });

  it("sustituta detenida porque la anterior ya está cancelada", () => {
    expect(
      saasCfdiAttentionText({
        chargeFolio: "C-1",
        reason: "in_review",
        error: { kind: "config", code: "ORIGINAL_CANCELLED_UNCONFIRMED" },
      }),
    ).toBe("La factura de C-1 está en revisión · la factura anterior ya está cancelada en el SAT");
  });

  it.each([
    ["ORIGINAL_SAT_UNCONFIRMED", "La factura de C-1 sigue en espera · falta confirmar en el SAT el estado de la factura anterior"],
    ["ORIGINAL_CANCEL_IN_PROCESS", "La factura de C-1 sigue en espera · falta confirmar en el SAT el estado de la factura anterior"],
    ["SAAS_CFDI_STAMP_UNCONFIRMED", "La factura de C-1 sigue en espera · falta confirmar si se timbró"],
  ])("más de 24 horas en espera (%s)", (code, text) => {
    expect(
      saasCfdiAttentionText({
        documentKind: "I",
        chargeFolio: "C-1",
        reason: "original_check",
        error: { kind: "transport", code },
      }),
    ).toBe(text);
  });

  it.each([
    ["C-1", "La factura de C-1 espera a que termine un cobro con tarjeta"],
    [null, "Una factura espera a que termine un cobro con tarjeta"],
  ])("factura que espera el resultado de un cobro (%s)", (chargeFolio, text) => {
    expect(
      saasCfdiAttentionText({
        documentKind: "I",
        chargeFolio,
        reason: "charge_pending",
        error: { kind: "unknown", code: "CHARGE_RESULT_PENDING" },
      }),
    ).toBe(text);
  });

  it("cobro sin confirmar: no dice que falló el timbrado", () => {
    const error = { kind: "unknown", code: "CHARGE_RESULT_UNKNOWN" };
    expect(saasCfdiAttentionText({ chargeFolio: "C-1", reason: "in_review", error })).toBe(
      "La factura de C-1 está en revisión · Stripe no confirmó el cobro",
    );
    expect(saasCfdiReviewText("I", error, "stamp")).toBe(
      "Stripe no confirmó a tiempo si cobró la tarjeta. Revisa el cobro en Stripe y después reintenta.",
    );
  });

  it("cancelación en proceso con aviso", () => {
    expect(
      saasCfdiAttentionText({
        chargeFolio: "C-1",
        reason: "cancel_waiting",
        error: { kind: "unknown", code: "CANCEL_PENDING_NOTICE" },
      }),
    ).toBe("La factura de C-1 sigue vigente · la cancelación sigue sin respuesta final del SAT");
  });
});

describe("comprobante retenido", () => {
  it.each([
    ["I", "La factura"],
    ["P", "El complemento de pago"],
    ["E", "La nota de crédito"],
  ])("T6: %s en espera, sin prometer que sale solo", (documentKind, the) => {
    for (const reason of ["pending", "retrying", "charge_pending", "original_check"] as const) {
      expect(
        saasCfdiAttentionText({
          documentKind,
          chargeFolio: "TLXC-1",
          reason,
          holdReason: "account_not_enabled",
        }),
      ).toBe(`${the} de TLXC-1 está en espera · la facturación de la cuenta no está activada`);
    }
  });

  it("retenido por fecha: no culpa a la activación", () => {
    expect(
      saasCfdiAttentionText({
        chargeFolio: "TLXC-1",
        reason: "charge_pending",
        holdReason: "before_account_start",
      }),
    ).toBe(
      "La factura de TLXC-1 está en espera · el cobro es anterior al inicio de facturación de la cuenta",
    );
  });

  it("lo que hay que corregir y las cancelaciones conservan su texto", () => {
    const held = { chargeFolio: "C-1", holdReason: "account_not_enabled" as const };
    expect(saasCfdiAttentionText({ ...held, reason: "waiting_receiver" })).toBe(
      "La factura de C-1 espera datos fiscales",
    );
    expect(saasCfdiAttentionText({ ...held, reason: "in_review" })).toMatch(/está en revisión/);
    expect(saasCfdiAttentionText({ ...held, reason: "cancel_waiting" })).toMatch(/sigue vigente/);
  });

  it.each([
    [
      "account_not_enabled",
      "La facturación de esta cuenta no está activada.",
      " El comprobante queda en espera y sale solo cuando se active.",
    ],
    [
      "before_account_start",
      "Este cobro es anterior al inicio de facturación de la cuenta.",
      " El comprobante queda en espera y no sale solo.",
    ],
  ] as const)("retenido (%s): con la original cancelada, solo la primera frase", (reason, first, rest) => {
    expect(saasCfdiHoldText(reason, true)).toBe(first);
    expect(saasCfdiHoldText(reason)).toBe(first + rest);
  });

  it("sin motivo no hay texto de espera", () => {
    expect(saasCfdiHoldText(null)).toBeNull();
    expect(saasCfdiHoldText(null, true)).toBeNull();
    expect(saasCfdiHoldText(undefined)).toBeNull();
  });
});
