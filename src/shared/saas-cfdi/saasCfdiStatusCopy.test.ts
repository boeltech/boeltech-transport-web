import { describe, expect, it } from "vitest";
import {
  formatSaasCfdiSeriesFolio,
  isSaasCfdiStampedStatusView,
  saasCfdiColumnCell,
  saasCfdiStatusLabel,
  saasCfdiStatusNote,
  saasCfdiStatusTone,
} from "./saasCfdiStatusCopy";
import {
  mapSaasCfdiArAddon,
  mapSaasCfdiTenantAddon,
  type SaasCfdiArAddon,
} from "./types";

const base = (over: Partial<SaasCfdiArAddon> = {}): SaasCfdiArAddon => ({
  statusView: "credit_open",
  series: "TLX",
  folio: 987,
  uuid: "uuid-1",
  paymentMethodSat: "PPD",
  note: null,
  noInvoiceReason: null,
  documents: [],
  ...over,
});

describe("saasCfdiStatusCopy FS8", () => {
  it("maps status_view to plain labels (console and tenant)", () => {
    expect(saasCfdiStatusLabel("waiting_receiver")).toBe("Esperando datos");
    expect(saasCfdiStatusLabel("invoiced_cash")).toBe("Facturado · contado");
    expect(saasCfdiStatusLabel("invoiced_cash", "tenant")).toBe("Facturado");
    expect(saasCfdiStatusLabel("credit_open")).toBe("Factura a crédito");
    expect(saasCfdiStatusLabel("invoiced_credit")).toBe("Facturado · a crédito");
    expect(saasCfdiStatusLabel("invoiced_credit", "tenant")).toBe("Facturado");
    expect(saasCfdiStatusLabel("no_invoice")).toBe("Sin factura");
  });

  it("splits tenant Factura badge + hint (P1.3 / FS8)", () => {
    const cash = saasCfdiColumnCell(
      base({ statusView: "invoiced_cash", note: { code: "x", since: "2026-11-01T12:00:00.000Z" } }),
      "tenant",
    );
    expect(cash.label).toBe("Facturado");
    expect(cash.note).toBe("De contado");

    const credit = saasCfdiColumnCell(
      base({
        statusView: "invoiced_credit",
        note: { code: "x", since: "2026-11-12T15:00:00.000Z" },
      }),
      "tenant",
    );
    expect(credit.label).toBe("Facturado");
    expect(credit.note).toBe("A crédito");
  });

  it("builds console note with series/folio and missing field", () => {
    expect(saasCfdiStatusNote(base({ statusView: "credit_open", note: { code: "x", since: "2026-10-02T12:00:00.000Z" } }))).toMatch(
      /TLX 987 · emitida/,
    );
    expect(
      saasCfdiStatusNote(
        base({
          statusView: "waiting_receiver",
          series: null,
          folio: null,
          note: { code: "tax_regime", since: "2026-11-02T12:00:00.000Z" },
        }),
      ),
    ).toMatch(/falta régimen fiscal · desde/);
  });

  it("cobro de Stripe sin resultado: la consola lo dice; «Tu plan» no cambia", () => {
    const since = "2027-01-02T00:00:12.000Z";
    const waiting = base({
      statusView: "emitting",
      note: { code: "CHARGE_RESULT_PENDING", since },
    });
    expect(saasCfdiStatusNote(waiting)).toBe("espera a que termine un cobro con tarjeta");
    expect(saasCfdiStatusNote(waiting, "tenant")).toBe("En proceso");
    expect(saasCfdiStatusNote(base({ statusView: "emitting" }))).toBe("en cola de timbrado");

    const unknown = base({
      statusView: "in_review",
      note: { code: "CHARGE_RESULT_UNKNOWN", since: "2027-01-02T18:00:00.000Z" },
    });
    expect(saasCfdiStatusNote(unknown)).toMatch(/^Stripe no confirmó el cobro · desde 0?2 ene$/);
    expect(saasCfdiStatusNote(unknown, "tenant")).toBe("Aún no se emite; la revisamos");
  });

  it("sustituta detenida: el motivo en Cobranza, sin el código", () => {
    const held = base({
      statusView: "in_review",
      note: { code: "ORIGINAL_CANCELLED_UNCONFIRMED", since: "2027-01-02T18:00:00.000Z" },
    });
    expect(saasCfdiStatusNote(held)).toMatch(/^la anterior ya está cancelada en el SAT · desde 0?2 ene$/);
    expect(saasCfdiStatusNote(held, "tenant")).toBe("Aún no se emite; la revisamos");
  });

  it("paid_before_invoice: ausente es false", () => {
    const raw = {
      status_view: "invoiced_credit",
      series: "TLX",
      folio: 1,
      uuid: "u",
      payment_method_sat: "PPD",
      note: null,
    };
    expect(mapSaasCfdiArAddon(raw)?.paidBeforeInvoice).toBe(false);
    expect(mapSaasCfdiArAddon({ ...raw, paid_before_invoice: true })?.paidBeforeInvoice).toBe(true);
  });

  it("tenant credit_open note is D5 without seriesFolio echo (PRD D3/D5)", () => {
    const note = saasCfdiStatusNote(
      base({
        statusView: "credit_open",
        note: { code: "x", since: "2026-10-02T12:00:00.000Z" },
      }),
      "tenant",
    );
    expect(note).toBe("Falta complemento de pago");
    expect(note).not.toMatch(/TLX/);
  });

  it("tenant with_credit_note note omits seriesFolio echo (PRD D3)", () => {
    const withSince = saasCfdiStatusNote(
      base({
        statusView: "with_credit_note",
        note: { code: "x", since: "2026-10-02T12:00:00.000Z" },
      }),
      "tenant",
    );
    expect(withSince).toMatch(/emitida/);
    expect(withSince).not.toMatch(/TLX/);

    const bare = saasCfdiStatusNote(
      base({ statusView: "with_credit_note", note: null }),
      "tenant",
    );
    expect(bare).toBe("");

    const withAmount = saasCfdiStatusNote(
      {
        statusView: "with_credit_note",
        series: "TLX",
        folio: 987,
        hasPdf: true,
        hasXml: true,
        repCount: 0,
        creditNote: true,
        creditNoteAmountCents: 259028,
        creditNoteStampedAt: "2026-11-03T18:00:00.000Z",
      },
      "tenant",
    );
    expect(withAmount).toMatch(/Devolución de/);
    expect(withAmount).toMatch(/3 nov/);
    expect(withAmount).not.toMatch(/TLX/);
  });

  it("keeps tenant in_review note free of SAT keys", () => {
    const note = saasCfdiStatusNote(
      base({
        statusView: "in_review",
        note: { code: "validation", since: "2026-11-02T12:00:00.000Z" },
      }),
      "tenant",
    );
    expect(note).not.toMatch(/SAT|RFC|PAC_CODE/i);
    expect(note).toBe("Aún no se emite; la revisamos");
  });

  it("tenant waiting_receiver, emitting and cancelled notes follow CF6", () => {
    expect(
      saasCfdiStatusNote(
        base({
          statusView: "waiting_receiver",
          series: null,
          folio: null,
          note: { code: "rfc", since: "2026-11-02T12:00:00.000Z" },
        }),
        "tenant",
      ),
    ).toMatch(/^Falta RFC · desde /);
    expect(
      saasCfdiStatusNote(
        base({
          statusView: "waiting_receiver",
          series: null,
          folio: null,
          note: { code: "rfc", since: "" },
        }),
        "tenant",
      ),
    ).toBe("Falta RFC");
    expect(
      saasCfdiStatusNote(base({ statusView: "emitting" }), "tenant"),
    ).toBe("En proceso");
    expect(
      saasCfdiStatusNote(
        base({ statusView: "cancelled", series: "TLX", folio: 4 }),
        "tenant",
      ),
    ).toBe("");
    expect(
      saasCfdiStatusNote(
        base({ statusView: "cancelled", series: "TLX", folio: 4 }),
      ),
    ).toBe("TLX 4");
  });

  it("formats series folio and tones", () => {
    expect(formatSaasCfdiSeriesFolio("TLX", 12)).toBe("TLX 12");
    expect(formatSaasCfdiSeriesFolio(null, 1)).toBeNull();
    expect(saasCfdiStatusTone("in_review")).toBe("danger");
    expect(saasCfdiStatusTone("invoiced_cash")).toBe("ok");
    expect(saasCfdiColumnCell(null).label).toBe("Sin factura");
  });

  it("marks stamped family for Q1=A Serie·Folio gate", () => {
    expect(isSaasCfdiStampedStatusView("credit_open")).toBe(true);
    expect(isSaasCfdiStampedStatusView("invoiced_cash")).toBe(true);
    expect(isSaasCfdiStampedStatusView("in_review")).toBe(false);
    expect(isSaasCfdiStampedStatusView("emitting")).toBe(false);
    expect(isSaasCfdiStampedStatusView("waiting_receiver")).toBe(false);
  });

  it("shows corte note on no_invoice only when before_start_at", () => {
    const corte = base({
      statusView: "no_invoice",
      series: null,
      folio: null,
      uuid: null,
      noInvoiceReason: "before_start_at",
    });
    expect(saasCfdiStatusLabel("no_invoice")).toBe("Sin factura");
    expect(saasCfdiStatusNote(corte)).toBe("antes del corte de facturación");
    expect(saasCfdiStatusNote(corte, "tenant")).toBe("Antes de facturar desde tlamx");
  });

  it("omits corte note when no_invoice is not_billable or reason is absent", () => {
    const notBillable = base({
      statusView: "no_invoice",
      series: null,
      folio: null,
      uuid: null,
      noInvoiceReason: "not_billable",
    });
    expect(saasCfdiStatusNote(notBillable)).toBe("");
    expect(saasCfdiStatusNote(notBillable, "tenant")).toBe("");

    const absent = base({
      statusView: "no_invoice",
      series: null,
      folio: null,
      uuid: null,
    });
    delete absent.noInvoiceReason;
    expect(saasCfdiStatusNote(absent)).toBe("");
    expect(saasCfdiStatusNote(absent, "tenant")).toBe("");
  });

  it("does not use corte note on a stamped credit_open row", () => {
    const stamped = base({
      statusView: "credit_open",
      noInvoiceReason: null,
      note: { code: "x", since: "2026-10-02T12:00:00.000Z" },
    });
    expect(saasCfdiStatusLabel(stamped.statusView)).toBe("Factura a crédito");
    expect(saasCfdiStatusNote(stamped)).not.toMatch(/corte de facturación/);
    expect(saasCfdiStatusNote(stamped, "tenant")).not.toMatch(/Antes de facturar/);
  });

  it("cobro facturado por fuera: consola con el folio fiscal; cliente sin folio", () => {
    const addon = mapSaasCfdiArAddon({
      status_view: "invoiced_externally",
      series: null,
      folio: null,
      uuid: null,
      external_uuid: "3F2504E0-4F89-41D3-9A0C-0305E82C3301",
      payment_method_sat: "PUE",
      note: null,
      documents: [],
    });
    expect(addon).toMatchObject({
      uuid: null,
      externalUuid: "3F2504E0-4F89-41D3-9A0C-0305E82C3301",
    });
    expect(saasCfdiColumnCell(addon)).toEqual({
      label: "Facturado por fuera",
      note: "3F2504E0-4F89-41D3-9A0C-0305E82C3301",
      tone: "ok",
    });
    const tenant = mapSaasCfdiTenantAddon({
      status_view: "invoiced_externally",
      series: null,
      folio: null,
      has_pdf: false,
      has_xml: false,
      rep_count: 0,
      credit_note: false,
    });
    expect(saasCfdiColumnCell(tenant, "tenant")).toEqual({
      label: "Facturado",
      note: "Tu factura se emitió por separado",
      tone: "ok",
    });
    expect(isSaasCfdiStampedStatusView("invoiced_externally")).toBe(false);
    // Api anterior: sin el campo nuevo.
    expect(mapSaasCfdiArAddon({ status_view: "credit_open", series: null, folio: null, uuid: "u", payment_method_sat: null, note: null })?.externalUuid).toBeNull();
  });

  it("maps no_invoice_reason on AR and tenant addons", () => {
    expect(
      mapSaasCfdiArAddon({
        status_view: "no_invoice",
        series: null,
        folio: null,
        uuid: null,
        payment_method_sat: null,
        note: null,
        no_invoice_reason: "before_start_at",
      })?.noInvoiceReason,
    ).toBe("before_start_at");

    expect(
      mapSaasCfdiTenantAddon({
        status_view: "no_invoice",
        series: null,
        folio: null,
        has_pdf: false,
        has_xml: false,
        rep_count: 0,
        credit_note: false,
        no_invoice_reason: "not_billable",
      })?.noInvoiceReason,
    ).toBe("not_billable");

    expect(
      mapSaasCfdiArAddon({
        status_view: "credit_open",
        series: "TLX",
        folio: 1,
        uuid: "u",
        payment_method_sat: "PPD",
        note: null,
      })?.noInvoiceReason,
    ).toBeNull();
  });
});

describe("cuenta fuera de la lista de emisión", () => {
  const T1 = "facturación sin activar para esta cuenta";
  const T2 = "en espera: facturación sin activar para esta cuenta";
  const T3 = "en espera: el cobro es anterior al inicio de facturación de la cuenta";
  const raw = {
    status_view: "no_invoice",
    series: null,
    folio: null,
    uuid: null,
    payment_method_sat: null,
    note: null,
  };
  const rawTenant = {
    status_view: "no_invoice",
    series: null,
    folio: null,
    has_pdf: false,
    has_xml: false,
    rep_count: 0,
    credit_note: false,
  };

  it("T1: la consola dice por qué no hay factura; «Tu plan» nunca", () => {
    const console_ = mapSaasCfdiArAddon({ ...raw, no_invoice_reason: "account_not_enabled" });
    expect(saasCfdiColumnCell(console_)).toEqual({ label: "Sin factura", note: T1, tone: "muted" });
    const tenant = mapSaasCfdiTenantAddon({
      ...rawTenant,
      no_invoice_reason: "account_not_enabled",
    });
    expect(saasCfdiColumnCell(tenant, "tenant")).toEqual({
      label: "Sin factura",
      note: "",
      tone: "muted",
    });
  });

  it.each([
    ["emitting", "account_not_enabled", T2, "Emitiendo"],
    ["emitting", "before_account_start", T3, "Emitiendo"],
    ["waiting_receiver", "account_not_enabled", T2, "Esperando datos"],
    ["waiting_receiver", "before_account_start", T3, "Esperando datos"],
  ])("T2 y T3: %s + %s", (status_view, hold_reason, note, label) => {
    const addon = mapSaasCfdiArAddon({ ...raw, status_view, hold_reason });
    expect(saasCfdiColumnCell(addon)).toEqual({ label, note, tone: "warn" });
  });

  it("retenida: «Tu plan» se lee «En proceso», aunque llegara el campo", () => {
    const wire = { ...rawTenant, status_view: "emitting", hold_reason: "account_not_enabled" };
    const tenant = mapSaasCfdiTenantAddon(wire);
    expect(tenant).not.toHaveProperty("holdReason");
    expect(saasCfdiColumnCell(tenant, "tenant").note).toBe("En proceso");
    expect(
      saasCfdiStatusNote(
        base({ statusView: "emitting", holdReason: "account_not_enabled" }),
        "tenant",
      ),
    ).toBe("En proceso");
  });

  it.each([undefined, null, "valor_nuevo"])("api anterior o valor desconocido (%s): como hoy", (value) => {
    const none = mapSaasCfdiArAddon({ ...raw, no_invoice_reason: value });
    expect(saasCfdiStatusNote(none!)).toBe("");
    const queued = mapSaasCfdiArAddon({ ...raw, status_view: "emitting", hold_reason: value });
    expect(queued?.holdReason).toBeNull();
    expect(saasCfdiStatusNote(queued!)).toBe("en cola de timbrado");
  });

  it.each(["credit_open", "invoiced_externally"])("complemento a petición (%s): invita a pedirlo y no dice que falta", (status_view) => {
    const tenant = mapSaasCfdiTenantAddon({ ...rawTenant, status_view, complement_on_request: true });
    expect(saasCfdiStatusNote(tenant!, "tenant")).toBe("Si necesitas el complemento de pago, escríbenos.");
    const before = mapSaasCfdiTenantAddon({ ...rawTenant, status_view });
    expect(saasCfdiStatusNote(before!, "tenant")).not.toContain("escríbenos");
  });
});
