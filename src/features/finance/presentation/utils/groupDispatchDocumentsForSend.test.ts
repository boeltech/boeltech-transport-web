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
      sourceInvoiceId: "inv-fb",
    });
    expect(fb.splitLegNotice).toBeNull();
    expect(fb.rfcLabel).toBeNull();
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

describe("envíos títulos y avisos del receptor (P7, P8, P10, P12)", () => {
  const CVA = "client-cva";
  const LEG = "client-leg";

  function cvaDoc(
    overrides: Partial<DispatchDocumentItem> &
      Pick<DispatchDocumentItem, "id" | "groupKey" | "receiverRfc">,
  ): DispatchDocumentItem {
    return makeDoc({
      documentKind: "invoice",
      clientId: CVA,
      clientName: "INMOBILIARIA CVA",
      tripClientName: "INMOBILIARIA CVA",
      shippingClientSource: "trip_fallback",
      ...overrides,
    });
  }

  function legDoc(
    overrides: Partial<DispatchDocumentItem> &
      Pick<DispatchDocumentItem, "id" | "groupKey" | "receiverRfc">,
  ): DispatchDocumentItem {
    return makeDoc({
      documentKind: "invoice",
      clientId: LEG,
      clientName: "PIERNA SA",
      tripClientName: "INMOBILIARIA CVA",
      shippingClientSource: "split_leg",
      ...overrides,
    });
  }

  it("P7 (criterio 7): fallback XAXX → «CVA · Público en general (XAXX…)», sin aviso", () => {
    const [group] = groupDispatchDocumentsForSend([
      cvaDoc({
        id: "inv-x",
        groupKey: `fallback:${CVA}:XAXX010101000`,
        receiverRfc: "XAXX010101000",
        receiverName: "PUBLICO EN GENERAL",
      }),
    ]);
    expect(group!.clientName).toBe("INMOBILIARIA CVA");
    expect(group!.receiverRfc).toBe("XAXX010101000");
    expect(group!.rfcLabel).toBe("Público en general (XAXX010101000)");
    expect(group!.fallback).toBeNull();
    expect(group!.splitLegNotice).toBeNull();
  });

  it("P7 (criterio 7): fallback XEXX → «Extranjero (XEXX…)»; minúsculas se normalizan", () => {
    const heading = resolveDispatchGroupHeading([
      cvaDoc({
        id: "inv-e",
        groupKey: `fallback:${CVA}:XEXX010101000`,
        receiverRfc: " xexx010101000 ",
      }),
    ]);
    expect(heading.name).toBe("INMOBILIARIA CVA");
    expect(heading.rfc).toBe("XEXX010101000");
    expect(heading.rfcLabel).toBe("Extranjero (XEXX010101000)");
  });

  it("P7 (criterio 8): grupo client_id con ficha XAXX conserva «cliente · XAXX…» sin etiqueta", () => {
    const [group] = groupDispatchDocumentsForSend([
      makeDoc({
        id: "inv-pg",
        documentKind: "invoice",
        groupKey: "client-pg",
        clientId: "client-pg",
        clientName: "MOSTRADOR",
        receiverRfc: "XAXX010101000",
        shippingClientSource: "receiver",
      }),
    ]);
    expect(group!.clientName).toBe("MOSTRADOR");
    expect(group!.receiverRfc).toBe("XAXX010101000");
    expect(group!.rfcLabel).toBeNull();
    expect(group!.fallback).toBeNull();
  });

  it("P8 (criterio 9): pierna con otro RFC → razón social del CFDI · RFC + aviso de la pierna", () => {
    const [group] = groupDispatchDocumentsForSend([
      legDoc({
        id: "inv-lo",
        groupKey: `fallback:${LEG}:ABC010101AB2`,
        receiverRfc: "ABC010101AB2",
        receiverName: "ABC SERVICIOS SA",
      }),
    ]);
    expect(group!.clientName).toBe("ABC SERVICIOS SA");
    expect(group!.receiverRfc).toBe("ABC010101AB2");
    expect(group!.fallback).toBeNull();
    expect(group!.splitLegNotice).toEqual({ legClientName: "PIERNA SA" });
    expect(group!.clientId).toBe(LEG);
  });

  it("P8 sin razón social: título = solo el RFC; sin nombre de pierna → legClientName null", () => {
    const heading = resolveDispatchGroupHeading([
      legDoc({
        id: "inv-lo",
        groupKey: `fallback:${LEG}:ABC010101AB2`,
        receiverRfc: "ABC010101AB2",
        clientName: null,
      }),
    ]);
    expect(heading.name).toBe("ABC010101AB2");
    expect(heading.rfc).toBeNull();
    expect(heading.splitLegNotice).toEqual({ legClientName: null });
  });

  it("P8: pierna con RFC genérico cae en P7 (etiqueta, sin aviso)", () => {
    const heading = resolveDispatchGroupHeading([
      legDoc({
        id: "inv-lx",
        groupKey: `fallback:${LEG}:XAXX010101000`,
        receiverRfc: "XAXX010101000",
      }),
    ]);
    expect(heading.name).toBe("PIERNA SA");
    expect(heading.rfcLabel).toBe("Público en general (XAXX010101000)");
    expect(heading.splitLegNotice).toBeNull();
    expect(heading.fallback).toBeNull();
  });

  it("P10: sourceInvoiceId = primera factura del grupo; solo REP → factura ligada del REP", () => {
    const [mixed] = groupDispatchDocumentsForSend([
      cvaDoc({
        id: "pay-1",
        documentKind: "rep",
        groupKey: `fallback:${CVA}:L&O950913MSA`,
        receiverRfc: "L&O950913MSA",
        relatedInvoices: [{ id: "inv-rel", folioLabel: "A-1" }],
      }),
      cvaDoc({
        id: "inv-2",
        groupKey: `fallback:${CVA}:L&O950913MSA`,
        receiverRfc: "L&O950913MSA",
      }),
    ]);
    expect(mixed!.fallback?.sourceInvoiceId).toBe("inv-2");

    const [repOnly] = groupDispatchDocumentsForSend([
      cvaDoc({
        id: "pay-1",
        documentKind: "rep",
        groupKey: `fallback:${CVA}:L&O950913MSA`,
        receiverRfc: "L&O950913MSA",
        relatedInvoices: [{ id: "inv-rel", folioLabel: "A-1" }],
      }),
    ]);
    expect(repOnly!.fallback?.sourceInvoiceId).toBe("inv-rel");

    const [repNoRelated] = groupDispatchDocumentsForSend([
      cvaDoc({
        id: "pay-2",
        documentKind: "rep",
        groupKey: `fallback:${CVA}:L&O950913MSA`,
        receiverRfc: "L&O950913MSA",
      }),
    ]);
    expect(repNoRelated!.fallback?.sourceInvoiceId).toBeNull();
  });

  it("P12: sin nombre del cliente del viaje ni client_name → tripClientName null", () => {
    const heading = resolveDispatchGroupHeading([
      cvaDoc({
        id: "inv-fb",
        groupKey: `fallback:${CVA}:NOP010101AAA`,
        receiverRfc: "NOP010101AAA",
        clientName: null,
        tripClientName: null,
      }),
    ]);
    expect(heading.fallback?.tripClientName).toBeNull();
  });

  it("criterio 10: 7 grupos de qa-e6-r2 §1 — ningún nombre de cliente junto al RFC de otro", () => {
    const own = "ICV010101AB1";
    const leg = "LEG010101AA1";
    const docs: DispatchDocumentItem[] = [
      cvaDoc({ id: "own", groupKey: CVA, receiverRfc: own, shippingClientSource: "receiver" }),
      cvaDoc({ id: "own2", groupKey: CVA, receiverRfc: own.toLowerCase(), shippingClientSource: "receiver" }),
      cvaDoc({ id: "xaxx", groupKey: `fallback:${CVA}:XAXX010101000`, receiverRfc: "XAXX010101000" }),
      cvaDoc({ id: "xaxxLower", groupKey: `fallback:${CVA}:XAXX010101000`, receiverRfc: "xaxx010101000" }),
      cvaDoc({ id: "xexx", groupKey: `fallback:${CVA}:XEXX010101000`, receiverRfc: "XEXX010101000" }),
      cvaDoc({ id: "out", groupKey: `fallback:${CVA}:ABC010101AB2`, receiverRfc: "ABC010101AB2", receiverName: "ABC SA" }),
      legDoc({ id: "legOwn", groupKey: LEG, receiverRfc: leg }),
      legDoc({ id: "legXaxx", groupKey: `fallback:${LEG}:XAXX010101000`, receiverRfc: "XAXX010101000" }),
      legDoc({ id: "legOut", groupKey: `fallback:${LEG}:ABC010101AB2`, receiverRfc: "ABC010101AB2" }),
    ];
    const groups = groupDispatchDocumentsForSend(docs);
    expect(groups).toHaveLength(7);

    const ownRfcByClientName: Record<string, string> = {
      "INMOBILIARIA CVA": own,
      "PIERNA SA": leg,
    };
    const titles = groups.map((g) => ({
      key: g.groupKey,
      name: g.clientName,
      rfcShown: g.clientName === g.receiverRfc ? null : (g.rfcLabel ?? g.receiverRfc),
    }));

    for (const t of titles) {
      const ownRfc = ownRfcByClientName[t.name];
      if (!ownRfc || t.rfcShown == null) continue;
      // Nombre de cliente del padrón: o su RFC, o la etiqueta genérica de P7.
      const isOwn = t.rfcShown.toUpperCase() === ownRfc;
      const isGenericLabel = /^(Público en general|Extranjero) \(X[AE]XX010101000\)$/.test(
        t.rfcShown,
      );
      expect(isOwn || isGenericLabel, `${t.key}: ${t.name} · ${t.rfcShown}`).toBe(true);
    }

    const byKey = Object.fromEntries(groups.map((g) => [g.groupKey, g]));
    expect(byKey[`fallback:${CVA}:ABC010101AB2`]!.fallback).not.toBeNull();
    expect(byKey[`fallback:${LEG}:ABC010101AB2`]!.splitLegNotice).toEqual({
      legClientName: "PIERNA SA",
    });
    expect(byKey[`fallback:${LEG}:ABC010101AB2`]!.clientName).toBe("ABC010101AB2");
    expect(
      [CVA, LEG, `fallback:${CVA}:XAXX010101000`, `fallback:${CVA}:XEXX010101000`, `fallback:${LEG}:XAXX010101000`].every(
        (k) => byKey[k]!.fallback === null && byKey[k]!.splitLegNotice === null,
      ),
    ).toBe(true);
  });
});
