import { beforeEach, describe, expect, it, vi } from "vitest";
import { mapAccountCfdiSummary, platformSaasCfdiApi } from "./platformSaasCfdiApi";

const { post, get, put } = vi.hoisted(() => ({ post: vi.fn(), get: vi.fn(), put: vi.fn() }));

vi.mock("@shared/api", () => ({ apiClient: { post, get, put } }));

describe("platformSaasCfdiApi · cancelación", () => {
  beforeEach(() => vi.clearAllMocks());

  it("retryCancellation usa cancel-retry y mapea la respuesta", async () => {
    post.mockResolvedValue({
      data: { id: "c-1", status: "cancel_requested", cancellation_outcome: "requested" },
      message: "Se volvió a pedir la cancelación al SAT.",
    });

    await expect(platformSaasCfdiApi.retryCancellation("c-1")).resolves.toEqual({
      id: "c-1",
      status: "cancel_requested",
      cancellationOutcome: "requested",
      message: "Se volvió a pedir la cancelación al SAT.",
    });
    expect(post).toHaveBeenCalledWith(
      "/platform/saas-cfdis/c-1/cancel-retry",
      {},
      { authScope: "platform" },
    );
  });

  it("mapea review_kind y tolera que falte", async () => {
    get.mockResolvedValue({
      data: {
        cfdis: [{ id: "a", review_kind: "cancel" }, { id: "b", review_kind: "stamp" }, { id: "c" }],
      },
    });

    const { cfdis } = await platformSaasCfdiApi.getInvoiceCfdis("t-1", "inv-1");
    expect(cfdis.map((c) => c.reviewKind)).toEqual(["cancel", "stamp", null]);
  });

  it("cierre por fuera: solo se puede cerrar si el API lo dice", async () => {
    const external = { uuid: "3F2504E0", reason: "RFC equivocado", closed_at: "2026-12-25T18:00:00Z" };
    get.mockResolvedValue({
      data: {
        cfdis: [
          { id: "a", can_close_external: true, external_invoice: null },
          { id: "b", can_close_external: false, status_view: "invoiced_externally", external_invoice: external },
          { id: "c" },
        ],
      },
    });
    const { cfdis } = await platformSaasCfdiApi.getInvoiceCfdis("t-1", "inv-1");
    expect(cfdis.map((c) => c.canCloseExternal)).toEqual([true, false, false]);
    expect(cfdis.map((c) => c.externalInvoice)).toEqual([
      null,
      { uuid: "3F2504E0", reason: "RFC equivocado", closedAt: "2026-12-25T18:00:00Z" },
      null,
    ]);
    expect(cfdis[1]?.statusView).toBe("invoiced_externally");
  });

  it.each([
    [2, 2],
    [undefined, 0],
  ])("closeExternal manda folio y motivo; notas descartadas %s", async (credit_notes_discarded, expected) => {
    post.mockResolvedValue({ data: { id: "c-1", credit_notes_discarded }, message: "ok" });
    await expect(
      platformSaasCfdiApi.closeExternal("c-1", { externalUuid: "3F2504E0", reason: "RFC equivocado" }),
    ).resolves.toEqual({ creditNotesDiscarded: expected });
    expect(post).toHaveBeenCalledWith(
      "/platform/saas-cfdis/c-1/close-external",
      { external_uuid: "3F2504E0", reason: "RFC equivocado" },
      { authScope: "platform" },
    );
  });

  it("paid_before_invoice: solo true si el API lo dice", async () => {
    get.mockResolvedValue({
      data: {
        cfdis: [{ id: "a", paid_before_invoice: true }, { id: "b", paid_before_invoice: false }, { id: "c" }],
      },
    });

    const { cfdis } = await platformSaasCfdiApi.getInvoiceCfdis("t-1", "inv-1");
    expect(cfdis.map((c) => c.paidBeforeInvoice)).toEqual([true, false, false]);
  });

  it("mapea importe, cobro y cancelación; con un api anterior quedan en null", async () => {
    get.mockResolvedValue({
      data: {
        cfdis: [
          {
            id: "a",
            total_cents: 612000,
            charge: { folio: "C-1", status: "void" },
            cancellation: {
              reason_sat: "01",
              requests: [
                { requested_at: "2026-11-25T16:20:00Z", result: "rejected", resolved_at: null },
                { requested_at: null, result: "otro", resolved_at: null },
              ],
              substitute: {
                id: "b",
                series: "TLX",
                folio: 1031,
                status_view: "credit_open",
                charge_folio: "C-2",
              },
            },
          },
          { id: "b" },
        ],
      },
    });

    const { cfdis } = await platformSaasCfdiApi.getInvoiceCfdis("t-1", "inv-1");
    expect(cfdis[0]).toMatchObject({
      totalCents: 612000,
      charge: { folio: "C-1", status: "void" },
      cancellation: {
        reasonSat: "01",
        requests: [{ result: "rejected" }, { result: null }],
        substitute: { folio: 1031, statusView: "credit_open", chargeFolio: "C-2" },
      },
    });
    expect(cfdis[1]).toMatchObject({ totalCents: null, charge: null, cancellation: null });
  });

  it("mapea lo de liberar; con un API anterior, sin permiso y lo demás en null", async () => {
    get.mockResolvedValue({
      data: {
        cfdis: [
          {
            id: "a",
            can_release: true,
            release_blocked_code: "SAAS_CFDI_RELEASE_RFC_CHANGED",
            release: { status: "expired", released_at: "2026-11-17T18:00:00Z", released_by_name: "Ana" },
            release_preview: {
              legal_name: "EJEMPLO",
              rfc: "TEC000000XX1",
              total_cents: 719200,
              payment_method: "PPD",
              year_crossing: { source: "original", year: 2026, issue_year: 2027 },
            },
            original: { series: "TLX", folio: 2041, cancelled: true },
          },
          { id: "b" },
        ],
      },
    });

    const { cfdis } = await platformSaasCfdiApi.getInvoiceCfdis("t-1", "inv-1");
    expect(cfdis[0]).toMatchObject({
      canRelease: true,
      releaseBlockedCode: "SAAS_CFDI_RELEASE_RFC_CHANGED",
      release: { status: "expired", releasedAt: "2026-11-17T18:00:00Z", releasedByName: "Ana" },
      releasePreview: {
        legalName: "EJEMPLO",
        rfc: "TEC000000XX1",
        totalCents: 719200,
        paymentMethod: "PPD",
        yearCrossing: { source: "original", year: 2026, issueYear: 2027 },
      },
      original: { series: "TLX", folio: 2041, cancelled: true },
    });
    expect(cfdis[1]).toMatchObject({
      canRelease: false,
      releaseBlockedCode: null,
      release: null,
      releasePreview: null,
      original: null,
    });
  });

  it("mapea la devolución completa; en null o con un API anterior, null", async () => {
    const full_refund = { registered_on: "2026-12-03", credit_notes: "missing" };
    get.mockResolvedValue({
      data: {
        cfdis: [
          { id: "a", release_preview: { full_refund } },
          { id: "b", release_preview: { full_refund: null } },
          { id: "c", release_preview: { legal_name: "EJEMPLO" } },
        ],
      },
    });
    const { cfdis } = await platformSaasCfdiApi.getInvoiceCfdis("t-1", "inv-1");
    expect(cfdis.map((cfdi) => cfdi.releasePreview?.fullRefund)).toEqual([
      { registeredOn: "2026-12-03", creditNotes: "missing" },
      null,
      null,
    ]);
  });

  const RELEASE = {
    cancelAckRef: "acuse.pdf",
    searchResult: "none",
    searchRef: "captura.png",
    searchDate: "2027-01-12",
  } as const;
  const CONFIRMED = { noOtherInProgress: true, serviceGiven: true, dataCorrect: true } as const;
  const SENT = {
    cancel_ack_ref: "acuse.pdf",
    search_result: "none",
    search_ref: "captura.png",
    search_date: "2027-01-12",
  };
  const SENT_CONFIRMED = { no_other_in_progress: true, service_given: true, data_correct: true };

  it("release con motivo 02: sin la prueba ni el aviso al contador", async () => {
    post.mockResolvedValue({ data: { id: "c-1" }, message: "x" });
    await platformSaasCfdiApi.release("c-1", {
      ...RELEASE,
      cancelReason: "02",
      confirmations: CONFIRMED,
    });
    const [path, body, options] = post.mock.lastCall!;
    expect(path).toBe("/platform/saas-cfdis/c-1/release");
    expect(options).toEqual({ authScope: "platform" });
    // Estricto: el API rechaza las claves de más.
    expect(body).toStrictEqual({ ...SENT, cancel_reason_sat: "02", confirmations: SENT_CONFIRMED });
  });

  it("release con motivo 03: manda la prueba y el aviso al contador", async () => {
    post.mockResolvedValue({ data: { id: "c-1" }, message: "x" });
    await platformSaasCfdiApi.release("c-1", {
      ...RELEASE,
      cancelReason: "03",
      serviceProof: "214 viajes en diciembre",
      confirmations: { ...CONFIRMED, accountantNotified: true },
    });
    expect(post.mock.lastCall![1]).toStrictEqual({
      ...SENT,
      cancel_reason_sat: "03",
      service_proof: "214 viajes en diciembre",
      confirmations: { ...SENT_CONFIRMED, accountant_notified: true },
    });
  });

  it("requires_explicit_acceptance: ausente es false", async () => {
    get.mockResolvedValue({
      data: {
        cfdis: [
          { id: "a", cancellation: { requires_explicit_acceptance: true } },
          { id: "b", cancellation: { requires_explicit_acceptance: false } },
          { id: "c", cancellation: { reason_sat: null } },
        ],
      },
    });
    const { cfdis } = await platformSaasCfdiApi.getInvoiceCfdis("t-1", "inv-1");
    expect(cfdis.map((c) => c.cancellation?.requiresExplicitAcceptance)).toEqual([
      true,
      false,
      false,
    ]);
  });

  it.each([
    [{ substitutes_held: 2, substitutes_resumed: 1 }, 2, 1],
    [undefined, 0, 0],
  ])("guardar la ficha: cfdi_effects %j", async (cfdi_effects, held, resumed) => {
    put.mockResolvedValue({ data: { fiscal_receiver: { rfc: "EKU9003173C9" }, cfdi_effects } });
    await expect(
      platformSaasCfdiApi.putFiscalReceiver("a-1", {
        legalName: "X",
        rfc: "EKU9003173C9",
        postalCode: "64000",
        taxRegime: "601",
      }),
    ).resolves.toMatchObject({
      fiscalReceiver: { rfc: "EKU9003173C9" },
      substitutesHeld: held,
      substitutesResumed: resumed,
    });
  });

  it("cancel_waiting del resumen: ausente es 0", () => {
    const summary = { stamped_year: 0, waiting_receiver: 0, in_review: 0 };
    expect(mapAccountCfdiSummary({ ...summary, cancel_waiting: 2 }).cancelWaiting).toBe(2);
    expect(mapAccountCfdiSummary(summary).cancelWaiting).toBe(0);
  });

  it("charge_pending del resumen: ausente es 0", () => {
    const summary = { stamped_year: 0, waiting_receiver: 0, in_review: 0 };
    expect(mapAccountCfdiSummary({ ...summary, charge_pending: 2 }).chargePending).toBe(2);
    expect(mapAccountCfdiSummary(summary).chargePending).toBe(0);
  });

  it("original_check del resumen: ausente es 0", () => {
    const summary = { stamped_year: 0, waiting_receiver: 0, in_review: 0 };
    expect(mapAccountCfdiSummary({ ...summary, original_check: 2 }).originalCheck).toBe(2);
    expect(mapAccountCfdiSummary(summary).originalCheck).toBe(0);
  });

  it("original_check_minutes del detalle: solo 15 o 60; ausente es null", async () => {
    const values = [15, 60, 30, null, undefined];
    get.mockResolvedValue({
      data: { cfdis: values.map((original_check_minutes, i) => ({ id: String(i), original_check_minutes })) },
    });
    const { cfdis } = await platformSaasCfdiApi.getInvoiceCfdis("t-1", "inv-1");
    expect(cfdis.map((c) => c.originalCheckMinutes)).toEqual([15, 60, null, null, null]);
  });

  it("hold_reason en el detalle y en la ficha: ausente o desconocido es null", async () => {
    const values = ["account_not_enabled", "before_account_start", "otro", null, undefined];
    const expected = ["account_not_enabled", "before_account_start", null, null, null];
    get.mockResolvedValue({
      data: { cfdis: values.map((hold_reason, i) => ({ id: String(i), hold_reason })) },
    });
    const { cfdis } = await platformSaasCfdiApi.getInvoiceCfdis("t-1", "inv-1");
    expect(cfdis.map((c) => c.holdReason)).toEqual(expected);

    const summary = mapAccountCfdiSummary({
      stamped_year: 0,
      waiting_receiver: 0,
      in_review: 0,
      items: values.map((hold_reason, i) => ({
        cfdi_id: String(i),
        charge_folio: "C-1",
        tenant_id: "t",
        saas_invoice_id: "i",
        reason: "rep_pending" as const,
        hold_reason,
        last_error_kind: null,
        last_error_code: null,
      })),
    });
    expect(summary.items.map((i) => i.holdReason)).toEqual(expected);
  });

  it("la ficha conserva el tipo de comprobante", () => {
    const item = {
      cfdi_id: "e",
      charge_folio: "C-1",
      tenant_id: "t",
      saas_invoice_id: "i",
      reason: "credit_note_retry" as const,
      last_error_kind: null,
      last_error_code: null,
    };
    expect(
      mapAccountCfdiSummary({
        stamped_year: 0,
        waiting_receiver: 0,
        in_review: 0,
        rep_pending: 2,
        credit_note_retry: 1,
      }),
    ).toMatchObject({ repPending: 2, creditNoteRetry: 1 });
    const summary = { stamped_year: 0, waiting_receiver: 0, in_review: 0 };
    expect(
      mapAccountCfdiSummary({ ...summary, items: [{ ...item, kind: "E" }, item] })?.items.map(
        (i) => i.kind,
      ),
    ).toEqual(["E", null]);
  });
});
