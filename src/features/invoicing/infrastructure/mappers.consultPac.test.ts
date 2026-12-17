import { describe, expect, it } from "vitest";
import { mapConsultPacResult } from "./mappers";

const invoiceRaw = {
  id: "inv-1",
  tenant_id: "t-1",
  serie: "A",
  folio: 7,
  status: "stamping",
  concepts: [],
  trips: [],
  payments: [],
};

describe("mapConsultPacResult (M2-0)", () => {
  it("mapea outcome, can_retry_stamp y retry_after_seconds a camelCase", () => {
    const result = mapConsultPacResult({
      invoice: invoiceRaw,
      recovered: false,
      pac_message: "Sin respuesta",
      outcome: "unresponsive",
      can_retry_stamp: true,
      retry_after_seconds: 120,
    });

    expect(result.outcome).toBe("unresponsive");
    expect(result.canRetryStamp).toBe(true);
    expect(result.retryAfterSeconds).toBe(120);
    expect(result.recovered).toBe(false);
    expect(result.pacMessage).toBe("Sin respuesta");
    expect(result.invoice.id).toBe("inv-1");
  });

  it.each(["stamped", "released_to_draft", "unresponsive"] as const)(
    "conserva el outcome %s sin mezclarlo con otro",
    (outcome) => {
      const result = mapConsultPacResult({
        invoice: invoiceRaw,
        recovered: outcome === "stamped",
        outcome,
        can_retry_stamp: false,
      });
      expect(result.outcome).toBe(outcome);
    },
  );

  it("sin retry_after_seconds queda en null (no inventa plazo)", () => {
    const result = mapConsultPacResult({
      invoice: invoiceRaw,
      recovered: false,
      outcome: "unresponsive",
      can_retry_stamp: false,
    });
    expect(result.retryAfterSeconds).toBeNull();
  });

  it.each([0, -3, "abc"])("retry_after_seconds inválido (%s) → null", (raw) => {
    const result = mapConsultPacResult({
      invoice: invoiceRaw,
      recovered: false,
      outcome: "unresponsive",
      retry_after_seconds: raw,
    });
    expect(result.retryAfterSeconds).toBeNull();
  });

  it("API anterior a M2-0 con recovered=true: outcome stamped y sin reintento", () => {
    const result = mapConsultPacResult({
      invoice: invoiceRaw,
      recovered: true,
      pac_message: null,
    });
    expect(result.outcome).toBe("stamped");
    expect(result.canRetryStamp).toBe(false);
    expect(result.retryAfterSeconds).toBeNull();
    expect(result.pacMessage).toBeNull();
  });

  it("API anterior a M2-0 con recovered=false: sin outcome y sin «Reintentar timbrado»", () => {
    const result = mapConsultPacResult({
      invoice: invoiceRaw,
      recovered: false,
      pac_message: "Sin respuesta del PAC",
      can_retry_stamp: true,
    });
    expect(result.outcome).toBeNull();
    expect(result.canRetryStamp).toBe(false);
  });

  it("outcome desconocido se trata como ausente", () => {
    const result = mapConsultPacResult({
      invoice: invoiceRaw,
      recovered: false,
      outcome: "otra_cosa",
      can_retry_stamp: true,
    });
    expect(result.outcome).toBeNull();
    expect(result.canRetryStamp).toBe(false);
  });

  it("can_retry_stamp solo es true con el booleano true", () => {
    const result = mapConsultPacResult({
      invoice: invoiceRaw,
      recovered: false,
      outcome: "unresponsive",
      can_retry_stamp: "true",
    });
    expect(result.canRetryStamp).toBe(false);
  });
});
