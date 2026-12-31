/** Lógica de la hoja del complemento hecho por fuera: qué datos lleva y cómo se copian. */
import { formatFiscalCatalogOption, taxRegimeOptionsForRfc } from "@shared/saas-cfdi/fiscalReceiverCatalog";
import { toMexicoDayKey } from "@shared/utils/dateUtils";
import { PLATFORM_SAT_PAYMENT_FORMS, SPEI_TRACKING_KEY_PATTERN } from "../../domain/collections";
import type {
  ExternalComplementBasis,
  ExternalComplementDetail,
  ExternalComplementParty,
} from "../../domain/externalComplements";
import { formatCollectionsCents, formatDeadlineDay, opsRegisterPaymentCopy } from "./opsCollectionsCopy";
import { opsExternalComplementCopy } from "./opsExternalComplementCopy";
import { formatTodayTime } from "./opsTodayCopy";

const copy = opsExternalComplementCopy.data;

export interface ComplementDataRow {
  label: string;
  value: string;
  mono?: boolean;
}

export interface ComplementDataGroup {
  title: string;
  /** Folio de cobro: va en letra de folio, seguido de cómo se hizo la factura. */
  folio?: string;
  rows: ComplementDataRow[];
}

/** Lo que se ve en la hoja y lo que se copia salen de aquí: no pueden decir cosas distintas. */
export interface ComplementData {
  amount: string;
  /** El depósito pagó algo más que estas facturas. */
  deposit: string | null;
  groups: ComplementDataGroup[];
}

export interface ComplementPaymentData {
  paidAt: string;
  form: string;
  currency: string;
  reference: string | null;
}

/** Un dato que no aplica no se muestra. */
const row = (label: string, value: string | number | null | undefined, mono = false): ComplementDataRow[] =>
  value === null || value === undefined || value === "" ? [] : [{ label, value: String(value), mono }];
const money = (label: string, cents: number | null) =>
  row(label, cents === null ? null : formatCollectionsCents(cents), true);

function receiverRows(party: ExternalComplementParty | null, receiverRfc: string): ComplementDataRow[] {
  const rfc = party?.rfc ?? receiverRfc;
  const code = party?.taxRegime;
  const regime = code ? taxRegimeOptionsForRfc(rfc, code).find((o) => o.code === code) : null;
  return [
    ...row(copy.name, party?.name ?? copy.missingReceiver),
    ...row(copy.rfc, rfc, true),
    ...row(copy.postalCode, party?.postalCode ?? copy.missingReceiver, Boolean(party?.postalCode)),
    ...row(copy.taxRegime, (regime ? formatFiscalCatalogOption(regime) : code) ?? copy.missingReceiver),
    ...row(copy.use, !party?.cfdiUse || party.cfdiUse === "CP01" ? copy.paymentsUse : party.cfdiUse),
  ];
}

export function satPaymentFormLabel(code: string | null): string {
  return PLATFORM_SAT_PAYMENT_FORMS.find((f) => f.code === code)?.label ?? code ?? "";
}

export function buildComplementData(
  complement: ExternalComplementBasis,
  payment: ComplementPaymentData,
  depositCents: number,
): ComplementData {
  return {
    amount: formatCollectionsCents(complement.amountCents),
    deposit: depositCents > complement.amountCents ? copy.deposit(depositCents) : null,
    groups: [
      {
        title: copy.issuer,
        rows: [
          ...row(copy.name, complement.issuer?.name ?? copy.missingIssuer),
          ...row(copy.rfc, complement.issuer?.rfc, true),
        ],
      },
      { title: copy.receiver, rows: receiverRows(complement.receiver, complement.receiverRfc) },
      {
        title: copy.payment,
        rows: [
          ...row(copy.paidAt, payment.paidAt),
          ...row(copy.form, payment.form),
          ...row(copy.currency, payment.currency),
          ...row(
            SPEI_TRACKING_KEY_PATTERN.test(payment.reference ?? "") ? copy.key : copy.reference,
            payment.reference,
            true,
          ),
        ],
      },
      ...complement.invoices.map((invoice) => ({
        folio: invoice.folio ?? opsRegisterPaymentCopy.rejection.noFolio,
        title: invoice.madeOutside ? copy.madeOutside : copy.fromSystem,
        rows: [
          ...row(copy.uuid, invoice.uuid, true),
          ...row(copy.partiality, invoice.partiality, true),
          ...money(copy.previous, invoice.previousCents),
          ...money(copy.paid, invoice.paidCents),
          ...money(copy.remaining, invoice.remainingCents),
          ...(invoice.tax
            ? [
                ...money(copy.taxBase, invoice.tax.baseCents),
                ...row(copy.taxRate, copy.taxRateValue(invoice.tax.rate), true),
                ...money(copy.taxAmount, invoice.tax.amountCents),
              ]
            : row(copy.tax, copy.taxInXml)),
        ],
      })),
    ],
  };
}

/** Día del pago en México, «2026-12-09». */
export function paidOnDay(complement: Pick<ExternalComplementDetail, "payment">): string | null {
  return toMexicoDayKey(complement.payment.paidAt);
}

export function complementDataOf(complement: ExternalComplementDetail): ComplementData {
  const { payment } = complement;
  const day = paidOnDay(complement);
  const text = day ? formatDeadlineDay(day) : "";
  return buildComplementData(
    complement,
    {
      paidAt: !text ? "" : payment.hasTime ? `${text}, ${formatTodayTime(payment.paidAt!)}` : copy.withoutTime(text),
      form: satPaymentFormLabel(payment.satPaymentForm),
      currency: payment.currency,
      reference: payment.reference,
    },
    complement.depositCents,
  );
}

/** El texto de «Copiar datos»: lo mismo que se ve, en el mismo orden. */
export function complementDataText(data: ComplementData, replacesUuid: string | null): string {
  const blocks = [
    replacesUuid ? opsExternalComplementCopy.replaces.join(replacesUuid) : null,
    [`${copy.amount}: ${data.amount}`, data.deposit].filter(Boolean).join("\n"),
    ...data.groups.map((g) =>
      [g.folio ? `${g.folio} · ${g.title}` : g.title, ...g.rows.map((r) => `${r.label}: ${r.value}`)].join("\n"),
    ),
  ];
  return blocks.filter(Boolean).join("\n\n");
}
