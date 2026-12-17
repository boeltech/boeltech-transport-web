import { describe, expect, it } from "vitest";
import {
  canOfferRetryStamp,
  parseStampUnconfirmed,
  resolveConsultPacFeedback,
  secondsToRetryMinutes,
} from "./consultPacDecision";

const base = {
  recovered: false,
  outcome: null,
  canRetryStamp: false,
  retryAfterSeconds: null,
} as const;

describe("secondsToRetryMinutes", () => {
  it.each([
    [1, 1],
    [60, 1],
    [61, 2],
    [119, 2],
    [300, 5],
  ])("%s s → %s min (hacia arriba)", (seconds, minutes) => {
    expect(secondsToRetryMinutes(seconds)).toBe(minutes);
  });

  it.each([null, undefined, 0, -5, Number.NaN, Number.POSITIVE_INFINITY])(
    "%s → sin plazo",
    (seconds) => {
      expect(secondsToRetryMinutes(seconds)).toBeNull();
    },
  );
});

describe("resolveConsultPacFeedback", () => {
  it("stamped y released_to_draft son desenlaces distintos", () => {
    expect(
      resolveConsultPacFeedback({ ...base, outcome: "stamped" }).kind,
    ).toBe("stamped");
    expect(
      resolveConsultPacFeedback({ ...base, outcome: "released_to_draft" }).kind,
    ).toBe("released_to_draft");
  });

  it("unresponsive usa retry_after_seconds redondeado a minutos", () => {
    const feedback = resolveConsultPacFeedback({
      ...base,
      outcome: "unresponsive",
      retryAfterSeconds: 90,
    });
    expect(feedback).toEqual({
      kind: "unresponsive",
      retryAfterMinutes: 2,
      showSupportHint: false,
    });
  });

  it("unresponsive sin plazo y sin reintento remite a soporte", () => {
    expect(
      resolveConsultPacFeedback({ ...base, outcome: "unresponsive" })
        .showSupportHint,
    ).toBe(true);
  });

  it("unresponsive sin plazo pero con reintento no remite a soporte", () => {
    expect(
      resolveConsultPacFeedback({
        ...base,
        outcome: "unresponsive",
        canRetryStamp: true,
      }).showSupportHint,
    ).toBe(false);
  });

  it("API anterior a M2-0: deriva de recovered", () => {
    expect(resolveConsultPacFeedback({ ...base, recovered: true }).kind).toBe(
      "stamped",
    );
    expect(resolveConsultPacFeedback(base).kind).toBe("legacy");
  });
});

describe("canOfferRetryStamp", () => {
  const result = {
    invoice: { id: "inv-1" },
    outcome: "unresponsive" as const,
    canRetryStamp: true,
  };
  const invoice = { id: "inv-1", status: "stamping" };

  it("ofrece el reintento solo con unresponsive + can_retry_stamp + permiso + factura colgada", () => {
    expect(canOfferRetryStamp({ result, invoice, canExecute: true })).toBe(
      true,
    );
  });

  it("sin invoices.execute no se ofrece", () => {
    expect(canOfferRetryStamp({ result, invoice, canExecute: false })).toBe(
      false,
    );
  });

  it("sin can_retry_stamp no se ofrece", () => {
    expect(
      canOfferRetryStamp({
        result: { ...result, canRetryStamp: false },
        invoice,
        canExecute: true,
      }),
    ).toBe(false);
  });

  it.each(["stamped", "released_to_draft"] as const)(
    "con %s no se ofrece aunque canRetryStamp venga en true",
    (outcome) => {
      expect(
        canOfferRetryStamp({
          result: { ...result, outcome },
          invoice,
          canExecute: true,
        }),
      ).toBe(false);
    },
  );

  it("sin resultado o de otra factura no se ofrece", () => {
    expect(canOfferRetryStamp({ result: null, invoice, canExecute: true })).toBe(
      false,
    );
    expect(
      canOfferRetryStamp({
        result: { ...result, invoice: { id: "otra" } },
        invoice,
        canExecute: true,
      }),
    ).toBe(false);
  });

  it.each(["draft", "stamped", "cancelled"])(
    "con la factura en %s no se ofrece",
    (status) => {
      expect(
        canOfferRetryStamp({
          result,
          invoice: { id: "inv-1", status },
          canExecute: true,
        }),
      ).toBe(false);
    },
  );
});

describe("parseStampUnconfirmed", () => {
  it("lee retry_after_seconds de details en snake_case", () => {
    expect(
      parseStampUnconfirmed({
        code: "INVOICE_STAMP_UNCONFIRMED",
        details: { retry_after_seconds: 120 },
      }),
    ).toEqual({ retryAfterSeconds: 120 });
  });

  it("tolera details ausente o plazo inválido", () => {
    expect(
      parseStampUnconfirmed({ code: "INVOICE_STAMP_UNCONFIRMED" }),
    ).toEqual({ retryAfterSeconds: null });
    expect(
      parseStampUnconfirmed({
        code: "INVOICE_STAMP_UNCONFIRMED",
        details: { retry_after_seconds: "x" },
      }),
    ).toEqual({ retryAfterSeconds: null });
  });

  it("otros códigos o valores no son este error", () => {
    expect(parseStampUnconfirmed({ code: "OTHER" })).toBeNull();
    expect(parseStampUnconfirmed(null)).toBeNull();
    expect(parseStampUnconfirmed("INVOICE_STAMP_UNCONFIRMED")).toBeNull();
  });
});
