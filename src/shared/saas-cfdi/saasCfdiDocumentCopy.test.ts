import { describe, expect, it } from "vitest";
import {
  orderSaasCfdiDocuments,
  resolveTenantSaasCfdiDocuments,
  saasCfdiDocumentLabel,
} from "./saasCfdiDocumentCopy";
import {
  mapSaasCfdiDocuments,
  type SaasCfdiDocument,
  type SaasCfdiTenantAddon,
} from "./types";

const doc = (
  over: Partial<SaasCfdiDocument> & Pick<SaasCfdiDocument, "id" | "kind">,
): SaasCfdiDocument => ({
  series: "TLX",
  folio: 1,
  uuid: null,
  stampedAt: null,
  hasPdf: true,
  hasXml: true,
  ...over,
});

describe("saasCfdiDocumentLabel", () => {
  it("labels I / P / E for download CTAs", () => {
    expect(saasCfdiDocumentLabel("I")).toBe("Ingreso");
    expect(saasCfdiDocumentLabel("P")).toBe("Complemento de pago");
    expect(saasCfdiDocumentLabel("E")).toBe("Nota de crédito");
  });
});

describe("orderSaasCfdiDocuments", () => {
  it("orders I, then P by stampedAt, then E", () => {
    const ordered = orderSaasCfdiDocuments([
      doc({ id: "e-1", kind: "E", stampedAt: "2026-10-06T12:00:00.000Z" }),
      doc({ id: "p-2", kind: "P", stampedAt: "2026-10-05T18:00:00.000Z" }),
      doc({ id: "p-1", kind: "P", stampedAt: "2026-10-05T12:00:00.000Z" }),
      doc({ id: "i-1", kind: "I", stampedAt: "2026-10-01T12:00:00.000Z" }),
    ]);
    expect(ordered.map((d) => d.id)).toEqual(["i-1", "p-1", "p-2", "e-1"]);
  });
});

describe("resolveTenantSaasCfdiDocuments", () => {
  it("returns ordered documents when the addon carries documents[]", () => {
    const addon: SaasCfdiTenantAddon = {
      statusView: "invoiced_credit",
      series: "TLX",
      folio: 1,
      hasPdf: true,
      hasXml: true,
      repCount: 1,
      creditNote: true,
      id: "i-1",
      documents: [
        doc({ id: "e-1", kind: "E" }),
        doc({ id: "i-1", kind: "I" }),
        doc({ id: "p-1", kind: "P" }),
      ],
    };
    expect(resolveTenantSaasCfdiDocuments(addon).map((d) => d.id)).toEqual([
      "i-1",
      "p-1",
      "e-1",
    ]);
  });

  it("falls back to primary ingreso when documents[] is empty but id+has_* exist", () => {
    const addon: SaasCfdiTenantAddon = {
      statusView: "invoiced_cash",
      series: "TLX",
      folio: 12,
      hasPdf: true,
      hasXml: true,
      repCount: 0,
      creditNote: false,
      id: "cfdi-legacy",
      uuid: "uuid-legacy",
      documents: [],
    };
    expect(resolveTenantSaasCfdiDocuments(addon)).toEqual([
      {
        id: "cfdi-legacy",
        kind: "I",
        series: "TLX",
        folio: 12,
        uuid: "uuid-legacy",
        stampedAt: null,
        hasPdf: true,
        hasXml: true,
      },
    ]);
  });

  it("returns [] without addon, without id, or without hasPdf/hasXml", () => {
    expect(resolveTenantSaasCfdiDocuments(null)).toEqual([]);
    expect(
      resolveTenantSaasCfdiDocuments({
        statusView: "credit_open",
        series: "TLX",
        folio: 1,
        hasPdf: true,
        hasXml: true,
        repCount: 0,
        creditNote: false,
      }),
    ).toEqual([]);
    expect(
      resolveTenantSaasCfdiDocuments({
        statusView: "credit_open",
        series: "TLX",
        folio: 1,
        hasPdf: false,
        hasXml: false,
        repCount: 0,
        creditNote: false,
        id: "cfdi-x",
      }),
    ).toEqual([]);
  });
});

describe("mapSaasCfdiDocuments", () => {
  it("maps snake_case documents and drops invalid kinds / missing id", () => {
    expect(
      mapSaasCfdiDocuments([
        {
          id: "i-1",
          kind: "I",
          series: "TLX",
          folio: 1,
          uuid: "u-1",
          stamped_at: "2026-10-01T12:00:00.000Z",
          has_pdf: true,
          has_xml: true,
        },
        { id: "bad", kind: "X" },
        { id: "", kind: "P" },
        {
          id: "p-1",
          kind: "P",
          has_pdf: false,
          has_xml: true,
        },
      ]),
    ).toEqual([
      {
        id: "i-1",
        kind: "I",
        series: "TLX",
        folio: 1,
        uuid: "u-1",
        stampedAt: "2026-10-01T12:00:00.000Z",
        hasPdf: true,
        hasXml: true,
      },
      {
        id: "p-1",
        kind: "P",
        series: null,
        folio: null,
        uuid: null,
        stampedAt: null,
        hasPdf: false,
        hasXml: true,
      },
    ]);
  });

  it("defaults empty / null raw to []", () => {
    expect(mapSaasCfdiDocuments(null)).toEqual([]);
    expect(mapSaasCfdiDocuments(undefined)).toEqual([]);
    expect(mapSaasCfdiDocuments([])).toEqual([]);
  });
});
