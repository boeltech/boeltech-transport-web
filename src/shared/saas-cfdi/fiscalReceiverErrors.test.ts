import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@shared/api/interceptors/error-handler";
import {
  applyFiscalReceiverIssues,
  fiscalReceiverIssuesToast,
  fiscalRequiredRule,
  isEmptyValueZodMessage,
  mapFiscalReceiverIssues,
  readFiscalReceiverErrorIssues,
  readFiscalReceiverInvalidDetails,
  type FiscalReceiverField,
} from "./fiscalReceiverErrors";

const LABELS: Record<FiscalReceiverField, string> = {
  rfc: "RFC",
  postalCode: "Código postal fiscal",
  legalName: "Razón social",
  taxRegime: "Régimen fiscal",
  cfdiUse: "Para qué se usa la factura",
  billingEmail: "Correo para recibir facturas",
};

const LEGAL_NAME_MSG =
  "La razón social no debe incluir el régimen societario («SA»). Escríbela como en tu constancia de situación fiscal.";

describe("mapFiscalReceiverIssues", () => {
  it("mapea snake_case a campos del formulario en orden visual", () => {
    const issues = mapFiscalReceiverIssues({
      missing: ["billing_email", "tax_regime", "postal_code"],
      errors: [
        { code: "legal_name_has_societary_regime", field: "legal_name", message: LEGAL_NAME_MSG },
        { code: "invalid_rfc", field: "rfc", message: "El RFC no es válido." },
      ],
    });
    expect(issues.map((i) => i.field)).toEqual([
      "rfc",
      "postalCode",
      "legalName",
      "taxRegime",
      "billingEmail",
    ]);
    expect(issues.find((i) => i.field === "postalCode")).toEqual({
      field: "postalCode",
      kind: "missing",
      message: "Falta.",
    });
    expect(issues.find((i) => i.field === "legalName")?.message).toBe(LEGAL_NAME_MSG);
  });

  it("el error de formato gana sobre el faltante del mismo campo e ignora campos desconocidos", () => {
    const issues = mapFiscalReceiverIssues(
      {
        missing: ["billing_email", "foo"],
        errors: [
          { code: "invalid_billing_email", field: "billing_email", message: "El correo no es válido." },
        ],
      },
      { missingMessage: (f) => (f === "postalCode" ? "Falta CP." : "Falta.") },
    );
    expect(issues).toEqual([
      { field: "billingEmail", kind: "invalid", message: "El correo no es válido." },
    ]);
  });
});

describe("fiscalReceiverIssuesToast", () => {
  it("con un dato muestra su mensaje concreto", () => {
    const issues = mapFiscalReceiverIssues({
      errors: [{ code: "x", field: "legal_name", message: LEGAL_NAME_MSG }],
    });
    expect(fiscalReceiverIssuesToast(issues, LABELS)).toBe(`Razón social: ${LEGAL_NAME_MSG}`);
  });

  it("con varios muestra «Revisa N datos marcados»", () => {
    const issues = mapFiscalReceiverIssues({ missing: ["postal_code", "tax_regime"] });
    expect(fiscalReceiverIssuesToast(issues, LABELS)).toBe("Revisa 2 datos marcados");
  });

  it("sin datos devuelve null (el llamador decide)", () => {
    expect(fiscalReceiverIssuesToast([], LABELS)).toBeNull();
  });
});

describe("readFiscalReceiverInvalidDetails", () => {
  it("lee details.missing y details.errors del 422 FISCAL_RECEIVER_INVALID", () => {
    const error = new ApiError("Datos fiscales inválidos", 422, "FISCAL_RECEIVER_INVALID", {
      missing: ["postal_code"],
      errors: [{ code: "x", field: "legal_name", message: LEGAL_NAME_MSG }],
    });
    expect(readFiscalReceiverInvalidDetails(error)).toEqual({
      missing: ["postal_code"],
      errors: [{ code: "x", field: "legal_name", message: LEGAL_NAME_MSG }],
    });
  });

  it("devuelve null con otro código o un error que no es del API", () => {
    expect(
      readFiscalReceiverInvalidDetails(new ApiError("x", 422, "VALIDATION_ERROR", {})),
    ).toBeNull();
    expect(readFiscalReceiverInvalidDetails(new Error("x"))).toBeNull();
  });
});

describe("readFiscalReceiverErrorIssues", () => {
  it("422: usa missing/errors del dominio", () => {
    const error = new ApiError("x", 422, "FISCAL_RECEIVER_INVALID", {
      missing: [],
      errors: [{ code: "invalid_billing_email", field: "billing_email", message: "El correo no es válido." }],
    });
    expect(readFiscalReceiverErrorIssues(error)).toEqual([
      { field: "billingEmail", kind: "invalid", message: "El correo no es válido." },
    ]);
  });

  it("400 VALIDATION_ERROR (fieldErrors de zod): vacío → «Falta.», formato → texto por campo", () => {
    const error = new ApiError("Datos de entrada inválidos", 400, "VALIDATION_ERROR", {
      postal_code: ["Invalid"],
      legal_name: ["String must contain at least 1 character(s)"],
      rfc: ["String must contain at least 12 character(s)"],
    });
    expect(
      readFiscalReceiverErrorIssues(error, {
        missingMessage: (f) => (f === "postalCode" ? "Falta CP." : "Falta."),
      }),
    ).toEqual([
      { field: "rfc", kind: "invalid", message: "El RFC debe tener 12 o 13 caracteres." },
      { field: "postalCode", kind: "invalid", message: "Deben ser 5 dígitos." },
      { field: "legalName", kind: "missing", message: "Falta." },
    ]);
  });

  it("400 VALIDATION_ERROR con mensajes de zod 4 (el API): vacío → «Falta.» (Q17)", () => {
    const error = new ApiError("Datos de entrada inválidos", 400, "VALIDATION_ERROR", {
      legal_name: ["Too small: expected string to have >=1 characters"],
      tax_regime: ["Invalid input: expected string, received undefined"],
      rfc: ["Too small: expected string to have >=12 characters"],
      postal_code: ["Invalid string: must match pattern /^\\d{5}$/"],
    });
    expect(readFiscalReceiverErrorIssues(error)).toEqual([
      { field: "rfc", kind: "invalid", message: "El RFC debe tener 12 o 13 caracteres." },
      { field: "postalCode", kind: "invalid", message: "Deben ser 5 dígitos." },
      { field: "legalName", kind: "missing", message: "Falta." },
      { field: "taxRegime", kind: "missing", message: "Falta." },
    ]);
  });

  it("otro error → []", () => {
    expect(readFiscalReceiverErrorIssues(new ApiError("x", 500, "INTERNAL"))).toEqual([]);
  });
});

describe("applyFiscalReceiverIssues", () => {
  it("marca cada campo y enfoca solo el primero", () => {
    const setError = vi.fn();
    const issues = mapFiscalReceiverIssues({
      missing: ["tax_regime"],
      errors: [{ code: "x", field: "legal_name", message: LEGAL_NAME_MSG }],
    });
    applyFiscalReceiverIssues(issues, setError, { focusFirst: true });
    expect(setError).toHaveBeenNthCalledWith(
      1,
      "legalName",
      { type: "server", message: LEGAL_NAME_MSG },
      { shouldFocus: true },
    );
    expect(setError).toHaveBeenNthCalledWith(
      2,
      "taxRegime",
      { type: "required", message: "Falta." },
      { shouldFocus: false },
    );
  });
});

describe("isEmptyValueZodMessage / fiscalRequiredRule (Q17)", () => {
  it("reconoce vacío en zod 3 y zod 4, pero no un mínimo mayor a 1", () => {
    expect(isEmptyValueZodMessage("Required")).toBe(true);
    expect(isEmptyValueZodMessage("String must contain at least 1 character(s)")).toBe(true);
    expect(isEmptyValueZodMessage("Too small: expected string to have >=1 characters")).toBe(true);
    expect(isEmptyValueZodMessage("Invalid input: expected string, received undefined")).toBe(true);
    expect(isEmptyValueZodMessage("Too small: expected string to have >=12 characters")).toBe(false);
    expect(isEmptyValueZodMessage("Invalid string: must match pattern")).toBe(false);
  });

  it("solo espacios cuenta como vacío", () => {
    const rule = fiscalRequiredRule("Falta.");
    expect(rule.validate("   ")).toBe("Falta.");
    expect(rule.validate("")).toBe("Falta.");
    expect(rule.validate(undefined)).toBe("Falta.");
    expect(rule.validate(" ALFA ")).toBe(true);
  });
});
