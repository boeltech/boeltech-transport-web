import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient } from "@shared/api";
import { billingApi } from "./billingApi";

/**
 * F3 — trust Content-Disposition en descarga tenant SaaS.
 * SoT stem: `cfdi-{Serie}-{Folio}.{ext}` (pedido nomenclatura-unica).
 * API emite CD vía `buildFiscalDownloadFileName`; FE no reimplementa.
 */
describe("billingApi.downloadSaasCfdi* — trust Content-Disposition (F3)", () => {
  const click = vi.fn();
  let anchor: {
    download: string;
    href: string;
    click: typeof click;
  };

  beforeEach(() => {
    click.mockReset();
    anchor = { download: "", href: "", click };
    const realCreate = Document.prototype.createElement.bind(document);
    vi.spyOn(document, "createElement").mockImplementation((tag, options) => {
      if (tag === "a") return anchor as unknown as HTMLAnchorElement;
      return realCreate(tag, options);
    });
    vi.spyOn(document.body, "appendChild").mockImplementation((node) => node);
    vi.spyOn(document.body, "removeChild").mockImplementation((node) => node);
    vi.stubGlobal("URL", {
      createObjectURL: vi.fn(() => "blob:mock"),
      revokeObjectURL: vi.fn(),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("PDF: basename SoT cfdi-TLX-N.pdf cuando CD viene en respuesta", async () => {
    const axios = apiClient.getAxiosInstance();
    const getSpy = vi.spyOn(axios, "get").mockResolvedValue({
      data: new Blob(["pdf"]),
      headers: {
        "content-disposition": 'attachment; filename="cfdi-TLX-1.pdf"',
      },
    } as never);

    await billingApi.downloadSaasCfdiPdf("inv-1", "cfdi-abc");

    expect(getSpy).toHaveBeenCalledWith(
      "/billing/saas-invoices/inv-1/cfdis/cfdi-abc/pdf",
      expect.objectContaining({ responseType: "blob" }),
    );
    expect(anchor.download).toBe("cfdi-TLX-1.pdf");
    expect(click).toHaveBeenCalled();
  });

  it("XML: basename SoT cfdi-TLX-N.xml cuando CD viene en respuesta", async () => {
    const axios = apiClient.getAxiosInstance();
    vi.spyOn(axios, "get").mockResolvedValue({
      data: new Blob(["xml"]),
      headers: {
        "content-disposition": 'attachment; filename="cfdi-TLX-12.xml"',
      },
    } as never);

    await billingApi.downloadSaasCfdiXml("inv-2", "cfdi-xyz");

    expect(anchor.download).toBe("cfdi-TLX-12.xml");
  });

  it("PDF: prefiere CD sobre fallback genérico cfdi.pdf", async () => {
    const axios = apiClient.getAxiosInstance();
    vi.spyOn(axios, "get").mockResolvedValue({
      data: new Blob(["pdf"]),
      headers: {
        "content-disposition": 'attachment; filename="cfdi-TLX-3.pdf"',
      },
    } as never);

    await billingApi.downloadSaasCfdiPdf("inv-3", "cfdi-3", "cfdi.pdf");

    expect(anchor.download).toBe("cfdi-TLX-3.pdf");
  });

  it("sin Content-Disposition: fallback genérico cfdi.pdf / cfdi.xml", async () => {
    const axios = apiClient.getAxiosInstance();
    vi.spyOn(axios, "get").mockResolvedValue({
      data: new Blob(["x"]),
      headers: {},
    } as never);

    await billingApi.downloadSaasCfdiPdf("inv-4", "cfdi-4");
    expect(anchor.download).toBe("cfdi.pdf");

    await billingApi.downloadSaasCfdiXml("inv-4", "cfdi-4");
    expect(anchor.download).toBe("cfdi.xml");
  });
});
