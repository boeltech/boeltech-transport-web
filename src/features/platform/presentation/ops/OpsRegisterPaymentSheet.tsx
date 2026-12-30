import { useId, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useToast } from "@shared/hooks";
import { isUnconfirmedRequest, UNCONFIRMED_REQUEST_COPY } from "@shared/api/sendOnce";
import { mapBackendError } from "@shared/utils/errorMapper";
import {
  canReactivateOnPayment,
  normalizeSpeiKey,
  PLATFORM_ACCOUNT_PAYMENT_METHODS,
  PLATFORM_SAT_PAYMENT_FORMS,
  requiresSatPaymentForm,
  SPEI_TRACKING_KEY_PATTERN,
  type PlatformAccountPaymentMethod,
  type PlatformSatPaymentFormCode,
} from "../../domain/collections";
import {
  usePlatformAccountOpenInvoices,
  useRecordAccountPayment,
} from "../../application/hooks/usePlatformCollections";
import { usePlatformAccount } from "../../application/hooks/usePlatformAccounts";
import {
  formatCollectionsCents,
  formatPeriodLong,
  opsCollectionsCopy,
  opsRegisterPaymentCopy as copy,
} from "./opsCollectionsCopy";
import {
  defaultPaymentSelection,
  formatAmountInput,
  invoiceDueCents as dueOf,
  joinProductNames as joinProducts,
  paidAtIsoFromDate,
  parseAmountToCents,
  todayMexicoCity,
} from "./registerPaymentForm";
import { useOpsProductScope } from "./OpsProductScopeProvider";
import { OPS_PRODUCT_FALLBACK } from "./opsNavigation";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import { OpsProductChip } from "./ui/OpsProductChip";
import {
  OpsAlert,
  OpsButton,
  OpsCheckbox,
  OpsFieldError,
  OpsInput,
  OpsLabel,
  OpsRadio,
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

export interface OpsRegisterPaymentSheetProps {
  /** Cuenta del pago (RP1: el pago cubre cobros de cualquier producto de la cuenta). */
  accountId: string | null;
  accountLabel?: string | null;
  /** Preselección desde Hoy / Cobranza (los cobros de la fila o de la cola). */
  invoiceIds?: readonly string[] | null;
  /** Preselección desde la ficha de suscripción: sus cobros abiertos. */
  tenantId?: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Registrar pago (pedido consola-hoy-y-cobranza F3 · artboard `RegistrarPago.dc.html`).
 * RP1 un pago cubre varios cobros de la misma cuenta (incluye distintos productos) · RP2 referencia según
 * método (SPEI: clave de rastreo) · RP3 casilla «Reactivar el acceso» con consecuencia visible, solo si el
 * acceso se suspendió por la política de mora. API: POST /platform/accounts/:id/payments (§C.6).
 *
 * Cada apertura monta un formulario nuevo (`key`): campos limpios y una clave de idempotencia nueva
 * (un doble clic o un reintento dentro de la misma apertura reusa la misma).
 */
export function OpsRegisterPaymentSheet(props: OpsRegisterPaymentSheetProps) {
  const [session, setSession] = useState(0);
  const [wasOpen, setWasOpen] = useState(props.open);
  if (props.open !== wasOpen) {
    setWasOpen(props.open);
    if (props.open) setSession((n) => n + 1);
  }
  return <RegisterPaymentSheetSession key={session} {...props} />;
}

function RegisterPaymentSheetSession({
  accountId,
  accountLabel,
  invoiceIds,
  tenantId,
  open,
  onOpenChange,
}: OpsRegisterPaymentSheetProps) {
  const { toast } = useToast();
  const uid = useId();
  const scopeCtx = useOpsProductScope();
  const productList = scopeCtx?.products ?? OPS_PRODUCT_FALLBACK;
  const product = (code: string) => {
    const p = productList.find((x) => x.code === code);
    return { name: p?.name ?? code, monogram: p?.monogram ?? code.slice(0, 2) };
  };

  const invoicesQuery = usePlatformAccountOpenInvoices(accountId, open);
  const accountQuery = usePlatformAccount(open ? (accountId ?? "") : "");
  const rows = useMemo(() => invoicesQuery.data?.data ?? [], [invoicesQuery.data]);
  const account = accountQuery.data ?? null;

  // null = la preselección por defecto (se calcula con los cobros que lleguen).
  const [selectedOverride, setSelectedOverride] = useState<Set<string> | null>(null);
  const [amountText, setAmountText] = useState("");
  const [amountTouched, setAmountTouched] = useState(false);
  const [paidDate, setPaidDate] = useState(() => todayMexicoCity());
  const [method, setMethod] = useState<PlatformAccountPaymentMethod>("spei");
  const [satForm, setSatForm] = useState<PlatformSatPaymentFormCode | "">("");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");
  const [reactivate, setReactivate] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [idempotencyKey] = useState(() => crypto.randomUUID());

  const selected = selectedOverride ?? defaultPaymentSelection(rows, invoiceIds, tenantId);
  const selectedRows = rows.filter((r) => selected.has(r.id));
  const confirmingSelected = selectedRows.some(
    (row) => row.collection?.state === "confirming",
  );
  const totalCents = selectedRows.reduce((s, r) => s + dueOf(r), 0);
  const creditCount = selectedRows.filter(
    (r) => r.cfdi?.statusView === "credit_open" || r.cfdi?.statusView === "invoiced_credit",
  ).length;
  const needsSatForm = requiresSatPaymentForm(method);

  // Hasta que el operador lo edita, el monto sigue al total seleccionado.
  const amountShown = amountTouched ? amountText : selectedRows.length > 0 ? formatAmountInput(totalCents) : "";
  const amountCents = parseAmountToCents(amountShown);
  const referenceValue = method === "spei" ? normalizeSpeiKey(reference) : reference.trim();
  const today = todayMexicoCity();

  const errors = {
    selection: selectedRows.length === 0 ? copy.noneSelected : undefined,
    amount:
      amountCents == null
        ? copy.amountInvalid
        : amountCents !== totalCents
          ? copy.amountMismatch(totalCents)
          : undefined,
    paidAt: !paidDate ? copy.paidAtRequired : paidDate > today ? copy.paidAtFuture : undefined,
    reference:
      method === "spei" && !SPEI_TRACKING_KEY_PATTERN.test(referenceValue) ? copy.reference.spei.invalid : undefined,
    satForm: needsSatForm && !satForm ? copy.satPaymentForm.required : undefined,
  };
  const hasErrors = Object.values(errors).some(Boolean);

  // RP3: suscripciones de la selección con acceso suspendido.
  const tenantIds = new Set(selectedRows.map((r) => r.tenantId));
  const suspended = (account?.subscriptions ?? []).filter((s) => tenantIds.has(s.id) && s.accessStatus === "suspended");
  const reactivatable = suspended.filter((s) => canReactivateOnPayment(s));
  const otherSuspended = suspended.filter((s) => !canReactivateOnPayment(s));
  const reactivatableNames = joinProducts([...new Set(reactivatable.map((s) => product(s.productCode).name))]);
  const otherNames = joinProducts([...new Set(otherSuspended.map((s) => product(s.productCode).name))]);
  const users = reactivatable.some((s) => s.activeUsers == null)
    ? null
    : reactivatable.reduce((n, s) => n + (s.activeUsers ?? 0), 0);
  // Si la selección deja de incluir un acceso reactivable, la casilla deja de aplicar.
  const reactivateOn = reactivate && reactivatable.length > 0;

  // Toast de éxito: «Se reactivó el acceso a Tlamx» (producto, como la casilla), no un conteo de suscripciones.
  const reactivatedNames = (ids: readonly string[]) => {
    const subs = (account?.subscriptions ?? []).filter((s) => ids.includes(s.id));
    return subs.length === ids.length ? joinProducts([...new Set(subs.map((s) => product(s.productCode).name))]) : null;
  };

  const mutation = useRecordAccountPayment({
    onSuccess: (result) => {
      toast({
        title: copy.success(result.invoiceIds.length),
        description:
          result.reactivatedTenantIds.length > 0
            ? copy.successReactivated(reactivatedNames(result.reactivatedTenantIds))
            : undefined,
        variant: "success",
      });
      onOpenChange(false);
    },
    onError: (error) => {
      const mapped = mapBackendError(error);
      toast({
        ...(isUnconfirmedRequest(error)
          ? UNCONFIRMED_REQUEST_COPY
          : {
              title: copy.errorTitle,
              description:
                copy.errorsSatForm[mapped.code] ?? copy.errors[mapped.code] ?? mapped.message,
            }),
        variant: "error",
      });
      // Releer los cobros: lo que ya se pagó sale de la lista. Con IDEMPOTENCY_KEY_REUSED la clave de esta
      // apertura NO se regenera (evita un pago doble silencioso): el operador reabre la hoja a propósito.
      if (
        mapped.code === "INVOICE_NOT_OPEN" ||
        mapped.code === "PAYMENT_CONFLICT" ||
        mapped.code === "IDEMPOTENCY_KEY_REUSED"
      ) {
        setSelectedOverride(null);
        void invoicesQuery.refetch();
      }
    },
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (hasErrors || !accountId || amountCents == null) return;
    mutation.mutate({
      accountId,
      payload: {
        invoiceIds: selectedRows.map((r) => r.id),
        amountCents,
        paidAt: paidAtIsoFromDate(paidDate),
        method,
        reference: referenceValue || null,
        notes: notes.trim() || null,
        reactivateAccess: reactivateOn,
        idempotencyKey,
        satPaymentForm: needsSatForm ? (satForm as PlatformSatPaymentFormCode) : null,
      },
    });
  };

  const toggle = (id: string, checked: boolean) => {
    const next = new Set(selected);
    if (checked) next.add(id);
    else next.delete(id);
    setSelectedOverride(next);
  };

  const show = (msg: string | undefined) => (submitted ? msg : undefined);
  const name = account?.displayName ?? accountLabel ?? "";
  const formId = `${uid}-form`;
  const ref = method === "spei" ? copy.reference.spei : copy.reference.other;

  let body: ReactNode;
  if (!accountId) {
    body = (
      <OpsEmptyState
        title={copy.noAccount.title}
        description={copy.noAccount.description}
        panel={false}
        action={
          <OpsButton asChild variant="ghost" size="sm">
            <Link to="/platform/billing/ar" onClick={() => onOpenChange(false)}>
              {copy.noAccount.action}
            </Link>
          </OpsButton>
        }
      />
    );
  } else if (invoicesQuery.isLoading) {
    body = <OpsEmptyState variant="loading" title={copy.loading} panel={false} />;
  } else if (invoicesQuery.isError) {
    body = (
      <OpsEmptyState
        variant="error"
        title={copy.error}
        panel={false}
        action={
          <OpsButton variant="outline" size="sm" onClick={() => void invoicesQuery.refetch()}>
            {copy.retry}
          </OpsButton>
        }
      />
    );
  } else if (rows.length === 0) {
    body = <OpsEmptyState title={copy.empty.title} description={copy.empty.description} panel={false} />;
  } else {
    body = (
      <form id={formId} onSubmit={onSubmit} noValidate className="ops-pay-form" data-testid="ops-register-payment-form">
        {confirmingSelected ? (
          <OpsAlert
            tone="warn"
            title={opsCollectionsCopy.notice.confirmingRegister}
            data-testid="ops-pay-confirming"
          />
        ) : null}

        <fieldset className="ops-pay-fieldset">
          <legend className="ops-label ops-pay-legend">{copy.invoicesLegend}</legend>
          {rows.map((r) => {
            const p = product(r.productCode);
            return (
              <label key={r.id} className="ops-pay-invoice" data-testid="ops-pay-invoice">
                <OpsCheckbox
                  checked={selected.has(r.id)}
                  onChange={(e) => toggle(r.id, e.target.checked)}
                  aria-label={`${r.folio ?? formatPeriodLong(r.periodKey)} · ${p.name}`}
                />
                <span className="ops-pay-invoice-main">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="ops-font-mono ops-pay-folio">{r.folio ?? "—"}</span>
                    <OpsProductChip name={p.name} monogram={p.monogram} />
                  </span>
                  <span className="ops-pay-invoice-meta">
                    {copy.invoiceMeta(formatPeriodLong(r.periodKey), r.daysOverdue, r.dueDate)}
                  </span>
                </span>
                <span className="ops-font-mono ops-pay-invoice-amount">{formatCollectionsCents(dueOf(r))}</span>
              </label>
            );
          })}
          <div className="ops-pay-total">
            <span className="ops-text-muted">{copy.selectedTotal}</span>
            <span className="ops-font-mono font-semibold" data-testid="ops-pay-total">
              {copy.selectedTotalValue(totalCents)}
            </span>
          </div>
          <OpsFieldError fieldId={`${uid}-selection`} message={show(errors.selection)} />
        </fieldset>

        <div className="ops-pay-grid">
          <div className="ops-pay-field">
            <OpsLabel htmlFor={`${uid}-amount`}>{copy.amount}</OpsLabel>
            <OpsInput
              id={`${uid}-amount`}
              className="ops-font-mono"
              inputMode="decimal"
              value={amountShown}
              error={Boolean(show(errors.amount))}
              aria-invalid={Boolean(show(errors.amount))}
              aria-describedby={`${uid}-amount-hint`}
              onChange={(e) => {
                setAmountTouched(true);
                setAmountText(e.target.value);
              }}
            />
            {show(errors.amount) ? (
              <OpsFieldError fieldId={`${uid}-amount`} message={errors.amount} />
            ) : (
              <p id={`${uid}-amount-hint`} className="ops-pay-hint">
                {errors.amount ? copy.amountMismatch(totalCents) : copy.amountMatches}
              </p>
            )}
          </div>
          <div className="ops-pay-field">
            <OpsLabel htmlFor={`${uid}-date`}>{copy.paidAt}</OpsLabel>
            <OpsInput
              id={`${uid}-date`}
              type="date"
              className="ops-font-mono"
              max={today}
              value={paidDate}
              error={Boolean(show(errors.paidAt))}
              aria-invalid={Boolean(show(errors.paidAt))}
              onChange={(e) => setPaidDate(e.target.value)}
            />
            <OpsFieldError fieldId={`${uid}-date`} message={show(errors.paidAt)} />
          </div>
        </div>

        <fieldset className="ops-pay-fieldset">
          <legend className="ops-label ops-pay-legend">{copy.method}</legend>
          <div className="ops-pay-methods">
            {PLATFORM_ACCOUNT_PAYMENT_METHODS.map((m) => (
              <OpsRadio
                key={m}
                name={`${uid}-method`}
                value={m}
                checked={method === m}
                onChange={() => {
                  setMethod(m);
                  if (!requiresSatPaymentForm(m)) setSatForm("");
                }}
                label={copy.methods[m]}
              />
            ))}
          </div>
        </fieldset>

        {needsSatForm ? (
          <div className="space-y-2 rounded-[3px] border border-dashed border-[var(--ops-border-control)] bg-[var(--ops-surface)] p-3">
            <p className="m-0 ops-type-caption ops-text-muted">{copy.satPaymentForm.onlyFor}</p>
            <div className="ops-pay-field">
              <OpsLabel htmlFor={`${uid}-sat`}>{copy.satPaymentForm.label}</OpsLabel>
              <OpsSelect
                value={satForm || undefined}
                onValueChange={(v) => setSatForm(v as PlatformSatPaymentFormCode)}
              >
                <OpsSelectTrigger id={`${uid}-sat`} error={Boolean(show(errors.satForm))}>
                  <OpsSelectValue placeholder="Elige forma SAT" />
                </OpsSelectTrigger>
                <OpsSelectContent>
                  {PLATFORM_SAT_PAYMENT_FORMS.map((f) => (
                    <OpsSelectItem key={f.code} value={f.code}>
                      {f.label}
                    </OpsSelectItem>
                  ))}
                </OpsSelectContent>
              </OpsSelect>
              {show(errors.satForm) ? (
                <OpsFieldError fieldId={`${uid}-sat`} message={errors.satForm} />
              ) : (
                <p className="ops-pay-hint">{copy.satPaymentForm.hint}</p>
              )}
            </div>
          </div>
        ) : null}

        <div className="ops-pay-field">
          <OpsLabel htmlFor={`${uid}-ref`}>
            {ref.label}
            {method !== "spei" ? <span className="ops-pay-optional"> · {copy.reference.optional}</span> : null}
          </OpsLabel>
          <OpsInput
            id={`${uid}-ref`}
            className={method === "spei" ? "ops-font-mono" : undefined}
            placeholder={ref.placeholder}
            value={reference}
            maxLength={method === "spei" ? 40 : 500}
            error={Boolean(show(errors.reference))}
            aria-invalid={Boolean(show(errors.reference))}
            aria-describedby={`${uid}-ref-hint`}
            onChange={(e) => setReference(e.target.value)}
          />
          {show(errors.reference) ? (
            <OpsFieldError fieldId={`${uid}-ref`} message={errors.reference} />
          ) : (
            <p id={`${uid}-ref-hint`} className="ops-pay-hint">
              {ref.hint}
            </p>
          )}
        </div>

        <div className="ops-pay-field">
          <OpsLabel htmlFor={`${uid}-notes`}>
            {copy.notes}
            <span className="ops-pay-optional"> · {copy.notesOptional}</span>
          </OpsLabel>
          <OpsTextarea id={`${uid}-notes`} rows={2} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        <OpsAlert tone="notice" title={copy.consequence.title} data-testid="ops-pay-consequence">
          {copy.consequence.body(selectedRows.length)}
          {copy.consequence.creditComplement(creditCount)}
          {reactivatable.length > 0
            ? reactivateOn
              ? copy.consequence.reactivates(reactivatableNames)
              : copy.consequence.stillSuspended(reactivatableNames)
            : null}
          {otherSuspended.length > 0 ? copy.consequence.otherReason(otherNames) : null}
        </OpsAlert>

        {reactivatable.length > 0 ? (
          <OpsCheckbox
            checked={reactivateOn}
            onChange={(e) => setReactivate(e.target.checked)}
            data-testid="ops-pay-reactivate"
            label={
              <span>
                {copy.reactivate.label(reactivatableNames)}
                <span className="ops-pay-hint block">{copy.reactivate.users(users)}</span>
              </span>
            }
          />
        ) : null}
      </form>
    );
  }

  const canSubmit = Boolean(accountId) && rows.length > 0;

  return (
    <OpsSheet open={open} onOpenChange={onOpenChange}>
      <OpsSheetContent
        className="ops-pay-sheet overflow-y-auto"
        onFocusOutside={(e) => e.preventDefault()}
        onOpenAutoFocus={(e) => {
          // Al abrir, los cobros aún cargan y el primer foco caía en «Cancelar» (anillo visible sin haber
          // usado el teclado). El foco va a la hoja; Tab entra al primer cobro.
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
        data-testid="ops-register-payment-sheet"
      >
        <OpsSheetHeader>
          <OpsSheetTitle className="ops-pay-title">{copy.title}</OpsSheetTitle>
          <OpsSheetDescription>{copy.subtitle(name, account?.rfc ?? null)}</OpsSheetDescription>
        </OpsSheetHeader>
        {body}
        <OpsSheetFooter className="gap-2 sm:justify-end">
          <OpsButton type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {copy.cancel}
          </OpsButton>
          {canSubmit ? (
            <OpsButton
              type="submit"
              form={formId}
              loading={mutation.isPending}
              disabled={mutation.isPending}
              data-testid="ops-pay-submit"
            >
              {mutation.isPending ? copy.submitting : copy.submit(totalCents)}
            </OpsButton>
          ) : null}
        </OpsSheetFooter>
      </OpsSheetContent>
    </OpsSheet>
  );
}
