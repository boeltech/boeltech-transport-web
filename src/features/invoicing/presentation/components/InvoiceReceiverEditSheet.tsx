import { useCallback, useEffect, useRef, useState } from "react";
import {
  Controller,
  useForm,
  useWatch,
  type Resolver,
} from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  classifyGenericRfc,
  resolveGenericReceiverDefaults,
  type GenericRfcKind,
} from "@boeltech/cfdi-domain";
import {
  excludedPaymentForms,
  paymentFormOnMethodChange,
} from "@shared/cfdi/paymentTerms";
import { cn } from "@shared/lib/utils/cn";
import { PUBLIC_GENERAL_LEGAL_NAME } from "@shared/cfdi/genericReceiverUx";
import {
  FormaPagoSelect,
  MetodoPagoSelect,
  RegimenFiscalSelect,
  UsoCfdiSelect,
} from "@features/catalogs/presentation/components";
import { Button } from "@shared/ui/button";
import { Checkbox } from "@shared/ui/checkbox";
import { Input } from "@shared/ui/input";
import { Label } from "@shared/ui/label";
import { Separator } from "@shared/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@shared/ui/sheet";
import {
  FormFieldShell,
  FormValidationSummary,
  RHFCatalogField,
  RHFTextField,
  getFieldErrorAriaProps,
} from "@shared/ui/form";
import { collectFieldErrorMessages } from "@shared/utils/formErrors";
import { invoicingCopy } from "../copy/invoicingCopy";
import {
  SUBSTITUTION_SHEET_BODY_CLASS,
  SUBSTITUTION_SHEET_CONTENT_CLASS,
  SUBSTITUTION_SHEET_FOOTER_CLASS,
  SUBSTITUTION_SHEET_HEADER_CLASS,
  SUBSTITUTION_SHEET_PRIMARY_BUTTON_CLASS,
} from "./substitutionSheetLayout";
import {
  invoiceReceiverFormSchema,
  type InvoiceReceiverFormValues,
} from "../validation/invoiceFormSchema";
import { InvoiceDualLabel } from "./InvoiceDualLabel";

const copy = invoicingCopy;
const dual = invoicingCopy.labelDual;
const comprobanteCopy = invoicingCopy.comprobante;
const sheetCopy = invoicingCopy.comprobante.sheet;
const genericCopy = invoicingCopy.genericReceiver;

/** Nombre primero, código como referencia secundaria: el código no aporta a la decisión. */
const CATALOG_DISPLAY_FORMAT = "name-code" as const;

export type InvoiceReceiverApplyMeta = {
  propagateReceiverToClient: boolean;
};

export interface InvoiceReceiverEditSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Valores vigentes del formulario padre. */
  values: InvoiceReceiverFormValues;
  onApply: (
    values: InvoiceReceiverFormValues,
    meta: InvoiceReceiverApplyMeta,
  ) => void;
  /** Se abre desde un envío fallido: muestra los errores de una vez. */
  validateOnOpen?: boolean;
  /** Campo al que llevar el foco al abrir. */
  focusField?: keyof InvoiceReceiverFormValues;
  /** X18 — casilla «Actualizar también la ficha del cliente». */
  showPropagateToClient?: boolean;
  /** Valor inicial de la casilla al abrir. */
  propagateReceiverToClient?: boolean;
  /**
   * PC-4 — lugar de expedición del emisor. Con RFC genérico el CP receptor
   * se fija a este valor (alineado a CfdiBuilder / isGenericRfc).
   */
  issueLocation?: string | null;
}

/**
 * Corrección de los datos fiscales del receptor y las condiciones de cobro.
 * Solo afecta a esta factura salvo casilla X18; el schema es el del alta.
 */
export function InvoiceReceiverEditSheet({
  open,
  onOpenChange,
  values,
  onApply,
  validateOnOpen = false,
  focusField,
  showPropagateToClient = false,
  propagateReceiverToClient = false,
  issueLocation = null,
}: InvoiceReceiverEditSheetProps) {
  const [showSummary, setShowSummary] = useState(false);
  const [propagateToClient, setPropagateToClient] = useState(
    propagateReceiverToClient,
  );

  const form = useForm<InvoiceReceiverFormValues>({
    resolver: zodResolver(
      invoiceReceiverFormSchema,
    ) as Resolver<InvoiceReceiverFormValues>,
    defaultValues: values,
    mode: "onChange",
  });

  const {
    control,
    handleSubmit,
    reset,
    trigger,
    setFocus,
    setValue,
    getValues,
    formState,
  } = form;

  const watchedRfc = useWatch({ control, name: "receiver_rfc" });
  const paymentMethod = useWatch({ control, name: "payment_method" });
  const genericKind = classifyGenericRfc(watchedRfc);
  const appliedGenericKindRef = useRef<GenericRfcKind | null>(null);

  /** Receptor genérico: régimen/uso fijos; CP = lugar expedición (PC-4); razón social sugerida si vacía. */
  const syncGenericReceiver = useCallback(() => {
    const rfc = getValues("receiver_rfc");
    const kind = classifyGenericRfc(rfc);
    const previousKind = appliedGenericKindRef.current;
    appliedGenericKindRef.current = kind;
    const opts = { shouldDirty: true, shouldValidate: true } as const;
    const expedicionCp = issueLocation?.trim() ?? "";

    const defaults = resolveGenericReceiverDefaults(rfc);
    if (kind && defaults) {
      if (getValues("receiver_tax_regime") !== defaults.taxRegime) {
        setValue("receiver_tax_regime", defaults.taxRegime, opts);
      }
      if (getValues("cfdi_usage") !== defaults.cfdiUsage) {
        setValue("cfdi_usage", defaults.cfdiUsage, opts);
      }
      if (
        expedicionCp &&
        getValues("receiver_postal_code") !== expedicionCp
      ) {
        setValue("receiver_postal_code", expedicionCp, opts);
      }
      if (kind === "national" && !getValues("receiver_name")?.trim()) {
        setValue("receiver_name", PUBLIC_GENERAL_LEGAL_NAME, opts);
      }
      return;
    }

    if (previousKind) {
      setValue("receiver_tax_regime", "", opts);
      setValue("cfdi_usage", "", opts);
    }
  }, [getValues, issueLocation, setValue]);

  useEffect(() => {
    if (!open) return;

    reset(values);
    setPropagateToClient(propagateReceiverToClient);
    appliedGenericKindRef.current = null;
    syncGenericReceiver();
    setShowSummary(validateOnOpen);

    let cancelled = false;
    const focusAfterOpen = () => {
      if (cancelled || !focusField) return;
      // Doble rAF: Sheet anima y CatalogSelect monta el trigger antes del foco.
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          if (!cancelled) setFocus(focusField);
        });
      });
    };

    const run = async () => {
      if (validateOnOpen) {
        await trigger(undefined, { shouldFocus: !focusField });
      }
      if (cancelled) return;
      focusAfterOpen();
    };

    void run();
    return () => {
      cancelled = true;
    };
    // Reset controlado por apertura: no re-sincronizar mientras el usuario edita.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    if (
      classifyGenericRfc(getValues("receiver_rfc")) ===
      appliedGenericKindRef.current
    ) {
      return;
    }
    syncGenericReceiver();
  }, [open, genericKind, getValues, syncGenericReceiver]);

  const handleClose = (next: boolean) => {
    if (!next) setShowSummary(false);
    onOpenChange(next);
  };

  const submit = handleSubmit(
    (nextValues) => {
      onApply(nextValues, {
        propagateReceiverToClient: showPropagateToClient
          ? propagateToClient
          : false,
      });
      handleClose(false);
    },
    () => {
      setShowSummary(true);
    },
  );

  const summaryMessages = collectFieldErrorMessages(formState.errors);
  const genericLockedHelp = genericKind
    ? copy.genericReceiver.lockedHelp(genericKind)
    : undefined;

  return (
    <Sheet open={open} onOpenChange={handleClose}>
      <SheetContent className={SUBSTITUTION_SHEET_CONTENT_CLASS} side="right">
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void submit();
          }}
          noValidate
        >
          <SheetHeader className={SUBSTITUTION_SHEET_HEADER_CLASS}>
            <SheetTitle>{sheetCopy.title}</SheetTitle>
            <SheetDescription>{sheetCopy.description}</SheetDescription>
          </SheetHeader>

          <div className={SUBSTITUTION_SHEET_BODY_CLASS}>
            <div className="space-y-4">
              <h3 className="text-sm font-medium">
                {comprobanteCopy.subsectionReceiver}
              </h3>

              <RHFTextField
                control={control}
                name="receiver_name"
                label={copy.label.receiverName}
                placeholder={comprobanteCopy.receiverNamePlaceholder}
                required
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Controller
                  control={control}
                  name="receiver_rfc"
                  render={({ field, fieldState }) => (
                    <FormFieldShell
                      fieldId="receiver_rfc"
                      label={copy.label.rfc}
                      required
                      errorMessage={fieldState.error?.message}
                    >
                      <Input
                        id="receiver_rfc"
                        placeholder={comprobanteCopy.rfcPlaceholder}
                        className="font-mono"
                        autoComplete="off"
                        {...field}
                        onChange={(e) =>
                          field.onChange(e.target.value.toUpperCase())
                        }
                        error={Boolean(fieldState.error)}
                        {...getFieldErrorAriaProps(
                          "receiver_rfc",
                          fieldState.error?.message,
                        )}
                      />
                    </FormFieldShell>
                  )}
                />
                <Controller
                  control={control}
                  name="receiver_postal_code"
                  render={({ field, fieldState }) => (
                    <FormFieldShell
                      fieldId="receiver_postal_code"
                      label={copy.label.postalCode}
                      required
                      description={
                        genericKind
                          ? genericCopy.postalCodeLockedHint
                          : undefined
                      }
                      errorMessage={fieldState.error?.message}
                    >
                      <Input
                        id="receiver_postal_code"
                        placeholder={comprobanteCopy.postalCodePlaceholder}
                        maxLength={5}
                        inputMode="numeric"
                        autoComplete="postal-code"
                        disabled={genericKind != null}
                        className={genericKind ? "font-mono" : undefined}
                        {...field}
                        error={Boolean(fieldState.error)}
                        {...getFieldErrorAriaProps(
                          "receiver_postal_code",
                          fieldState.error?.message,
                        )}
                      />
                    </FormFieldShell>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <RHFCatalogField
                  control={control}
                  name="receiver_tax_regime"
                  label={
                    <InvoiceDualLabel
                      primary={dual.taxRegime}
                      sat={dual.taxRegimeSat}
                    />
                  }
                  description={genericLockedHelp}
                  required
                >
                  {({ field, fieldState, resolvedId, errorMessage }) => (
                    <RegimenFiscalSelect
                      ref={field.ref}
                      triggerId={resolvedId}
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={genericKind != null}
                      placeholder={comprobanteCopy.selectPlaceholder}
                      showCode={false}
                      displayFormat={CATALOG_DISPLAY_FORMAT}
                      error={Boolean(fieldState.error)}
                      {...getFieldErrorAriaProps(resolvedId, errorMessage)}
                    />
                  )}
                </RHFCatalogField>
                <RHFCatalogField
                  control={control}
                  name="cfdi_usage"
                  label={
                    <InvoiceDualLabel
                      primary={dual.cfdiUsage}
                      sat={dual.cfdiUsageSat}
                    />
                  }
                  description={genericLockedHelp}
                  required
                >
                  {({ field, fieldState, resolvedId, errorMessage }) => (
                    <UsoCfdiSelect
                      ref={field.ref}
                      triggerId={resolvedId}
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={genericKind != null}
                      placeholder={comprobanteCopy.selectPlaceholder}
                      showCode={false}
                      displayFormat={CATALOG_DISPLAY_FORMAT}
                      error={Boolean(fieldState.error)}
                      {...getFieldErrorAriaProps(resolvedId, errorMessage)}
                    />
                  )}
                </RHFCatalogField>
              </div>
            </div>

            <Separator />

            <div className="space-y-4">
              <h3 className="text-sm font-medium">
                {comprobanteCopy.subsectionPayment}
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <RHFCatalogField
                  control={control}
                  name="payment_method"
                  label={
                    <InvoiceDualLabel
                      primary={dual.paymentMethod}
                      sat={dual.paymentMethodSat}
                    />
                  }
                  required
                >
                  {({ field, fieldState, resolvedId, errorMessage }) => (
                    <MetodoPagoSelect
                      ref={field.ref}
                      triggerId={resolvedId}
                      value={field.value}
                      onValueChange={(method) => {
                        field.onChange(method);
                        setValue(
                          "payment_form",
                          paymentFormOnMethodChange(
                            method,
                            getValues("payment_form"),
                          ),
                          { shouldDirty: true, shouldValidate: true },
                        );
                      }}
                      placeholder={comprobanteCopy.selectPlaceholder}
                      showCode={false}
                      displayFormat={CATALOG_DISPLAY_FORMAT}
                      error={Boolean(fieldState.error)}
                      {...getFieldErrorAriaProps(resolvedId, errorMessage)}
                    />
                  )}
                </RHFCatalogField>
                <RHFCatalogField
                  control={control}
                  name="payment_form"
                  label={
                    <InvoiceDualLabel
                      primary={dual.paymentForm}
                      sat={dual.paymentFormSat}
                    />
                  }
                  required
                >
                  {({ field, fieldState, resolvedId, errorMessage }) => (
                    <FormaPagoSelect
                      excludeCodes={excludedPaymentForms(paymentMethod)}
                      ref={field.ref}
                      triggerId={resolvedId}
                      value={field.value}
                      onValueChange={field.onChange}
                      placeholder={comprobanteCopy.selectPlaceholder}
                      showCode={false}
                      displayFormat={CATALOG_DISPLAY_FORMAT}
                      error={Boolean(fieldState.error)}
                      {...getFieldErrorAriaProps(resolvedId, errorMessage)}
                    />
                  )}
                </RHFCatalogField>
              </div>
            </div>

            {showPropagateToClient ? (
              <div className="flex items-start gap-3 rounded-md border bg-muted/30 p-3">
                <Checkbox
                  id="invoice_propagate_receiver"
                  checked={propagateToClient}
                  onCheckedChange={(checked) =>
                    setPropagateToClient(checked === true)
                  }
                />
                <div className="space-y-1">
                  <Label
                    htmlFor="invoice_propagate_receiver"
                    className="text-sm font-medium leading-none"
                  >
                    {sheetCopy.propagateLabel}
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    {sheetCopy.propagateHint}
                  </p>
                </div>
              </div>
            ) : null}

            {showSummary && summaryMessages.length > 0 ? (
              <FormValidationSummary
                title={sheetCopy.validationSummary}
                messages={summaryMessages}
              />
            ) : null}
          </div>

          <SheetFooter className={SUBSTITUTION_SHEET_FOOTER_CLASS}>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleClose(false)}
            >
              {sheetCopy.close}
            </Button>
            <Button
              type="submit"
              className={cn(
                SUBSTITUTION_SHEET_PRIMARY_BUTTON_CLASS,
                "shrink-0",
              )}
            >
              {sheetCopy.apply}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
