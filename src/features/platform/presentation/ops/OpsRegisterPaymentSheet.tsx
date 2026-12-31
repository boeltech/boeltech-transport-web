import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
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
  useAccountPaymentPreview,
  usePlatformAccountOpenInvoices,
  useRecordAccountPayment,
} from "../../application/hooks/usePlatformCollections";
import { usePlatformAccount } from "../../application/hooks/usePlatformAccounts";
import { readExternalComplement } from "../../application/hooks/usePlatformExternalComplements";
import { readPaymentRejection } from "../../application/paymentRejection";
import {
  isResponsibleName,
  type ExternalComplementPreview,
  type PaymentRejection,
  type RegisteredExternalComplement,
} from "../../domain/externalComplements";
import {
  formatCollectionsCents,
  formatDeadlineDay,
  formatPeriodLong,
  opsCollectionsCopy,
  opsRegisterPaymentCopy as copy,
} from "./opsCollectionsCopy";
import {
  defaultPaymentSelection,
  describeDeposit,
  describeExternalDeposit,
  EXTERNAL_PUE_FORM,
  EXTERNAL_PUE_MONTH,
  formatAmountInput,
  hasCreditInvoice,
  invoiceDueCents as dueOf,
  isInvoicedExternally,
  joinProductNames as joinProducts,
  paidAtIsoFromDate,
  parseAmountToCents,
  todayMexicoCity,
} from "./registerPaymentForm";
import { ExternalComplementNotice, PaymentRegistered, ResponsibleField } from "./OpsRegisterPaymentExternal";
import {
  PaymentRejectionPanel,
  SameDepositQuestion,
  type RejectedCharge,
  type SplitAnswer,
} from "./OpsRegisterPaymentRejection";
import { buildComplementData, satPaymentFormLabel } from "./externalComplementForm";
import { opsExternalComplementCopy } from "./opsExternalComplementCopy";
import { OpsExternalComplementData } from "./OpsExternalComplementData";
import { OpsExternalComplementSheet } from "./OpsExternalComplementSheet";
import { useOpsProductScope } from "./OpsProductScopeProvider";
import { OPS_PRODUCT_FALLBACK } from "./opsNavigation";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import { OpsFolioText } from "./OpsFolioText";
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

const EXTERNAL_CONFIRMATION_REQUIRED = "SAAS_PAYMENT_EXTERNAL_CONFIRMATION_REQUIRED";
const RESPONSIBLE_REQUIRED = "SAAS_PAYMENT_EXTERNAL_RESPONSIBLE_REQUIRED";
const COMPLEMENT_CHANGED = "SAAS_EXTERNAL_COMPLEMENT_CHANGED";
/** Rechazos que siempre van arriba de la hoja. Los demás, solo si tocaron la tarjeta. */
const REJECTION_CODES = new Set(["SAAS_PAYMENT_EXTERNAL_CREDIT_SPLIT", "SAAS_PAYMENT_INVOICE_HELD"]);
const NO_IDS: ReadonlySet<string> = new Set();
const NO_COMPLEMENTS: ExternalComplementPreview[] = [];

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

  // Casillas «no tiene factura a crédito por fuera». Todo se reinicia si cambian los cobros elegidos.
  const selectionKey = selectedRows.map((r) => r.id).sort().join("|");
  const [externalFor, setExternalFor] = useState(selectionKey);
  const [externalConfirmed, setExternalConfirmed] = useState(NO_IDS);
  // Las que pidió la API al registrar o el operador ya tocó: siguen a la vista aunque falle la consulta.
  const [externalKept, setExternalKept] = useState(NO_IDS);
  const [externalSubmitted, setExternalSubmitted] = useState(false);
  if (externalFor !== selectionKey) {
    setExternalFor(selectionKey);
    setExternalConfirmed(NO_IDS);
    setExternalKept(NO_IDS);
    setExternalSubmitted(false);
  }

  const previewQuery = useAccountPaymentPreview(
    accountId,
    {
      invoiceIds: selectedRows.map((r) => r.id),
      paidAt: paidDate ? paidAtIsoFromDate(paidDate) : "",
      method,
      satPaymentForm: needsSatForm ? satForm || null : null,
    },
    open &&
      selectedRows.some((r) => hasCreditInvoice(r) || isInvoicedExternally(r)) &&
      Boolean(paidDate) &&
      paidDate <= today &&
      (!needsSatForm || Boolean(satForm)),
  );
  const externalIds = new Set([
    ...(previewQuery.data?.needsExternalConfirmation.map((c) => c.invoiceId) ?? []),
    ...externalKept,
  ]);
  const externalRows = selectedRows.filter((r) => externalIds.has(r.id));
  const externalMissing = externalRows.filter((r) => !externalConfirmed.has(r.id));
  const externalFieldId = (id: string) => `${uid}-external-${id}`;
  const focusAfterRender = useRef<string | null>(null);
  useEffect(() => {
    if (!focusAfterRender.current) return;
    document.getElementById(focusAfterRender.current)?.focus();
    focusAfterRender.current = null;
  });

  // La respuesta de otra fecha o forma, o que no pedía una casilla que la API sí pide, no describe este pago.
  const preview =
    previewQuery.data &&
    !previewQuery.isPlaceholderData &&
    externalRows.length === previewQuery.data.needsExternalConfirmation.length
      ? previewQuery.data
      : null;
  // ── Complementos que alguien hace a mano ──────────────────────────────────
  const [responsibles, setResponsibles] = useState<Record<string, string>>({});
  const [responsibleSubmitted, setResponsibleSubmitted] = useState(false);
  const responsibleOf = (c: ExternalComplementPreview) => responsibles[c.receiverRfc] ?? c.responsibleName ?? "";
  const responsibleFieldId = (rfc: string) => `${uid}-responsible-${rfc}`;
  const externals = preview?.externalComplements ?? NO_COMPLEMENTS;
  const responsibleMissing = externals.filter((c) => !isResponsibleName(responsibleOf(c)));
  const receivers = new Set([...externals, ...(preview?.complements ?? [])].map((c) => c.receiverRfc));

  const outcome = describeDeposit(selectedRows, preview);
  const externalOutcome = describeExternalDeposit(selectedRows, preview);
  /** Sustituye a la primera frase y a la del complemento. */
  const externalText = () => {
    const text = copy.external.consequence;
    if (!externalOutcome) return null;
    if (externalOutcome.kind === "single") return text.single;
    if (externalOutcome.kind === "cash") return externalOutcome.warned ? text.cashWithWarning : text.cash;
    if (externalOutcome.kind === "perRfc") {
      const responsible = externals[0] ? responsibleOf(externals[0]).trim() : "";
      return isResponsibleName(responsible) ? text.perRfc({ ...externalOutcome, responsible }) : null;
    }
    const { count, cash } = externalOutcome;
    return (
      text.together(selectedRows.length, count) +
      (cash ? text.withCash({ ...cash, totalCents, complementFolios: joinProducts(cash.complementFolios) }) : "")
    );
  };
  const complementText = () => {
    if (selectedRows.length < 2) return copy.consequence.creditComplement(creditCount);
    if (outcome?.kind === "single") {
      return !needsSatForm || satForm === "03" ? copy.consequence.singleComplement(selectedRows.length) : "";
    }
    if (outcome?.kind === "each") return copy.consequence.creditComplement(selectedRows.length);
    if (outcome?.kind === "split") return copy.consequence.splitWithoutInvoice({ totalCents, ...outcome });
    return "";
  };

  // ── Depósito rechazado ────────────────────────────────────────────────────
  // La respuesta a «¿Es el mismo depósito?» vale solo para lo que se rechazó.
  const attemptKey = JSON.stringify([selectionKey, referenceValue, paidDate, method, satForm]);
  const [rejected, setRejected] = useState<{
    rejection: PaymentRejection;
    charges: RejectedCharge[];
    attemptKey: string;
  } | null>(null);
  const [splitAnswer, setSplitAnswer] = useState<SplitAnswer>(null);
  const [splitReason, setSplitReason] = useState("");
  const [splitSubmitted, setSplitSubmitted] = useState(false);
  const [joinResponsible, setJoinResponsible] = useState("");
  const split = rejected?.attemptKey === attemptKey ? rejected.rejection.split : null;
  const splitId = `${uid}-split`;
  const canJoin = split?.reason === "can_join";
  const joining = canJoin && splitAnswer === "same";
  const join = canJoin ? split.complement : null;
  // Todavía no hay registro que diga quién lo hará, y la hoja no lo pregunta más abajo.
  const joinCreates = joining && !join?.id && externals.length === 0;
  const joinAsksName = joinCreates && !join?.responsibleName;
  const splitErrors = {
    answer: canJoin && splitAnswer === null,
    reason: split !== null && splitAnswer === "other" && splitReason.trim() === "",
    responsible: joinAsksName && !isResponsibleName(joinResponsible),
  };
  const joinText = () => {
    if (join?.invoiceCount == null || join.amountCents == null || !join.deadline) return null;
    const responsible = join.responsibleName ?? (joinCreates ? joinResponsible.trim() : "");
    return (
      copy.split.join({
        folios: joinProducts(selectedRows.map((r) => r.folio ?? copy.rejection.noFolio)),
        responsible: join.responsibleAssumed ? null : responsible || null,
        count: join.invoiceCount,
        cents: join.amountCents,
        deadline: join.deadline,
        overdue: join.deadline < today,
      }) + (join.replacedFolio ? copy.split.replaces(join.replacedFolio) : "")
    );
  };

  const [registered, setRegistered] = useState<{
    title: string;
    complements: RegisteredExternalComplement[];
    extra?: string;
  } | null>(null);
  /** La hoja del complemento tapa a esta sin perder lo capturado. */
  const [viewing, setViewing] = useState<string | null>(null);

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

  /** Alguien cambió el complemento al que se suma: trae cómo quedó y conserva la respuesta y lo capturado. */
  const refreshJoin = async (id: string) => {
    const current = await readExternalComplement(id).catch(() => null);
    if (!current) return;
    setRejected((prev) => {
      if (prev?.attemptKey !== attemptKey || prev.rejection.split?.reason !== "can_join") return prev;
      const added = selectedRows.filter((r) => prev.rejection.invoiceIds.includes(r.id));
      const split = {
        reason: "can_join" as const,
        complement: {
          id: current.id,
          expectedVersion: current.version,
          responsibleName: current.responsibleName,
          responsibleAssumed: current.responsibleAssumed,
          invoiceCount: current.invoiceCount + added.length,
          amountCents: added.reduce((sum, r) => sum + dueOf(r), current.amountCents),
          deadline: current.deadline,
          replacedFolio: null,
        },
      };
      return { ...prev, rejection: { ...prev.rejection, split } };
    });
  };

  const mutation = useRecordAccountPayment({
    onSuccess: (result) => {
      const description =
        result.reactivatedTenantIds.length > 0
          ? copy.successReactivated(reactivatedNames(result.reactivatedTenantIds))
          : undefined;
      const complements = result.externalComplements;
      if (complements.length > 0) {
        setRegistered({
          title: complements.some((c) => c.joined) ? copy.external.joined : copy.success(result.invoiceIds.length),
          complements,
          extra: description,
        });
        return;
      }
      toast({ title: copy.success(result.invoiceIds.length), description, variant: "success" });
      onOpenChange(false);
    },
    onError: (error) => {
      const mapped = mapBackendError(error);
      const rejection = readPaymentRejection(error);
      const reject = () => {
        setRejected({
          rejection,
          charges: rows.map((r) => ({ id: r.id, tenantId: r.tenantId, folio: r.folio })),
          attemptKey,
        });
        if (rejected?.attemptKey !== attemptKey || rejected.rejection.split?.reason !== rejection.split?.reason) {
          setSplitAnswer(null);
          setSplitReason("");
        }
        setSplitSubmitted(false);
      };
      if (mapped.code === EXTERNAL_CONFIRMATION_REQUIRED) {
        const asked = mapped.details?.invoice_ids;
        const missing = selectedRows.filter(
          (r) => Array.isArray(asked) && asked.includes(r.id) && !externalConfirmed.has(r.id),
        );
        if (missing.length > 0) {
          setExternalKept(new Set([...externalKept, ...missing.map((r) => r.id)]));
          setExternalSubmitted(true);
          // Si además pausó la tarjeta, el foco va al aviso de arriba.
          if (rejection.pause) reject();
          else focusAfterRender.current = externalFieldId(missing[0]!.id);
          return;
        }
      }
      if (rejection.pause || REJECTION_CODES.has(rejection.code)) {
        reject();
        return;
      }
      if (mapped.code === RESPONSIBLE_REQUIRED) {
        setResponsibleSubmitted(true);
        if (responsibleMissing[0]) {
          focusAfterRender.current = responsibleFieldId(responsibleMissing[0].receiverRfc);
          return;
        }
        // La hoja no supo que hacía falta el nombre: vuelve a consultar para pedirlo.
        void previewQuery.refetch();
      }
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
      const changedId = mapped.details?.external_complement_id;
      if (mapped.code === COMPLEMENT_CHANGED && typeof changedId === "string") void refreshJoin(changedId);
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
    setExternalSubmitted(externalMissing.length > 0);
    setResponsibleSubmitted(responsibleMissing.length > 0);
    setSplitSubmitted(true);
    // En el orden en que se ven.
    const pending = [
      splitErrors.answer ? `${splitId}-same` : null,
      splitErrors.responsible ? `${splitId}-responsible` : null,
      splitErrors.reason ? `${splitId}-reason` : null,
      externalMissing[0] ? externalFieldId(externalMissing[0].id) : null,
      responsibleMissing[0] ? responsibleFieldId(responsibleMissing[0].receiverRfc) : null,
    ].find(Boolean);
    if (pending) {
      if (!hasErrors) focusAfterRender.current = pending;
      return;
    }
    if (hasErrors || !accountId || amountCents == null) return;
    // Con la fecha recién cambiada la respuesta aún es la anterior, pero el responsable de cada RFC no cambia.
    const externalComplements = (previewQuery.data?.externalComplements ?? NO_COMPLEMENTS)
      .filter((c) => isResponsibleName(responsibleOf(c)))
      .map((c) => ({ receiverRfc: c.receiverRfc, responsibleName: responsibleOf(c).trim() }));
    const joinRfc = preview?.complements[0]?.receiverRfc;
    if (joinCreates && joinRfc) {
      externalComplements.push({ receiverRfc: joinRfc, responsibleName: join?.responsibleName ?? joinResponsible.trim() });
    }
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
        ...(externalRows.length > 0 ? { noExternalCreditInvoiceIds: externalRows.map((r) => r.id) } : {}),
        ...(externalComplements.length > 0 ? { externalComplements } : {}),
        ...(joining
          ? { joinExternalComplement: { id: join?.id ?? null, expectedVersion: join?.expectedVersion ?? null } }
          : {}),
        ...(split && splitAnswer === "other" ? { otherDepositReason: splitReason.trim() } : {}),
      },
    });
  };

  const toggle = (id: string, checked: boolean) => {
    const next = new Set(selected);
    if (checked) next.add(id);
    else next.delete(id);
    setSelectedOverride(next);
  };

  /** La API dice por qué pregunta; al pedirlo hasta registrar, se sabe por cómo quedó la factura. */
  const closedWithoutMethod = (r: (typeof rows)[number]) =>
    previewQuery.data?.needsExternalConfirmation.find((c) => c.invoiceId === r.id)?.closedWithoutMethod ??
    isInvoicedExternally(r);

  const toggleExternal = (id: string, checked: boolean) => {
    const next = new Set(externalConfirmed);
    if (checked) next.add(id);
    else next.delete(id);
    setExternalConfirmed(next);
    setExternalKept(new Set([...externalKept, id]));
  };

  const show = (msg: string | undefined) => (submitted ? msg : undefined);
  const name = account?.displayName ?? accountLabel ?? "";
  const formId = `${uid}-form`;
  const ref = method === "spei" ? copy.reference.spei : copy.reference.other;

  /** Los mismos datos de la hoja, para quien hace el complemento. */
  const complementPayment = {
    paidAt: paidDate ? opsExternalComplementCopy.data.withoutTime(formatDeadlineDay(paidDate)) : "",
    form: satPaymentFormLabel(needsSatForm ? satForm : "03"),
    currency: "MXN",
    reference: referenceValue || null,
  };

  let body: ReactNode;
  if (registered) {
    body = <PaymentRegistered {...registered} onView={setViewing} />;
  } else if (!accountId) {
    body = (
      <OpsEmptyState
        title={copy.noAccount.title}
        description={copy.noAccount.description}
        panel={false}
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
        {rejected ? (
          <PaymentRejectionPanel
            rejection={rejected.rejection}
            charges={rejected.charges}
            onLeave={() => onOpenChange(false)}
            onViewComplement={setViewing}
          >
            {split ? (
              <SameDepositQuestion
                id={splitId}
                canJoin={canJoin}
                answer={splitAnswer}
                onAnswer={(answer) => {
                  setSplitAnswer(answer);
                  setSplitSubmitted(false);
                }}
                answerInvalid={splitSubmitted && splitErrors.answer}
                reason={splitReason}
                onReason={setSplitReason}
                reasonInvalid={splitSubmitted && splitErrors.reason}
                joinText={joinText()}
              >
                {joinAsksName ? (
                  <ResponsibleField
                    id={`${splitId}-responsible`}
                    value={joinResponsible}
                    onChange={setJoinResponsible}
                    invalid={splitSubmitted && splitErrors.responsible}
                  />
                ) : null}
              </SameDepositQuestion>
            ) : null}
          </PaymentRejectionPanel>
        ) : null}

        {confirmingSelected && !rejected ? (
          <OpsAlert
            tone="warn"
            title={opsCollectionsCopy.notice.confirmingRegister.title}
            data-testid="ops-pay-confirming"
          >
            {opsCollectionsCopy.notice.confirmingRegister.body}
          </OpsAlert>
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

        {externalRows.map((r) => {
          const id = externalFieldId(r.id);
          const invalid = externalSubmitted && !externalConfirmed.has(r.id);
          return (
            <div key={r.id} data-testid="ops-pay-external">
              {/* Todo el renglón marca la casilla: en celular mide más de 44 px. */}
              <label htmlFor={id} className="flex min-h-11 cursor-pointer items-start gap-2.5">
                <OpsCheckbox
                  id={id}
                  style={{ marginTop: 3, ...(invalid ? { borderColor: "var(--ops-danger)" } : {}) }}
                  checked={externalConfirmed.has(r.id)}
                  onChange={(e) => toggleExternal(r.id, e.target.checked)}
                  aria-labelledby={`${id}-label`}
                  aria-describedby={invalid ? `${id}-hint ${id}-error` : `${id}-hint`}
                  aria-invalid={invalid}
                />
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span id={`${id}-label`} className="ops-label">
                    {copy.externalCheck.label(r.folio)}
                  </span>
                  <span id={`${id}-hint`} className="ops-pay-hint">
                    {closedWithoutMethod(r) ? copy.externalCheck.closedHint : copy.externalCheck.hint}
                  </span>
                </span>
              </label>
              <OpsFieldError
                fieldId={id}
                className="ml-[26px] mt-0.5"
                message={invalid ? copy.externalCheck.error(r.folio) : undefined}
              />
            </div>
          );
        })}

        {externals.map((c) => {
          const typed = responsibles[c.receiverRfc];
          const asking = typed !== undefined || !isResponsibleName(c.responsibleName ?? "");
          return (
            <ExternalComplementNotice
              key={c.receiverRfc}
              fieldId={responsibleFieldId(c.receiverRfc)}
              responsible={responsibleOf(c)}
              asking={asking}
              invalid={responsibleSubmitted && !isResponsibleName(responsibleOf(c))}
              deadline={c.deadline}
              overdue={c.daysLeft !== null && c.daysLeft < 0}
              onChange={(value) => setResponsibles({ ...responsibles, [c.receiverRfc]: value })}
              onAsk={() => {
                setResponsibles({ ...responsibles, [c.receiverRfc]: responsibleOf(c) });
                focusAfterRender.current = responsibleFieldId(c.receiverRfc);
              }}
            >
              {(id) => (
                <OpsExternalComplementData id={id} data={buildComplementData(c, complementPayment, totalCents)} />
              )}
            </ExternalComplementNotice>
          );
        })}

        {externals.length > 0 && receivers.size > 1 ? (
          <OpsAlert tone="warn" title={copy.external.twoRfc.title} data-testid="ops-pay-two-rfc">
            {copy.external.twoRfc.body}
          </OpsAlert>
        ) : null}

        {externalOutcome?.kind === "cash" && preview?.warnings.includes(EXTERNAL_PUE_MONTH) ? (
          <OpsAlert tone="warn" title={copy.external.cashWarning.month.title}>
            {copy.external.cashWarning.month.body(
              preview.pue[0]?.deadline ?? null,
              (preview.pue[0]?.daysLeft ?? 0) < 0,
            )}
          </OpsAlert>
        ) : externalOutcome?.kind === "cash" && preview?.warnings.includes(EXTERNAL_PUE_FORM) ? (
          <OpsAlert tone="warn" title={copy.external.cashWarning.form.title}>
            {copy.external.cashWarning.form.body}
          </OpsAlert>
        ) : null}

        <OpsAlert tone="notice" title={copy.consequence.title} data-testid="ops-pay-consequence">
          <OpsFolioText>{externalText() ?? copy.consequence.body(selectedRows.length) + complementText()}</OpsFolioText>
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

  const canSubmit = Boolean(accountId) && rows.length > 0 && !registered;

  const main = (
    <OpsSheet open={open && viewing === null} onOpenChange={onOpenChange}>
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
            {registered ? copy.close : copy.cancel}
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
  return (
    <>
      {main}
      <OpsExternalComplementSheet
        complementId={viewing}
        canMutate
        onClose={() => {
          setViewing(null);
          // Con el pago registrado ya no hay nada a qué volver.
          if (registered) onOpenChange(false);
        }}
      />
    </>
  );
}
