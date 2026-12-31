import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PlatformSaasCfdiCloseExternalInput } from "../domain/externalClose";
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
      // Cierre anterior, o con un API anterior: lo nuevo llega `null`.
      {
        uuid: "3F2504E0",
        reason: "RFC equivocado",
        closedAt: "2026-12-25T18:00:00Z",
        paymentMethod: null,
        responsibleName: null,
        ppdAfterPaymentCase: null,
        replacedPueUuid: null,
        closedByName: null,
      },
      null,
    ]);
    expect(cfdis[1]?.statusView).toBe("invoiced_externally");
    expect(cfdis[1]?.externalComplement).toBeNull();
    expect(cfdis[1]?.cancelledComplementUuids).toEqual([]);
  });

  const COMPLEMENT = {
    id: "x-1",
    status: "pending",
    invoice_count: 1,
    responsible_name: "Julia Campos",
    responsible_assumed: false,
    deadline: "2026-12-05",
    days_left: 17,
    current_folio: null,
    coexists_with: null,
  };
  const MAPPED_COMPLEMENT = {
    id: "x-1",
    status: "pending",
    invoiceCount: 1,
    responsibleName: "Julia Campos",
    responsibleAssumed: false,
    deadline: "2026-12-05",
    daysLeft: 17,
    currentFolio: null,
    coexistsWith: null,
  };

  it("factura cerrada: mapea sus datos, el complemento a mano y los cancelados", async () => {
    get.mockResolvedValue({
      data: {
        cfdis: [
          {
            id: "a",
            external_invoice: {
              uuid: "3F2504E0",
              reason: "RFC equivocado",
              closed_at: "2026-12-25T18:00:00Z",
              payment_method: "PPD",
              responsible_name: "Julia Campos",
              ppd_after_payment_case: "replaces_unpaid_pue",
              replaced_pue_uuid: "C3C3",
              payment_form: "99",
              issued_on: "2026-11-12",
              receiver_rfc: "TEC000000XX1",
              issuer_rfc: "EEM000000XX2",
              files_ref: "Facturas 2026",
              closed_by_name: "Andrea Solís",
            },
            external_complement: { ...COMPLEMENT, current_folio: { uuid: "F6F6", issued_on: "2026-12-01" }, coexists_with: {
                cfdi_id: "k-2",
                uuid: "D1D1",
                status: "stamped",
                amount_cents: 719200,
                covered_folios: ["TLXC-2611-0018"],
                covered_invoices: [{ charge_folio: "TLXC-2611-0018", uuid: null, paid_cents: 719200 }],
                credit_paid_cents: 1438400,
              },
            },
            cancelled_complements: [{ cfdi_id: "k-1", uuid: "E5E5" }],
          },
        ],
      },
    });
    const { cfdis } = await platformSaasCfdiApi.getInvoiceCfdis("t-1", "inv-1");
    expect(cfdis[0]).toMatchObject({
      externalInvoice: {
        paymentMethod: "PPD",
        responsibleName: "Julia Campos",
        ppdAfterPaymentCase: "replaces_unpaid_pue",
        replacedPueUuid: "C3C3",
        closedByName: "Andrea Solís",
      },
      externalComplement: {
        ...MAPPED_COMPLEMENT,
        currentFolio: { uuid: "F6F6", issuedOn: "2026-12-01" },
        coexistsWith: {
          uuid: "D1D1",
          status: "stamped",
          amountCents: 719200,
          coveredFolios: ["TLXC-2611-0018"],
          coveredInvoices: [{ chargeFolio: "TLXC-2611-0018", uuid: null, paidCents: 719200 }],
          creditPaidCents: 1438400,
        },
      },
      cancelledComplementUuids: ["E5E5"],
    });
  });

  const PREVIEW = {
    charge: { id: "c", folio: "TLXC-1", status: "paid", amount_cents: 719200, amount_due_cents: 0, paid_on: "2026-11-05", payment_form: "03" },
    deadline: "2026-12-05",
    days_left: 0,
    original_issuer_rfc: "EEM000000XX2",
    original_issued_on: "2026-10-30",
    account_rfc: "TEC000000XX1",
    deposit_groups: [
      {
        receiver_rfc: "TEC000000XX1",
        other_credit_folios: ["TLXC-3"],
        other_credit_latest_issued_on: "2026-11-03",
        credit_paid_cents: 1438400,
        ours: {
          cfdi_id: "k-1",
          state: "stamped",
          uuid: "E5E5",
          amount_cents: 719200,
          covered_folios: ["TLXC-3"],
          can_coexist: false,
        },
        external: {
          id: "x-1",
          version: 2,
          responsible_name: null,
          responsible_assumed: true,
          deadline: "2026-12-05",
          days_left: null,
          folio: { uuid: "F6F6", issued_on: "2026-11-20" },
        },
      },
      {
        receiver_rfc: "XEX000000XX9",
        other_credit_folios: [],
        other_credit_latest_issued_on: null,
        credit_paid_cents: 1,
        ours: null,
        external: null,
      },
    ],
    possible_same_deposit: [{ charge_id: "c2", folio: "TLXC-2", paid_on: "2026-11-05", amount_cents: 719200 }],
  };
  const MAPPED_PREVIEW = {
    charge: { status: "paid", amountCents: 719200, amountDueCents: 0, paidOn: "2026-11-05" },
    deadline: "2026-12-05",
    daysLeft: 0,
    originalIssuerRfc: "EEM000000XX2",
    originalIssuedOn: "2026-10-30",
    accountRfc: "TEC000000XX1",
    depositGroups: [
      {
        receiverRfc: "TEC000000XX1",
        otherCreditFolios: ["TLXC-3"],
        otherCreditLatestIssuedOn: "2026-11-03",
        creditPaidCents: 1438400,
        ours: {
          cfdiId: "k-1",
          state: "stamped",
          uuid: "E5E5",
          amountCents: 719200,
          coveredFolios: ["TLXC-3"],
          canCoexist: false,
        },
        external: { responsibleName: null, responsibleAssumed: true, folioUuid: "F6F6" },
      },
      {
        receiverRfc: "XEX000000XX9",
        otherCreditFolios: [],
        otherCreditLatestIssuedOn: null,
        creditPaidCents: 1,
        ours: null,
        external: null,
      },
    ],
    possibleSameDepositFolios: ["TLXC-2"],
  };

  it("lectura de la hoja de cierre; sin el dato de la transferencia queda sin definir", async () => {
    get.mockResolvedValue({ data: PREVIEW });
    await expect(platformSaasCfdiApi.getExternalClose("c-1")).resolves.toEqual(MAPPED_PREVIEW);
    expect(get).toHaveBeenCalledWith("/platform/saas-cfdis/c-1/close-external", {
      authScope: "platform",
    });
  });

  it("grupo para cualquier RFC y complemento que impide cerrar", async () => {
    const [group] = PREVIEW.deposit_groups;
    get.mockResolvedValue({
      data: {
        ...PREVIEW,
        deposit_groups: [{ ...group, receiver_rfc: null, ours: { ...group!.ours!, blocks_close: true } }],
      },
    });
    const { depositGroups } = await platformSaasCfdiApi.getExternalClose("c-1");
    expect(depositGroups[0]).toMatchObject({ receiverRfc: null, ours: { blocksClose: true } });
  });

  it.each([
    [null, null],
    [
      { id: "n-1", version: 2, status: "in_review", paid_on: "2026-11-30", amount_cents: 719200, payment_form: "03" },
      { id: "n-1", version: 2, status: "in_review", paidOn: "2026-11-30", amountCents: 719200, paymentForm: "03" },
    ],
  ])("transferencia avisada: %o", async (raw, transferNotice) => {
    get.mockResolvedValue({ data: { ...PREVIEW, transfer_notice: raw } });
    await expect(platformSaasCfdiApi.getExternalClose("c-1")).resolves.toEqual({
      ...MAPPED_PREVIEW,
      transferNotice,
    });
  });

  it("comprueba en el SAT el complemento de la consola", async () => {
    post.mockResolvedValue({
      data: { ...PREVIEW, sat_check: { result: "valid", cfdi_id: "k-1", uuid: "E5E5" } },
    });
    await expect(platformSaasCfdiApi.checkExternalClose("c-1", "TEC000000XX1")).resolves.toEqual({
      preview: MAPPED_PREVIEW,
      result: "valid",
      uuid: "E5E5",
    });
    expect(post).toHaveBeenCalledWith(
      "/platform/saas-cfdis/c-1/close-external/check-sat",
      { receiver_rfc: "TEC000000XX1" },
      { authScope: "platform" },
    );
  });

  const CLOSE = {
    externalUuid: "3F2504E0",
    reason: "RFC equivocado",
    issuedOn: "2026-11-12",
    confirmedIssuerRfc: "EEM000000XX2",
    filesRef: "Facturas 2026",
  };
  const CLOSE_BODY = {
    external_uuid: "3F2504E0",
    reason: "RFC equivocado",
    issued_on: "2026-11-12",
    confirmed_issuer_rfc: "EEM000000XX2",
    sat_valid_confirmed: true,
    files_ref: "Facturas 2026",
  };
  const PPD = {
    ...CLOSE,
    paymentMethod: "PPD",
    receiverRfc: "TEC000000XX1",
    responsibleName: null,
  } as const;
  const PPD_BODY = {
    ...CLOSE_BODY,
    payment_method: "PPD",
    receiver_rfc: "TEC000000XX1",
    responsible_name: null,
  };

  // Lo que no aplica al método no viaja.
  it.each([
    [
      "de contado",
      { ...CLOSE, paymentMethod: "PUE", paymentForm: "03" } as const,
      { ...CLOSE_BODY, payment_method: "PUE", payment_form: "03" },
    ],
    ["a crédito", { ...PPD, ppdAfterPayment: null }, { ...PPD_BODY, ppd_after_payment: null }],
    [
      "a crédito, sustituye a una de contado",
      {
        ...PPD,
        ppdAfterPayment: {
          case: "replaces_unpaid_pue",
          replacedPueUuid: "C3C3",
          replacedPueIssuedOn: "2026-10-29",
        },
      } as const,
      {
        ...PPD_BODY,
        ppd_after_payment: {
          case: "replaces_unpaid_pue",
          replaced_pue_uuid: "C3C3",
          replaced_pue_issued_on: "2026-10-29",
          pue_cancel_receipt_confirmed: true,
        },
      },
    ],
    [
      "a crédito, otro caso",
      { ...PPD, ppdAfterPayment: { case: "other" } } as const,
      { ...PPD_BODY, ppd_after_payment: { case: "other", conserve_confirmed: true } },
    ],
    [
      "a crédito, emitida antes del pago",
      { ...PPD, ppdAfterPayment: { case: "issued_before_payment" } } as const,
      { ...PPD_BODY, ppd_after_payment: { case: "issued_before_payment" } },
    ],
    [
      "con la transferencia que se vio",
      {
        ...PPD,
        ppdAfterPayment: null,
        transferNotice: { id: "n-1", version: 2, status: "in_review" },
      } as const,
      {
        ...PPD_BODY,
        ppd_after_payment: null,
        transfer_notice: { id: "n-1", version: 2, status: "in_review" },
      },
    ],
    [
      "sin transferencia",
      { ...PPD, ppdAfterPayment: null, transferNotice: null },
      { ...PPD_BODY, ppd_after_payment: null, transfer_notice: null },
    ],
    [
      "el complemento todavía no se hace",
      {
        ...PPD,
        ppdAfterPayment: null,
        existingComplement: { answer: "not_done", oursCfdiId: "k-1" },
      } as const,
      {
        ...PPD_BODY,
        ppd_after_payment: null,
        existing_complement: { answer: "not_done", ours_cfdi_id: "k-1" },
      },
    ],
    ...[719200, undefined].map(
      (amountCents): [string, PlatformSaasCfdiCloseExternalInput, object] =>
        [
          amountCents ? "el complemento ya se hizo, con monto" : "el complemento ya se hizo, sin monto",
          {
            ...PPD,
            ppdAfterPayment: null,
            existingComplement: {
              answer: "done",
              oursCfdiId: "k-1",
              uuid: "F6F6",
              issuedOn: "2026-11-13",
              ...(amountCents ? { amountCents } : {}),
              issuedByName: "Julia Campos",
              filesLocation: "Carpeta",
            },
          },
          {
            ...PPD_BODY,
            ppd_after_payment: null,
            existing_complement: {
              answer: "done",
              ours_cfdi_id: "k-1",
              uuid: "F6F6",
              issued_on: "2026-11-13",
              ...(amountCents ? { amount_cents: amountCents } : {}),
              issued_by_name: "Julia Campos",
              files_location: "Carpeta",
              confirmed: true,
            },
          },
        ],
    ),
  ])("closeExternal %s", async (_name, input, body) => {
    post.mockResolvedValue({ data: { id: "c-1" }, message: "ok" });
    await expect(platformSaasCfdiApi.closeExternal("c-1", input)).resolves.toEqual({
      creditNotesDiscarded: 0,
      externalComplement: null,
      cancelledComplementUuids: [],
    });
    expect(post).toHaveBeenCalledWith("/platform/saas-cfdis/c-1/close-external", body, {
      authScope: "platform",
    });
  });

  it("closeExternal: notas descartadas, complemento a mano y cancelados", async () => {
    post.mockResolvedValue({
      data: {
        id: "c-1",
        status: "invoiced_externally",
        status_view: "invoiced_externally",
        external_invoice: null,
        credit_notes_discarded: 2,
        external_complement: COMPLEMENT,
        cancelled_complements: [{ cfdi_id: "k-1", uuid: "E5E5" }],
      },
    });
    await expect(
      platformSaasCfdiApi.closeExternal("c-1", { ...PPD, ppdAfterPayment: null }),
    ).resolves.toEqual({
      creditNotesDiscarded: 2,
      externalComplement: MAPPED_COMPLEMENT,
      cancelledComplementUuids: ["E5E5"],
    });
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
