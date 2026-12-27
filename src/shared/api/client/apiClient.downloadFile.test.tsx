import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AxiosError, type InternalAxiosRequestConfig } from "axios";
import { apiClient } from "./apiClient";

describe("apiClient.downloadFile", () => {
  const click = vi.fn();
  let anchor: {
    download: string;
    href: string;
    click: typeof click;
    target?: string;
    rel?: string;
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

  it("prefiere Content-Disposition sobre el filename arg", async () => {
    const axios = apiClient.getAxiosInstance();
    vi.spyOn(axios, "get").mockResolvedValue({
      data: new Blob(["x"]),
      headers: {
        "content-disposition": 'attachment; filename="cfdi-A-78.pdf"',
      },
    } as never);

    await apiClient.downloadFile("/invoices/1/pdf", "hint.pdf");

    expect(anchor.download).toBe("cfdi-A-78.pdf");
    expect(click).toHaveBeenCalled();
  });

  it("usa el filename arg si falta el header", async () => {
    const axios = apiClient.getAxiosInstance();
    vi.spyOn(axios, "get").mockResolvedValue({
      data: new Blob(["x"]),
      headers: {},
    } as never);

    await apiClient.downloadFile("/exports/x.csv", "estado-cuenta.csv");

    expect(anchor.download).toBe("estado-cuenta.csv");
  });

  it("un error JSON que llega como Blob conserva code y mensaje del API", async () => {
    const adapter = vi.fn((config: InternalAxiosRequestConfig) =>
      Promise.reject(
        new AxiosError("422", "ERR_BAD_REQUEST", config, null, {
          status: 422,
          statusText: "",
          headers: {},
          config,
          data: new Blob([
            JSON.stringify({ error: "Este corte no tiene recibos.", code: "PAY_RUN_RECEIPTS_EMPTY" }),
          ]),
        }),
      ),
    );

    await expect(
      apiClient.downloadFile("/settlements/pay-runs/weekly/receipts", "r.pdf", { adapter }),
    ).rejects.toMatchObject({
      status: 422,
      code: "PAY_RUN_RECEIPTS_EMPTY",
      message: "Este corte no tiene recibos.",
    });
    expect(click).not.toHaveBeenCalled();
  });

  it("cae a download si no hay header ni filename", async () => {
    const axios = apiClient.getAxiosInstance();
    vi.spyOn(axios, "get").mockResolvedValue({
      data: new Blob(["x"]),
      headers: {},
    } as never);

    await apiClient.downloadFile("/exports/x.bin");

    expect(anchor.download).toBe("download");
  });
});
