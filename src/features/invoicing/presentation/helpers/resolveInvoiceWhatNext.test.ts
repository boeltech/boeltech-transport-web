import { describe, expect, it } from "vitest";
import type { Invoice } from "@features/invoicing/domain";
import {
  resolveInvoiceWhatNext,
  type InvoiceWhatNextSendRecipients,
} from "./resolveInvoiceWhatNext";
import { invoicingCopy } from "../copy/invoicingCopy";

function baseInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: "inv-1",
    tenantId: "t1",
    serie: "F",
    folio: 1,
    cfdiUuid: "uuid",
    invoiceType: "ingreso",
    parentInvoiceId: null,
    activeReplacement: null,
    issuerRfc: "AAA010101AAA",
    issuerName: "Emisor",
    issuerTaxRegime: "601",
    issueLocation: "01000",
    receiverRfc: "BBB010101BBB",
    receiverName: "Cliente",
    cfdiUsage: "G03",
    receiverTaxRegime: "601",
    receiverPostalCode: "01000",
    issuedAt: "2026-11-01T12:00:00.000Z",
    paymentForm: "03",
    paymentMethod: "PUE",
    currency: "MXN",
    exchangeRate: 1,
    subtotal: 100,
    discount: 0,
    totalTax: 16,
    retainedTax: 0,
    total: 116,
    status: "stamped",
    satCancellationStatus: "none",
    satCancellationMessage: null,
    satCancellationUpdatedAt: null,
    pacProvider: "finkok",
    xmlContent: null,
    hasStampedXml: true,
    qrCode: null,
    pdfUrl: null,
    stampedAt: "2026-11-01T12:01:00.000Z",
    dispatchSentAt: null,
    cancelledAt: null,
    cancellationReason: null,
    cancellationCode: null,
    replacementCfdiUuid: null,
    notes: null,
    trips: [],
    concepts: [],
    payments: [],
    totalPaid: 0,
    balanceDue: 116,
    canSubstituteInvoice: true,
    canCancelInvoice: true,
    pueCollection: { phase: "in_term" },
    lastStampError: null,
    createdAt: "2026-11-01T12:00:00.000Z",
    updatedAt: "2026-11-01T12:01:00.000Z",
    createdBy: null,
    updatedBy: null,
    createdByName: null,
    updatedByName: null,
    ...overrides,
  };
}

const staff = {
  canExecute: true,
  canAdminManagerFiscal: true,
  canEditDraft: true,
  showFalseTripCancel: false,
  falseTripCancelBlocked: false,
  showPostCancelCancel: false,
  postCancelCancelBlocked: false,
  showTripFiscalAttention: false,
  showSubstitutionCancelPendingOriginal: false,
  showSubstitutionCancelPendingSubstitute: false,
};

describe("resolveInvoiceWhatNext", () => {
  it("prioritizes stamp error on draft (FA7)", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({
        status: "draft",
        lastStampError: {
          code: "CP140",
          message: "CP inválido",
          pacCode: "301",
          hint: "Corrige el CP",
          at: "2026-11-01T10:00:00.000Z",
        },
      }),
    });
    expect(next.kind).toBe("stamp_error");
    expect(next.tone).toBe("critical");
    expect(next.action).toBe("edit_draft");
  });

  it("uses consult_pac while stamping (X8)", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({ status: "stamping" }),
    });
    expect(next.kind).toBe("consult_pac");
    expect(next.action).toBe("consult_pac");
    expect(next.ctaLabel).toMatch(/PAC/i);
  });

  it("keeps consult SAT for pending_receiver even with a reclaim flag", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      showSubstitutionCancelPendingOriginal: true,
      invoice: baseInvoice({
        status: "cancellation_pending",
        satCancellationStatus: "pending_receiver",
        cancellationCode: "01",
        cancellationReclaimAllowed: true,
        satCancellationAttemptCode: "708",
      }),
    });
    expect(next.kind).toBe("consult_sat");
    expect(next.action).toBe("consult_sat");
    expect(next.ctaLabel).toBe(invoicingCopy.detail.whatNext.consultSatCta);
  });

  it("blocks Qué sigue resume while requesting without reclaim", () => {
    for (const cancellationReclaimAllowed of [undefined, false] as const) {
      const next = resolveInvoiceWhatNext({
        ...staff,
        showSubstitutionCancelPendingOriginal: true,
        invoice: baseInvoice({
          status: "stamped",
          satCancellationStatus: "requesting",
          cancellationReclaimAllowed,
        }),
      });
      expect(next.kind).toBe("resume_substitution_cancel");
      expect(next.action).toBe("none");
      expect(next.ctaLabel).toBeNull();
      expect(next.body).toBe(invoicingCopy.detail.whatNext.resumeCancelBody);
    }
  });

  it("opens Qué sigue resume when requesting and reclaim is allowed", () => {
    const staleLease = resolveInvoiceWhatNext({
      ...staff,
      showSubstitutionCancelPendingOriginal: true,
      invoice: baseInvoice({
        status: "stamped",
        satCancellationStatus: "requesting",
        cancellationReclaimAllowed: true,
        satCancellationAttemptCode: null,
      }),
    });
    expect(staleLease.action).toBe("resume_cancel");
    expect(staleLease.ctaLabel).toBe(
      invoicingCopy.detail.whatNext.resumeCancelCta,
    );
    expect(staleLease.body).toBe(invoicingCopy.detail.whatNext.resumeCancelBody);

    const finished708 = resolveInvoiceWhatNext({
      ...staff,
      showSubstitutionCancelPendingOriginal: true,
      invoice: baseInvoice({
        status: "stamped",
        satCancellationStatus: "requesting",
        cancellationReclaimAllowed: true,
        satCancellationAttemptCode: "708",
      }),
    });
    expect(finished708.action).toBe("resume_cancel");
    expect(finished708.body).toBe(
      invoicingCopy.detail.substitute.cancelFailedNoSatConnection,
    );
  });

  it("uses consult_sat for cancellation_pending (X7)", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({
        status: "cancellation_pending",
        cancellationCode: "02",
      }),
    });
    expect(next.kind).toBe("consult_sat");
    expect(next.action).toBe("consult_sat");
    expect(next.ctaLabel).toBe("Consultar en el SAT");
  });

  it("4b PUE overdue → Sustituir por PPD", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({
        paymentMethod: "PUE",
        pueCollection: {
          phase: "overdue_unpaid",
          deadline: "2026-11-30",
        },
      }),
    });
    expect(next.kind).toBe("pue_overdue_substitute");
    expect(next.tone).toBe("critical");
    expect(next.action).toBe("substitute");
    expect(next.substitutePueToPpd).toBe(true);
    expect(next.ctaLabel).toMatch(/PPD/);
  });

  it("5b PUE approaching → Registrar cobro", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({
        paymentMethod: "PUE",
        pueCollection: {
          phase: "approaching",
          deadline: "2026-11-30",
          daysRemaining: 2,
        },
      }),
    });
    expect(next.kind).toBe("pue_approaching_collect");
    expect(next.tone).toBe("warning");
    expect(next.action).toBe("register_payment");
  });

  it("never uses Liquidada al emitir copy for PUE collect", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({
        paymentMethod: "PUE",
        pueCollection: { phase: "in_term" },
        dispatchSentAt: "2026-11-02T12:00:00.000Z",
      }),
    });
    expect(next.body).not.toMatch(/Liquidada al emitir/i);
    expect(next.body).not.toMatch(/liquidación fiscal al emitir/i);
  });

  it("F6 RL2: contador ve atención fiscal sin CTA Sustituir", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      canAdminManagerFiscal: false,
      showTripFiscalAttention: true,
      invoice: baseInvoice({
        dispatchSentAt: "2026-11-02T12:00:00.000Z",
        balanceDue: 0,
      }),
    });
    expect(next.kind).toBe("fiscal_attention_substitute");
    expect(next.action).toBe("none");
    expect(next.ctaLabel).toBeNull();
    expect(next.body).toMatch(/gerente o administrador/i);
    expect(next.body).toMatch(/enviarla y registrar cobros/i);
  });

  it("F6 X19: PUE overdue sin permiso fiscal → ownerHint", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      canAdminManagerFiscal: false,
      invoice: baseInvoice({
        paymentMethod: "PUE",
        pueCollection: {
          phase: "overdue_unpaid",
          deadline: "2026-11-30",
        },
      }),
    });
    expect(next.action).toBe("none");
    expect(next.ctaLabel).toBeNull();
    expect(next.ownerHint).toMatch(/gerente o administrador/i);
  });

  it("R9: readiness bloqueante deshabilita Timbrar", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      canResolveStampingBlock: false,
      stampingReadiness: {
        preparation: {
          identity: "ready",
          certificate: "expired",
          certificateDaysRemaining: 0,
          numbering: "ready",
          finkokEmitter: "ready",
          pacPing: "ok",
        },
        stamps: null,
        canStamp: false,
        blockReasons: ["certificate_expired"],
      },
      invoice: baseInvoice({ status: "draft", cfdiUuid: null, stampedAt: null }),
    });
    expect(next.kind).toBe("stamp_blocked");
    expect(next.action).toBe("none");
    expect(next.stampDisabledReason).toMatch(/timbrar/i);
    expect(next.ownerHint).toMatch(/administrador/i);
  });

  it("R9: readiness aviso deja Timbrar y marca stampWarning", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      stampingReadiness: {
        preparation: {
          identity: "ready",
          certificate: "expiring",
          certificateDaysRemaining: 12,
          numbering: "ready",
          finkokEmitter: "ready",
          pacPing: "ok",
        },
        stamps: {
          included: 100,
          used: 10,
          overage: 0,
          prepaidRemaining: 0,
          periodEnd: "2026-12-31",
          blocksStamping: false,
        },
        canStamp: true,
        blockReasons: [],
      },
      invoice: baseInvoice({ status: "draft", cfdiUuid: null, stampedAt: null }),
    });
    expect(next.kind).toBe("stamp");
    expect(next.action).toBe("stamp");
    expect(next.stampWarning).toBe(true);
  });

  it("5b: sello sin verificar deja Timbrar y marca stampWarning", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      stampingReadiness: {
        preparation: {
          identity: "ready",
          certificate: "unverified",
          certificateDaysRemaining: null,
          numbering: "ready",
          finkokEmitter: "ready",
          pacPing: "ok",
        },
        stamps: {
          included: 100,
          used: 10,
          overage: 0,
          prepaidRemaining: 0,
          periodEnd: "2026-12-31",
          blocksStamping: false,
        },
        canStamp: true,
        blockReasons: [],
      },
      invoice: baseInvoice({ status: "draft", cfdiUuid: null, stampedAt: null }),
    });
    expect(next.kind).toBe("stamp");
    expect(next.action).toBe("stamp");
    expect(next.stampWarning).toBe(true);
  });

  it("R9: readiness ok → stamp sin warning", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      stampingReadiness: {
        preparation: {
          identity: "ready",
          certificate: "ready",
          certificateDaysRemaining: 120,
          numbering: "ready",
          finkokEmitter: "ready",
          pacPing: "ok",
        },
        stamps: {
          included: 420,
          used: 10,
          overage: 0,
          prepaidRemaining: 0,
          periodEnd: "2026-12-31",
          blocksStamping: false,
        },
        canStamp: true,
        blockReasons: [],
      },
      invoice: baseInvoice({ status: "draft", cfdiUuid: null, stampedAt: null }),
    });
    expect(next.kind).toBe("stamp");
    expect(next.stampWarning).toBe(false);
  });

  it("W18: modo de prueba en el borrador → stampWarning (avisa, no bloquea)", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      stampingReadiness: {
        preparation: {
          identity: "ready",
          certificate: "ready",
          certificateDaysRemaining: 120,
          numbering: "ready",
          finkokEmitter: "ready",
          pacPing: "ok",
        },
        stamps: {
          included: 420,
          used: 10,
          overage: 0,
          prepaidRemaining: 0,
          periodEnd: "2026-12-31",
          blocksStamping: false,
        },
        canStamp: true,
        blockReasons: [],
        testMode: true,
      },
      invoice: baseInvoice({ status: "draft", cfdiUuid: null, stampedAt: null }),
    });
    expect(next.action).toBe("stamp");
    expect(next.stampWarning).toBe(true);
  });
});

describe("resolveInvoiceWhatNext · sin destinatarios (pedido enviar-cliente-sin-destinatarios)", () => {
  const wn = invoicingCopy.detail.whatNext;
  const ready = (
    count: number,
    isGlobal = false,
  ): InvoiceWhatNextSendRecipients => ({
    status: "ready",
    count,
    isGlobal,
    clientId: "client-1",
  });

  it("D1/D2/D3 gerente: 0 destinatarios → ámbar «Falta a quién enviar» con CTA a la ficha", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice(),
      sendRecipients: ready(0),
      canEditClient: true,
    });
    expect(next.kind).toBe("send_no_recipients");
    expect(next.tone).toBe("warning");
    expect(next.title).toBe(wn.noRecipientsTitle);
    expect(next.action).toBe("open_client");
    expect(next.ctaLabel).toBe(wn.noRecipientsCta);
    expect(next.clientId).toBe("client-1");
    expect(next.ownerHint).toBeNull();
    expect(next.secondaryLinkLabel).toBeNull();
  });

  it("D3 contador: sin botón primario, ownerHint y enlace «Ver ficha del cliente»", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      canAdminManagerFiscal: false,
      invoice: baseInvoice(),
      sendRecipients: ready(0),
      canEditClient: false,
    });
    expect(next.kind).toBe("send_no_recipients");
    expect(next.action).toBe("none");
    expect(next.ctaLabel).toBeNull();
    expect(next.ownerHint).toBe(wn.noRecipientsOwnerHint);
    expect(next.secondaryLinkLabel).toBe(wn.noRecipientsViewClient);
  });

  it("con ≥1 destinatario el Qué sigue es el de hoy", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice(),
      sendRecipients: ready(2),
      canEditClient: true,
    });
    expect(next.kind).toBe("send");
    expect(next.action).toBe("send");
  });

  it("D4: cargando o con error se muestra «Enviar al cliente» como hoy", () => {
    for (const status of ["loading", "error"] as const) {
      const next = resolveInvoiceWhatNext({
        ...staff,
        invoice: baseInvoice(),
        sendRecipients: { status, count: 0, isGlobal: false, clientId: null },
        canEditClient: true,
      });
      expect(next.kind, status).toBe("send");
    }
  });

  it("prioridad: PUE por vencer (5b) gana al estado sin destinatarios", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({
        pueCollection: { phase: "approaching", deadline: "2026-11-30", daysRemaining: 2 },
      }),
      sendRecipients: ready(0),
      canEditClient: true,
    });
    expect(next.kind).toBe("pue_approaching_collect");
  });

  it("ya enviada: no muestra el ámbar aunque no haya destinatarios", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({ dispatchSentAt: "2026-11-02T10:00:00.000Z" }),
      sendRecipients: ready(0),
      canEditClient: true,
    });
    expect(next.kind).toBe("register_payment");
  });

  it("D9 factura global sin destinatarios con saldo → Registrar cobro + línea «Sin envío por correo»", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({ receiverRfc: "XAXX010101000", receiverName: "PUBLICO EN GENERAL" }),
      sendRecipients: ready(0, true),
      canEditClient: true,
    });
    expect(next.kind).toBe("register_payment");
    expect(next.tone).toBe("default");
    expect(next.note).toBe(wn.globalNoSendNote);
  });

  it("D9 factura global sin destinatarios y sin saldo → sin pendientes con la línea", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({ balanceDue: 0, totalPaid: 116 }),
      sendRecipients: ready(0, true),
      canEditClient: true,
    });
    expect(next.kind).toBe("none");
    expect(next.note).toBe(wn.globalNoSendNote);
  });

  it("D9 factura global con destinatarios → «Enviar al cliente» normal", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice(),
      sendRecipients: ready(1, true),
      canEditClient: true,
    });
    expect(next.kind).toBe("send");
    expect(next.note ?? null).toBeNull();
  });
});
