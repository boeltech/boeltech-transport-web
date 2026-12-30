import { CreditCard, FileCheck2, Building2, UserRound } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@shared/ui/card";
import { Separator } from "@shared/ui/separator";
import { InfoRow } from "@shared/ui/data-display";
import {
  useRegimenFiscalLabel,
  useFormaPagoLabel,
  useMetodoPagoLabel,
} from "@features/catalogs";
import {
  formatDate,
  formatDateTime,
  formatDayMonth,
} from "@shared/utils/dateUtils";
import { formatMxCurrency } from "@shared/utils/formatMxCurrency";
import {
  getInvoiceDisplayAmounts,
  type Invoice,
} from "@features/invoicing/domain";
import { invoicingCopy } from "../copy/invoicingCopy";
import { formatPacProviderName } from "../helpers/formatPacProviderName";

const copy = invoicingCopy.detail;
const expedienteCopy = copy.expediente;

interface InvoiceDetailFiscalLabelsProps {
  invoice: Invoice;
}

/** A1-9 — «Datos de la factura»: cobro, uso, régimen y folio fiscal con Copiar. */
export function InvoiceDetailPaymentTermsCard({
  invoice,
}: InvoiceDetailFiscalLabelsProps) {
  const { label: paymentFormLabel } = useFormaPagoLabel(invoice.paymentForm);
  const { label: paymentMethodLabel } = useMetodoPagoLabel(invoice.paymentMethod);
  const { label: receiverTaxRegimeLabel } = useRegimenFiscalLabel(
    invoice.receiverTaxRegime,
  );
  const showExchangeRate =
    invoice.currency.toUpperCase() !== "MXN" || invoice.exchangeRate !== 1;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <CreditCard className="h-4 w-4 text-muted-foreground" aria-hidden />
          {copy.section.paymentTerms}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid gap-x-6 sm:grid-cols-2">
          <InfoRow
            variant="inline"
            label={copy.label.paymentMethod}
            value={paymentMethodLabel ?? invoice.paymentMethod ?? "—"}
          />
          <InfoRow
            variant="inline"
            label={copy.label.paymentForm}
            value={paymentFormLabel ?? invoice.paymentForm ?? "—"}
          />
          <InfoRow
            variant="inline"
            label={invoicingCopy.label.cfdiUsage}
            value={invoice.cfdiUsage || "—"}
          />
          <InfoRow
            variant="inline"
            label={invoicingCopy.label.taxRegime}
            value={receiverTaxRegimeLabel ?? invoice.receiverTaxRegime ?? "—"}
          />
          {invoice.cfdiUuid ? (
            <InfoRow
              variant="inline"
              label={copy.label.cfdiUuid}
              value={invoice.cfdiUuid}
              copyable
              mono
            />
          ) : null}
          <InfoRow
            variant="inline"
            label={copy.label.currency}
            value={invoice.currency}
          />
          {showExchangeRate ? (
            <InfoRow
              variant="inline"
              label={copy.label.exchangeRate}
              value={invoice.exchangeRate.toFixed(4)}
            />
          ) : null}
          <InfoRow
            variant="inline"
            label={copy.label.issueDate}
            value={formatDate(invoice.issuedAt)}
          />
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Desglose compacto bajo conceptos (D3): sin repetir Total/Cobrado/Por cobrar
 * con el mismo peso que los KPIs.
 */
export function InvoiceDetailAmountsPanel({
  invoice,
  displayAmounts,
}: InvoiceDetailFiscalLabelsProps & {
  displayAmounts: ReturnType<typeof getInvoiceDisplayAmounts>;
}) {
  const pue = invoice.pueCollection;
  const originalDeadline =
    pue?.phase === "overdue_unpaid" && pue.deadlineFromOriginal
      ? pue.deadline
      : null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">{copy.section.amounts}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-1 text-sm">
        <InfoRow
          variant="inline"
          label={copy.label.subtotal}
          value={formatMxCurrency(invoice.subtotal)}
        />
        {invoice.discount > 0 ? (
          <InfoRow
            variant="inline"
            label={copy.label.discount}
            value={`-${formatMxCurrency(invoice.discount)}`}
            className="text-success"
          />
        ) : null}
        <InfoRow
          variant="inline"
          label={copy.label.ivaTrasladado}
          value={formatMxCurrency(invoice.totalTax)}
        />
        {invoice.retainedTax > 0 ? (
          <InfoRow
            variant="inline"
            label={copy.label.ivaRetenido}
            value={`-${formatMxCurrency(invoice.retainedTax)}`}
            className="text-warning"
          />
        ) : null}
        <Separator className="my-2" />
        <InfoRow
          variant="inline"
          label={copy.label.total}
          value={formatMxCurrency(invoice.total)}
        />
        {displayAmounts.isPueSettled ? (
          <p
            className="text-xs text-muted-foreground"
            title={originalDeadline ? undefined : copy.hint.pueSettledTitle}
          >
            {originalDeadline
              ? copy.hint.pueSettledFromOriginal(formatDayMonth(originalDeadline))
              : copy.hint.pueSettled}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function formatVersionLabel(invoice: Invoice): string {
  const version = invoice.cfdiMeta?.version?.trim() || "4.0";
  if (invoice.invoiceType === "pago") {
    return expedienteCopy.versionPago(version);
  }
  return expedienteCopy.versionIngreso(version);
}

function formatComplementoLabel(invoice: Invoice): string {
  const cp = invoice.cfdiMeta?.complementoCartaPorte?.trim();
  if (!cp) return expedienteCopy.complementoNone;
  return expedienteCopy.complementoCp(cp);
}

function formatRelacionesLabel(invoice: Invoice): string {
  const groups = invoice.cfdiMeta?.cfdiRelacionados ?? [];
  if (groups.length === 0) return expedienteCopy.relacionesNinguna;
  return groups
    .flatMap((group) =>
      group.uuids.map((uuid) =>
        expedienteCopy.relacionLine(group.tipoRelacion, uuid),
      ),
    )
    .join("; ");
}

/** A1-15 — «Datos del comprobante» (IdCCP, certificados, relaciones, Copiar). */
export function InvoiceDetailFiscalDossierBody({
  invoice,
}: InvoiceDetailFiscalLabelsProps) {
  const meta = invoice.cfdiMeta;
  const serieFolio = `${invoice.serie}-${invoice.folio}`;

  return (
    <div className="space-y-5">
      <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
        {invoice.cfdiUuid ? (
          <InfoRow
            variant="inline"
            label={copy.label.cfdiUuid}
            value={invoice.cfdiUuid}
            copyable
            mono
          />
        ) : null}
        <InfoRow
          variant="inline"
          label={expedienteCopy.labelSerieFolio}
          value={serieFolio}
          copyable
          mono
        />
        <InfoRow
          variant="inline"
          label={expedienteCopy.labelVersion}
          value={formatVersionLabel(invoice)}
        />
        <InfoRow
          variant="inline"
          label={expedienteCopy.labelComplemento}
          value={formatComplementoLabel(invoice)}
        />
        {meta?.idCcp ? (
          <InfoRow
            variant="inline"
            label={expedienteCopy.labelIdCcp}
            value={meta.idCcp}
            copyable
            mono
          />
        ) : null}
        <InfoRow
          variant="inline"
          label={expedienteCopy.labelIssueLocation}
          value={invoice.issueLocation || "—"}
          copyable
          mono
        />
        <InfoRow
          variant="inline"
          label={expedienteCopy.labelIssuedAt}
          value={formatDateTime(invoice.issuedAt)}
        />
        {invoice.stampedAt ? (
          <InfoRow
            variant="inline"
            label={expedienteCopy.labelStampedAt}
            value={formatDateTime(invoice.stampedAt)}
          />
        ) : null}
        {invoice.pacProvider || meta ? (
          <InfoRow
            variant="inline"
            label={expedienteCopy.labelPac}
            value={formatPacProviderName(invoice.pacProvider)}
          />
        ) : null}
        {meta?.noCertificadoSat ? (
          <InfoRow
            variant="inline"
            label={expedienteCopy.labelCertSat}
            value={meta.noCertificadoSat}
            copyable
            mono
          />
        ) : null}
        {meta?.noCertificadoEmisor ? (
          <InfoRow
            variant="inline"
            label={expedienteCopy.labelCertEmisor}
            value={meta.noCertificadoEmisor}
            copyable
            mono
          />
        ) : null}
        <InfoRow
          variant="inline"
          label={expedienteCopy.labelRelaciones}
          value={formatRelacionesLabel(invoice)}
          copyable={Boolean(meta?.cfdiRelacionados?.length)}
          mono={Boolean(meta?.cfdiRelacionados?.length)}
        />
      </div>

      <Separator />

      <section className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <Building2 className="h-4 w-4 text-muted-foreground" aria-hidden />
          {copy.section.issuer}
        </h3>
        <div className="grid gap-x-6 sm:grid-cols-2">
          <InfoRow
            variant="inline"
            label={invoicingCopy.label.issuerName}
            value={invoice.issuerName || "—"}
          />
          <InfoRow
            variant="inline"
            label={invoicingCopy.label.issuerRfc}
            value={invoice.issuerRfc || "—"}
            copyable
            mono
          />
        </div>
      </section>

      <Separator />

      <section className="space-y-3">
        <h3 className="flex items-center gap-2 text-sm font-medium">
          <UserRound className="h-4 w-4 text-muted-foreground" aria-hidden />
          {copy.section.receiver}
        </h3>
        <div className="grid gap-x-6 sm:grid-cols-2">
          <InfoRow
            variant="inline"
            label={invoicingCopy.label.receiverName}
            value={invoice.receiverName || "—"}
          />
          <InfoRow
            variant="inline"
            label={invoicingCopy.label.rfc}
            value={invoice.receiverRfc || "—"}
            copyable
            mono
          />
        </div>
      </section>

      {!invoice.cfdiUuid && !invoice.stampedAt && !meta ? (
        <>
          <Separator />
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-medium">
              <FileCheck2 className="h-4 w-4 text-muted-foreground" aria-hidden />
              {copy.section.stamping}
            </h3>
            <p className="text-sm text-muted-foreground">—</p>
          </section>
        </>
      ) : null}
    </div>
  );
}

/** @deprecated Prefer PaymentTerms + FiscalDossier; se mantiene por reexports de tests. */
export function InvoiceDetailComprobanteCard({
  invoice,
}: InvoiceDetailFiscalLabelsProps) {
  return <InvoiceDetailPaymentTermsCard invoice={invoice} />;
}

export function InvoiceDetailIssuerReceiverCards({
  invoice,
}: InvoiceDetailFiscalLabelsProps) {
  return <InvoiceDetailFiscalDossierBody invoice={invoice} />;
}

export function InvoiceDetailCfdiAmountsCard({
  invoice,
  displayAmounts,
}: InvoiceDetailFiscalLabelsProps & {
  displayAmounts: ReturnType<typeof getInvoiceDisplayAmounts>;
}) {
  return (
    <InvoiceDetailAmountsPanel
      invoice={invoice}
      displayAmounts={displayAmounts}
    />
  );
}
