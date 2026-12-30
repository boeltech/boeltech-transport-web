import { describe, expect, it } from "vitest";
import {
  parseInvoiceBillingScope,
  type CreateInvoicePayload,
} from "@features/invoicing/domain";
import {
  mapInvoice,
  mapInvoiceListItem,
  mapInvoiceSendRecipients,
  mapLastStampError,
  mapPueCollection,
  mapSendInvoiceBatchResult,
  mapSendBatchPollResult,
  mapSatStatusResult,
  mapCartaPorteReadiness,
  toApiCreateInvoice,
  toApiUpdateInvoice,
  toApiSendInvoice,
  toApiSendInvoiceBatch,
} from "./mappers";

describe("mapPueCollection (HS-51)", () => {
  it.each([
    [{ phase: "ok" }, { phase: "ok" }],
    [{ phase: "in_term" }, { phase: "in_term" }],
    [
      { phase: "in_term", deadline: "2026-12-31", deadline_from_original: false },
      { phase: "in_term", deadline: "2026-12-31", deadlineFromOriginal: false },
    ],
    [
      {
        phase: "approaching",
        deadline: "2026-12-31",
        days_remaining: 2,
        deadline_from_original: true,
      },
      {
        phase: "approaching",
        deadline: "2026-12-31",
        daysRemaining: 2,
        deadlineFromOriginal: true,
      },
    ],
    [
      { phase: "overdue_unpaid", deadline: "2026-12-31", deadline_from_original: true },
      { phase: "overdue_unpaid", deadline: "2026-12-31", deadlineFromOriginal: true },
    ],
    [{ phase: "overdue_unpaid" }, null],
  ])("%j", (raw, expected) => {
    expect(mapPueCollection(raw)).toEqual(expected);
  });
});

describe("invoicing mappers customer_notes (O7)", () => {
  it("mapInvoice maps customer_notes to customerNotes", () => {
    const invoice = mapInvoice({
      id: "inv-notes-1",
      tenant_id: "t-1",
      serie: "A",
      folio: 1,
      status: "stamped",
      issuer_rfc: "AAA010101AAA",
      issuer_name: "Emisor",
      issuer_tax_regime: "601",
      issue_location: "64000",
      receiver_rfc: "BBB010101BBB",
      receiver_name: "Receptor",
      cfdi_usage: "G03",
      receiver_tax_regime: "601",
      receiver_postal_code: "64000",
      payment_form: "99",
      payment_method: "PPD",
      currency: "MXN",
      exchange_rate: 1,
      subtotal: 500,
      discount: 0,
      total_tax: 80,
      retained_tax: 0,
      total: 580,
      balance_due: 580,
      total_paid: 0,
      notes: "Interna",
      customer_notes: "Para el cliente",
      cfdi_uuid: "c9b54a4b-c44f-4fd6-afeb-a6889f4ad073",
      stamped_at: "2026-07-01T10:00:00.000Z",
      cancelled_at: null,
      cancellation_reason: null,
      created_at: "2026-07-01T10:00:00.000Z",
      updated_at: "2026-07-01T10:00:00.000Z",
      concepts: [],
      trips: [],
      payments: [],
      sat_cancellation_status: "none",
      sat_cancellation_message: null,
      pac_provider: null,
      xml_content: null,
      qr_code: null,
      pdf_url: null,
    });

    expect(invoice.notes).toBe("Interna");
    expect(invoice.customerNotes).toBe("Para el cliente");
  });

  it("mapInvoice defaults missing customer_notes to null", () => {
    const invoice = mapInvoice({
      id: "inv-notes-2",
      tenant_id: "t-1",
      serie: "A",
      folio: 2,
      status: "draft",
      issuer_rfc: "AAA010101AAA",
      issuer_name: "Emisor",
      issuer_tax_regime: "601",
      issue_location: "64000",
      receiver_rfc: "BBB010101BBB",
      receiver_name: "Receptor",
      cfdi_usage: "G03",
      receiver_tax_regime: "601",
      receiver_postal_code: "64000",
      payment_form: "99",
      payment_method: "PPD",
      currency: "MXN",
      exchange_rate: 1,
      subtotal: 100,
      discount: 0,
      total_tax: 16,
      retained_tax: 0,
      total: 116,
      balance_due: 116,
      total_paid: 0,
      notes: null,
      cfdi_uuid: null,
      stamped_at: null,
      cancelled_at: null,
      cancellation_reason: null,
      created_at: "2026-07-01T10:00:00.000Z",
      updated_at: "2026-07-01T10:00:00.000Z",
      concepts: [],
      trips: [],
      payments: [],
      sat_cancellation_status: "none",
      sat_cancellation_message: null,
      pac_provider: null,
      xml_content: null,
      qr_code: null,
      pdf_url: null,
    });

    expect(invoice.customerNotes).toBeNull();
  });

  it("toApiCreateInvoice sends customer_notes", () => {
    const api = toApiCreateInvoice({
      tripIds: ["11111111-1111-1111-1111-111111111111"],
      receiverRfc: "BBB010101BBB",
      receiverName: "Receptor",
      cfdiUsage: "G03",
      receiverTaxRegime: "601",
      receiverPostalCode: "64000",
      paymentForm: "99",
      paymentMethod: "PPD",
      currency: "MXN",
      subtotal: 100,
      totalTax: 16,
      total: 116,
      notes: "Interna",
      customerNotes: "Cliente",
    });
    expect(api.notes).toBe("Interna");
    expect(api.customer_notes).toBe("Cliente");
  });

  it("toApiUpdateInvoice sends customer_notes", () => {
    const api = toApiUpdateInvoice({
      notes: null,
      customerNotes: "Actualizada",
    });
    expect(api.notes).toBeNull();
    expect(api.customer_notes).toBe("Actualizada");
  });
});

describe("invoicing mappers billing_scope (ADR-0068)", () => {
  it("mapInvoice maps trips[].billing_scope", () => {
    const invoice = mapInvoice({
      id: "inv-1",
      tenant_id: "t-1",
      serie: "A",
      folio: 1,
      status: "draft",
      issuer_rfc: "AAA010101AAA",
      issuer_name: "Emisor",
      issuer_tax_regime: "601",
      issue_location: "64000",
      receiver_rfc: "BBB010101BBB",
      receiver_name: "Receptor",
      cfdi_usage: "G03",
      receiver_tax_regime: "601",
      receiver_postal_code: "64000",
      payment_form: "99",
      payment_method: "PPD",
      currency: "MXN",
      exchange_rate: 1,
      subtotal: 500,
      discount: 0,
      total_tax: 80,
      retained_tax: 0,
      total: 580,
      balance: 580,
      notes: null,
      cfdi_uuid: null,
      stamped_at: null,
      cancelled_at: null,
      cancellation_reason: null,
      created_at: "2026-07-01T10:00:00.000Z",
      updated_at: "2026-07-01T10:00:00.000Z",
      concepts: [],
      trips: [
        {
          trip_id: "trip-1",
          trip_code: "V-1",
          client_name: "Cliente",
          scheduled_departure: "2026-07-01T10:00:00.000Z",
          origin_city: "QRO",
          origin_state: "QRO",
          destination_city: "CDMX",
          destination_state: "CMX",
          base_rate: 1000,
          billing_scope: "accessory",
        },
      ],
    });

    expect(invoice.trips[0]?.billingScope).toBe("accessory");
    expect(invoice.trips[0]?.baseRate).toBe(1000);
  });

  it("HS-61: sin base_rate la tarifa del viaje queda en null, no en 0", () => {
    const invoice = mapInvoice({
      trips: [{ trip_id: "trip-1", trip_code: "V-1", client_name: "Cliente" }],
    } as unknown as Parameters<typeof mapInvoice>[0]);

    expect(invoice.trips[0]?.baseRate).toBeNull();
  });

  it("mapInvoice defaults billingScope to primary_transport", () => {
    const invoice = mapInvoice({
      id: "inv-2",
      tenant_id: "t-1",
      serie: "A",
      folio: 2,
      status: "draft",
      issuer_rfc: "AAA010101AAA",
      issuer_name: "Emisor",
      issuer_tax_regime: "601",
      issue_location: "64000",
      receiver_rfc: "BBB010101BBB",
      receiver_name: "Receptor",
      cfdi_usage: "G03",
      receiver_tax_regime: "601",
      receiver_postal_code: "64000",
      payment_form: "99",
      payment_method: "PPD",
      currency: "MXN",
      exchange_rate: 1,
      subtotal: 1000,
      discount: 0,
      total_tax: 160,
      retained_tax: 0,
      total: 1160,
      balance: 1160,
      notes: null,
      cfdi_uuid: null,
      stamped_at: null,
      cancelled_at: null,
      cancellation_reason: null,
      created_at: "2026-07-01T10:00:00.000Z",
      updated_at: "2026-07-01T10:00:00.000Z",
      concepts: [],
      trips: [
        {
          trip_id: "trip-1",
          trip_code: "V-1",
          client_name: "Cliente",
          scheduled_departure: "2026-07-01T10:00:00.000Z",
          origin_city: "QRO",
          origin_state: "QRO",
          destination_city: "CDMX",
          destination_state: "CMX",
          base_rate: 1000,
        },
      ],
    });

    expect(invoice.trips[0]?.billingScope).toBe("primary_transport");
  });

  it("mapInvoice maps trips[].billing_scope false_trip", () => {
    const invoice = mapInvoice({
      id: "inv-3",
      tenant_id: "t-1",
      serie: "A",
      folio: 3,
      status: "draft",
      issuer_rfc: "AAA010101AAA",
      issuer_name: "Emisor",
      issuer_tax_regime: "601",
      issue_location: "64000",
      receiver_rfc: "BBB010101BBB",
      receiver_name: "Receptor",
      cfdi_usage: "G03",
      receiver_tax_regime: "601",
      receiver_postal_code: "64000",
      payment_form: "99",
      payment_method: "PPD",
      currency: "MXN",
      exchange_rate: 1,
      subtotal: 12500,
      discount: 0,
      total_tax: 2000,
      retained_tax: 0,
      total: 14500,
      balance: 14500,
      notes: null,
      cfdi_uuid: null,
      stamped_at: null,
      cancelled_at: null,
      cancellation_reason: null,
      created_at: "2026-08-15T10:00:00.000Z",
      updated_at: "2026-08-15T10:00:00.000Z",
      concepts: [],
      trips: [
        {
          trip_id: "trip-1",
          trip_code: "V-1",
          client_name: "Cliente",
          scheduled_departure: "2026-08-15T10:00:00.000Z",
          origin_city: "QRO",
          origin_state: "QRO",
          destination_city: "CDMX",
          destination_state: "CMX",
          base_rate: 12500,
          billing_scope: "false_trip",
        },
      ],
    });

    expect(invoice.trips[0]?.billingScope).toBe("false_trip");
  });

  it("toApiCreateInvoice sends billing_scope false_trip", () => {
    const payload: CreateInvoicePayload = {
      tripIds: ["trip-1"],
      billingScope: "false_trip",
      receiverRfc: "BBB010101BBB",
      receiverName: "Receptor",
      cfdiUsage: "G03",
      receiverTaxRegime: "601",
      receiverPostalCode: "64000",
      paymentForm: "99",
      paymentMethod: "PPD",
      currency: "MXN",
      subtotal: 12500,
      totalTax: 2000,
      total: 14500,
    };

    expect(toApiCreateInvoice(payload)).toMatchObject({
      trip_ids: ["trip-1"],
      billing_scope: "false_trip",
    });
  });

  it("toApiCreateInvoice sends billing_scope", () => {
    const payload: CreateInvoicePayload = {
      tripIds: ["trip-1"],
      billingScope: "accessory",
      receiverRfc: "BBB010101BBB",
      receiverName: "Receptor",
      cfdiUsage: "G03",
      receiverTaxRegime: "601",
      receiverPostalCode: "64000",
      paymentForm: "99",
      paymentMethod: "PPD",
      currency: "MXN",
      subtotal: 500,
      totalTax: 80,
      total: 580,
    };

    expect(toApiCreateInvoice(payload)).toMatchObject({
      trip_ids: ["trip-1"],
      billing_scope: "accessory",
    });
  });

  it("toApiCreateInvoice defaults billing_scope to primary_transport", () => {
    const payload: CreateInvoicePayload = {
      tripIds: ["trip-1"],
      receiverRfc: "BBB010101BBB",
      receiverName: "Receptor",
      cfdiUsage: "G03",
      receiverTaxRegime: "601",
      receiverPostalCode: "64000",
      paymentForm: "99",
      paymentMethod: "PPD",
      currency: "MXN",
      subtotal: 1000,
      totalTax: 160,
      total: 1160,
    };

    expect(toApiCreateInvoice(payload).billing_scope).toBe("primary_transport");
  });

  it("toApiCreateInvoice sends stamp and propagate_receiver_to_client when true (F2)", () => {
    const api = toApiCreateInvoice({
      tripIds: ["trip-1"],
      receiverRfc: "BBB010101BBB",
      receiverName: "Receptor",
      cfdiUsage: "G03",
      receiverTaxRegime: "601",
      receiverPostalCode: "64000",
      paymentForm: "99",
      paymentMethod: "PPD",
      currency: "MXN",
      subtotal: 1000,
      totalTax: 160,
      total: 1160,
      stamp: true,
      propagateReceiverToClient: true,
    });

    expect(api).toMatchObject({
      stamp: true,
      propagate_receiver_to_client: true,
    });
  });

  it("toApiCreateInvoice omits stamp/propagate when false", () => {
    const api = toApiCreateInvoice({
      tripIds: ["trip-1"],
      receiverRfc: "BBB010101BBB",
      receiverName: "Receptor",
      cfdiUsage: "G03",
      receiverTaxRegime: "601",
      receiverPostalCode: "64000",
      paymentForm: "03",
      paymentMethod: "PUE",
      currency: "MXN",
      subtotal: 1000,
      totalTax: 160,
      total: 1160,
      stamp: false,
      propagateReceiverToClient: false,
    });

    expect(api).not.toHaveProperty("stamp");
    expect(api).not.toHaveProperty("propagate_receiver_to_client");
  });
});

describe("parseInvoiceBillingScope", () => {
  it("accepts false_trip and accessory, defaults to primary_transport", () => {
    expect(parseInvoiceBillingScope("false_trip")).toBe("false_trip");
    expect(parseInvoiceBillingScope("accessory")).toBe("accessory");
    expect(parseInvoiceBillingScope("primary_transport")).toBe("primary_transport");
    expect(parseInvoiceBillingScope(undefined)).toBe("primary_transport");
    expect(parseInvoiceBillingScope("unknown")).toBe("primary_transport");
    expect(parseInvoiceBillingScope("split_share")).toBe("split_share");
  });
});


describe("toApiCreateInvoice split_share (ADR-0081)", () => {
  it("maps split_leg_id and attach_carta_porte", () => {
    const api = toApiCreateInvoice({
      tripIds: ["trip-1"],
      billingScope: "split_share",
      splitLegId: "leg-1",
      attachCartaPorte: true,
      receiverRfc: "AAA010101AAA",
      receiverName: "Cliente",
      cfdiUsage: "G03",
      receiverTaxRegime: "601",
      receiverPostalCode: "64000",
      paymentForm: "99",
      paymentMethod: "PPD",
      currency: "MXN",
      subtotal: 100,
      totalTax: 16,
      total: 116,
    });
    expect(api.billing_scope).toBe("split_share");
    expect(api.split_leg_id).toBe("leg-1");
    expect(api.attach_carta_porte).toBe(true);
  });
});

describe("invoicing mappers can_cancel_invoice", () => {
  const baseRaw = {
    id: "inv-cancel-flag",
    tenant_id: "t-1",
    serie: "A",
    folio: 9,
    status: "stamped",
    issuer_rfc: "AAA010101AAA",
    issuer_name: "Emisor",
    issuer_tax_regime: "601",
    issue_location: "64000",
    receiver_rfc: "BBB010101BBB",
    receiver_name: "Receptor",
    cfdi_usage: "G03",
    receiver_tax_regime: "601",
    receiver_postal_code: "64000",
    payment_form: "99",
    payment_method: "PPD",
    currency: "MXN",
    exchange_rate: 1,
    subtotal: 500,
    discount: 0,
    total_tax: 80,
    retained_tax: 0,
    total: 580,
    balance_due: 580,
    total_paid: 0,
    notes: null,
    cfdi_uuid: "c9b54a4b-c44f-4fd6-afeb-a6889f4ad073",
    stamped_at: "2026-07-01T10:00:00.000Z",
    cancelled_at: null,
    cancellation_reason: null,
    created_at: "2026-07-01T10:00:00.000Z",
    updated_at: "2026-07-01T10:00:00.000Z",
    concepts: [],
    trips: [],
    payments: [],
    sat_cancellation_status: "none",
    sat_cancellation_message: null,
    pac_provider: null,
    xml_content: null,
    qr_code: null,
    pdf_url: null,
    issued_at: "2026-07-01T10:00:00.000Z",
    created_by: null,
    updated_by: null,
    created_by_name: null,
    updated_by_name: null,
  };

  it("mapInvoice maps cfdi_meta (A1-F3)", () => {
    const invoice = mapInvoice({
      ...baseRaw,
      cfdi_meta: {
        version: "4.0",
        tipo_comprobante: "I",
        complemento_carta_porte: "3.1",
        id_ccp: "CCC5D2E1-0A9B-4F7E-8C3D-21B6F04A7E19",
        no_certificado_sat: "00001000000509846663",
        no_certificado_emisor: "00001000000712345678",
        cfdi_relacionados: [
          { tipo_relacion: "04", uuids: ["aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"] },
        ],
      },
    });
    expect(invoice.cfdiMeta).toEqual({
      version: "4.0",
      tipoComprobante: "I",
      complementoCartaPorte: "3.1",
      idCcp: "CCC5D2E1-0A9B-4F7E-8C3D-21B6F04A7E19",
      noCertificadoSat: "00001000000509846663",
      noCertificadoEmisor: "00001000000712345678",
      cfdiRelacionados: [
        {
          tipoRelacion: "04",
          uuids: ["aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee"],
        },
      ],
    });
  });

  it("mapInvoice maps cfdi_meta null without stamped XML", () => {
    expect(mapInvoice({ ...baseRaw, cfdi_meta: null }).cfdiMeta).toBeNull();
  });

  it("mapInvoice maps can_cancel_invoice true/false", () => {
    expect(
      mapInvoice({ ...baseRaw, can_cancel_invoice: true }).canCancelInvoice,
    ).toBe(true);
    expect(
      mapInvoice({ ...baseRaw, can_cancel_invoice: false }).canCancelInvoice,
    ).toBe(false);
  });

  it("mapInvoice leaves canCancelInvoice undefined when API omits the flag", () => {
    expect(mapInvoice(baseRaw).canCancelInvoice).toBeUndefined();
  });

  it("O6: mapInvoice tolera el detalle de portal sin timeline (campo ausente)", () => {
    const invoice = mapInvoice(baseRaw);
    expect(invoice.timeline).toBeUndefined();
    expect(invoice.id).toBe("inv-cancel-flag");
  });

  it("HS-18: mapInvoice maps trip_rate_on_delete; null si el API es anterior", () => {
    expect(mapInvoice(baseRaw).tripRateOnDelete).toBeNull();
    expect(
      mapInvoice({
        ...baseRaw,
        trip_rate_on_delete: {
          trip_id: "trip-1",
          current_rate: 2000,
          previous_rate: 20000,
          will_restore: true,
          reason: "restored",
        },
      }).tripRateOnDelete,
    ).toEqual({
      tripId: "trip-1",
      currentRate: 2000,
      previousRate: 20000,
      willRestore: true,
      reason: "restored",
    });
  });

  it("mapInvoice maps active_replacement object and null", () => {
    expect(mapInvoice(baseRaw).activeReplacement).toBeNull();
    const withReplacement = mapInvoice({
      ...baseRaw,
      active_replacement: {
        id: "inv-child",
        serie: "A",
        folio: 55,
        cfdi_uuid: "c9b54a4b-c44f-4fd6-afeb-a6889f4ad073",
      },
    });
    expect(withReplacement.activeReplacement).toEqual({
      id: "inv-child",
      serie: "A",
      folio: 55,
      cfdiUuid: "c9b54a4b-c44f-4fd6-afeb-a6889f4ad073",
      status: "stamping",
    });
    const stampedChild = mapInvoice({
      ...baseRaw,
      active_replacement: {
        id: "inv-child",
        serie: "A",
        folio: 55,
        cfdi_uuid: "c9b54a4b-c44f-4fd6-afeb-a6889f4ad073",
        status: "stamped",
      },
    });
    expect(stampedChild.activeReplacement?.status).toBe("stamped");
    const stampingChild = mapInvoice({
      ...baseRaw,
      active_replacement: {
        id: "inv-child",
        serie: "A",
        folio: 55,
        cfdi_uuid: null,
        status: "stamping",
      },
    });
    expect(stampingChild.activeReplacement).toEqual({
      id: "inv-child",
      serie: "A",
      folio: 55,
      cfdiUuid: null,
      status: "stamping",
    });
    expect(
      mapInvoice({ ...baseRaw, active_replacement: null }).activeReplacement,
    ).toBeNull();
  });

  it("mapInvoice maps sat cancellation reclaim fields and treats them as blocked when absent", () => {
    const omitted = mapInvoice(baseRaw);
    expect(omitted.satCancellationAttemptCode).toBeNull();
    expect(omitted.cancellationReclaimAllowed).toBe(false);

    const marked = mapInvoice({
      ...baseRaw,
      sat_cancellation_status: "requesting",
      sat_cancellation_attempt_code: "708",
      cancellation_reclaim_allowed: true,
    });
    expect(marked.satCancellationAttemptCode).toBe("708");
    expect(marked.cancellationReclaimAllowed).toBe(true);

    const blocked = mapInvoice({
      ...baseRaw,
      sat_cancellation_attempt_code: "",
      cancellation_reclaim_allowed: false,
    });
    expect(blocked.satCancellationAttemptCode).toBeNull();
    expect(blocked.cancellationReclaimAllowed).toBe(false);
  });

  it("mapInvoice maps the SAT sub-state fields and leaves them undefined when the API omits them", () => {
    const omitted = mapInvoice(baseRaw);
    expect(omitted.satCancellationSatState).toBeUndefined();
    expect(omitted.satCancellationRequestedAt).toBeUndefined();
    expect(omitted.satCancellationCheckedAt).toBeUndefined();
    expect(omitted.cancellationResendAllowed).toBeUndefined();

    const rejected = mapInvoice({
      ...baseRaw,
      status: "cancellation_pending",
      sat_cancellation_status: "pending_receiver",
      sat_cancellation_sat_state: "rejected",
      sat_cancellation_requested_at: "2026-12-07T19:26:50.000Z",
      sat_cancellation_checked_at: "2026-12-09T18:00:00.000Z",
      cancellation_resend_allowed: true,
    });
    expect(rejected.satCancellationSatState).toBe("rejected");
    expect(rejected.satCancellationRequestedAt).toBe("2026-12-07T19:26:50.000Z");
    expect(rejected.satCancellationCheckedAt).toBe("2026-12-09T18:00:00.000Z");
    expect(rejected.cancellationResendAllowed).toBe(true);

    const unknown = mapInvoice({
      ...baseRaw,
      sat_cancellation_sat_state: "otro",
      sat_cancellation_requested_at: null,
      sat_cancellation_checked_at: null,
      cancellation_resend_allowed: false,
    });
    expect(unknown.satCancellationSatState).toBeNull();
    expect(unknown.satCancellationRequestedAt).toBeNull();
    expect(unknown.cancellationResendAllowed).toBe(false);
  });
});

describe("mapSatStatusResult", () => {
  const invoice = {
    id: "inv-sat",
    tenant_id: "t-1",
    serie: "A",
    folio: 1,
    status: "cancellation_pending",
    sat_cancellation_status: "pending_receiver",
    concepts: [],
    trips: [],
    payments: [],
  };

  it("maps sat_reading, outcome and sat_state", () => {
    const result = mapSatStatusResult({
      invoice,
      sat_status: "Vigente",
      cancellable: true,
      cancellation_status: "En proceso",
      raw_code: null,
      message: "S - Comprobante obtenido satisfactoriamente.",
      synced_to_cancelled: false,
      sat_reading: "in_process",
      outcome: "pending_receiver",
      sat_state: "in_process",
    });
    expect(result.satReading).toBe("in_process");
    expect(result.outcome).toBe("pending_receiver");
    expect(result.satState).toBe("in_process");
  });

  it("leaves the new fields undefined with an older API", () => {
    const result = mapSatStatusResult({
      invoice,
      sat_status: "Vigente",
      message: "",
      synced_to_cancelled: false,
    });
    expect(result.satReading).toBeUndefined();
    expect(result.outcome).toBeUndefined();
    expect(result.satState).toBeUndefined();
  });
});

describe("invoicing mappers dispatch_sent_at", () => {
  it("mapInvoice maps dispatch_sent_at", () => {
    const invoice = mapInvoice({
      id: "inv-1",
      tenant_id: "t-1",
      serie: "A",
      folio: 1,
      status: "stamped",
      dispatch_sent_at: "2026-08-20T15:00:00.000Z",
      issuer_rfc: "AAA010101AAA",
      issuer_name: "Emisor",
      issuer_tax_regime: "601",
      issue_location: "64000",
      receiver_rfc: "BBB010101BBB",
      receiver_name: "Receptor",
      cfdi_usage: "G03",
      receiver_tax_regime: "601",
      receiver_postal_code: "64000",
      payment_form: "99",
      payment_method: "PPD",
      currency: "MXN",
      exchange_rate: 1,
      subtotal: 500,
      discount: 0,
      total_tax: 80,
      retained_tax: 0,
      total: 580,
      stamped_at: "2026-08-20T14:00:00.000Z",
      cancelled_at: null,
      created_at: "2026-07-01T10:00:00.000Z",
      updated_at: "2026-07-01T10:00:00.000Z",
      concepts: [],
      trips: [],
      payments: [],
      total_paid: 0,
      balance_due: 580,
    });

    expect(invoice.dispatchSentAt).toBe("2026-08-20T15:00:00.000Z");
  });

  it("mapInvoice maps auto_dispatch failed", () => {
    const invoice = mapInvoice({
      id: "inv-1",
      tenant_id: "t-1",
      serie: "A",
      folio: 1,
      status: "stamped",
      dispatch_sent_at: null,
      auto_dispatch: {
        enabled_for_client: true,
        last_scheduled_run_id: "run-1",
        last_item_status: "failed",
        last_error: "SMTP down",
      },
      issuer_rfc: "AAA010101AAA",
      issuer_name: "Emisor",
      issuer_tax_regime: "601",
      issue_location: "64000",
      receiver_rfc: "BBB010101BBB",
      receiver_name: "Receptor",
      cfdi_usage: "G03",
      receiver_tax_regime: "601",
      receiver_postal_code: "64000",
      payment_form: "99",
      payment_method: "PPD",
      currency: "MXN",
      exchange_rate: 1,
      subtotal: 500,
      discount: 0,
      total_tax: 80,
      retained_tax: 0,
      total: 580,
      stamped_at: "2026-08-20T14:00:00.000Z",
      cancelled_at: null,
      created_at: "2026-07-01T10:00:00.000Z",
      updated_at: "2026-07-01T10:00:00.000Z",
      concepts: [],
      trips: [],
      payments: [],
      total_paid: 0,
      balance_due: 580,
    });

    expect(invoice.autoDispatch).toEqual({
      enabledForClient: true,
      lastScheduledRunId: "run-1",
      lastItemStatus: "failed",
      lastError: "SMTP down",
    });
  });
});

describe("mapInvoiceListItem email dispatch fields", () => {
  const listBase = {
    id: "inv-1",
    tenant_id: "t-1",
    serie: "A",
    folio: 10,
    cfdi_uuid: null,
    receiver_rfc: "BBB010101BBB",
    receiver_name: "Receptor SA",
    issued_at: "2026-08-20T14:00:00.000Z",
    payment_form: "99",
    payment_method: "PPD",
    currency: "MXN",
    subtotal: 500,
    total_tax: 80,
    total: 580,
    status: "stamped",
    sat_cancellation_status: "none",
    sat_cancellation_message: null,
    stamped_at: "2026-08-20T14:00:00.000Z",
    trip_count: 1,
    trip_codes: ["V-1"],
    total_paid: 0,
    balance_due: 580,
    created_at: "2026-07-01T10:00:00.000Z",
    created_by_name: null,
  };

  it("maps client_id, client_name, dispatch_sent_at and auto_dispatch", () => {
    const item = mapInvoiceListItem({
      ...listBase,
      client_id: "client-1",
      client_name: "Cliente Comercial",
      dispatch_sent_at: null,
      auto_dispatch: {
        enabled_for_client: true,
        last_scheduled_run_id: "run-9",
        last_item_status: "failed",
        last_error: "SMTP down",
      },
    });

    expect(item.clientId).toBe("client-1");
    expect(item.clientName).toBe("Cliente Comercial");
    expect(item.dispatchSentAt).toBeNull();
    expect(item.autoDispatch).toEqual({
      enabledForClient: true,
      lastScheduledRunId: "run-9",
      lastItemStatus: "failed",
      lastError: "SMTP down",
    });
  });

  it("defaults missing client fields to null and omits autoDispatch when absent", () => {
    const item = mapInvoiceListItem(listBase);

    expect(item.clientId).toBeNull();
    expect(item.clientName).toBeNull();
    expect(item.dispatchSentAt).toBeNull();
    expect(item.autoDispatch).toBeUndefined();
  });
});

describe("toApiSendInvoice", () => {
  it("omits body when recipientKeys is undefined (all eligible)", () => {
    expect(toApiSendInvoice({})).toEqual({});
    expect(toApiSendInvoice({ recipientKeys: undefined })).toEqual({});
  });

  it("sends empty array when recipientKeys is [] (API 422)", () => {
    expect(toApiSendInvoice({ recipientKeys: [] })).toEqual({
      recipient_keys: [],
    });
  });

  it("sends subset keys", () => {
    expect(
      toApiSendInvoice({ recipientKeys: ["billing_email", "contact:abc"] }),
    ).toEqual({
      recipient_keys: ["billing_email", "contact:abc"],
    });
  });
});

describe("toApiSendInvoiceBatch / mapSendInvoiceBatchResult", () => {
  it("maps camelCase groups to snake_case body", () => {
    expect(
      toApiSendInvoiceBatch({
        groups: [
          { invoiceIds: ["a", "b"], recipientKeys: ["billing_email"] },
          { invoiceIds: ["c"] },
          { paymentIds: ["pay-1"], recipientKeys: ["billing_email"] },
          {
            invoiceIds: ["inv-9"],
            paymentIds: ["pay-2"],
          },
        ],
      }),
    ).toEqual({
      groups: [
        {
          invoice_ids: ["a", "b"],
          payment_ids: [],
          recipient_keys: ["billing_email"],
        },
        { invoice_ids: ["c"], payment_ids: [] },
        {
          invoice_ids: [],
          payment_ids: ["pay-1"],
          recipient_keys: ["billing_email"],
        },
        { invoice_ids: ["inv-9"], payment_ids: ["pay-2"] },
      ],
    });
  });

  it("maps API 202 batch result to camelCase (queued ack)", () => {
    expect(
      mapSendInvoiceBatchResult({
        batch_id: "batch-1",
        status: "queued",
        groups: [
          {
            group_key: "client-a",
            client_id: "client-a",
            status: "queued",
            error_message: null,
            error_code: null,
            invoice_ids: ["inv-1", "inv-2"],
            payment_ids: ["pay-1"],
          },
          {
            group_key: "client-b",
            client_id: "client-b",
            status: "skipped",
            error_message: "Sin destinatarios",
            error_code: "NO_RECIPIENTS",
            invoice_ids: ["inv-3"],
          },
        ],
        summary: {
          clients_queued: 1,
          clients_skipped: 1,
          clients_failed: 0,
          invoices_queued: 2,
          payments_queued: 1,
        },
      }),
    ).toEqual({
      batchId: "batch-1",
      status: "queued",
      groups: [
        {
          groupKey: "client-a",
          clientId: "client-a",
          status: "queued",
          errorMessage: null,
          errorCode: null,
          invoiceIds: ["inv-1", "inv-2"],
          paymentIds: ["pay-1"],
        },
        {
          groupKey: "client-b",
          clientId: "client-b",
          status: "skipped",
          errorMessage: "Sin destinatarios",
          errorCode: "NO_RECIPIENTS",
          invoiceIds: ["inv-3"],
          paymentIds: [],
        },
      ],
      summary: {
        clientsQueued: 1,
        clientsSkipped: 1,
        clientsFailed: 0,
        invoicesQueued: 2,
        paymentsQueued: 1,
      },
    });
  });
});

describe("mapSendBatchPollResult", () => {
  it("maps poll status and groups to camelCase", () => {
    expect(
      mapSendBatchPollResult({
        batch_id: "batch-1",
        status: "completed_with_errors",
        groups: [
          {
            group_key: "client-a",
            client_id: "client-a",
            status: "sent",
            error_code: null,
            error_message: null,
            invoice_ids: ["inv-1"],
          },
          {
            group_key: "client-b",
            client_id: null,
            status: "failed",
            error_code: "SMTP",
            error_message: "timeout",
            invoice_ids: ["inv-2"],
          },
        ],
      }),
    ).toEqual({
      batchId: "batch-1",
      status: "completed_with_errors",
      groups: [
        {
          groupKey: "client-a",
          clientId: "client-a",
          status: "sent",
          errorCode: null,
          errorMessage: null,
          invoiceIds: ["inv-1"],
          paymentIds: [],
        },
        {
          groupKey: "client-b",
          clientId: null,
          status: "failed",
          errorCode: "SMTP",
          errorMessage: "timeout",
          invoiceIds: ["inv-2"],
          paymentIds: [],
        },
      ],
    });
  });
});

describe("mapInvoiceSendRecipients · is_global_invoice (D9)", () => {
  it("mapea is_global_invoice y lo deja en false si falta", () => {
    expect(
      mapInvoiceSendRecipients({
        client_id: "c1",
        client_name: "PUBLICO EN GENERAL",
        recipients: [],
        is_global_invoice: true,
      }).isGlobalInvoice,
    ).toBe(true);
    expect(
      mapInvoiceSendRecipients({ client_id: "c1", client_name: "X", recipients: [] })
        .isGlobalInvoice,
    ).toBe(false);
  });
});

describe("mapCartaPorteReadiness (A1-F1)", () => {
  it("mapea snake_case a camelCase con issues y summary", () => {
    const mapped = mapCartaPorteReadiness({
      applies: true,
      ready: false,
      summary: {
        stops_total: 2,
        stops_ready: 1,
        cargos_total: 3,
        cargos_ready: 3,
      },
      issues: [
        {
          code: "STOP_POSTAL_CODE_INVALID",
          message: "El CP del destino no está en el catálogo del SAT",
          target: {
            kind: "stop",
            id: "stop-2",
            label: "Parada 2 · Bodega Saltillo Norte",
          },
        },
      ],
    });
    expect(mapped).toEqual({
      applies: true,
      ready: false,
      summary: {
        stopsTotal: 2,
        stopsReady: 1,
        cargosTotal: 3,
        cargosReady: 3,
      },
      issues: [
        {
          code: "STOP_POSTAL_CODE_INVALID",
          message: "El CP del destino no está en el catálogo del SAT",
          target: {
            kind: "stop",
            id: "stop-2",
            label: "Parada 2 · Bodega Saltillo Norte",
          },
        },
      ],
    });
    expect(mapped.issues[0]).not.toHaveProperty("action");
  });

  it("A1-F1b: mapea action open_trip_tab | fix_stop_fiscal | null", () => {
    expect(
      mapCartaPorteReadiness({
        applies: true,
        ready: false,
        summary: {
          stops_total: 1,
          stops_ready: 0,
          cargos_total: 0,
          cargos_ready: 0,
        },
        issues: [
          {
            code: "CP31_STOP_RFC_REQUIRED",
            message: "Falta RFC",
            target: { kind: "stop", id: "s-1", label: "Parada 1" },
            action: "fix_stop_fiscal",
          },
          {
            code: "CP31_CARGO_MISSING",
            message: "Falta carga",
            target: { kind: "cargo", id: "c-1", label: "Carga 1" },
            action: null,
          },
          {
            code: "CP31_STOP_RFC_INVALID",
            message: "RFC inválido",
            target: { kind: "stop", id: "s-2", label: "Parada 2" },
            action: "open_trip_tab",
          },
        ],
      }).issues.map((issue) => issue.action),
    ).toEqual(["fix_stop_fiscal", null, "open_trip_tab"]);
  });

  it("K-1: aliases form_stop_fiscal / open_stop_fiscal → fix_stop_fiscal", () => {
    expect(
      mapCartaPorteReadiness({
        applies: true,
        ready: false,
        summary: {
          stops_total: 1,
          stops_ready: 0,
          cargos_total: 0,
          cargos_ready: 0,
        },
        issues: [
          {
            code: "CP31_STOP_RFC_REQUIRED",
            message: "Falta RFC",
            target: { kind: "stop", id: "s-1", label: "Parada 1" },
            action: "form_stop_fiscal",
          },
          {
            code: "CP31_STOP_DOMICILIO_INCOMPLETE",
            message: "Falta domicilio",
            target: { kind: "stop", id: "s-2", label: "Parada 2" },
            action: "open_stop_fiscal",
          },
        ],
      }).issues.map((issue) => issue.action),
    ).toEqual(["fix_stop_fiscal", "fix_stop_fiscal"]);
  });

  it("applies:false deja issues vacíos", () => {
    expect(
      mapCartaPorteReadiness({
        applies: false,
        ready: true,
        summary: {
          stops_total: 0,
          stops_ready: 0,
          cargos_total: 0,
          cargos_ready: 0,
        },
        issues: [],
      }),
    ).toMatchObject({ applies: false, ready: true, issues: [] });
  });
});

describe("mapLastStampError (F1 sat_message_safe)", () => {
  it("maps sat_message_safe → satMessageSafe (snake_case API)", () => {
    const mapped = mapLastStampError({
      code: "PAC_VALIDATION_ERROR",
      message: "El PAC rechazó el CFDI por validación fiscal/XSD.",
      pac_code: "CFDI40143",
      hint: "El RFC del receptor no está en la lista…",
      sat_message_safe: "RFC del receptor no encontrado en el listado del SAT",
      at: "2026-12-14T18:00:00.000Z",
      field_ref: { kind: "receptor" },
    });

    expect(mapped).toMatchObject({
      code: "PAC_VALIDATION_ERROR",
      pacCode: "CFDI40143",
      satMessageSafe: "RFC del receptor no encontrado en el listado del SAT",
      fieldRef: { kind: "receptor" },
    });
  });

  it("unknown code: sat_message_safe without inventing field_ref", () => {
    const mapped = mapLastStampError({
      code: "PAC_VALIDATION_ERROR",
      message: "El PAC rechazó el CFDI por validación fiscal/XSD.",
      pac_code: "CFDI99999",
      hint: null,
      sat_message_safe: "Incidencia desconocida del PAC",
      at: "2026-12-14T18:00:00.000Z",
    });

    expect(mapped?.satMessageSafe).toBe("Incidencia desconocida del PAC");
    expect(mapped?.fieldRef ?? null).toBeNull();
    expect(mapped?.hint).toBeNull();
  });

  it("trims empty sat_message_safe to null", () => {
    const mapped = mapLastStampError({
      code: "PAC_VALIDATION_ERROR",
      message: "genérico",
      pac_code: "CFDI40143",
      sat_message_safe: "   ",
      at: "2026-12-14T18:00:00.000Z",
    });
    expect(mapped?.satMessageSafe).toBeNull();
  });
});
