/** Cierra sin timbrar una sustituta detenida: el cobro ya se facturó a mano fuera del sistema. */
import { useEffect, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { useToast } from "@shared/hooks";
import { useMediaQuery } from "@shared/hooks/useMediaQuery";
import {
  useClosePlatformSaasCfdiExternally,
  usePlatformExternalClosePreview,
} from "../../application/hooks/usePlatformSaasCfdi";
import { PLATFORM_SAT_PAYMENT_FORMS } from "../../domain/collections";
import {
  earliestComplementDate,
  externalCloseQuestions,
  isCompleteRfc,
  monthEnd,
  normalizeRfc,
  transferNoticeWarnings,
  type ExistingComplement,
  type PlatformExternalClosePreview,
  type PlatformSaasCfdiCloseExternalInput,
  type PlatformSaasCfdiCloseExternalResult,
  type PpdAfterPayment,
  type PpdAfterPaymentCase,
} from "../../domain/externalClose";
import { closeExternalCopy as copy } from "../copy/closeExternalCopy";
import { closeExternalCfdiSchema, type CloseExternalCfdiFormData } from "../validation";
import {
  describeCloseExternalError,
  isOwnerOnlyError,
  joinFolios,
  type CloseExternalField,
  type CloseExternalFieldError,
} from "./externalCloseErrors";
import { complementTerm, confirmedResponsible } from "./externalCloseNotes";
import { formatCollectionsCents, formatDeadlineDay } from "./opsCollectionsCopy";
import {
  CLOSE_BLOCKED_ID,
  ExistingComplementFields,
  SatCheckNotice,
} from "./OpsExternalCloseComplement";
import {
  ChoiceField,
  ConfirmField,
  FieldHelp,
  ManualComplementFields,
  PpdAfterPaymentFields,
  TextField,
} from "./OpsExternalCloseFields";
import { OPS_PRODUCT_FALLBACK } from "./opsNavigation";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import { OpsRiskSheetShell } from "./patterns/OpsRiskSheetShell";
import { parseAmountToCents, todayMexicoCity } from "./registerPaymentForm";
import {
  OpsAlert,
  OpsButton,
  OpsFieldError,
  OpsLabel,
  OpsSelect,
  OpsSelectContent,
  OpsSelectItem,
  OpsSelectTrigger,
  OpsSelectValue,
  OpsTextarea,
} from "./ui";
import { OpsProductChip } from "./ui/OpsProductChip";
import { useExternalCloseSatCheck } from "./useExternalCloseSatCheck";

const FORM = "ops-close-external-form";
const [TLAMX] = OPS_PRODUCT_FALLBACK;

const EMPTY: CloseExternalCfdiFormData = {
  externalUuid: "",
  issuedOn: "",
  paymentMethod: null,
  receiverRfc: "",
  paymentForm: "",
  ppdCase: null,
  replacedUuid: "",
  replacedIssuedOn: "",
  replacedConfirmed: false,
  conserveConfirmed: false,
  complementAnswer: null,
  complementUuid: "",
  complementIssuedOn: "",
  complementAmount: "",
  complementBy: "",
  complementFiles: "",
  complementConfirmed: false,
  responsibleName: "",
  filesRef: "",
  reason: "",
  satValidConfirmed: false,
  confirmed: false,
};

/** Como se ven: el foco va al primer campo con error. */
const FIELD_ORDER = Object.keys(EMPTY) as CloseExternalField[];

const NOT_LOADED: Pick<PlatformExternalClosePreview, "charge" | "depositGroups"> = {
  charge: { status: "", amountCents: 0, amountDueCents: 0, paidOn: null },
  depositGroups: [],
};

type Questions = ReturnType<typeof externalCloseQuestions>;

/** Campos que solo se preguntan a veces. */
const ASKED_ONLY_IF: Partial<Record<CloseExternalField, (asked: Questions) => boolean>> = {
  receiverRfc: (asked) => asked.ppd,
  paymentForm: (asked) => asked.paymentForm,
  ppdCase: (asked) => asked.afterPayment,
  replacedUuid: (asked) => asked.replacedPue,
  replacedIssuedOn: (asked) => asked.replacedPue,
  replacedConfirmed: (asked) => asked.replacedPue,
  conserveConfirmed: (asked) => asked.conserve,
  complementAnswer: (asked) => asked.complement !== null,
  complementUuid: (asked) => asked.complementDone,
  complementIssuedOn: (asked) => asked.complementDone,
  complementAmount: (asked) => asked.complementDone && asked.complement?.kind === "coexists",
  complementBy: (asked) => asked.complementDone,
  complementFiles: (asked) => asked.complementDone,
  complementConfirmed: (asked) => asked.complementDone,
  responsibleName: (asked) => asked.responsible,
};
const isAsked = (name: CloseExternalField, asked: Questions) => ASKED_ONLY_IF[name]?.(asked) ?? true;
/** Al responder que no se ha hecho se oculta, pero se conserva por si cambia la respuesta. */
const isKept = (name: CloseExternalField, asked: Questions) =>
  isAsked(name, { ...asked, complementDone: asked.complement !== null });

function ppdAfterPayment(values: CloseExternalCfdiFormData): PpdAfterPayment | null {
  switch (values.ppdCase as PpdAfterPaymentCase | null) {
    case "replaces_unpaid_pue":
      return {
        case: "replaces_unpaid_pue",
        replacedPueUuid: values.replacedUuid,
        replacedPueIssuedOn: values.replacedIssuedOn,
      };
    case "other":
      return { case: "other" };
    case "issued_before_payment":
      return { case: "issued_before_payment" };
    case null:
      return null;
  }
}

function existingComplement(
  values: CloseExternalCfdiFormData,
  { complement, complementDone }: Questions,
): ExistingComplement | null {
  if (!complement) return null;
  const { cfdiId: oursCfdiId } = complement.ours;
  if (!complementDone) return { answer: "not_done", oursCfdiId };
  return {
    answer: "done",
    oursCfdiId,
    uuid: values.complementUuid,
    issuedOn: values.complementIssuedOn,
    ...(complement.kind === "coexists"
      ? { amountCents: parseAmountToCents(values.complementAmount) ?? 0 }
      : {}),
    issuedByName: values.complementBy,
    filesLocation: values.complementFiles,
  };
}

function toInput(
  values: CloseExternalCfdiFormData,
  asked: Questions,
  issuerRfc: string,
  notice: PlatformExternalClosePreview["transferNotice"],
): PlatformSaasCfdiCloseExternalInput {
  const existing = existingComplement(values, asked);
  const common = {
    externalUuid: values.externalUuid,
    issuedOn: values.issuedOn,
    confirmedIssuerRfc: issuerRfc,
    filesRef: values.filesRef,
    reason: values.reason,
    ...(notice === undefined
      ? {}
      : {
          transferNotice: notice && {
            id: notice.id,
            version: notice.version,
            status: notice.status,
          },
        }),
  };
  return asked.ppd
    ? {
        ...common,
        paymentMethod: "PPD",
        receiverRfc: values.receiverRfc,
        responsibleName: asked.responsible ? values.responsibleName : null,
        ppdAfterPayment: asked.afterPayment ? ppdAfterPayment(values) : null,
        ...(existing ? { existingComplement: existing } : {}),
      }
    : { ...common, paymentMethod: "PUE", paymentForm: values.paymentForm };
}

/** Lo que sigue después de cerrar. */
function closedDescription(
  input: PlatformSaasCfdiCloseExternalInput,
  result: PlatformSaasCfdiCloseExternalResult,
  { paid, complement: existing, complementDone }: Questions,
): string {
  const { externalComplement: complement, creditNotesDiscarded } = result;
  const parts: string[] = [];
  if (existing && complementDone) {
    parts.push(copy.closedWithComplement[existing.kind]);
  } else if (complement) {
    parts.push(
      copy.closedPaid(
        confirmedResponsible(complement),
        complementTerm(complement.deadline, complement.daysLeft),
      ),
      ...result.cancelledComplementUuids.map((uuid) => copy.complementCancelled(uuid)),
    );
  } else if (!paid) {
    parts.push(copy.closedUnpaid(input.paymentMethod === "PPD" ? input.responsibleName : null));
  }
  if (creditNotesDiscarded > 0) parts.push(copy.creditNotesDiscarded(creditNotesDiscarded));
  return parts.join(" ");
}

/** Año de la anterior o, si coincide, del pago, cuando no es el de la otra factura. */
function yearCrossing(
  issuedOn: string,
  { originalIssuedOn }: PlatformExternalClosePreview,
  paidOn: string | null,
  today: string,
): string | null {
  // El año se escribe cifra por cifra.
  if (issuedOn < "2000" || issuedOn > today) return null;
  const issueYear = issuedOn.slice(0, 4);
  const [originalYear, paymentYear] = [originalIssuedOn, paidOn].map((day) => day?.slice(0, 4));
  if (originalYear && originalYear !== issueYear) {
    return copy.yearCrossing("original", originalYear, issueYear);
  }
  return paymentYear && paymentYear !== issueYear
    ? copy.yearCrossing("payment", paymentYear, issueYear)
    : null;
}

export interface OpsCloseExternalCfdiSheetProps {
  cfdiId: string;
  /** Folio de cobro. */
  folio: string | null;
  accountName: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Cada apertura empieza vacía y vuelve a leer sus datos. */
export function OpsCloseExternalCfdiSheet({ open, ...props }: OpsCloseExternalCfdiSheetProps) {
  return open ? <CloseExternalSheet {...props} /> : null;
}

function CloseExternalSheet({
  cfdiId,
  folio,
  accountName,
  onOpenChange,
}: Omit<OpsCloseExternalCfdiSheetProps, "open">) {
  const { toast } = useToast();
  const stacked = useMediaQuery("(max-width: 639px)");
  const query = usePlatformExternalClosePreview(cfdiId);
  const preview = query.data;
  const issuerRfc = preview?.originalIssuerRfc ?? null;
  const today = todayMexicoCity();
  const [alert, setAlert] = useState<string[] | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CloseExternalFieldError[] | null>(null);
  const topRef = useRef<HTMLDivElement>(null);
  // `isSubmitting` llega un render tarde: el segundo clic no debe enviar otra vez.
  const submitting = useRef(false);
  const close = useClosePlatformSaasCfdiExternally();
  const form = useForm<CloseExternalCfdiFormData>({
    resolver: zodResolver(closeExternalCfdiSchema(preview ?? NOT_LOADED, today)),
    defaultValues: EMPTY,
  });
  const { errors, isSubmitting } = form.formState;
  // Se registran en el orden en que se ven: el foco va al primer error.
  for (const name of FIELD_ORDER) form.register(name);

  const [
    issuedOn,
    paymentMethod,
    receiverRfc,
    ppdCase,
    paymentForm,
    complementAnswer,
    complementAmount,
  ] = form.watch([
    "issuedOn",
    "paymentMethod",
    "receiverRfc",
    "ppdCase",
    "paymentForm",
    "complementAnswer",
    "complementAmount",
  ]);
  const asked = externalCloseQuestions(
    { issuedOn, paymentMethod, receiverRfc, ppdCase, complementAnswer },
    preview ?? NOT_LOADED,
  );
  const { complement } = asked;
  const satCheck = useExternalCloseSatCheck(cfdiId, asked.checkSatRfc);
  const onHold = satCheck?.status === "checking" || satCheck?.status === "in_process";
  const canSubmit = Boolean(issuerRfc) && !onHold && !asked.blocked;

  // El primer control queda a media hoja: sin esto se abriría pasados los avisos.
  useEffect(() => {
    const timer = setTimeout(() =>
      topRef.current?.closest<HTMLElement>('[role="dialog"]')?.focus(),
    );
    return () => clearTimeout(timer);
  }, []);

  // El botón está al pie: el foco sube al error para que se vea y se anuncie.
  useEffect(() => {
    if (alert) topRef.current?.focus();
  }, [alert]);

  // Lo que ya no se pregunta se borra: no se envía ni reaparece.
  const notAsked = FIELD_ORDER.filter((name) => !isAsked(name, asked)).join();
  const discarded = FIELD_ORDER.filter((name) => !isKept(name, asked)).join();
  const staleCase = ppdCase === "issued_before_payment" && !asked.sameDay;
  useEffect(() => {
    const toNames = (list: string) => (list ? (list.split(",") as CloseExternalField[]) : []);
    const names = toNames(discarded);
    if (staleCase) names.push("ppdCase");
    for (const name of names) {
      if (form.getValues(name) !== EMPTY[name]) form.setValue(name, EMPTY[name]);
    }
    const hidden = [...toNames(notAsked), ...names];
    if (hidden.length > 0) form.clearErrors(hidden);
  }, [notAsked, discarded, staleCase, form]);

  // Con otro complemento, o si ya se canceló, se pregunta y se revisa otra cosa.
  const complementKey = complement ? `${complement.kind}:${complement.ours.cfdiId}` : null;
  const shownComplement = useRef(complementKey);
  useEffect(() => {
    if (shownComplement.current !== complementKey) {
      form.setValue("complementAnswer", null);
      form.setValue("complementConfirmed", false);
    }
    shownComplement.current = complementKey;
  }, [complementKey, form]);

  // Lo comprobado fue contra otro emisor.
  const shownIssuer = useRef(issuerRfc);
  useEffect(() => {
    if (shownIssuer.current !== issuerRfc) form.setValue("satValidConfirmed", false);
    shownIssuer.current = issuerRfc;
  }, [issuerRfc, form]);

  // Tras releer, el campo puede tardar un render en aparecer.
  const shownErrors = useRef(fieldErrors);
  useEffect(() => {
    if (!fieldErrors || shownErrors.current === fieldErrors) return;
    if (notAsked.split(",").includes(fieldErrors[0].name)) return;
    shownErrors.current = fieldErrors;
    for (const { name, message, type = "server" } of fieldErrors) {
      form.setError(name, { type, message });
    }
    form.setFocus(fieldErrors[0].name);
  }, [fieldErrors, notAsked, form]);

  const showFailure = async (error: unknown, values: CloseExternalCfdiFormData) => {
    const failure = describeCloseExternalError(error, {
      afterPayment: asked.afterPayment,
      paidOn: asked.paidOn,
      earliestComplement: earliestComplementDate(asked, values.issuedOn, today),
    });
    if (failure.dropPpdCase) form.setValue("ppdCase", null);
    if (failure.dropAnswer) form.setValue("complementAnswer", null);
    const current = failure.reread ? ((await query.refetch()).data ?? preview) : preview;
    const askedNow = externalCloseQuestions(values, current ?? NOT_LOADED);
    const fields = (failure.fields ?? [])
      .filter(({ name }) => isAsked(name, askedNow))
      .sort((a, b) => FIELD_ORDER.indexOf(a.name) - FIELD_ORDER.indexOf(b.name));
    if (fields.length > 0) setFieldErrors(fields);
    else {
      const alertNow = askedNow.complement ? (failure.alertIfAsked ?? failure.alert) : failure.alert;
      setAlert(alertNow ?? [getErrorMessage(error)]);
    }
  };

  const onSubmit = form.handleSubmit(async (values) => {
    if (submitting.current || !issuerRfc) return;
    submitting.current = true;
    setAlert(null);
    try {
      const input = toInput(values, asked, issuerRfc, preview?.transferNotice);
      const result = await close.mutateAsync({ cfdiId, input });
      const description = closedDescription(input, result, asked);
      toast({
        title: copy.success,
        variant: "success",
        ...(description
          ? { description, duration: description.length > 200 ? 20_000 : 12_000 }
          : {}),
      });
      onOpenChange(false);
    } catch (error) {
      await showFailure(error, values);
    } finally {
      submitting.current = false;
    }
  });

  const cancelButton = (
    <OpsButton
      key="cancel"
      variant="ghost"
      onClick={() => onOpenChange(false)}
      disabled={isSubmitting}
    >
      {copy.cancel}
    </OpsButton>
  );
  const submitButton = (
    <OpsButton
      key="submit"
      type="submit"
      form={FORM}
      variant="danger"
      disabled={!canSubmit}
      aria-describedby={
        asked.blocked || satCheck?.status === "in_process" ? CLOSE_BLOCKED_ID : undefined
      }
      loading={isSubmitting}
    >
      {isSubmitting ? copy.submitting : copy.submit}
    </OpsButton>
  );
  const [titleStart, titleEnd] = folio ? copy.title(folio).split(folio) : [copy.title(null), ""];
  const summary = [
    accountName,
    preview ? copy.charge[asked.paid ? "paid" : "unpaid"] : null,
    preview ? formatCollectionsCents(preview.charge.amountCents) : null,
  ].filter(Boolean);
  const formLabel = PLATFORM_SAT_PAYMENT_FORMS.find((f) => f.code === paymentForm)?.label;
  const transfer = transferNoticeWarnings(
    { issuedOn, paymentMethod, paymentForm },
    preview ?? NOT_LOADED,
    today,
  );
  const { inReview } = transfer;
  /** De contado y sin pagar: hasta cuándo sirve, o si el dinero avisado entró a tiempo. */
  const cashNotice =
    asked.paid || !formLabel
      ? null
      : transfer.inMonth
        ? copy.payInMonth(formatDeadlineDay(monthEnd(issuedOn)), formLabel)
        : transfer.paidInItsMonth && inReview
          ? copy.transferInItsMonth(
              formatDeadlineDay(inReview.paidOn),
              formatDeadlineDay(monthEnd(issuedOn)),
            )
          : null;
  // Ese rechazo dice lo contrario de «Puedes cerrar».
  const rejectedByMonth = alert?.[0] === copy.errors.pueMonthEnded;
  const years = preview ? yearCrossing(issuedOn, preview, asked.paidOn, today) : null;
  const rfc = normalizeRfc(receiverRfc);
  const otherRfc =
    asked.ppd && preview?.accountRfc && isCompleteRfc(rfc) && rfc !== preview.accountRfc
      ? preview.accountRfc
      : null;

  return (
    <OpsRiskSheetShell
      open
      onOpenChange={(next) => {
        // Cerrarla a medio envío escondería el resultado.
        if (!next && isSubmitting) return;
        onOpenChange(next);
      }}
      title={
        <>
          {titleStart}
          {folio ? <span className="whitespace-nowrap">{folio}</span> : null}
          {titleEnd}
        </>
      }
      titleClassName="ops-pay-title"
      description={
        <span className="flex flex-wrap items-center gap-2">
          <span>{summary.join(" · ")}</span>
          <OpsProductChip name={TLAMX.name} monogram={TLAMX.monogram} />
        </span>
      }
      contentClassName="ops-release-sheet"
      testId="ops-close-external-sheet"
      footer={
        // El tabulador sigue el orden que se ve, también en móvil.
        <div className="flex w-full flex-col gap-2 sm:flex-row sm:justify-end">
          {stacked ? [submitButton, cancelButton] : [cancelButton, submitButton]}
        </div>
      }
    >
      <div ref={topRef} tabIndex={-1} className="outline-none empty:hidden">
        {alert ? (
          <OpsAlert tone="danger">
            {alert.map((paragraph, index) => (
              <p key={paragraph} className={index > 0 ? "m-0 mt-2 break-words" : "m-0 break-words"}>
                {paragraph}
              </p>
            ))}
          </OpsAlert>
        ) : null}
      </div>

      {!preview ? (
        query.isError && isOwnerOnlyError(query.error) ? (
          <OpsAlert tone="danger">{copy.errors.ownerOnly}</OpsAlert>
        ) : query.isError ? (
          <OpsEmptyState
            variant="error"
            title={copy.loadError}
            description={copy.loadErrorHelp}
            panel={false}
            action={
              <OpsButton variant="outline" size="sm" onClick={() => void query.refetch()}>
                {copy.retry}
              </OpsButton>
            }
          />
        ) : (
          <OpsEmptyState variant="loading" title={copy.loading} panel={false} />
        )
      ) : !issuerRfc ? (
        <OpsAlert tone="danger">{copy.errors.issuerUnreadable}</OpsAlert>
      ) : (
        <form
          id={FORM}
          onSubmit={canSubmit ? onSubmit : (event) => event.preventDefault()}
          // Con textos de varios renglones, el control va junto al primero.
          className="space-y-4 [&_.ops-check-field]:min-h-11 [&_.ops-check-field]:items-start! [&_.ops-check-field]:py-2.5 sm:[&_.ops-check-field]:min-h-0 sm:[&_.ops-check-field]:py-0 [&_.ops-checkbox]:mt-0.5! [&_.ops-radio]:mt-0.5!"
          noValidate
        >
          <div className="flex flex-col gap-1.5">
            <p className="ops-label m-0">{copy.changesLabel}</p>
            <ul className="m-0 list-none space-y-1.5 p-0">
              {copy.changes(asked.paid).map((line) => (
                <li key={line} className="flex gap-2 text-[14px]">
                  <span className="shrink-0" aria-hidden>
                    →
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="ops-label m-0">{copy.keepsLabel}</p>
            <ul className="m-0 list-none space-y-1 p-0">
              {copy.keeps(asked.paid).map((line) => (
                <li key={line} className="flex gap-2 text-[13px] ops-text-muted">
                  <span className="shrink-0" aria-hidden>
                    ·
                  </span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>

          <OpsAlert tone="danger" title={copy.irreversibleTitle}>
            {copy.irreversibleText}
          </OpsAlert>
          {inReview && !rejectedByMonth ? (
            <OpsAlert tone="warn">
              {copy.transferInReview(
                formatDeadlineDay(inReview.paidOn),
                formatCollectionsCents(inReview.amountCents),
              )}
            </OpsAlert>
          ) : null}

          <TextField
            field={form.register("externalUuid")}
            label={copy.uuid}
            error={errors.externalUuid?.message}
            className="ops-font-mono"
          />
          <TextField
            field={form.register("issuedOn")}
            type="date"
            max={today}
            label={copy.issuedOn}
            help={copy.issuedOnHelp}
            error={errors.issuedOn?.message}
            className="ops-font-mono sm:max-w-[234px]"
          />

          {/* Lo que aparece según las respuestas se anuncia sin mover el foco. */}
          <div aria-live="polite" aria-relevant="additions" className="space-y-4">
            <ChoiceField
              field={form.register("paymentMethod")}
              label={copy.method}
              help={copy.methodHelp}
              options={copy.methods}
              error={errors.paymentMethod?.message}
            />
            {asked.ppd ? (
              <TextField
                field={form.register("receiverRfc")}
                label={copy.receiverRfc}
                help={copy.receiverRfcHelp}
                error={errors.receiverRfc?.message}
                className="ops-font-mono sm:max-w-[234px]"
                autoCapitalize="characters"
              />
            ) : null}
            {otherRfc ? <OpsAlert tone="warn">{copy.otherRfc(otherRfc)}</OpsAlert> : null}
            {transfer.creditAfter && inReview ? (
              <OpsAlert tone="warn">
                {copy.transferBeforeCredit(
                  formatDeadlineDay(inReview.paidOn),
                  issuedOn === inReview.paidOn,
                )}
              </OpsAlert>
            ) : null}
            {asked.paymentForm ? (
              <div className="flex flex-col gap-1.5">
                <OpsLabel htmlFor="ops-external-paymentForm">{copy.paymentForm}</OpsLabel>
                <Controller
                  control={form.control}
                  name="paymentForm"
                  render={({ field }) => (
                    <OpsSelect value={field.value} onValueChange={field.onChange}>
                      <OpsSelectTrigger
                        ref={field.ref}
                        id="ops-external-paymentForm"
                        onBlur={field.onBlur}
                        error={Boolean(errors.paymentForm)}
                        aria-invalid={Boolean(errors.paymentForm)}
                        aria-describedby={
                          errors.paymentForm
                            ? "ops-external-paymentForm-help ops-external-paymentForm-error"
                            : "ops-external-paymentForm-help"
                        }
                      >
                        <OpsSelectValue placeholder={copy.paymentFormPlaceholder} />
                      </OpsSelectTrigger>
                      <OpsSelectContent>
                        {PLATFORM_SAT_PAYMENT_FORMS.map((option) => (
                          <OpsSelectItem key={option.code} value={option.code}>
                            {option.label}
                          </OpsSelectItem>
                        ))}
                      </OpsSelectContent>
                    </OpsSelect>
                  )}
                />
                <FieldHelp id="ops-external-paymentForm">{copy.paymentFormHelp}</FieldHelp>
                <OpsFieldError
                  fieldId="ops-external-paymentForm"
                  message={errors.paymentForm?.message}
                />
              </div>
            ) : null}
            {cashNotice ? (
              <OpsAlert tone="warn">
                <p className="m-0">{cashNotice}</p>
                <p className="m-0 mt-2">{copy.notCharged(transfer.notice?.status ?? null)}</p>
              </OpsAlert>
            ) : null}
            {transfer.otherForm && formLabel ? (
              <OpsAlert tone="warn">{copy.transferOtherForm(formLabel)}</OpsAlert>
            ) : null}
            <PpdAfterPaymentFields
              asked={asked}
              register={form.register}
              errors={errors}
              today={today}
            />
            {satCheck ? (
              <SatCheckNotice check={satCheck} oursUuid={asked.oursUuid ?? ""} preview={preview} />
            ) : null}
            {complement && !onHold ? (
              <ExistingComplementFields
                complement={complement}
                asked={asked}
                preview={preview}
                register={form.register}
                errors={errors}
                amount={complementAmount}
                today={today}
              />
            ) : null}
            <ManualComplementFields
              asked={asked}
              preview={preview}
              register={form.register}
              errors={errors}
              folios={joinFolios(preview.possibleSameDepositFolios)}
              onHold={onHold}
            />
            {years ? <OpsAlert tone="warn">{years}</OpsAlert> : null}
          </div>

          <TextField
            field={form.register("filesRef")}
            label={copy.files}
            help={copy.filesHelp(asked.replacedPue)}
            error={errors.filesRef?.message}
          />

          <div className="flex flex-col gap-1.5">
            <OpsLabel htmlFor="ops-external-reason">
              {copy.reason}{" "}
              <span className="font-normal ops-text-muted">· {copy.reasonAuditHint}</span>
            </OpsLabel>
            <OpsTextarea
              id="ops-external-reason"
              rows={2}
              {...form.register("reason")}
              error={Boolean(errors.reason)}
              aria-invalid={Boolean(errors.reason)}
              aria-describedby={errors.reason ? "ops-external-reason-error" : undefined}
            />
            <OpsFieldError fieldId="ops-external-reason" message={errors.reason?.message} />
          </div>

          <div className="space-y-2.5">
            <ConfirmField
              field={form.register("satValidConfirmed")}
              label={copy.satCheck(issuerRfc)}
              help={copy.satCheckHelp}
              error={errors.satValidConfirmed?.message}
            />
            <ConfirmField
              field={form.register("confirmed")}
              label={copy.confirmCheck}
              error={errors.confirmed?.message}
            />
          </div>
        </form>
      )}
    </OpsRiskSheetShell>
  );
}
