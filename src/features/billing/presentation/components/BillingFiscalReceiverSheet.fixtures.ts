/**
 * Estados de captura del Sheet «A quién te facturamos» (FS4 · F8). Los usan los tests
 * del Sheet y sirven a VIS para capturar en la app real: `apiFiscalReceiverFixtures`
 * es el cuerpo `data.fiscal_receiver` del `GET /api/v1/billing/fiscal-receiver`
 * (p. ej. con `page.route(...)` de Playwright).
 *
 * | Estado | Fixture | `canEdit` |
 * |---|---|---|
 * | Incompleto («Falta.», «Faltan 2 datos») | `incomplete` | true |
 * | Error de razón social (422 / GET `errors[]`) | `legalNameError` | true |
 * | Completo | `complete` | true |
 * | Solo lectura | `complete` | false |
 */
import type { BillingFiscalReceiver } from "../../domain/entities";

export type FiscalReceiverSheetState =
  | "incomplete"
  | "legalNameError"
  | "complete";

const LEGAL_NAME_ERROR_MESSAGE =
  "La razón social no debe incluir el régimen societario («SA»). Escríbela como en tu constancia de situación fiscal.";

export const fiscalReceiverFixtures: Record<
  FiscalReceiverSheetState,
  BillingFiscalReceiver
> = {
  incomplete: {
    legalName: "TRANSPORTES DEL BAJIO",
    rfc: "TBA0903128K1",
    postalCode: null,
    taxRegime: null,
    cfdiUse: "G03",
    billingEmail: "rosa.alcantara@tbajio.mx",
    complete: false,
    missing: ["postal_code", "tax_regime"],
    errors: [],
    updatedAt: "2026-12-01T16:00:00.000Z",
  },
  legalNameError: {
    legalName: "INNOVACION VALOR Y DESARROLLO SA",
    rfc: "IVD920810GU2",
    postalCode: "37000",
    taxRegime: "601",
    cfdiUse: "G03",
    billingEmail: "facturas@ivd.mx",
    complete: false,
    missing: [],
    errors: [
      {
        code: "legal_name_has_societary_regime",
        field: "legal_name",
        message: LEGAL_NAME_ERROR_MESSAGE,
      },
    ],
    updatedAt: "2026-12-01T16:00:00.000Z",
  },
  complete: {
    legalName: "TRANSPORTES DEL BAJIO",
    rfc: "TBA0903128K1",
    postalCode: "37000",
    taxRegime: "601",
    cfdiUse: "G03",
    billingEmail: "rosa.alcantara@tbajio.mx",
    complete: true,
    missing: [],
    errors: [],
    updatedAt: "2026-12-04T16:00:00.000Z",
  },
};

function toApiFixture(r: BillingFiscalReceiver) {
  return {
    legal_name: r.legalName,
    rfc: r.rfc,
    postal_code: r.postalCode,
    tax_regime: r.taxRegime,
    cfdi_use: r.cfdiUse,
    billing_email: r.billingEmail,
    complete: r.complete,
    missing: r.missing,
    errors: r.errors,
    updated_at: r.updatedAt,
  };
}

/** Mismo estado en la forma del API (snake_case), para interceptar el GET. */
export const apiFiscalReceiverFixtures: Record<
  FiscalReceiverSheetState,
  ReturnType<typeof toApiFixture>
> = {
  incomplete: toApiFixture(fiscalReceiverFixtures.incomplete),
  legalNameError: toApiFixture(fiscalReceiverFixtures.legalNameError),
  complete: toApiFixture(fiscalReceiverFixtures.complete),
};

/** 422 del PUT con la razón social de `legalNameError`. */
export const fiscalReceiverInvalidLegalNameBody = {
  error: "Datos fiscales del receptor inválidos",
  code: "FISCAL_RECEIVER_INVALID",
  details: {
    missing: [],
    errors: fiscalReceiverFixtures.legalNameError.errors,
  },
};
