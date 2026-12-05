import { useEffect, useId, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import {
  legalNameHasSocietaryRegime,
  stripSocietaryRegimeSuffix,
} from "@boeltech/cfdi-domain";
import {
  RegimenFiscalSelect,
  UsoCfdiSelect,
} from "@features/catalogs/presentation";
import { useCompanySettings } from "@features/settings";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { useToast } from "@shared/hooks";
import { cn } from "@shared/lib/utils/cn";
import {
  applyFiscalReceiverIssues,
  fiscalReceiverIssuesToast,
  fiscalRequiredRule,
  isBlankFiscalValue,
  mapFiscalReceiverIssues,
  readFiscalReceiverErrorIssues,
  toFiscalReceiverField,
  useDeferredFieldFocus,
  type FiscalReceiverField,
  type FiscalReceiverFieldIssue,
} from "@shared/saas-cfdi";
import { Button } from "@shared/ui/button";
import { FieldInlineError } from "@shared/ui/form";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import {
  useBillingFiscalReceiver,
  usePutBillingFiscalReceiver,
} from "../../application/hooks/useBilling";
import type { BillingFiscalReceiver } from "../../domain/entities";
import { billingCopy } from "../copy/billingCopy";

export interface BillingFiscalReceiverSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canEdit: boolean;
}

type FormValues = Record<FiscalReceiverField, string>;
type TextField = Exclude<FiscalReceiverField, "taxRegime" | "cfdiUse">;

const copy = billingCopy.fiscalReceiver;
const sheetCopy = copy.sheet;

/** Orden visual (artboard): RFC | CP → Razón social → Régimen → Uso → Correo. */
const FIELDS: readonly FiscalReceiverField[] = [
  "rfc",
  "postalCode",
  "legalName",
  "taxRegime",
  "cfdiUse",
  "billingEmail",
];

const LABELS: Record<FiscalReceiverField, string> = {
  rfc: sheetCopy.fields.rfc,
  postalCode: sheetCopy.fields.postalCode,
  legalName: sheetCopy.fields.legalName,
  taxRegime: sheetCopy.fields.taxRegime,
  cfdiUse: sheetCopy.fields.cfdiUse,
  billingEmail: sheetCopy.fields.billingEmail,
};

const WARNING_TEXT = "text-warning-soft-foreground";
/** VIS P2-2 — el control que falta también lleva borde warning (`.req` del artboard). */
const WARNING_BORDER = "border-warning";

function missingMessage(field: FiscalReceiverField): string {
  return field === "postalCode" ? sheetCopy.missingPostalCode : sheetCopy.missing;
}

function toFormValues(
  receiver: BillingFiscalReceiver | null | undefined,
): FormValues {
  return {
    legalName: receiver?.legalName ?? "",
    rfc: receiver?.rfc ?? "",
    postalCode: receiver?.postalCode ?? "",
    taxRegime: receiver?.taxRegime ?? "",
    cfdiUse: receiver?.cfdiUse?.trim() || "G03",
    billingEmail: receiver?.billingEmail ?? "",
  };
}

/** Datos vacíos o solo espacios en vivo (pie «Faltan N datos» y «Falta.» por campo). */
function emptyFields(values: Partial<FormValues>): FiscalReceiverField[] {
  return FIELDS.filter((f) => isBlankFiscalValue(values[f]));
}

/** Primer campo vacío o con error del GET; null si no hay (foco inicial · VIS P2-4). */
function firstFieldToReview(
  receiver: BillingFiscalReceiver | null | undefined,
): FiscalReceiverField | null {
  if (!receiver) return null;
  const flagged = new Set<FiscalReceiverField>();
  for (const e of receiver.errors ?? []) {
    const f = toFiscalReceiverField(e.field);
    if (f) flagged.add(f);
  }
  for (const f of emptyFields(toFormValues(receiver))) flagged.add(f);
  return FIELDS.find((f) => flagged.has(f)) ?? null;
}

/** VIS P2-3 — con un error el detalle ya está en el campo; con varios, «Revisa N…». */
function issuesToast(issues: readonly FiscalReceiverFieldIssue[]): string {
  if (issues.length === 1) return sheetCopy.reviewOne;
  return (
    fiscalReceiverIssuesToast(issues, LABELS, sheetCopy.reviewMany) ??
    copy.saveError
  );
}

function LabelWithNote({ label, note }: { label: string; note?: string }) {
  return (
    <>
      {label}
      {note ? (
        <span className="font-normal text-muted-foreground"> · {note}</span>
      ) : null}
    </>
  );
}

export function BillingFiscalReceiverSheet({
  open,
  onOpenChange,
  canEdit,
}: BillingFiscalReceiverSheetProps) {
  const uid = useId();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const { success: toastSuccess, error: toastError } = useToast();
  const receiverQuery = useBillingFiscalReceiver({ enabled: open });
  const companyQuery = useCompanySettings({ enabled: open && canEdit });
  const [copiedHint, setCopiedHint] = useState(false);
  const [stripped, setStripped] = useState<{
    original: string;
    removed: string;
  } | null>(null);

  const form = useForm<FormValues>({ defaultValues: toFormValues(null) });
  const values = useWatch({ control: form.control }) as Partial<FormValues>;
  const errors = form.formState.errors;

  // P4 — al abrir: valores del GET y sus `errors[]` marcados por campo.
  useEffect(() => {
    if (!open) return;
    const receiver = receiverQuery.data;
    form.reset(toFormValues(receiver));
    setCopiedHint(false);
    setStripped(null);
    if (receiver?.errors?.length) {
      applyFiscalReceiverIssues(
        mapFiscalReceiverIssues({ errors: receiver.errors }, { missingMessage }),
        form.setError,
      );
    }
  }, [open, receiverQuery.data, form]);

  const mutation = usePutBillingFiscalReceiver({
    onSuccess: () => {
      toastSuccess(copy.saveSuccessComplete);
      onOpenChange(false);
    },
    onError: (error) => {
      // P3 — 422 FISCAL_RECEIVER_INVALID o 400 de zod: error por campo y toast breve.
      const issues = readFiscalReceiverErrorIssues(error, { missingMessage });
      if (issues.length > 0) {
        applyFiscalReceiverIssues(issues, form.setError);
        // VIS P1-2 — los inputs siguen `disabled` mientras `isPending`: el foco va al
        // primer campo con error cuando termina el envío.
        focusField(issues[0].field);
        toastError(issuesToast(issues));
        return;
      }
      toastError(getErrorMessage(error) || copy.saveError);
    },
  });

  const busy = mutation.isPending;
  const focusField = useDeferredFieldFocus<FiscalReceiverField>(form.setFocus, busy);

  const onSubmit = form.handleSubmit(
    (v) => {
      if (!canEdit) return;
      mutation.mutate({
        legalName: v.legalName.trim(),
        rfc: v.rfc.trim().toUpperCase(),
        postalCode: v.postalCode.trim(),
        taxRegime: v.taxRegime.trim(),
        cfdiUse: v.cfdiUse.trim() || "G03",
        billingEmail: v.billingEmail.trim() || null,
      });
    },
    (invalid) => {
      const issues: FiscalReceiverFieldIssue[] = FIELDS.flatMap((field) => {
        const message = invalid[field]?.message;
        return message ? [{ field, kind: "missing" as const, message }] : [];
      });
      toastError(issuesToast(issues));
    },
  );

  const copyFromCompany = () => {
    const company = companyQuery.data;
    if (!company) {
      toastError(copy.copyFromCompanyUnavailable);
      return;
    }
    const postal =
      company.fiscalAddress?.postalCode?.trim() ||
      company.lugarExpedicion?.trim() ||
      company.legacyCompanyAddress?.postalCode?.trim() ||
      "";
    const copiedName = company.legalName?.trim() ?? "";
    const copiedRfc = company.rfc?.trim().toUpperCase() ?? "";
    // P2 / Q15 — la constancia de una persona MORAL separa el régimen societario de la
    // denominación. Una física («MARIA SC») se copia tal cual (decisión 22).
    const removed = legalNameHasSocietaryRegime(copiedName, copiedRfc)
      ? stripSocietaryRegimeSuffix(copiedName)
      : null;
    form.reset({
      legalName: removed?.removed ? removed.name : copiedName,
      rfc: copiedRfc,
      postalCode: postal,
      taxRegime: company.regimenFiscal?.trim() ?? "",
      cfdiUse: form.getValues("cfdiUse") || "G03",
      billingEmail: form.getValues("billingEmail"),
    });
    setStripped(
      removed?.removed ? { original: copiedName, removed: removed.removed } : null,
    );
    setCopiedHint(true);
  };

  const undoStrip = () => {
    if (!stripped) return;
    form.setValue("legalName", stripped.original, { shouldDirty: true });
    form.clearErrors("legalName");
    setStripped(null);
  };

  const disabled = !canEdit || busy;
  const loading = receiverQuery.isLoading;
  // Q19 — GET fallido sin datos: estado de error con reintentar, no un formulario vacío.
  const loadFailed = Boolean(receiverQuery.isError) && !receiverQuery.data;
  const missingNow = canEdit && !loading && !loadFailed ? emptyFields(values) : [];

  /** VIS P2-4 — sin seleccionar el RFC: foco al primer dato a revisar o al título. */
  const onOpenAutoFocus = (event: Event) => {
    event.preventDefault();
    const field = canEdit && !loading ? firstFieldToReview(receiverQuery.data) : null;
    const target = field ? document.getElementById(`${uid}-${field}`) : null;
    (target ?? titleRef.current)?.focus();
  };

  /** Mensaje visible por campo: error (API / submit) o «Falta.» en vivo. */
  const fieldMessage = (
    field: FiscalReceiverField,
  ): { text: string; tone: "danger" | "warning" } | null => {
    const err = errors[field];
    if (err?.message) {
      return {
        text: err.message,
        tone: err.type === "server" ? "danger" : "warning",
      };
    }
    if (missingNow.includes(field)) {
      return { text: missingMessage(field), tone: "warning" };
    }
    return null;
  };

  const legalNameValue = values.legalName ?? "";
  const suffixWarning =
    canEdit &&
    !stripped &&
    !errors.legalName &&
    legalNameHasSocietaryRegime(legalNameValue, values.rfc ?? "")
      ? stripSocietaryRegimeSuffix(legalNameValue).removed
      : null;
  // VIS P2-8 — con aviso o error bajo Razón social, el hint «Sin «SA de CV»…» sobra.
  const showLegalNameHint =
    !stripped && !suffixWarning && !fieldMessage("legalName");

  const inputId = (field: FiscalReceiverField) => `${uid}-${field}`;
  const hintId = (field: FiscalReceiverField) => `${uid}-${field}-hint`;
  const noticeId = `${uid}-legalName-notice`;

  const describedBy = (field: FiscalReceiverField, ...extra: string[]) =>
    [fieldMessage(field) ? `${inputId(field)}-error` : null, ...extra]
      .filter(Boolean)
      .join(" ") || undefined;

  const a11y = (field: FiscalReceiverField, ...extra: string[]) => {
    const message = fieldMessage(field);
    return {
      error: message?.tone === "danger",
      className: message?.tone === "warning" ? WARNING_BORDER : undefined,
      "aria-invalid": Boolean(message),
      "aria-describedby": describedBy(field, ...extra),
    };
  };

  const renderMessage = (field: FiscalReceiverField) => {
    const message = fieldMessage(field);
    if (!message) return null;
    return (
      <FieldInlineError
        fieldId={inputId(field)}
        message={message.text}
        className={message.tone === "warning" ? WARNING_TEXT : undefined}
      />
    );
  };

  const registerText = (field: TextField) =>
    form.register(field, {
      ...fiscalRequiredRule(missingMessage(field)),
      onChange: () => {
        if (form.formState.errors[field]) form.clearErrors(field);
        if (field === "legalName") setStripped(null);
      },
    });

  /** VIS P2-5 — solo lectura: lista de datos, sin instrucciones de captura. */
  const renderReadOnly = () => {
    const receiver = receiverQuery.data;
    const rows: Array<{ field: FiscalReceiverField; label: string; mono?: boolean }> = [
      { field: "rfc", label: sheetCopy.fields.rfc, mono: true },
      { field: "postalCode", label: sheetCopy.fields.postalCode, mono: true },
      { field: "legalName", label: sheetCopy.fields.legalName },
      { field: "taxRegime", label: sheetCopy.fields.taxRegime, mono: true },
      { field: "cfdiUse", label: sheetCopy.fields.cfdiUse, mono: true },
      { field: "billingEmail", label: sheetCopy.fields.billingEmail },
    ];
    const formValues = toFormValues(receiver);
    return (
      <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[13rem_minmax(0,1fr)]">
        {rows.map(({ field, label, mono }) => {
          const value = formValues[field].trim();
          return (
            <div key={field} className="contents">
              <dt className="text-muted-foreground">{label}</dt>
              <dd
                className={cn(
                  "min-w-0 break-words",
                  mono && value ? "font-mono" : undefined,
                  value ? undefined : "text-muted-foreground",
                )}
              >
                {value || sheetCopy.readOnlyEmpty}
              </dd>
            </div>
          );
        })}
      </dl>
    );
  };

  const renderLoadError = () => (
    <div
      className="space-y-3 rounded-lg border border-destructive/40 px-4 py-3"
      role="alert"
      data-testid="fiscal-receiver-load-error"
    >
      <div className="space-y-1">
        <p className="text-sm font-medium">{sheetCopy.loadError}</p>
        <p className="text-sm text-muted-foreground">{sheetCopy.loadErrorHint}</p>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => void receiverQuery.refetch()}
        disabled={receiverQuery.isFetching}
      >
        {sheetCopy.retry}
      </Button>
    </div>
  );

  const renderEditableFields = () => (
    <>
      <section className="space-y-4" aria-labelledby={`${uid}-sec-receiver`}>
        <h3 id={`${uid}-sec-receiver`} className="text-base font-semibold">
          {sheetCopy.sectionReceiver}
        </h3>

        {/* VIS P1-1 — RFC (mono, 12–13) en 10rem; la etiqueta larga de CP cabe en una línea. */}
        <div className="grid gap-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor={inputId("rfc")}>{sheetCopy.fields.rfc}</Label>
            <Input
              id={inputId("rfc")}
              autoComplete="off"
              disabled={disabled}
              {...a11y("rfc")}
              className={cn("font-mono uppercase", a11y("rfc").className)}
              {...registerText("rfc")}
            />
            {renderMessage("rfc")}
          </div>
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor={inputId("postalCode")}>
              <LabelWithNote
                label={sheetCopy.fields.postalCode}
                note={sheetCopy.fields.postalCodeNote}
              />
            </Label>
            <Input
              id={inputId("postalCode")}
              inputMode="numeric"
              maxLength={5}
              placeholder={sheetCopy.placeholders.postalCode}
              disabled={disabled}
              {...a11y("postalCode")}
              className={cn("font-mono", a11y("postalCode").className)}
              {...registerText("postalCode")}
            />
            {renderMessage("postalCode")}
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={inputId("legalName")}>{sheetCopy.fields.legalName}</Label>
          <Input
            id={inputId("legalName")}
            disabled={disabled}
            {...a11y(
              "legalName",
              ...(stripped || suffixWarning ? [noticeId] : []),
              ...(showLegalNameHint ? [hintId("legalName")] : []),
            )}
            {...registerText("legalName")}
          />
          {renderMessage("legalName")}
          {stripped ? (
            <p
              id={noticeId}
              className={`text-xs ${WARNING_TEXT}`}
              role="status"
              data-testid="fiscal-receiver-stripped-notice"
            >
              {sheetCopy.strippedSuffix(stripped.removed)}{" "}
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto p-0 align-baseline text-xs"
                onClick={undoStrip}
              >
                {sheetCopy.undoStrip}
              </Button>
            </p>
          ) : suffixWarning ? (
            <p
              id={noticeId}
              className={`text-xs ${WARNING_TEXT}`}
              data-testid="fiscal-receiver-suffix-warning"
            >
              {sheetCopy.legalNameSuffixWarning(suffixWarning)}
            </p>
          ) : null}
          {showLegalNameHint ? (
            <p id={hintId("legalName")} className="text-xs text-muted-foreground">
              {sheetCopy.hints.legalName}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={inputId("taxRegime")}>{sheetCopy.fields.taxRegime}</Label>
          <Controller
            control={form.control}
            name="taxRegime"
            rules={fiscalRequiredRule(missingMessage("taxRegime"))}
            render={({ field }) => (
              <RegimenFiscalSelect
                ref={field.ref}
                triggerId={inputId("taxRegime")}
                value={field.value || undefined}
                onValueChange={(v) => {
                  field.onChange(v);
                  form.clearErrors("taxRegime");
                }}
                placeholder={sheetCopy.placeholders.taxRegime}
                disabled={disabled}
                {...a11y("taxRegime")}
              />
            )}
          />
          {renderMessage("taxRegime")}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={inputId("cfdiUse")}>
            <LabelWithNote
              label={sheetCopy.fields.cfdiUse}
              note={sheetCopy.fields.cfdiUseNote}
            />
          </Label>
          <Controller
            control={form.control}
            name="cfdiUse"
            rules={fiscalRequiredRule(missingMessage("cfdiUse"))}
            render={({ field }) => (
              <UsoCfdiSelect
                ref={field.ref}
                triggerId={inputId("cfdiUse")}
                value={field.value || undefined}
                onValueChange={(v) => {
                  field.onChange(v);
                  form.clearErrors("cfdiUse");
                }}
                placeholder={sheetCopy.placeholders.cfdiUse}
                disabled={disabled}
                {...a11y("cfdiUse", hintId("cfdiUse"))}
              />
            )}
          />
          {renderMessage("cfdiUse")}
          <p id={hintId("cfdiUse")} className="text-xs text-muted-foreground">
            {sheetCopy.hints.cfdiUse}
          </p>
        </div>
      </section>

      <section className="space-y-4" aria-labelledby={`${uid}-sec-delivery`}>
        <h3 id={`${uid}-sec-delivery`} className="text-base font-semibold">
          {sheetCopy.sectionDelivery}
        </h3>
        <div className="space-y-1.5">
          <Label htmlFor={inputId("billingEmail")}>
            {sheetCopy.fields.billingEmail}
          </Label>
          <Input
            id={inputId("billingEmail")}
            type="email"
            autoComplete="email"
            disabled={disabled}
            {...a11y("billingEmail", hintId("billingEmail"))}
            {...registerText("billingEmail")}
          />
          {renderMessage("billingEmail")}
          <p id={hintId("billingEmail")} className="text-xs text-muted-foreground">
            {sheetCopy.hints.billingEmail}
          </p>
        </div>
      </section>
    </>
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex h-full w-full flex-col gap-0 p-0 sm:max-w-lg"
        data-testid="billing-fiscal-receiver-sheet"
        onOpenAutoFocus={onOpenAutoFocus}
      >
        {/* VIS P2-6 — alineado a la izquierda también en mobile. */}
        <SheetHeader className="shrink-0 space-y-1 border-b px-6 py-5 text-left">
          <p className="text-sm text-muted-foreground">{sheetCopy.eyebrow}</p>
          {/* VIS P2-1 — escala del artboard (24/32 · 700). */}
          <SheetTitle
            ref={titleRef}
            tabIndex={-1}
            className="text-2xl font-bold focus:outline-none"
          >
            {sheetCopy.title}
          </SheetTitle>
          <SheetDescription>{sheetCopy.description}</SheetDescription>
        </SheetHeader>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={onSubmit}
          noValidate
        >
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
            {canEdit && !loadFailed ? (
              <>
                <p className="text-sm text-muted-foreground">{sheetCopy.intro}</p>
                <div className="rounded-lg border px-4 py-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="text-sm font-medium">
                        {copy.copyFromCompanyTitle}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {copy.copyFromCompanyHint}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={copyFromCompany}
                      disabled={companyQuery.isLoading || busy || loading}
                    >
                      {copy.copyFromCompanyCta}
                    </Button>
                  </div>
                  {copiedHint ? (
                    <p className="mt-2 text-xs text-muted-foreground" role="status">
                      {copy.copyFromCompanyDone}
                    </p>
                  ) : null}
                </div>
              </>
            ) : !canEdit ? (
              <p className="text-sm text-muted-foreground">{copy.readOnlyHint}</p>
            ) : null}

            {loading ? (
              <p className="text-sm text-muted-foreground">{copy.loading}</p>
            ) : loadFailed ? (
              renderLoadError()
            ) : canEdit ? (
              renderEditableFields()
            ) : (
              renderReadOnly()
            )}
          </div>

          <SheetFooter className="shrink-0 flex-row items-center justify-between gap-2 border-t px-6 py-4 sm:justify-between sm:space-x-0">
            <p
              className="text-sm text-muted-foreground"
              aria-live="polite"
              data-testid="fiscal-receiver-missing-count"
            >
              {missingNow.length > 0 ? sheetCopy.missingCount(missingNow.length) : null}
            </p>
            <div className="flex gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                {canEdit ? sheetCopy.cancel : sheetCopy.close}
              </Button>
              {canEdit ? (
                <Button type="submit" disabled={busy || loading || loadFailed}>
                  {busy ? sheetCopy.saving : sheetCopy.save}
                </Button>
              ) : null}
            </div>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
