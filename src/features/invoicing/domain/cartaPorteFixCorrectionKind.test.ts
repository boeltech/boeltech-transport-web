import { describe, expect, it } from "vitest";
import {
  isStopDomicilioIssueCode,
  resolveCartaPorteFixCorrectionKind,
} from "./cartaPorteFixCorrectionKind";

describe("resolveCartaPorteFixCorrectionKind (A1-F2 H-3)", () => {
  it("RFC → rfc", () => {
    expect(resolveCartaPorteFixCorrectionKind("CP31_STOP_RFC_REQUIRED")).toBe(
      "rfc",
    );
    expect(resolveCartaPorteFixCorrectionKind("CP31_STOP_RFC_INVALID")).toBe(
      "rfc",
    );
  });

  it("domicilio / CP → address", () => {
    expect(
      resolveCartaPorteFixCorrectionKind("CP31_STOP_DOMICILIO_INCOMPLETE"),
    ).toBe("address");
    expect(
      resolveCartaPorteFixCorrectionKind("CP31_POSTAL_CODE_NOT_IN_CATALOG"),
    ).toBe("address");
    expect(
      resolveCartaPorteFixCorrectionKind("CP31_POSTAL_CODE_CATALOG_MISMATCH"),
    ).toBe("address");
  });

  it("isStopDomicilioIssueCode", () => {
    expect(isStopDomicilioIssueCode("CP31_POSTAL_CODE_NOT_IN_CATALOG")).toBe(
      true,
    );
    expect(isStopDomicilioIssueCode("CP31_STOP_RFC_REQUIRED")).toBe(false);
  });
});
