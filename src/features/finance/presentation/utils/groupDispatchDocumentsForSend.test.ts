import { describe, expect, it } from "vitest";
import type { DispatchDocumentItem } from "@features/invoicing";
import {
  dispatchDocumentSelectionKey,
  formatDispatchDocumentLabel,
  groupDispatchDocumentsForSend,
  resolveDispatchGroupHeading,
} from "./groupDispatchDocumentsForSend";

function makeDoc(
  overrides: Partial<DispatchDocumentItem> &
    Pick<DispatchDocumentItem, "id" | "documentKind" | "groupKey">,
): DispatchDocumentItem {
  return {
    clientId: "client-1",
    clientName: "Cliente Uno",
    receiverRfc: "AAA010101AAA",
    folioLabel: "A-1",
    amount: 1160,
    currency: "MXN",
    stampedAt: "2026-08-01T12:00:00.000Z",
    dispatchSentAt: null,
    relatedInvoices: [],
    howItSends: "confirm",
    billingSchemeId: null,
    billingSchemeName: null,
    nextCutAt: null,
    lastDispatchError: null,
    ...overrides,
  };
}

describe("groupDispatchDocumentsForSend", () => {
  it("groups by API groupKey and picks sample invoice/payment", () => {
    const docs = [
      makeDoc({
        id: "inv-1",
        documentKind: "invoice",
        groupKey: "client-1",
        folioLabel: "A-1",
      }),
      makeDoc({
        id: "pay-1",
        documentKind: "rep",
        groupKey: "client-1",
        folioLabel: "REP-abcdef12",
        amount: 500,
      }),
      makeDoc({
        id: "inv-2",
        documentKind: "invoice",
        groupKey: "client-2",
        clientId: "client-2",
        clientName: "Dos",
        receiverRfc: "BBB010101BBB",
        folioLabel: "B-2",
      }),
    ];

    const groups = groupDispatchDocumentsForSend(docs);
    expect(groups).toHaveLength(2);

    const mixed = groups.find((g) => g.groupKey === "client-1")!;
    expect(mixed.documents).toHaveLength(2);
    expect(mixed.sampleInvoiceId).toBe("inv-1");
    expect(mixed.samplePaymentId).toBe("pay-1");

    const onlyInvoice = groups.find((g) => g.groupKey === "client-2")!;
    expect(onlyInvoice.sampleInvoiceId).toBe("inv-2");
    expect(onlyInvoice.samplePaymentId).toBeNull();
  });

  it("uses payment sample when group is REP-only", () => {
    const groups = groupDispatchDocumentsForSend([
      makeDoc({
        id: "pay-9",
        documentKind: "rep",
        groupKey: "rfc:AAA010101AAA",
        clientId: null,
        folioLabel: "REP-zzzzzzzz",
      }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.sampleInvoiceId).toBeNull();
    expect(groups[0]!.samplePaymentId).toBe("pay-9");
  });
});

describe("formatDispatchDocumentLabel", () => {
  it("uses seudofolio only for REP without related (F0)", () => {
    expect(
      formatDispatchDocumentLabel({
        documentKind: "rep",
        folioLabel: "REP-abcdef12",
      }),
    ).toBe("REP-abcdef12");
    expect(
      formatDispatchDocumentLabel({
        documentKind: "rep",
        folioLabel: "REP-abcdef12",
        relatedInvoices: [],
    howItSends: "confirm",
    billingSchemeId: null,
    billingSchemeName: null,
    nextCutAt: null,
    lastDispatchError: null,
      }),
    ).toBe("REP-abcdef12");
  });

  it("appends related folios with UI cap 2 +N (F1)", () => {
    expect(
      formatDispatchDocumentLabel({
        documentKind: "rep",
        folioLabel: "REP-abcdef12",
        relatedInvoices: [{ folioLabel: "A-71" }],
      }),
    ).toBe("REP-abcdef12 · A-71");
    expect(
      formatDispatchDocumentLabel({
        documentKind: "rep",
        folioLabel: "REP-abcdef12",
        relatedInvoices: [
          { folioLabel: "A-71" },
          { folioLabel: "B-2" },
          { folioLabel: "C-3" },
        ],
      }),
    ).toBe("REP-abcdef12 · A-71, B-2 +1");
  });

  it("returns folio for invoices (ignores related)", () => {
    expect(
      formatDispatchDocumentLabel({
        documentKind: "invoice",
        folioLabel: "A-10",
        relatedInvoices: [{ folioLabel: "X-1" }],
      }),
    ).toBe("A-10");
  });
});

describe("dispatchDocumentSelectionKey", () => {
  it("namespaces by kind", () => {
    expect(
      dispatchDocumentSelectionKey({ documentKind: "invoice", id: "x" }),
    ).toBe("invoice:x");
    expect(
      dispatchDocumentSelectionKey({ documentKind: "rep", id: "x" }),
    ).toBe("rep:x");
  });
});

describe("formatDispatchDocumentLabel REP serie-folio (A4 / W5)", () => {
  it("usa rep_serie_folio: «P-0312 · Comprobante de pago»", () => {
    expect(
      formatDispatchDocumentLabel(
        makeDoc({
          id: "pay-1",
          documentKind: "rep",
          groupKey: "g",
          folioLabel: "9f8e7d6c5b4a",
          repSerieFolio: "P-0312",
        }),
      ),
    ).toBe("P-0312 · Comprobante de pago");
  });

  it("sin rep_serie_folio cae a folio_label", () => {
    expect(
      formatDispatchDocumentLabel(
        makeDoc({
          id: "pay-1",
          documentKind: "rep",
          groupKey: "g",
          folioLabel: "REP-ABC",
          repSerieFolio: null,
        }),
      ),
    ).toBe("REP-ABC");
  });
});

describe("cliente de envío (R1 = A) — título y respaldo", () => {
  it("split_leg: cliente de la pierna + su RFC, sin aviso", () => {
    const [group] = groupDispatchDocumentsForSend([
      makeDoc({
        id: "inv-s",
        documentKind: "invoice",
        groupKey: "leg-client",
        clientId: "leg-client",
        clientName: "Pierna SA",
        receiverRfc: "PIE010101AAA",
        shippingClientSource: "split_leg",
        tripClientName: "INMOBILIARIA CVA",
      }),
    ]);
    expect(group!.clientName).toBe("Pierna SA");
    expect(group!.receiverRfc).toBe("PIE010101AAA");
    expect(group!.fallback).toBeNull();
  });

  it("receiver (CA1): LUCES & OBRAS · L&O950913MSA, nunca el cliente del viaje", () => {
    const [group] = groupDispatchDocumentsForSend([
      makeDoc({
        id: "inv-a19",
        documentKind: "invoice",
        groupKey: "client-lyo",
        clientId: "client-lyo",
        clientName: "LUCES & OBRAS",
        receiverRfc: "L&O950913MSA",
        shippingClientSource: "receiver",
        tripClientName: "INMOBILIARIA CVA",
      }),
    ]);
    expect(group!.clientName).toBe("LUCES & OBRAS");
    expect(group!.receiverRfc).toBe("L&O950913MSA");
    expect(group!.fallback).toBeNull();
  });

  it("trip_fallback con fallback: (CA2): razón social del receptor · RFC + aviso con cliente del viaje", () => {
    const groups = groupDispatchDocumentsForSend([
      makeDoc({
        id: "inv-own",
        documentKind: "invoice",
        groupKey: "client-cva",
        clientId: "client-cva",
        clientName: "INMOBILIARIA CVA",
        receiverRfc: "ICV010101AAA",
        shippingClientSource: "receiver",
        tripClientName: "INMOBILIARIA CVA",
      }),
      makeDoc({
        id: "inv-fb",
        documentKind: "invoice",
        groupKey: "fallback:client-cva:NOP010101AAA",
        clientId: "client-cva",
        clientName: "INMOBILIARIA CVA",
        receiverRfc: "NOP010101AAA",
        receiverName: "NO PADRON SA",
        shippingClientSource: "trip_fallback",
        tripClientName: "INMOBILIARIA CVA",
      }),
    ]);
    expect(groups).toHaveLength(2);
    const own = groups.find((g) => g.groupKey === "client-cva")!;
    expect(own.fallback).toBeNull();
    expect(own.receiverRfc).toBe("ICV010101AAA");

    const fb = groups.find((g) => g.groupKey.startsWith("fallback:"))!;
    expect(fb.clientName).toBe("NO PADRON SA");
    expect(fb.receiverRfc).toBe("NOP010101AAA");
    expect(fb.clientId).toBe("client-cva");
    expect(fb.fallback).toEqual({
      receiverRfc: "NOP010101AAA",
      receiverName: "NO PADRON SA",
      tripClientName: "INMOBILIARIA CVA",
    });
  });

  it("trip_fallback sin receiver_name: título = solo RFC (P2), nunca nombre del viaje", () => {
    const heading = resolveDispatchGroupHeading([
      makeDoc({
        id: "inv-fb",
        documentKind: "invoice",
        groupKey: "fallback:client-cva:NOP010101AAA",
        clientName: "INMOBILIARIA CVA",
        receiverRfc: "NOP010101AAA",
        shippingClientSource: "trip_fallback",
        tripClientName: null,
      }),
    ]);
    expect(heading.name).toBe("NOP010101AAA");
    expect(heading.rfc).toBeNull();
    // Sin trip_client_name cae a client_name (en respaldo = cliente del viaje).
    expect(heading.fallback?.tripClientName).toBe("INMOBILIARIA CVA");
  });

  it("RFC genérico (CA3): grupo del cliente del viaje, sin aviso; RFC propio si lo hay", () => {
    const groups = groupDispatchDocumentsForSend([
      makeDoc({
        id: "inv-xaxx",
        documentKind: "invoice",
        groupKey: "client-cva",
        clientId: "client-cva",
        clientName: "INMOBILIARIA CVA",
        receiverRfc: "XAXX010101000",
        shippingClientSource: "trip_fallback",
        tripClientName: "INMOBILIARIA CVA",
      }),
      makeDoc({
        id: "inv-own",
        documentKind: "invoice",
        groupKey: "client-cva",
        clientId: "client-cva",
        clientName: "INMOBILIARIA CVA",
        receiverRfc: "ICV010101AAA",
        shippingClientSource: "receiver",
        tripClientName: "INMOBILIARIA CVA",
      }),
    ]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.fallback).toBeNull();
    expect(groups[0]!.clientName).toBe("INMOBILIARIA CVA");
    expect(groups[0]!.receiverRfc).toBe("ICV010101AAA");
  });

  it("RFC genérico con group_key fallback: (defensa) → sin aviso", () => {
    const heading = resolveDispatchGroupHeading([
      makeDoc({
        id: "inv-xexx",
        documentKind: "invoice",
        groupKey: "fallback:client-cva:XEXX010101000",
        clientName: "INMOBILIARIA CVA",
        receiverRfc: "XEXX010101000",
        shippingClientSource: "trip_fallback",
      }),
    ]);
    expect(heading.fallback).toBeNull();
  });

  it("H-1: RFC propio + XAXX/XEXX en fallback:<client>:<genérico> → grupos separados, ninguno con aviso", () => {
    const groups = groupDispatchDocumentsForSend([
      makeDoc({
        id: "inv-own",
        documentKind: "invoice",
        groupKey: "client-cva",
        clientId: "client-cva",
        clientName: "INMOBILIARIA CVA",
        receiverRfc: "ICV010101AAA",
        shippingClientSource: "receiver",
        tripClientName: "INMOBILIARIA CVA",
      }),
      makeDoc({
        id: "inv-xaxx",
        documentKind: "invoice",
        groupKey: "fallback:client-cva:XAXX010101000",
        clientId: "client-cva",
        clientName: "INMOBILIARIA CVA",
        receiverRfc: "XAXX010101000",
        shippingClientSource: "trip_fallback",
        tripClientName: "INMOBILIARIA CVA",
      }),
      makeDoc({
        id: "inv-xexx-leg",
        documentKind: "invoice",
        groupKey: "fallback:client-cva:XEXX010101000",
        clientId: "client-cva",
        clientName: "INMOBILIARIA CVA",
        receiverRfc: "XEXX010101000",
        shippingClientSource: "split_leg",
        tripClientName: "INMOBILIARIA CVA",
      }),
    ]);
    expect(groups.map((g) => g.groupKey)).toEqual([
      "client-cva",
      "fallback:client-cva:XAXX010101000",
      "fallback:client-cva:XEXX010101000",
    ]);
    expect(groups.every((g) => g.fallback === null)).toBe(true);
    expect(groups.every((g) => g.clientId === "client-cva")).toBe(true);
    expect(groups.map((g) => g.documents.map((d) => d.id))).toEqual([
      ["inv-own"],
      ["inv-xaxx"],
      ["inv-xexx-leg"],
    ]);
    expect(groups[0]!.receiverRfc).toBe("ICV010101AAA");
  });

  it("respuesta previa sin shippingClientSource: como hasta hoy (nombre + RFC del primero)", () => {
    const [group] = groupDispatchDocumentsForSend([
      makeDoc({
        id: "inv-old",
        documentKind: "invoice",
        groupKey: "client-cva",
        clientName: "INMOBILIARIA CVA",
        receiverRfc: "L&O950913MSA",
      }),
    ]);
    expect(group!.clientName).toBe("INMOBILIARIA CVA");
    expect(group!.receiverRfc).toBe("L&O950913MSA");
    expect(group!.fallback).toBeNull();
  });
});
