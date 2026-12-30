import { describe, expect, it } from "vitest";
import type { CartaPorteReadiness, Invoice, StampingReadiness } from "@features/invoicing/domain";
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
    customerNotes: null,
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
  canRegisterPayment: true,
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
  it("A1-19 / P2-20: cancelled shows date, motivo 02 and trip returned to Por facturar", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({
        status: "cancelled",
        cancelledAt: "2026-10-28T18:00:00.000Z",
        cancellationCode: "02",
        trips: [
          {
            tripId: "trip-1",
            tripCode: "TR-0915",
            clientName: "Cliente",
            scheduledDeparture: "2026-10-20T12:00:00.000Z",
            baseRate: 1000,
            billingScope: "primary_transport",
            originCity: "Mty",
            originState: "NL",
            destinationCity: "Saltillo",
            destinationState: "COA",
          },
        ],
      }),
    });
    expect(next.kind).toBe("cancelled_receipt");
    expect(next.tone).toBe("default");
    expect(next.action).toBe("download_receipt");
    expect(next.ctaLabel).toMatch(/acuse/i);
    expect(next.body).toMatch(/motivo 02/i);
    expect(next.body).toMatch(/TR-0915 volvió a Por facturar/i);
  });

  it("Q-4: cancelled motivo 01 shows la sustituye {folio}, not Por facturar", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({
        status: "cancelled",
        cancelledAt: "2026-11-19T18:00:00.000Z",
        cancellationCode: "01",
        activeReplacement: {
          id: "rep-1",
          serie: "A",
          folio: 79,
          cfdiUuid: "uuid-79",
          status: "stamped",
        },
        trips: [
          {
            tripId: "trip-1",
            tripCode: "TRP-261119-0001",
            clientName: "Cliente",
            scheduledDeparture: "2026-11-19T12:00:00.000Z",
            baseRate: 1000,
            billingScope: "primary_transport",
            originCity: "Mty",
            originState: "NL",
            destinationCity: "Saltillo",
            destinationState: "COA",
          },
        ],
      }),
    });
    expect(next.body).toMatch(/motivo 01/i);
    expect(next.body).toMatch(/la sustituye A-79/i);
    expect(next.body).not.toMatch(/Por facturar/i);
  });

  it("A1-19: cancelled with motivo 03 omits trip returned clause", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({
        status: "cancelled",
        cancelledAt: "2026-10-28T18:00:00.000Z",
        cancellationCode: "03",
        trips: [
          {
            tripId: "trip-1",
            tripCode: "TR-0915",
            clientName: "Cliente",
            scheduledDeparture: "2026-10-20T12:00:00.000Z",
            baseRate: 1000,
            billingScope: "primary_transport",
            originCity: "Mty",
            originState: "NL",
            destinationCity: "Saltillo",
            destinationState: "COA",
          },
        ],
      }),
    });
    expect(next.body).toMatch(/motivo 03/i);
    expect(next.body).not.toMatch(/Por facturar/i);
  });

  it("borrador con Carta Porte incompleta: dice qué falta, no «Pasó Antes de timbrar» (HS-80)", () => {
    const cartaPorteReadiness = {
      applies: true,
      ready: false,
      issues: [{ message: "falta el peso", target: { label: "Carga 1" } }],
    } as unknown as CartaPorteReadiness;
    const draft = { ...staff, canEditDraft: true, invoice: baseInvoice({ status: "draft" }) };
    const next = resolveInvoiceWhatNext({ ...draft, cartaPorteReadiness });
    expect(next.kind).toBe("stamp_blocked");
    expect(next.action).toBe("edit_draft");
    expect(next.title).toBe("Qué sigue · Completar la Carta Porte");
    expect(next.ctaLabel).toBe("Completar datos");
    expect(next.body).toBe("Falta: Carga 1: falta el peso.");
    expect(next.stampDisabledReason).toBe(
      "Timbrar inactivo: falta completar la Carta Porte del viaje",
    );
    const two = { ...cartaPorteReadiness, issues: [...cartaPorteReadiness.issues, ...cartaPorteReadiness.issues] };
    expect(resolveInvoiceWhatNext({ ...draft, cartaPorteReadiness: two }).body).toMatch(/\. \+1 más\.$/);
    expect(
      resolveInvoiceWhatNext({ ...draft, canEditDraft: false, cartaPorteReadiness }).ctaLabel,
    ).toBeNull();
    for (const done of [{ ready: true }, { applies: false }]) {
      const passed = resolveInvoiceWhatNext({
        ...draft,
        cartaPorteReadiness: { ...cartaPorteReadiness, ...done },
      });
      expect(passed.kind).toBe("stamp");
      expect(passed.body).toMatch(/^Pasó «Antes de timbrar»/);
    }
  });

  it("borrador sin respuesta de la revisión: no dice que pasó (HS-80)", () => {
    const draft = { ...staff, invoice: baseInvoice({ status: "draft" }) };
    const checking = resolveInvoiceWhatNext({ ...draft, cartaPorteCheck: "checking" });
    expect(checking.body).toBe("Revisando si está lista para timbrar…");
    expect(checking.stampDisabledReason).toBeTruthy();
    const failed = resolveInvoiceWhatNext({ ...draft, cartaPorteCheck: "failed" });
    expect(failed.body).toMatch(/^No pudimos revisar la Carta Porte\. Total \$/);
    expect(failed.stampDisabledReason).toBeNull();
  });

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
    // Preferir hint operativo sobre message genérico/corto.
    expect(next.body).toContain("Corrige el CP");
  });

  it("M2-0 O-2: PAC_TRANSPORT_ERROR en borrador no es rechazo SAT → Timbrar", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({
        status: "draft",
        stampedAt: null,
        cfdiUuid: null,
        hasStampedXml: false,
        lastStampError: {
          code: "PAC_TRANSPORT_ERROR",
          message: "No se pudo conectar con el PAC",
          pacCode: null,
          hint: null,
          at: "2026-12-17T12:00:00.000Z",
        },
      }),
    });
    expect(next.kind).toBe("stamp");
    expect(next.action).toBe("stamp");
    expect(next.ctaLabel).toBe(invoicingCopy.detail.whatNext.stampCta);
    expect(next.title).not.toMatch(/Corregir y timbrar/i);
    expect(next.body).not.toMatch(/rechazo/i);
  });

  describe("HS-45: el texto y la acción dependen del origen del error", () => {
    const withError = (
      code: string | null,
      message: string | null,
      trips: { tripId: string }[] = [{ tripId: "trip-1" }],
    ) =>
      baseInvoice({
        status: "draft",
        trips: trips as unknown as Invoice["trips"],
        lastStampError: { code, message, pacCode: null, hint: null, at: null },
      });

    it.each([
      [
        "Carta Porte con viaje",
        withError("CP_ROUTE_VALIDATION_FAILED", "Faltan datos de Carta Porte."),
        {
          title: "Qué sigue · Corregir y timbrar",
          body: "Faltan datos de Carta Porte. No se envió al SAT ni se gastó un timbre.",
          action: "open_trip",
          ctaLabel: "Corregir en el viaje",
          tripId: "trip-1",
        },
      ],
      [
        "Carta Porte sin viaje",
        withError("CP_ROUTE_VALIDATION_FAILED", "Faltan datos", []),
        { action: "edit_draft" },
      ],
      [
        "dato de la factura",
        withError("PERSONA_MORAL_RETENTION_REQUIRED", "Falta la retención"),
        { action: "edit_draft", ctaLabel: "Corregir y timbrar" },
      ],
      [
        "servicio",
        withError("PAC_CONFIG_ERROR", "La cuenta no está lista."),
        {
          title: "Qué sigue · Volver a timbrar",
          body: "La cuenta no está lista. No fue un rechazo del SAT.",
          action: "stamp",
        },
      ],
      [
        "sin clasificar",
        withError("CODIGO_NUEVO", "Algo falló."),
        {
          title: "Qué sigue · Volver a timbrar",
          body: "Algo falló.",
          action: "stamp",
        },
      ],
      [
        "sin clasificar y sin mensaje",
        withError("CODIGO_NUEVO", null),
        { body: "No se pudo completar el timbrado." },
      ],
    ])("%s", (_name, invoice, expected) => {
      expect(resolveInvoiceWhatNext({ ...staff, invoice })).toMatchObject({
        kind: "stamp_error",
        ...expected,
      });
    });

    it("servicio: si la revisión previa no deja timbrar, gana el bloqueo", () => {
      const next = resolveInvoiceWhatNext({
        ...staff,
        invoice: withError("PAC_CONFIG_ERROR", "La cuenta no está lista."),
        stampingReadiness: { canStamp: false } as unknown as StampingReadiness,
      });
      expect(next.kind).toBe("stamp_blocked");
    });

    it.each([
      [false, "stamp_blocked"],
      [true, "stamp"],
    ])("plan (HS-47) con canStamp=%s: %s", (canStamp, kind) => {
      const next = resolveInvoiceWhatNext({
        ...staff,
        invoice: withError("TRIAL_ENDED", "No se envió a timbrar."),
        stampingReadiness: {
          canStamp,
          preparation: { certificate: "ready" },
          stamps: null,
          blockReasons: canStamp ? [] : ["STAMP_QUOTA_BLOCKED", "TRIAL_ENDED"],
        } as unknown as StampingReadiness,
      });
      expect(next.kind).toBe(kind);
    });

    it("INVOICE_STAMP_UNCONFIRMED no dice que no se envió", () => {
      const next = resolveInvoiceWhatNext({
        ...staff,
        invoice: withError("INVOICE_STAMP_UNCONFIRMED", "Sin confirmar"),
      });
      expect(next.kind).toBe("stamp");
      expect(next.body).not.toMatch(/no se envió/i);
    });
  });

  it("uses consult_pac while stamping (X8)", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({ status: "stamping" }),
    });
    expect(next.kind).toBe("consult_pac");
    expect(next.action).toBe("consult_pac");
    expect(next.ctaLabel).toMatch(/PAC/i);
    expect(next.note ?? null).toBeNull();
  });

  it("M2-0: tras una consulta sin respuesta recuerda el plazo y nunca ofrece «Timbrar»", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({ status: "stamping" }),
      consultPac: {
        kind: "unresponsive",
        retryAfterMinutes: 3,
        showSupportHint: false,
      },
    });
    expect(next.kind).toBe("consult_pac");
    expect(next.action).toBe("consult_pac");
    expect(next.action).not.toBe("stamp");
    expect(next.note).toContain("El PAC todavía no confirma esta factura.");
    expect(next.note).toContain("Vuelve a consultar en 3 minutos.");
  });

  it("M2-0: unresponsive sin plazo ni reintento remite a soporte (sin frase de minutos)", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({ status: "stamping" }),
      consultPac: {
        kind: "unresponsive",
        retryAfterMinutes: null,
        showSupportHint: true,
      },
    });
    expect(next.note).not.toContain("Vuelve a consultar");
    expect(next.note).toMatch(/soporte o a administración/);
  });

  it("M2-0: otros desenlaces no dejan nota en una factura que sigue colgada", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({ status: "stamping" }),
      consultPac: {
        kind: "stamped",
        retryAfterMinutes: null,
        showSupportHint: false,
      },
    });
    expect(next.note ?? null).toBeNull();
  });

  it("M2-0: sin permiso de ejecutar no hay acción en una factura colgada", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      canExecute: false,
      invoice: baseInvoice({ status: "stamping" }),
    });
    expect(next.action).toBe("none");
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

  describe("cancellation_pending por sub-estado SAT (pedido 2026-12-09 D6)", () => {
    const wn = invoicingCopy.detail.whatNext;
    const pending = (overrides: Partial<Invoice> = {}) =>
      baseInvoice({
        status: "cancellation_pending",
        satCancellationStatus: "pending_receiver",
        cancellationCode: "01",
        satCancellationRequestedAt: "2026-12-07T19:26:50.000Z",
        cancellationResendAllowed: false,
        ...overrides,
      });
    const replacement = {
      id: "inv-73",
      serie: "A",
      folio: 9173,
      cfdiUuid: "6a0f148d-750b-516d-b7dc-d9b8c923a2b9",
      status: "stamped" as const,
    };

    it("in_process → Esperando al receptor con fecha CDMX y solo Consultar", () => {
      const next = resolveInvoiceWhatNext({
        ...staff,
        invoice: pending({ satCancellationSatState: "in_process" }),
      });
      expect(next.title).toBe("Esperando al receptor");
      expect(next.body).toBe(
        "Solicitud de cancelación enviada el 07 dic 2026. El receptor debe aceptarla en el SAT. No reenvíes la cancelación; consulta el estado en el SAT.",
      );
      expect(next.action).toBe("consult_sat");
      expect(next.ctaLabel).toBe(wn.consultSatCta);
    });

    it("sub-estado null (fila vieja) y sin fecha → copy en proceso sin fecha", () => {
      const next = resolveInvoiceWhatNext({
        ...staff,
        invoice: pending({
          satCancellationSatState: null,
          satCancellationRequestedAt: null,
        }),
      });
      expect(next.title).toBe(wn.pendingInProcessTitle);
      expect(next.body).toBe(
        "Solicitud de cancelación enviada. El receptor debe aceptarla en el SAT. No reenvíes la cancelación; consulta el estado en el SAT.",
      );
      expect(next.action).toBe("consult_sat");
    });

    it("unconfirmed nunca ofrece reenvío aunque el API lo permita (decisión 5)", () => {
      const next = resolveInvoiceWhatNext({
        ...staff,
        showSubstitutionCancelPendingOriginal: true,
        invoice: pending({
          satCancellationSatState: "unconfirmed",
          cancellationResendAllowed: true,
          activeReplacement: replacement,
        }),
      });
      expect(next.title).toBe("Solicitud enviada; el SAT aún no la refleja");
      expect(next.body).toBe(
        "La solicitud se envió el 07 dic 2026, pero el SAT todavía no la muestra. Consulta el estado más tarde; no reenvía la cancelación.",
      );
      expect(next.action).toBe("consult_sat");
      expect(next.ctaLabel).toBe(wn.consultSatCta);
    });

    it("rejected + sustituta + permitido + gerente → Reintentar con el mismo folio", () => {
      const next = resolveInvoiceWhatNext({
        ...staff,
        showSubstitutionCancelPendingOriginal: true,
        invoice: pending({
          satCancellationSatState: "rejected",
          cancellationResendAllowed: true,
          activeReplacement: replacement,
        }),
      });
      expect(next.title).toBe("El receptor rechazó la cancelación");
      expect(next.body).toBe(
        "El original sigue vigente ante el SAT. Reintenta con el mismo folio sustituto (UUID 6a0f148d-750b-516d-b7dc-d9b8c923a2b9). No emitas otra factura.",
      );
      expect(next.action).toBe("resume_cancel");
      expect(next.ctaLabel).toBe("Reintentar con el mismo folio");
      expect(next.note).toBeNull();
    });

    it("rejected sin sustituta → Reintentar cancelación (abre Cancelar)", () => {
      const next = resolveInvoiceWhatNext({
        ...staff,
        invoice: pending({
          satCancellationSatState: "rejected",
          cancellationResendAllowed: true,
        }),
      });
      expect(next.body).toBe("La factura sigue vigente ante el SAT.");
      expect(next.action).toBe("cancel");
      expect(next.ctaLabel).toBe("Reintentar cancelación");
    });

    it("rejected + 798 añade la nota de envío no permitido aún", () => {
      const next = resolveInvoiceWhatNext({
        ...staff,
        invoice: pending({
          satCancellationSatState: "rejected",
          cancellationResendAllowed: true,
          satCancellationAttemptCode: "798",
        }),
      });
      expect(next.note).toBe(
        "El SAT todavía no permite un nuevo envío. Vuelve a consultar más tarde.",
      );
    });

    it("rejected sin pista del API o sin rol gerente → solo Consultar", () => {
      const notAllowed = resolveInvoiceWhatNext({
        ...staff,
        invoice: pending({
          satCancellationSatState: "rejected",
          cancellationResendAllowed: false,
        }),
      });
      expect(notAllowed.action).toBe("consult_sat");

      const accountant = resolveInvoiceWhatNext({
        ...staff,
        canAdminManagerFiscal: false,
        invoice: pending({
          satCancellationSatState: "rejected",
          cancellationResendAllowed: true,
        }),
      });
      expect(accountant.action).toBe("consult_sat");
      expect(accountant.ctaLabel).toBe(wn.consultSatCta);
    });

    it("ningún copy de cancelación pendiente menciona 72 horas", () => {
      for (const satCancellationSatState of [
        "in_process",
        "unconfirmed",
        "rejected",
        null,
      ] as const) {
        const next = resolveInvoiceWhatNext({
          ...staff,
          invoice: pending({ satCancellationSatState }),
        });
        expect(`${next.title} ${next.body} ${next.note ?? ""}`).not.toMatch(
          /72 horas/,
        );
      }
      expect(wn.consultSatBody("01", null)).not.toMatch(/72 horas/);
      expect(
        invoicingCopy.detail.cancelDialog.onConfirmItems.join(" "),
      ).not.toMatch(/72 horas/);
    });

    it("requesting reclaimable sin 708 → Consultar en el SAT primero", () => {
      const next = resolveInvoiceWhatNext({
        ...staff,
        showSubstitutionCancelPendingOriginal: true,
        invoice: baseInvoice({
          status: "stamped",
          satCancellationStatus: "requesting",
          cancellationReclaimAllowed: true,
          satCancellationAttemptCode: null,
          cancellationResendAllowed: false,
          satCancellationSatState: null,
          activeReplacement: replacement,
        }),
      });
      expect(next.action).toBe("consult_sat");
      expect(next.body).toBe(
        "No sabemos si la última solicitud llegó al SAT. Consulta el estado antes de reintentar.",
      );
      expect(next.ctaLabel).toBe(wn.consultSatCta);
    });

    it("requesting con 708 conserva el reintento del 12-07", () => {
      const next = resolveInvoiceWhatNext({
        ...staff,
        showSubstitutionCancelPendingOriginal: true,
        invoice: baseInvoice({
          status: "stamped",
          satCancellationStatus: "requesting",
          cancellationReclaimAllowed: true,
          satCancellationAttemptCode: "708",
          cancellationResendAllowed: false,
          satCancellationSatState: null,
        }),
      });
      expect(next.action).toBe("resume_cancel");
      expect(next.body).toBe(
        invoicingCopy.detail.substitute.cancelFailedNoSatConnection,
      );
    });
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

  describe("HS-51 — cobro PUE", () => {
    const accountant = { ...staff, canAdminManagerFiscal: false };
    const closed = (overrides: Partial<Invoice> = {}) =>
      baseInvoice({
        pueCollection: { phase: "overdue_unpaid", deadline: "2026-12-31" },
        ...overrides,
      });

    it("mes cerrado: sustituir es lo principal y registrar el cobro de diciembre, lo segundo", () => {
      const next = resolveInvoiceWhatNext({ ...staff, invoice: closed() });
      expect(next.ctaLabel).toBe("Sustituir por PPD");
      expect(next.secondaryAction).toBe("register_payment");
      expect(next.secondaryCtaLabel).toBe("Registrar cobro de diciembre");
      expect(next.details?.[0]).toBe(
        "¿El cliente pagó el total a más tardar el 31 dic, y en la forma que dice la factura? No la sustituyas: registra el cobro con la fecha real del pago.",
      );
      expect(next.details?.[1]).toMatch(/a más tardar el día 5/);
    });

    it("mes cerrado: el contador solo ve registrar", () => {
      const next = resolveInvoiceWhatNext({ ...accountant, invoice: closed() });
      expect(next.ctaLabel).toBeNull();
      expect(next.secondaryAction).toBe("register_payment");
    });

    it("mes cerrado sin finance.create: no ofrece registrar", () => {
      const next = resolveInvoiceWhatNext({
        ...staff,
        canRegisterPayment: false,
        invoice: closed(),
      });
      expect(next.secondaryCtaLabel).toBeNull();
    });

    it("«99» con el mes cerrado: ofrece la forma real y no registrar", () => {
      const invoice = closed({ paymentForm: "99" });
      const next = resolveInvoiceWhatNext({ ...staff, invoice });
      expect(next.secondaryAction).toBe("substitute_real_form");
      expect(next.details?.[0]).toMatch(/^Esta factura dice “99 · Por definir”/);

      const forAccountant = resolveInvoiceWhatNext({ ...accountant, invoice });
      expect(forAccountant.secondaryCtaLabel).toBeNull();
      expect(forAccountant.ownerHint).toBe(
        "Pide a un administrador o gerente que la sustituya.",
      );
    });

    it("PUE corregida con el plazo vencido: primero registrar, también el contador", () => {
      const invoice = closed({
        pueCollection: {
          phase: "overdue_unpaid",
          deadline: "2026-12-31",
          deadlineFromOriginal: true,
        },
      });
      const next = resolveInvoiceWhatNext({ ...staff, invoice });
      expect(next.kind).toBe("pue_corrected_collect");
      expect(next.tone).toBe("warning");
      expect(next.title).toBe("Qué sigue · Registrar cobro de diciembre");
      expect(next.action).toBe("register_payment");
      expect(next.secondaryAction).toBe("substitute");
      expect(next.substitutePueToPpd).toBe(true);

      const forAccountant = resolveInvoiceWhatNext({ ...accountant, invoice });
      expect(forAccountant.action).toBe("register_payment");
      expect(forAccountant.secondaryCtaLabel).toBeNull();
    });

    it.each([
      ["approaching", "warning"],
      ["overdue_unpaid", "critical"],
      ["in_term", "default"],
    ] as const)("con cobro parcial en %s solo lleva a los cobros", (phase, tone) => {
      const next = resolveInvoiceWhatNext({
        ...staff,
        invoice: baseInvoice({
          totalPaid: 50,
          balanceDue: 66,
          dispatchSentAt: "2026-12-02T12:00:00.000Z",
          pueCollection: { phase, deadline: "2026-12-31", daysRemaining: 1 },
        }),
      });
      expect(next.kind).toBe("pue_partial");
      expect(next.tone).toBe(tone);
      expect(next.action).toBe("view_payments");
      expect(next.secondaryAction).toBeUndefined();
    });

    it("en plazo exige finance.create para registrar", () => {
      const next = resolveInvoiceWhatNext({
        ...staff,
        canRegisterPayment: false,
        invoice: baseInvoice({
          pueCollection: {
            phase: "approaching",
            deadline: "2026-12-31",
            daysRemaining: 2,
          },
        }),
      });
      expect(next.action).toBe("none");
    });

    it("en plazo sin fecha del API no afirma un día", () => {
      const next = resolveInvoiceWhatNext({
        ...staff,
        invoice: baseInvoice({ dispatchSentAt: "2026-12-02T12:00:00.000Z" }),
      });
      expect(next.kind).toBe("register_payment");
      expect(next.body).toMatch(/en el mes de emisión/);
    });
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

  it("Q-5: atención fiscal con canSubstituteInvoice=false → Revisar cobros, sin Sustituir", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      showTripFiscalAttention: true,
      invoice: baseInvoice({
        status: "stamped",
        canSubstituteInvoice: false,
        totalPaid: 1000,
      }),
    });
    expect(next.kind).toBe("fiscal_attention_substitute");
    expect(next.action).toBe("view_payments");
    expect(next.ctaLabel).toMatch(/Cobros/i);
    expect(next.body).toMatch(/No se puede sustituir con cobros/i);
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

  it("T-4: hijo en stamping no abre reintento de cancelación", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      showSubstitutionCancelPendingOriginal: true,
      invoice: baseInvoice({
        status: "stamped",
        canSubstituteInvoice: false,
        activeReplacement: {
          id: "rep-stamping",
          serie: "A",
          folio: 80,
          cfdiUuid: null,
          status: "stamping",
        },
      }),
    });
    expect(next.kind).toBe("consult_replacement");
    expect(next.action).toBe("open_replacement");
    expect(next.ctaLabel).toBe(wn.stampUnconfirmedCta);
    expect(next.body).toBe(wn.stampUnconfirmedBody);
    expect(next.action).not.toBe("resume_cancel");
  });

  it("m25: sustituta en borrador pide abrirla para timbrar o descartar", () => {
    const next = resolveInvoiceWhatNext({
      ...staff,
      invoice: baseInvoice({
        status: "stamped",
        canSubstituteInvoice: false,
        activeReplacement: {
          id: "rep-draft",
          serie: "A",
          folio: 80,
          cfdiUuid: null,
          status: "draft",
        },
      }),
    });
    expect(next.kind).toBe("consult_replacement");
    expect(next.action).toBe("open_replacement");
    expect(next.title).toBe(wn.stampReplacementDraftTitle);
    expect(next.body).toBe(wn.stampReplacementDraftBody);
    expect(next.ctaLabel).toBe(wn.stampReplacementDraftCta);
    expect(next.body).not.toMatch(/Consultar en el PAC/);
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
