import { useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@shared/hooks";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { describeSendOnceError } from "@shared/api/sendOnce";
import { mapBackendError } from "@shared/utils/errorMapper";
import {
  formatSaasCfdiSeriesFolio,
  parseSaasCfdiDocumentKind,
  saasCfdiInReviewNextStep,
  saasCfdiStatusLabel,
  saasCfdiStatusNote,
} from "@shared/saas-cfdi";
import { isSaasStripeNotConfiguredError, isStripePublishableConfigured } from "@features/billing";
import {
  isPlatformOwner,
  platformQueryKeys,
  type PlatformSaasInvoiceDetail,
  type PlatformSaasInvoiceLink,
} from "../../domain/entities";
import { isPausedByRejection } from "../../domain/externalComplements";
import { platformSaasCfdiQueryKeys, type PlatformSaasCfdiDetail } from "../../domain/saasCfdi";
import { usePlatformAccount } from "../../application/hooks/usePlatformAccounts";
import {
  useIssueSaasInvoiceDraft,
  usePlatformTenantPaymentMethods,
  usePlatformTenantSaasInvoice,
  usePlatformTenantSaasInvoices,
  usePlatformTenantSaasInvoiceTimeline,
} from "../../application/hooks/usePlatformSaasAr";
import {
  usePlatformInvoiceCfdis,
  useResendPlatformSaasCfdi,
  useRetryPlatformSaasCfdi,
} from "../../application/hooks/usePlatformSaasCfdi";
import { usePlatformTenant } from "../../application/hooks/usePlatformTenants";
import { platformSaasCfdiApi } from "../../infrastructure/platformSaasCfdiApi";
import { platformCopy } from "../copy/platformCopy";
import { usePlatformAuth } from "../providers/PlatformAuthProvider";
import {
  chargeActions,
  findChargeAction,
  hasStampedInvoice,
  hidesCardCharge,
  onlyCancelledInvoices,
  otherActiveOfPeriod,
  wasInvoiced,
  type ChargeActionId,
} from "./chargeActions";
import { chargeDetailHref } from "./chargeDetailHref";
import {
  ChargeActionsPanel,
  ChargeCompositionPanel,
  ChargeDetailSkeleton,
  ChargeDocumentsPanel,
  ChargeHistoryPanel,
  ChargePaymentsPanel,
} from "./OpsChargeDetailPanels";
import {
  chargeActionText,
  chargeMethodDetail,
  chargeMethodLabel,
  chargeReviewDetail,
  chargeReviewTitle,
  formatChargeDay,
  opsChargeDetailCopy as copy,
  repReviewNote,
} from "./opsChargeDetailCopy";
import {
  formatCollectionsCents,
  formatCollectionsDate,
  formatPeriodLong,
  reversalPaidNote,
} from "./opsCollectionsCopy";
import { failureReasonLabel } from "./opsTodayCopy";
import { OPS_PRODUCT_FALLBACK } from "./opsNavigation";
import { useOpsProductScope } from "./OpsProductScopeProvider";
import { useOpsTopbarTrail } from "./OpsTopbarTrail";
import { OpsChangeDueDateSheet } from "./OpsChangeDueDateSheet";
import { OpsChargeSaasInvoiceStripeSheet } from "./OpsChargeSaasInvoiceStripeSheet";
import { OpsCorrectAmountSheet } from "./OpsCorrectAmountSheet";
import { OpsCorrectDataSheet } from "./OpsCorrectDataSheet";
import { opsExternalComplementCopy } from "./opsExternalComplementCopy";
import { OpsExternalComplementSheet } from "./OpsExternalComplementSheet";
import { OpsFiscalReceiverSheet } from "./OpsFiscalReceiverSheet";
import { OpsIssueSaasInvoiceSheet } from "./OpsIssueSaasInvoiceSheet";
import { OpsRegisterPaymentSheet } from "./OpsRegisterPaymentSheet";
import { OpsReleaseCardPauseSheet } from "./OpsReleaseCardPauseSheet";
import { OpsSaasCfdiSheet } from "./OpsSaasCfdiSheet";
import { OpsVoidSaasInvoiceSheet, type OpsVoidSaasInvoiceSuccess } from "./OpsVoidSaasInvoiceSheet";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import { OpsKpiStrip, type OpsKpiCell } from "./patterns/OpsKpiStrip";
import { OpsAlert } from "./ui/OpsAlert";
import { OpsBadge } from "./ui/OpsBadge";
import { OpsButton } from "./ui/OpsButton";
import { OpsProductChip } from "./ui/OpsProductChip";
import { todayMexicoCity } from "./registerPaymentForm";

type OpenSheet =
  | "register"
  | "charge_card"
  | "correct_amount"
  | "change_due_date"
  | "correct_data"
  | "void"
  | "fiscal"
  | "fiscal_for_correction"
  | "cfdi"
  | "corrected_cfdi"
  | "release_pause"
  | "reissue";

/** La acción que también va arriba, junto al título. */
const HEADER_ACTIONS: readonly ChargeActionId[] = [
  "register_payment",
  "issue",
  "view_replacement",
  "reissue",
];

const kpiText = (value: string) => <span className="ops-charge-kpi-text">{value}</span>;

type CardOnFile = {
  status: "loading" | "unknown" | "none" | "saved";
  last4?: string | null;
  brand?: string | null;
};

/** «Visa •••• 4242» */
const cardName = ({ brand, last4 }: CardOnFile) =>
  [
    brand ? brand.charAt(0).toUpperCase() + brand.slice(1) : null,
    last4 ? `•••• ${last4}` : null,
  ]
    .filter(Boolean)
    .join(" ") || "tarjeta guardada";

function howItIsCollected(
  invoice: PlatformSaasInvoiceDetail,
  card: CardOnFile,
): { value: string; caption: string } {
  const c = invoice.collection;
  if (c?.state === "confirming") {
    return { value: "Tarjeta", caption: "cobro en curso, sin confirmar" };
  }
  if (card.status === "loading") return { value: "—", caption: "consultando la tarjeta" };
  if (card.status === "unknown") return { value: "—", caption: "no se pudo consultar la tarjeta" };
  if (card.status === "none") return { value: "Transferencia", caption: "sin tarjeta guardada" };
  if (isPausedByRejection(invoice.cardPause)) {
    return {
      value: "Tarjeta",
      caption: `${cardName(card)} · ${opsExternalComplementCopy.cardPaused.kpi}`,
    };
  }
  if (c?.cardRailEnabled === false) {
    return { value: "Transferencia", caption: "tarjeta guardada, cobro automático apagado" };
  }
  if (c?.state === "authentication") {
    return { value: "Tarjeta", caption: "requiere confirmación del cliente" };
  }
  if (c?.state === "new_card" || c?.state === "retry") {
    return { value: "Tarjeta", caption: `rechazada: ${failureReasonLabel(c.failureReasonKey)}` };
  }
  return { value: "Tarjeta", caption: card.last4 ? `terminación ${card.last4}` : "tarjeta guardada" };
}

function invoiceKpi(invoice: PlatformSaasInvoiceDetail): OpsKpiCell {
  if (invoice.externalCreditInvoice) {
    const { label, note } = opsExternalComplementCopy.externalCredit;
    return { id: "invoice", label: "Factura", value: kpiText(label), caption: note };
  }
  const cfdi = invoice.cfdi;
  const view = cfdi?.statusView ?? "no_invoice";
  const value =
    view === "invoiced_cash"
      ? "De contado"
      : view === "invoiced_credit" || view === "credit_open"
        ? "A crédito"
        : view === "cancelled"
          ? "Cancelada"
          : saasCfdiStatusLabel(view);
  const folio = formatSaasCfdiSeriesFolio(cfdi?.series, cfdi?.folio);
  const caption = folio
    ? [folio, cfdi?.paymentMethodSat].filter(Boolean).join(" · ")
    : cfdi
      ? saasCfdiStatusNote(cfdi)
      : "";
  return { id: "invoice", label: "Factura", value: kpiText(value), caption: caption || undefined };
}

function kpiCells(
  invoice: PlatformSaasInvoiceDetail,
  card: CardOnFile,
  documents: PlatformSaasCfdiDetail[],
): OpsKpiCell[] {
  const cents = formatCollectionsCents;
  if (invoice.status === "paid") {
    const payment = invoice.payments.at(-1);
    const method = payment?.method ?? invoice.lastPayment?.method;
    // De contado la forma va en la factura; a crédito, en el complemento.
    const form =
      documents.find((d) => d.status !== "cancelled" && d.kind === "P")?.paymentFormSat ??
      documents.find((d) => d.status === "stamped" && d.kind === "I" && d.paymentMethodSat === "PUE")
        ?.paymentFormSat;
    const reversal = invoice.reversals?.at(-1);
    return [
      {
        id: "amount",
        label: "Pagado",
        value: cents(invoice.amountPaidCents),
        caption: reversal ? reversalPaidNote(reversal) : "MXN, completo",
      },
      {
        id: "date",
        label: "Fecha de pago",
        value: formatCollectionsDate(invoice.paidAt),
        caption: invoice.dueDate ? `vencía el ${formatChargeDay(invoice.dueDate)}` : undefined,
      },
      {
        id: "how",
        label: "Cómo se pagó",
        value: kpiText(method ? chargeMethodLabel(method) : "—"),
        caption:
          [method ? chargeMethodDetail(method) : null, form ? `forma ${form}` : null]
            .filter(Boolean)
            .join(" · ") || undefined,
      },
      invoiceKpi(invoice),
    ];
  }
  if (invoice.status === "void") {
    return [
      {
        id: "amount",
        label: "Total",
        value: cents(invoice.totalCents),
        caption: "MXN, ya no se cobra",
      },
      { id: "issued", label: "Emitido", value: formatCollectionsDate(invoice.issuedAt) },
      { id: "date", label: "Anulado", value: formatCollectionsDate(invoice.voidedAt) },
      invoiceKpi(invoice),
    ];
  }
  const how = howItIsCollected(invoice, card);
  const howCell: OpsKpiCell = {
    id: "how",
    label: "Cómo se cobra",
    value: kpiText(how.value),
    caption: how.caption,
  };
  if (invoice.status === "draft") {
    return [
      {
        id: "amount",
        label: "Por emitir",
        value: cents(invoice.totalCents),
        caption: "MXN, IVA incluido",
      },
      {
        id: "date",
        label: "Vence",
        value: formatCollectionsDate(invoice.dueDate),
        caption: "se fija al emitir",
      },
      howCell,
      invoiceKpi(invoice),
    ];
  }
  const overdue = invoice.daysOverdue > 0;
  return [
    {
      id: "amount",
      label: "Por pagar",
      value: cents(invoice.amountDueCents),
      caption: "MXN, IVA incluido",
      tone: overdue ? "danger" : undefined,
      toneLabel: overdue ? "Vencido" : undefined,
    },
    {
      id: "date",
      label: "Vence",
      value: formatCollectionsDate(invoice.dueDate),
      caption: invoice.issuedAt ? `emitido el ${formatChargeDay(invoice.issuedAt)}` : undefined,
    },
    howCell,
    invoiceKpi(invoice),
  ];
}

function StatusBadge({ invoice }: { invoice: PlatformSaasInvoiceDetail }) {
  if (invoice.status === "paid") return <OpsBadge tone="ok">{copy.badge.paid}</OpsBadge>;
  if (invoice.status === "void") {
    return (
      <OpsBadge tone="muted" status>
        {copy.badge.void}
      </OpsBadge>
    );
  }
  if (invoice.status === "draft") {
    return (
      <OpsBadge tone="muted" status>
        {copy.badge.draft}
      </OpsBadge>
    );
  }
  return invoice.daysOverdue > 0 ? (
    <OpsBadge tone="danger">{copy.badge.overdue(invoice.daysOverdue)}</OpsBadge>
  ) : (
    <OpsBadge tone="warn">{copy.badge.open}</OpsBadge>
  );
}

/** `/platform/billing/ar/:tenantId/:invoiceId` — detalle del cobro. */
export function PlatformChargeDetailPage() {
  const { tenantId = "", invoiceId = "" } = useParams<{ tenantId: string; invoiceId: string }>();
  // Al pasar de un cobro anulado a su corregido, las hojas abiertas no se heredan.
  return <ChargeDetail key={`${tenantId}/${invoiceId}`} tenantId={tenantId} invoiceId={invoiceId} />;
}

function ChargeDetail({ tenantId, invoiceId }: { tenantId: string; invoiceId: string }) {
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = usePlatformAuth();
  const canMutate = isPlatformOwner(user?.platformRole);

  const query = usePlatformTenantSaasInvoice(tenantId, invoiceId);
  const invoice = query.data;
  const tenant = usePlatformTenant(tenantId);
  const accountId = tenant.data?.account?.id ?? null;
  const account = usePlatformAccount(accountId ?? "");
  const cfdis = usePlatformInvoiceCfdis(tenantId, invoiceId, Boolean(invoice));
  const timeline = usePlatformTenantSaasInvoiceTimeline(tenantId, invoiceId);
  const collectible = invoice?.status === "open" || invoice?.status === "draft";
  const methods = usePlatformTenantPaymentMethods(tenantId, { enabled: collectible });
  const needsPeriodInvoices = invoice?.status === "void" && !invoice.replacedBy;
  const tenantInvoices = usePlatformTenantSaasInvoices(needsPeriodInvoices ? tenantId : "");

  const products = useOpsProductScope()?.products ?? OPS_PRODUCT_FALLBACK;
  const [sheet, setSheet] = useState<OpenSheet | null>(null);
  /** Recién anulado aquí: la lista del cliente puede no reflejarlo todavía. */
  const [justVoided, setJustVoided] = useState(false);
  /** Cobro corregido cuya factura se abre desde el aviso de Corregir. */
  const [corrected, setCorrected] = useState<PlatformSaasInvoiceLink | null>(null);
  const [complementId, setComplementId] = useState<string | null>(null);
  const [stripeGatewayDown, setStripeGatewayDown] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: platformQueryKeys.tenantSaasInvoices(tenantId) });
    void queryClient.invalidateQueries({ queryKey: platformSaasCfdiQueryKeys.all() });
  };
  const sheetProps = (id: OpenSheet) => ({
    open: sheet === id,
    onOpenChange: (open: boolean) => {
      if (open) return;
      setSheet(null);
      refresh();
    },
  });

  const issueDraft = useIssueSaasInvoiceDraft({
    onSuccess: () => {
      toast({ title: platformCopy.ar.actions.issueDraftSuccess, variant: "success" });
    },
    onError: (error) => {
      toast({
        ...describeSendOnceError(error, platformCopy.ar.actions.issueDraftError),
        variant: "error",
      });
    },
  });
  const resend = useResendPlatformSaasCfdi({
    onSuccess: () => {
      toast({ title: copy.documents.resent, variant: "success" });
      refresh();
    },
    onError: (error) =>
      toast({
        title: copy.documents.resendError,
        description: mapBackendError(error).message,
        variant: "error",
      }),
  });
  const retry = useRetryPlatformSaasCfdi({
    onSuccess: () => {
      toast({ title: copy.documents.retried, variant: "success" });
      refresh();
    },
    onError: (error) => {
      toast({ ...describeSendOnceError(error, copy.documents.retryError), variant: "error" });
      refresh();
    },
  });

  useOpsTopbarTrail(
    invoice
      ? [
          { label: copy.collections, href: "/platform/billing/ar" },
          { label: invoice.folio ?? formatPeriodLong(invoice.periodKey) },
        ]
      : null,
  );

  const documents = useMemo(() => cfdis.data?.cfdis ?? [], [cfdis.data]);

  if (query.isError && !invoice) {
    const notFound = isApiError(query.error) && query.error.status === 404;
    const text = notFound ? copy.notFound : copy.error;
    return (
      <div className="ops-panel ops-charge-unavailable" data-testid="ops-charge-unavailable">
        <OpsEmptyState
          variant={notFound ? "empty" : "error"}
          title={text.title}
          description={text.description}
          action={
            notFound ? (
              <OpsButton variant="outline" size="sm" asChild>
                <Link to="/platform/billing/ar">{copy.notFound.back}</Link>
              </OpsButton>
            ) : (
              <OpsButton
                variant="outline"
                size="sm"
                loading={query.isFetching}
                onClick={() => void query.refetch()}
              >
                {copy.error.retry}
              </OpsButton>
            )
          }
        />
      </div>
    );
  }
  // La cuenta decide qué hoja abre cada acción: sin ella todavía no se ofrece ninguna.
  // Al reintentar tras un error, la página se queda como estaba.
  if (!invoice || (tenant.isPending && tenant.errorUpdateCount === 0)) {
    return <ChargeDetailSkeleton />;
  }
  const accountUnknown = !tenant.data;

  const defaultCard = methods.data?.find((pm) => pm.isDefault) ?? null;
  const cardMayBeCharged =
    Boolean(defaultCard) && invoice.collection?.cardRailEnabled !== false;
  const gatewayDown =
    stripeGatewayDown || (methods.isError && isSaasStripeNotConfiguredError(methods.error));
  const card: CardOnFile = defaultCard
    ? { status: "saved", last4: defaultCard.last4, brand: defaultCard.brand }
    : methods.isError
      ? { status: "unknown" }
      : methods.data
        ? { status: "none" }
        : { status: "loading" };
  const stamped = hasStampedInvoice(invoice.cfdi);
  const onCredit = invoice.status === "open" && stamped && invoice.cfdi?.paymentMethodSat === "PPD";
  const cardPaused = isPausedByRejection(invoice.cardPause);
  const externalComplement = invoice.externalComplement ?? null;
  // Con un depósito rechazado no se sabe si el sistema hará el complemento: no se promete.
  const systemComplement = onCredit && !cardPaused;
  const otherActive = tenantInvoices.isError
    ? undefined
    : otherActiveOfPeriod(tenantInvoices.data, invoice.periodKey);
  const periodWasInvoiced = cfdis.isError ? undefined : wasInvoiced(cfdis.data?.cfdis);
  const actions = chargeActions({
    status: invoice.status,
    canMutate,
    voidBlock: invoice.cfdi?.voidBlock,
    hasStampedInvoice: stamped,
    hasAccount: Boolean(accountId),
    accountUnknown,
    cardConfirming: invoice.collection?.state === "confirming",
    canChargeCard:
      Boolean(defaultCard) &&
      isStripePublishableConfigured() &&
      !gatewayDown &&
      !hidesCardCharge(invoice.collection),
    cardPaused,
    hasReplacement: Boolean(invoice.replacedBy),
    periodHasOtherActive: otherActive === undefined ? undefined : otherActive !== null,
    periodWasInvoiced,
  });
  const context = {
    hasStampedInvoice: stamped,
    onCredit: systemComplement,
    periodKey: invoice.periodKey,
    replacementFolio: invoice.replacedBy?.folio ?? null,
    invoiceCancelled: onlyCancelledInvoices(cfdis.data?.cfdis),
  };
  const headerAction =
    HEADER_ACTIONS.find((id) => findChargeAction(actions, id)?.blockedBy === null) ?? null;
  const busyAction: ChargeActionId | null = issueDraft.isPending ? "issue" : null;

  const runAction = (id: ChargeActionId) => {
    switch (id) {
      case "issue":
        return issueDraft.mutate({ tenantId, invoiceId });
      case "register_payment":
        return setSheet("register");
      case "charge_card":
        return setSheet("charge_card");
      case "correct_data":
        return setSheet(stamped ? "correct_data" : "fiscal");
      case "void":
        return setSheet("void");
      case "view_replacement":
        return invoice.replacedBy
          ? navigate(chargeDetailHref(tenantId, invoice.replacedBy.id))
          : undefined;
      case "reissue":
        return setSheet("reissue");
      case "correct_amount":
      case "change_due_date":
        return setSheet(id);
    }
  };

  const downloadAll = async () => {
    setDownloading(true);
    try {
      for (const doc of documents) {
        if (doc.hasPdf) await platformSaasCfdiApi.downloadPdf(doc.id);
        if (doc.hasXml) await platformSaasCfdiApi.downloadXml(doc.id);
      }
    } catch (error) {
      toast({
        title: "No se pudieron descargar los comprobantes",
        description: mapBackendError(error).message,
        variant: "error",
      });
    } finally {
      setDownloading(false);
    }
  };

  const inReview = documents.find((d) => d.status === "in_review") ?? null;
  const canRetry =
    canMutate &&
    inReview != null &&
    saasCfdiInReviewNextStep(
      inReview.lastError?.kind,
      inReview.lastError?.code,
      inReview.lastError?.message,
      inReview.reviewKind,
    ) === "retry";
  const awaitsPaymentComplement =
    systemComplement && !documents.some((d) => d.kind === "P" && d.status !== "cancelled");
  const product = products.find((p) => p.code === tenant.data?.productCode);
  const accountName = tenant.data?.account?.displayName ?? tenant.data?.name ?? null;
  const productChip = product ? (
    <OpsProductChip name={product.name} monogram={product.monogram} />
  ) : null;
  const reviewNote = inReview ? repReviewNote(inReview, todayMexicoCity()) : null;
  const correctionProps = {
    invoice,
    accountLabel: accountName,
    product: productChip,
    onOpenReplacement: (id: string) => navigate(chargeDetailHref(tenantId, id)),
    onOpenInvoice: () => setSheet("cfdi"),
    onOpenReplacementInvoice: (charge: PlatformSaasInvoiceLink) => {
      setCorrected(charge);
      setSheet("corrected_cfdi");
    },
  };
  const cfdiTarget = { tenantId, invoiceId, accountId, folio: invoice.folio ?? null };

  const handleVoided = (result: OpsVoidSaasInvoiceSuccess) => {
    setJustVoided(true);
    if (result.followThroughReissue) setSheet("reissue");
  };

  return (
    <div className="space-y-4" data-testid="platform-charge-detail">
      <header className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="ops-type-h2 ops-text m-0">{copy.title(invoice.folio, invoice.periodKey)}</h1>
            <StatusBadge invoice={invoice} />
            {cardPaused ? (
              <OpsBadge tone="muted" status>
                {opsExternalComplementCopy.cardPaused.badge}
              </OpsBadge>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[14px] ops-text-muted">
            {accountName ? (
              accountId ? (
                <Link
                  to={`/platform/accounts/${accountId}`}
                  className="ops-text-accent font-medium no-underline hover:underline"
                >
                  {accountName}
                </Link>
              ) : (
                <span className="font-medium ops-text">{accountName}</span>
              )
            ) : null}
            <span>
              {accountName ? "· " : ""}
              {formatPeriodLong(invoice.periodKey)}
            </span>
            {productChip}
            {invoice.replaces ? (
              <span>
                {copy.replaces}{" "}
                <Link
                  to={chargeDetailHref(tenantId, invoice.replaces.id)}
                  className="ops-text-accent ops-font-mono"
                >
                  {invoice.replaces.folio ?? "anulado"}
                </Link>
              </span>
            ) : null}
          </div>
        </div>
        {headerAction ? (
          <OpsButton
            variant={headerAction === "reissue" ? "outline" : undefined}
            loading={busyAction === headerAction}
            onClick={() => runAction(headerAction)}
          >
            {chargeActionText(headerAction, context).button}
          </OpsButton>
        ) : invoice.status === "paid" && documents.some((d) => d.hasPdf || d.hasXml) ? (
          <OpsButton variant="outline" loading={downloading} onClick={() => void downloadAll()}>
            {copy.downloadAll}
          </OpsButton>
        ) : null}
      </header>

      {!canMutate && collectible ? <OpsAlert tone="notice" title={copy.readOnly} /> : null}

      {invoice.status === "void" ? (
        <OpsAlert title={copy.voided.title(invoice.voidedAt)} data-testid="ops-charge-voided">
          <p className="m-0">
            {invoice.voidReason ? `${invoice.voidReason.replace(/\.$/, "")}. ` : ""}
            {invoice.replacedBy ? (
              <>
                {copy.voided.replacedBy}{" "}
                <Link
                  to={chargeDetailHref(tenantId, invoice.replacedBy.id)}
                  className="ops-text-accent ops-font-mono"
                >
                  {invoice.replacedBy.folio ?? copy.voided.corrected}
                </Link>
                .
              </>
            ) : otherActive ? (
              <>
                {copy.voided.otherActive(invoice.periodKey)}{" "}
                <Link
                  to={chargeDetailHref(tenantId, otherActive.id)}
                  className="ops-text-accent ops-font-mono"
                >
                  {otherActive.folio ?? copy.voided.otherActiveNoFolio}
                </Link>
                .
              </>
            ) : canMutate && periodWasInvoiced ? (
              copy.voided.wasInvoiced
            ) : (
              copy.voided.noReplacement
            )}
          </p>
        </OpsAlert>
      ) : null}

      {inReview ? (
        <OpsAlert tone="danger" title={chargeReviewTitle(inReview)} data-testid="ops-charge-review">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1 basis-64 space-y-1">
              <p className="m-0 whitespace-pre-line">
                {inReview.uuid
                  ? copy.reviewSupport
                  : chargeReviewDetail(inReview)}
              </p>
              {reviewNote ? <p className="m-0">{reviewNote}</p> : null}
            </div>
            {canRetry ? (
              <OpsButton
                variant="outline"
                size="sm"
                loading={retry.isPending}
                onClick={() => retry.mutate(inReview.id)}
              >
                {parseSaasCfdiDocumentKind(inReview.kind) === "P"
                  ? `${copy.documents.retry} complemento`
                  : copy.documents.retry}
              </OpsButton>
            ) : (
              <OpsButton variant="outline" size="sm" onClick={() => setSheet("cfdi")}>
                {copy.documents.view}
              </OpsButton>
            )}
          </div>
        </OpsAlert>
      ) : null}

      <div className="ops-charge-kpis">
        <OpsKpiStrip aria-label="Datos del cobro" cells={kpiCells(invoice, card, documents)} />
      </div>

      {cardPaused ? (
        <OpsAlert
          tone="notice"
          title={opsExternalComplementCopy.cardPaused.title}
          data-testid="ops-charge-card-paused"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="m-0 min-w-0 flex-1 basis-64">
              {opsExternalComplementCopy.cardPaused.body(invoice.cardPause?.pausedOn ?? null)}
            </p>
            {canMutate ? (
              <OpsButton variant="outline" size="sm" onClick={() => setSheet("release_pause")}>
                {opsExternalComplementCopy.cardPaused.release}
              </OpsButton>
            ) : null}
          </div>
        </OpsAlert>
      ) : null}

      <div className="ops-charge-columns">
        <div className="ops-charge-main">
          <ChargeCompositionPanel invoice={invoice} />
          <ChargePaymentsPanel
            invoice={invoice}
            onCredit={systemComplement}
            billingEmail={account.data?.fiscalReceiver?.billingEmail ?? null}
          />
          <ChargeDocumentsPanel
            documents={documents}
            isLoading={cfdis.isPending}
            isError={cfdis.isError && !cfdis.data}
            isVoid={invoice.status === "void"}
            awaitsPaymentComplement={awaitsPaymentComplement}
            externalCredit={Boolean(invoice.externalCreditInvoice)}
            externalComplement={externalComplement}
            canMutate={canMutate}
            resendingId={resend.isPending ? resend.variables : null}
            onRetryLoad={() => void cfdis.refetch()}
            onView={() => setSheet("cfdi")}
            onViewComplement={setComplementId}
            onResend={(id) => resend.mutate(id)}
          />
        </div>
        <div className="ops-charge-side">
          <ChargeActionsPanel
            actions={actions}
            locked={canMutate && externalComplement ? opsExternalComplementCopy.document.locked : undefined}
            context={context}
            busy={busyAction}
            accountRetrying={tenant.isFetching}
            onRetryAccount={() => void tenant.refetch()}
            onAction={runAction}
          />
          <ChargeHistoryPanel
            events={timeline.data ?? []}
            periodKey={invoice.periodKey}
            isLoading={timeline.isPending}
            isError={timeline.isError && !timeline.data}
            onRetryLoad={() => void timeline.refetch()}
          />
        </div>
      </div>

      <OpsExternalComplementSheet
        complementId={complementId}
        onClose={() => setComplementId(null)}
        canMutate={canMutate}
      />
      <OpsSaasCfdiSheet {...cfdiTarget} {...sheetProps("cfdi")} />
      {corrected ? (
        <OpsSaasCfdiSheet
          {...cfdiTarget}
          invoiceId={corrected.id}
          folio={corrected.folio}
          {...sheetProps("corrected_cfdi")}
        />
      ) : null}
      {canMutate ? (
        <>
          <OpsRegisterPaymentSheet
            accountId={accountId}
            accountLabel={accountName ?? undefined}
            invoiceIds={[invoice.id]}
            {...sheetProps("register")}
          />
          <OpsCorrectAmountSheet
            {...correctionProps}
            cardMayBeCharged={cardMayBeCharged}
            {...sheetProps("correct_amount")}
          />
          <OpsChangeDueDateSheet
            invoice={invoice}
            accountLabel={accountName}
            product={productChip}
            billingEmail={account.data?.fiscalReceiver?.billingEmail ?? null}
            subscriptionStatus={tenant.data?.subscriptionStatus ?? null}
            cardMayBeCharged={cardMayBeCharged}
            {...sheetProps("change_due_date")}
          />
          <OpsCorrectDataSheet
            {...correctionProps}
            hasAccount={accountUnknown || Boolean(accountId)}
            receiver={account.data?.fiscalReceiver ?? null}
            receiverStatus={
              account.data
                ? "ready"
                : (accountUnknown ? !tenant.isFetching : account.isError)
                  ? "error"
                  : "loading"
            }
            onRetryReceiver={() => void (accountUnknown ? tenant : account).refetch()}
            onEditReceiver={() => setSheet("fiscal_for_correction")}
            {...sheetProps("correct_data")}
          />
          <OpsChargeSaasInvoiceStripeSheet
            invoice={invoice}
            onGatewayUnavailable={() => setStripeGatewayDown(true)}
            {...sheetProps("charge_card")}
          />
          <OpsReleaseCardPauseSheet
            tenantId={tenantId}
            invoiceId={invoice.id}
            folio={invoice.folio ?? formatPeriodLong(invoice.periodKey)}
            accountName={accountName ?? ""}
            totalCents={invoice.totalCents}
            productCode={tenant.data?.productCode ?? ""}
            {...sheetProps("release_pause")}
          />
          <OpsVoidSaasInvoiceSheet
            invoice={invoice}
            folio={invoice.folio ?? null}
            accountLabel={accountName}
            onVoided={handleVoided}
            onOpenInvoice={() => setSheet("cfdi")}
            {...sheetProps("void")}
          />
          {accountId ? (
            <OpsFiscalReceiverSheet
              accountId={accountId}
              open={sheet === "fiscal" || sheet === "fiscal_for_correction"}
              onOpenChange={(open) => {
                if (open) return;
                setSheet(sheet === "fiscal_for_correction" ? "correct_data" : null);
                refresh();
              }}
            />
          ) : null}
          {sheet === "reissue" ? (
            <OpsIssueSaasInvoiceSheet
              tenantId={tenantId}
              defaultPeriodKey={invoice.periodKey}
              afterVoid={justVoided}
              {...sheetProps("reissue")}
            />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
