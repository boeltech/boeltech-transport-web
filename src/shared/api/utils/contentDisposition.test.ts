import { describe, expect, it } from "vitest";
import {
  parseContentDispositionFileName,
  resolveDownloadFileName,
} from "./contentDisposition";

describe("parseContentDispositionFileName", () => {
  it("lee filename* UTF-8", () => {
    expect(
      parseContentDispositionFileName(
        "attachment; filename*=UTF-8''CFDI_ABC_2026-09.zip",
      ),
    ).toBe("CFDI_ABC_2026-09.zip");
  });

  it("lee filename entre comillas", () => {
    expect(
      parseContentDispositionFileName(
        'attachment; filename="cfdi-A-78.pdf"',
      ),
    ).toBe("cfdi-A-78.pdf");
  });

  it("lee filename sin comillas", () => {
    expect(
      parseContentDispositionFileName("attachment; filename=rep-P-1.xml"),
    ).toBe("rep-P-1.xml");
  });

  it("null si falta header", () => {
    expect(parseContentDispositionFileName(undefined)).toBeNull();
    expect(parseContentDispositionFileName(null)).toBeNull();
  });
});

describe("resolveDownloadFileName", () => {
  it("prefiere Content-Disposition sobre el fallback", () => {
    expect(
      resolveDownloadFileName(
        {
          "content-disposition":
            'attachment; filename="cfdi-A-78.pdf"',
        },
        "cfdi.pdf",
      ),
    ).toBe("cfdi-A-78.pdf");
  });

  it("usa fallback si falta el header", () => {
    expect(resolveDownloadFileName({}, "cfdi.pdf")).toBe("cfdi.pdf");
    expect(resolveDownloadFileName(undefined, "rep.xml")).toBe("rep.xml");
  });
});
