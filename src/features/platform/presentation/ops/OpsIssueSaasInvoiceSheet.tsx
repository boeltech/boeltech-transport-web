import { useEffect, useMemo, useState } from "react";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { getRegisterFieldErrorProps } from "@shared/ui/form";
import { isApiError } from "@shared/api/interceptors/error-handler";
import { describeSendOnceError } from "@shared/api/sendOnce";
import { useToast } from "@shared/hooks";
import { collectFieldErrorMessages } from "@shared/utils/formErrors";
import {
  useIssueSaasInvoice,
  usePlatformTenantSaasInvoices,
  useTenantReconciliationPreview,
} from "../../application/hooks/usePlatformSaasAr";
import { platformCopy } from "../copy/platformCopy";
import { usePlatformAccounts } from "../../application/hooks/usePlatformAccounts";
import { opsIssueTargetCopy } from "./opsCollectionsCopy";
import { useOpsProductScope } from "./OpsProductScopeProvider";
import { OPS_PRODUCT_FALLBACK } from "./opsNavigation";
import { formatBillingPriceCents } from "../utils/platformBillingFormatters";
import {
  getLastClosedMexicoCityPeriodKey,
  isClosedBillingPeriodKey,
  isValidBillingPeriodKey,
} from "../utils/billingPeriod";
import {
  issueSaasInvoiceSchema,
  type IssueSaasInvoiceFormData,
} from "../validation";
import { canAdjustReissue, computeReissueAdjustment } from "./reissueAdjustmentPreview";
import {
  OpsAlert,
  OpsButton,
  OpsFieldError,
  OpsFormErrors,
  OpsInput,
  OpsLabel,
  OpsSelect,
  OpsSelectContent,
  OpsSelectItem,
  OpsSelectTrigger,
  OpsSelectValue,
  OpsSheet,
  OpsSheetContent,
  OpsSheetDescription,
  OpsSheetFooter,
  OpsSheetHeader,
  OpsSheetTitle,
  OpsTextarea,
} from "./ui";

interface OpsIssueSaasInvoiceSheetProps {
  /** D-10 (F3): null = la hoja pide cuenta y suscripción («Emitir cobro manual» siempre activo). */
  tenantId: string | null;
  tenantLabel?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultPeriodKey?: string;
  /** Follow-through post-void no timbrado: aviso de que el job no reemite. */
  afterVoid?: boolean;
}

const NO_ADJUSTMENT = { billedMotrices: "", discountPercent: "", adjustmentReason: "" };
const ADJUSTMENT_FIELDS = ["billedMotrices", "discountPercent", "adjustmentReason"] as const;

export function OpsIssueSaasInvoiceSheet({
  tenantId: fixedTenantId,
  tenantLabel,
  open,
  onOpenChange,
  defaultPeriodKey,
  afterVoid = false,
}: OpsIssueSaasInvoiceSheetProps) {
  const copy = platformCopy.ar.issue;
  const { toast } = useToast();
  const [pickedTenantId, setPickedTenantId] = useState<string | null>(null);
  const tenantId = fixedTenantId ?? pickedTenantId ?? "";
  const resolvedDefault = useMemo(
    () => defaultPeriodKey?.trim() || getLastClosedMexicoCityPeriodKey(),
    [defaultPeriodKey],
  );

  const form = useForm<IssueSaasInvoiceFormData>({
    resolver: zodResolver(
      issueSaasInvoiceSchema,
    ) as Resolver<IssueSaasInvoiceFormData>,
    defaultValues: {
      periodKey: resolvedDefault,
      status: "open",
      notes: "",
      dueDays: 14,
      ...NO_ADJUSTMENT,
    },
  });

  const periodKey = form.watch("periodKey") ?? "";
  const status = form.watch("status") ?? "open";
  const periodIsClosed =
    isValidBillingPeriodKey(periodKey) &&
    isClosedBillingPeriodKey(periodKey);

  const needsPreview = open && periodIsClosed && Boolean(tenantId);
  const {
    data: preview,
    isFetching: previewLoading,
    isError: previewIsError,
    isPaused: previewIsPaused,
    refetch: refetchPreview,
  } =
    useTenantReconciliationPreview(tenantId, periodKey, needsPreview);
  // En pausa (sin conexión) no cuenta como cargando ni como error.
  const previewFailed =
    needsPreview && !previewLoading && (previewIsError || previewIsPaused || !preview);

  const needsInvoices = needsPreview && status === "open";
  const invoicesQuery = usePlatformTenantSaasInvoices(needsInvoices ? tenantId : "");
  const tenantInvoices = invoicesQuery.data;
  const hasVoided = canAdjustReissue(tenantInvoices ?? [], periodKey);
  // Recién anulado: una lista que aún no lo refleja es de antes de anular.
  const justVoided = afterVoid && periodKey === resolvedDefault;
  const ofPeriod = (tenantInvoices ?? []).filter((i) => i.periodKey === periodKey);
  const invoicesChecking =
    needsInvoices &&
    (invoicesQuery.isFetching || (invoicesQuery.isPending && !invoicesQuery.isPaused));
  const invoicesFailed =
    needsInvoices &&
    !invoicesChecking &&
    (invoicesQuery.isError || invoicesQuery.isPaused || (justVoided && ofPeriod.length === 0));
  // El api rechaza otro cobro del mes; si ya se anuló, la lista es vieja.
  const hasActiveInvoice =
    needsInvoices &&
    !invoicesChecking &&
    !invoicesFailed &&
    ofPeriod.some((i) => i.status !== "void");
  // Sin `q_fact` el api es anterior: ignoraría el ajuste y emitiría completo.
  const qFact = preview?.qFact ?? null;
  const canAdjust =
    Boolean(tenantId) &&
    periodIsClosed &&
    status === "open" &&
    qFact != null &&
    hasVoided;
  const adjustmentUnavailable =
    needsInvoices &&
    !invoicesChecking &&
    !invoicesFailed &&
    !hasActiveInvoice &&
    !previewLoading &&
    !previewFailed &&
    !canAdjust &&
    (hasVoided || justVoided);
  const billedMotrices = form.watch("billedMotrices") ?? "";
  const discountPercent = form.watch("discountPercent") ?? "";
  const adjustment =
    canAdjust && preview && qFact != null
      ? computeReissueAdjustment({ ...preview, qFact }, { billedMotrices, discountPercent })
      : null;
  // Sin saber si se puede ajustar, saldría el cobro completo por descuido.
  const needsCut = afterVoid || (needsInvoices && hasVoided);
  const cutFailed = needsCut && previewFailed;
  const issueBlocked =
    invoicesChecking ||
    invoicesFailed ||
    hasActiveInvoice ||
    (needsCut && previewLoading) ||
    cutFailed;
  const retryNotice = invoicesFailed
    ? copy.adjustment.checkFailed
    : hasActiveInvoice
      ? copy.adjustment.activeInvoice
      : cutFailed
        ? copy.adjustment.cutFailed
        : null;
  const retryQueries = () => {
    // En borrador la lista está apagada y `refetch` la pediría sin cuenta.
    if (needsInvoices) void invoicesQuery.refetch();
    if (previewFailed) void refetchPreview();
  };
  const shown = adjustment?.ok ? adjustment : preview;

  // Otro periodo, cuenta o estado: el ajuste escrito ya no corresponde.
  useEffect(() => {
    for (const field of ADJUSTMENT_FIELDS) form.setValue(field, "");
    form.clearErrors([...ADJUSTMENT_FIELDS]);
  }, [tenantId, periodKey, status, canAdjust, form]);

  const registerAdjustment = (field: (typeof ADJUSTMENT_FIELDS)[number]) =>
    form.register(field, { onChange: () => form.clearErrors([...ADJUSTMENT_FIELDS]) });

  const issueMutation = useIssueSaasInvoice({
    onSuccess: (_result, variables) => {
      const asDraft = variables.payload.status === "draft";
      toast({
        title: asDraft ? copy.successDraft : copy.success,
        variant: "success",
      });
      onOpenChange(false);
    },
    onError: (error, variables) => {
      if (isApiError(error) && error.code === "SAAS_REISSUE_TOTAL_CHANGED") {
        void refetchPreview();
      }
      const asDraft = variables.payload.status === "draft";
      toast({
        ...describeSendOnceError(error, asDraft ? copy.errorDraft : copy.error),
        variant: "error",
      });
    },
  });

  useEffect(() => {
    if (!open) return;
    setPickedTenantId(null);
    form.reset({
      periodKey: resolvedDefault,
      status: "open",
      notes: "",
      dueDays: 14,
      ...NO_ADJUSTMENT,
    });
  }, [open, resolvedDefault, form]);

  const onSubmit = form.handleSubmit((values) => {
    if (!tenantId || issueBlocked) return;
    const reason = canAdjust ? (values.adjustmentReason?.trim() ?? "") : "";
    if (adjustment?.ok === false) {
      form.setError(adjustment.field, { message: adjustment.message });
      return;
    }
    if (!adjustment && reason) {
      form.setError("adjustmentReason", { message: copy.adjustment.errors.noEffect });
      return;
    }
    issueMutation.mutate({
      tenantId,
      payload: {
        periodKey: values.periodKey,
        status: values.status ?? "open",
        notes: values.notes?.trim() || null,
        dueDays: values.dueDays ?? 14,
        ...(adjustment
          ? {
              adjustment: {
                billedMotrices: adjustment.billedMotrices,
                discountPercent: adjustment.discountPercent,
                reason,
                expectedTotalCents: adjustment.totalCents,
              },
            }
          : {}),
      },
    });
  });

  const summaryErrors = collectFieldErrorMessages(form.formState.errors);
  const isDraft = status === "draft";

  return (
    <OpsSheet open={open} onOpenChange={onOpenChange}>
      <OpsSheetContent
        className="sm:max-w-md overflow-y-auto"
        onFocusOutside={(e) => e.preventDefault()}
        data-testid="ops-issue-invoice-sheet"
      >
        <OpsSheetHeader>
          <OpsSheetTitle>{copy.title}</OpsSheetTitle>
          <OpsSheetDescription>
            {tenantLabel
              ? `${copy.description} · ${tenantLabel}`
              : copy.description}
          </OpsSheetDescription>
        </OpsSheetHeader>

        <form onSubmit={onSubmit} className="mt-4 space-y-4" noValidate>
          <OpsFormErrors messages={summaryErrors} />

          {afterVoid ? (
            <OpsAlert tone="warn" title={copy.afterVoidNotice} />
          ) : null}

          {fixedTenantId == null ? (
            <IssueTargetPicker open={open} tenantId={pickedTenantId} onChange={setPickedTenantId} />
          ) : null}

          <div className="space-y-1.5">
            <OpsLabel htmlFor="ops-periodKey">{copy.periodKey}</OpsLabel>
            <OpsInput
              id="ops-periodKey"
              placeholder={copy.periodPlaceholder}
              {...form.register("periodKey")}
              {...getRegisterFieldErrorProps(
                "ops-periodKey",
                form.formState.errors.periodKey?.message,
              )}
            />
            <OpsFieldError
              fieldId="ops-periodKey"
              message={form.formState.errors.periodKey?.message}
            />
          </div>

          <div className="space-y-1.5">
            <OpsLabel htmlFor="ops-issue-status">{copy.initialStatus}</OpsLabel>
            <OpsSelect
              value={status}
              onValueChange={(value) => {
                form.setValue("status", value as "draft" | "open", {
                  shouldValidate: true,
                });
              }}
            >
              <OpsSelectTrigger id="ops-issue-status">
                <OpsSelectValue />
              </OpsSelectTrigger>
              <OpsSelectContent>
                <OpsSelectItem value="open">{copy.statusOpen}</OpsSelectItem>
                <OpsSelectItem value="draft">{copy.statusDraft}</OpsSelectItem>
              </OpsSelectContent>
            </OpsSelect>
            {isDraft ? (
              <p className="ops-type-caption ops-text-muted">{copy.statusDraftHint}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <OpsLabel htmlFor="ops-dueDays">{copy.dueDays}</OpsLabel>
            <OpsInput
              id="ops-dueDays"
              type="number"
              min={1}
              max={90}
              {...form.register("dueDays")}
            />
          </div>

          <div className="space-y-1.5">
            <OpsLabel htmlFor="ops-issueNotes">{copy.notes}</OpsLabel>
            <OpsTextarea
              id="ops-issueNotes"
              rows={3}
              {...form.register("notes")}
            />
          </div>

          {canAdjust && qFact != null ? (
            <div
              className="space-y-3 rounded-[3px] border border-[var(--ops-border)] p-3"
              data-testid="ops-issue-adjustment"
            >
              <p className="m-0 ops-type-caption ops-text-muted">{copy.adjustment.intro}</p>
              <div className="space-y-1.5">
                <OpsLabel htmlFor="ops-billedMotrices">{copy.adjustment.motrices}</OpsLabel>
                <OpsInput
                  id="ops-billedMotrices"
                  inputMode="numeric"
                  autoComplete="off"
                  {...registerAdjustment("billedMotrices")}
                  {...getRegisterFieldErrorProps(
                    "ops-billedMotrices",
                    form.formState.errors.billedMotrices?.message,
                  )}
                />
                <p className="m-0 ops-type-caption ops-text-muted">
                  {copy.adjustment.motricesHint(qFact)}
                </p>
                <OpsFieldError
                  fieldId="ops-billedMotrices"
                  message={form.formState.errors.billedMotrices?.message}
                />
              </div>
              <div className="space-y-1.5">
                <OpsLabel htmlFor="ops-discountPercent">{copy.adjustment.discount}</OpsLabel>
                <OpsInput
                  id="ops-discountPercent"
                  inputMode="decimal"
                  autoComplete="off"
                  {...registerAdjustment("discountPercent")}
                  {...getRegisterFieldErrorProps(
                    "ops-discountPercent",
                    form.formState.errors.discountPercent?.message,
                  )}
                />
                <p className="m-0 ops-type-caption ops-text-muted">
                  {copy.adjustment.discountHint}
                </p>
                <OpsFieldError
                  fieldId="ops-discountPercent"
                  message={form.formState.errors.discountPercent?.message}
                />
              </div>
              <div className="space-y-1.5">
                <OpsLabel htmlFor="ops-adjustmentReason">{copy.adjustment.reason}</OpsLabel>
                <OpsTextarea
                  id="ops-adjustmentReason"
                  rows={2}
                  {...registerAdjustment("adjustmentReason")}
                  {...getRegisterFieldErrorProps(
                    "ops-adjustmentReason",
                    form.formState.errors.adjustmentReason?.message,
                  )}
                />
                <p className="m-0 ops-type-caption ops-text-muted">
                  {copy.adjustment.reasonHint}
                </p>
                <OpsFieldError
                  fieldId="ops-adjustmentReason"
                  message={form.formState.errors.adjustmentReason?.message}
                />
              </div>
            </div>
          ) : null}

          <div className="ops-preview space-y-2" data-testid="ops-issue-preview">
            <p className="font-medium">{copy.preview}</p>
            {!tenantId ? (
              <p className="ops-text-muted ops-type-caption">{opsIssueTargetCopy.previewNeedsTarget}</p>
            ) : isValidBillingPeriodKey(periodKey) && !periodIsClosed ? (
              <OpsAlert tone="warn" title={copy.periodKeyClosedOnly} />
            ) : previewLoading ? (
              <p className="ops-text-muted">{copy.previewLoading}</p>
            ) : previewFailed ? (
              <OpsAlert tone="warn" title={copy.previewFailed} />
            ) : adjustment?.ok === false ? (
              <OpsAlert tone="warn" title={adjustment.message} />
            ) : shown ? (
              <dl className="space-y-1">
                <div className="flex justify-between gap-2 text-base font-semibold">
                  <dt>{copy.total}</dt>
                  <dd className="tabular-nums">
                    {formatBillingPriceCents(shown.totalCents)}
                  </dd>
                </div>
                {adjustment?.ok && adjustment.discountPercent != null ? (
                  <div className="flex justify-between gap-2 ops-type-caption ops-text-muted">
                    <dt>{copy.adjustment.discountLine(adjustment.discountPercent)}</dt>
                    <dd className="tabular-nums">
                      {formatBillingPriceCents(-adjustment.discountCents)}
                    </dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-2 ops-type-caption ops-text-muted">
                  <dt>{copy.subtotal}</dt>
                  <dd className="tabular-nums">
                    {formatBillingPriceCents(shown.subtotalCents)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2 ops-type-caption ops-text-muted">
                  <dt>{copy.iva}</dt>
                  <dd className="tabular-nums">
                    {formatBillingPriceCents(shown.ivaCents)}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="ops-text-muted ops-type-caption">{copy.previewHint}</p>
            )}
          </div>

          {invoicesChecking ? (
            <p className="m-0 ops-type-caption ops-text-muted" role="status">
              {copy.adjustment.checking}
            </p>
          ) : retryNotice ? (
            <OpsAlert tone="warn" title={retryNotice}>
              <OpsButton
                type="button"
                variant="ghost"
                size="sm"
                onClick={retryQueries}
              >
                {copy.adjustment.retry}
              </OpsButton>
            </OpsAlert>
          ) : adjustmentUnavailable ? (
            <OpsAlert tone="warn" title={copy.adjustment.unavailable} />
          ) : null}

          <OpsSheetFooter className="gap-2 sm:justify-end">
            <OpsButton
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              {copy.cancel}
            </OpsButton>
            <OpsButton
              type="submit"
              disabled={!periodIsClosed || !tenantId || issueBlocked}
              loading={issueMutation.isPending}
            >
              {issueMutation.isPending
                ? isDraft
                  ? copy.submittingDraft
                  : copy.submitting
                : isDraft
                  ? copy.submitDraft
                  : copy.submit}
            </OpsButton>
          </OpsSheetFooter>
        </form>
      </OpsSheetContent>
    </OpsSheet>
  );
}

/**
 * D-10 (F3): elige la cuenta (búsqueda por nombre o RFC) y la suscripción a cobrar. Con una sola
 * suscripción se elige sola.
 */
function IssueTargetPicker({
  open,
  tenantId,
  onChange,
}: {
  open: boolean;
  tenantId: string | null;
  onChange: (tenantId: string | null) => void;
}) {
  const c = opsIssueTargetCopy;
  const scopeCtx = useOpsProductScope();
  const products = scopeCtx?.products ?? OPS_PRODUCT_FALLBACK;
  const [search, setSearch] = useState("");
  const [accountId, setAccountId] = useState<string>("");
  const accounts = usePlatformAccounts({ search: search.trim() || undefined, sort: "name", limit: 25 });
  const items = open ? (accounts.data?.data ?? []) : [];
  const account = items.find((a) => a.id === accountId) ?? null;
  const subs = account?.subscriptions ?? [];
  const productName = (code: string) => products.find((p) => p.code === code)?.name ?? code;

  const pickAccount = (id: string) => {
    setAccountId(id);
    const next = items.find((a) => a.id === id)?.subscriptions ?? [];
    onChange(next.length === 1 ? next[0]!.id : null);
  };

  return (
    <div className="space-y-3" data-testid="ops-issue-target">
      <div className="space-y-1.5">
        <OpsLabel htmlFor="ops-issue-account-search">{c.search}</OpsLabel>
        <OpsInput
          id="ops-issue-account-search"
          placeholder={c.searchPlaceholder}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="space-y-1.5">
        <OpsLabel htmlFor="ops-issue-account">{c.account}</OpsLabel>
        <OpsSelect value={accountId} onValueChange={pickAccount}>
          <OpsSelectTrigger id="ops-issue-account" aria-label={c.account}>
            <OpsSelectValue
              placeholder={accounts.isLoading ? c.loading : items.length ? c.accountPlaceholder : c.noAccounts}
            />
          </OpsSelectTrigger>
          <OpsSelectContent>
            {items.map((a) => (
              <OpsSelectItem key={a.id} value={a.id}>
                {c.accountOption(a.displayName, a.rfc)}
              </OpsSelectItem>
            ))}
          </OpsSelectContent>
        </OpsSelect>
      </div>
      {account ? (
        <div className="space-y-1.5">
          <OpsLabel htmlFor="ops-issue-subscription">{c.subscription}</OpsLabel>
          <OpsSelect value={tenantId ?? ""} onValueChange={(v) => onChange(v || null)}>
            <OpsSelectTrigger id="ops-issue-subscription" aria-label={c.subscription}>
              <OpsSelectValue placeholder={c.subscriptionPlaceholder} />
            </OpsSelectTrigger>
            <OpsSelectContent>
              {subs.map((sub) => (
                <OpsSelectItem key={sub.id} value={sub.id}>
                  {c.subscriptionOption(productName(sub.productCode), sub.planCode, sub.subdomain)}
                </OpsSelectItem>
              ))}
            </OpsSelectContent>
          </OpsSelect>
        </div>
      ) : null}
    </div>
  );
}
