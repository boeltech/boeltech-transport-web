/**
 * Datos fiscales del receptor de la cuenta (F8–F9 · artboard DatosFiscalesCuenta).
 */
import { useEffect, useId } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useToast } from "@shared/hooks";
import {
  FISCAL_RECEIVER_MISSING_DEFAULT,
  SAAS_DEFAULT_CFDI_USE,
  applyFiscalReceiverIssues,
  cfdiUseOptions,
  fiscalReceiverIssuesToast,
  fiscalRequiredRule,
  formatFiscalCatalogOption,
  mapFiscalReceiverIssues,
  readFiscalReceiverErrorIssues,
  taxRegimeOptionsForRfc,
  useDeferredFieldFocus,
  type FiscalReceiverField,
} from "@shared/saas-cfdi";
import { mapBackendError } from "@shared/utils/errorMapper";
import { usePlatformAccount } from "../../application/hooks/usePlatformAccounts";
import { usePutPlatformFiscalReceiver } from "../../application/hooks/usePlatformSaasCfdi";
import { OpsEmptyState } from "./patterns/OpsEmptyState";
import {
  OpsAlert,
  OpsButton,
  OpsFieldError,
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
} from "./ui";

export interface OpsFiscalReceiverSheetProps {
  accountId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Prefill opcional (alta de cuenta F10). */
  initial?: {
    legalName?: string;
    rfc?: string;
    postalCode?: string;
    taxRegime?: string;
    cfdiUse?: string;
  } | null;
}

type FormValues = Record<FiscalReceiverField, string>;

const FIELD_LABELS: Record<FiscalReceiverField, string> = {
  legalName: "Razón social",
  rfc: "RFC",
  postalCode: "CP fiscal",
  taxRegime: "Régimen fiscal",
  cfdiUse: "Uso CFDI",
  billingEmail: "Correo para recibir facturas",
};

/** Q17 — vacío o solo espacios = «Falta.» (mismo texto que el helper del 422/400). */
const REQUIRED = fiscalRequiredRule(FISCAL_RECEIVER_MISSING_DEFAULT);

/** Al cambiar el RFC, las facturas que sustituyen a otra se detienen o vuelven a salir. */
const substitutesHeldText = (n: number) =>
  n === 1
    ? "Datos guardados. 1 factura sustituta quedó detenida porque cambió el RFC. Ábrela en Cobranza para ver qué hacer."
    : `Datos guardados. ${n} facturas sustitutas quedaron detenidas porque cambió el RFC. Ábrelas en Cobranza para ver qué hacer.`;
const substitutesResumedText = (n: number) =>
  n === 1
    ? "Datos guardados. 1 factura sustituta volvió a la cola. Se timbra solo si la anterior sigue vigente en el SAT."
    : `Datos guardados. ${n} facturas sustitutas volvieron a la cola. Cada una se timbra solo si su factura anterior sigue vigente en el SAT.`;

export function OpsFiscalReceiverSheet({
  accountId,
  open,
  onOpenChange,
  initial = null,
}: OpsFiscalReceiverSheetProps) {
  const { toast } = useToast();
  const uid = useId();
  const accountQuery = usePlatformAccount(open ? accountId : "");
  const receiver = accountQuery.data?.fiscalReceiver ?? null;

  const form = useForm<FormValues>({
    defaultValues: {
      legalName: "",
      rfc: "",
      postalCode: "",
      taxRegime: "",
      cfdiUse: SAAS_DEFAULT_CFDI_USE,
      billingEmail: "",
    },
  });
  const errors = form.formState.errors;
  const rfcValue = useWatch({ control: form.control, name: "rfc" });

  useEffect(() => {
    if (!open) return;
    form.reset({
      legalName: initial?.legalName ?? receiver?.legalName ?? "",
      rfc: initial?.rfc ?? receiver?.rfc ?? "",
      postalCode: initial?.postalCode ?? receiver?.postalCode ?? "",
      taxRegime: initial?.taxRegime ?? receiver?.taxRegime ?? "",
      cfdiUse: initial?.cfdiUse ?? receiver?.cfdiUse ?? SAAS_DEFAULT_CFDI_USE,
      billingEmail: receiver?.billingEmail ?? "",
    });
    // F9 = FS4: los `errors[]` del GET se marcan al abrir.
    if (receiver?.errors?.length) {
      applyFiscalReceiverIssues(
        mapFiscalReceiverIssues({ errors: receiver.errors }),
        form.setError,
      );
    }
  }, [open, receiver, initial, form]);

  const mutation = usePutPlatformFiscalReceiver({
    onSuccess: ({ fiscalReceiver, substitutesHeld, substitutesResumed }) => {
      if (substitutesResumed > 0) {
        toast({ title: substitutesResumedText(substitutesResumed), variant: "success" });
      }
      if (substitutesHeld > 0) {
        toast({ title: substitutesHeldText(substitutesHeld), variant: "warning" });
      }
      if (substitutesHeld === 0 && substitutesResumed === 0) {
        toast({
          title: fiscalReceiver.complete
            ? "Datos fiscales guardados"
            : "Datos guardados · aún incompletos",
          variant: "success",
        });
      }
      onOpenChange(false);
    },
    onError: (error) => {
      // P3 — 422 FISCAL_RECEIVER_INVALID o 400 de zod: error por campo y toast concreto.
      const issues = readFiscalReceiverErrorIssues(error);
      if (issues.length > 0) {
        applyFiscalReceiverIssues(issues, form.setError);
        // VIS P1-2 — foco al primer campo con error cuando termina el envío.
        focusField(issues[0].field);
        toast({
          title: fiscalReceiverIssuesToast(issues, FIELD_LABELS) ?? "No se pudieron guardar los datos",
          variant: "error",
        });
        return;
      }
      const mapped = mapBackendError(error);
      toast({
        title: "No se pudieron guardar los datos",
        description: mapped.message,
        variant: "error",
      });
    },
  });

  const focusField = useDeferredFieldFocus<FiscalReceiverField>(
    form.setFocus,
    mutation.isPending,
  );

  const onSubmit = form.handleSubmit((values) => {
    mutation.mutate({
      accountId,
      input: {
        legalName: values.legalName.trim(),
        rfc: values.rfc.trim().toUpperCase(),
        postalCode: values.postalCode.trim(),
        taxRegime: values.taxRegime.trim(),
        cfdiUse: values.cfdiUse.trim() || SAAS_DEFAULT_CFDI_USE,
        // Solo si se editó: ausente = el API no toca el contacto de facturación.
        ...(form.formState.dirtyFields.billingEmail
          ? { billingEmail: values.billingEmail.trim() || null }
          : {}),
      },
    });
  });

  const waitingReceiver = accountQuery.data?.cfdiSummary?.waitingReceiver ?? 0;

  const a11y = (field: FiscalReceiverField, id: string) => ({
    error: Boolean(errors[field]),
    "aria-invalid": Boolean(errors[field]) || undefined,
    "aria-describedby": errors[field] ? `${id}-error` : undefined,
  });

  return (
    <OpsSheet open={open} onOpenChange={onOpenChange}>
      <OpsSheetContent data-testid="ops-fiscal-receiver-sheet">
        <OpsSheetHeader>
          <OpsSheetTitle>A quién facturamos</OpsSheetTitle>
          <OpsSheetDescription>
            Datos fiscales del receptor de la cuenta. Al guardar, las facturas que esperaban estos
            datos se timbran solas. Las que ya fueron rechazadas siguen en revisión: ábrelas en
            Cobranza y pulsa «Reintentar ahora».
          </OpsSheetDescription>
        </OpsSheetHeader>

        {accountQuery.isLoading ? (
          <OpsEmptyState variant="loading" title="Cargando…" panel={false} />
        ) : (
          <form id={`${uid}-form`} onSubmit={onSubmit} className="space-y-3 px-1" noValidate>
            {waitingReceiver > 0 ? (
              <OpsAlert
                tone="warn"
                title={`${waitingReceiver} factura${waitingReceiver === 1 ? "" : "s"} esperando datos`}
              >
                Se timbran solas en cuanto completes los datos.
              </OpsAlert>
            ) : null}

            <div className="ops-pay-field">
              <OpsLabel htmlFor={`${uid}-name`}>Razón social</OpsLabel>
              <OpsInput
                id={`${uid}-name`}
                {...a11y("legalName", `${uid}-name`)}
                {...form.register("legalName", REQUIRED)}
              />
              <OpsFieldError fieldId={`${uid}-name`} message={errors.legalName?.message} />
            </div>
            <div className="ops-pay-grid">
              <div className="ops-pay-field">
                <OpsLabel htmlFor={`${uid}-rfc`}>RFC</OpsLabel>
                <OpsInput
                  id={`${uid}-rfc`}
                  className="ops-font-mono"
                  {...a11y("rfc", `${uid}-rfc`)}
                  {...form.register("rfc", {
                    ...REQUIRED,
                    minLength: { value: 12, message: "RFC inválido" },
                  })}
                />
                <OpsFieldError fieldId={`${uid}-rfc`} message={errors.rfc?.message} />
              </div>
              <div className="ops-pay-field">
                <OpsLabel htmlFor={`${uid}-cp`}>CP fiscal</OpsLabel>
                <OpsInput
                  id={`${uid}-cp`}
                  className="ops-font-mono"
                  inputMode="numeric"
                  maxLength={5}
                  {...a11y("postalCode", `${uid}-cp`)}
                  {...form.register("postalCode", {
                    ...REQUIRED,
                    pattern: { value: /^\d{5}$/, message: "5 dígitos" },
                  })}
                />
                <OpsFieldError fieldId={`${uid}-cp`} message={errors.postalCode?.message} />
              </div>
            </div>

            {/* Q16 — F9 = FS4: catálogo (régimen filtrado por persona según el RFC). */}
            <div className="ops-pay-field">
              <OpsLabel htmlFor={`${uid}-regime`}>Régimen fiscal</OpsLabel>
              <Controller
                control={form.control}
                name="taxRegime"
                rules={REQUIRED}
                render={({ field }) => (
                  <OpsSelect
                    value={field.value ?? ""}
                    onValueChange={(v) => {
                      // Radix avisa vacío cuando el valor llega antes que sus opciones.
                      if (!v) return;
                      field.onChange(v);
                      form.clearErrors("taxRegime");
                    }}
                  >
                    <OpsSelectTrigger
                      ref={field.ref}
                      id={`${uid}-regime`}
                      onBlur={field.onBlur}
                      {...a11y("taxRegime", `${uid}-regime`)}
                    >
                      <OpsSelectValue placeholder="Elige el de su constancia" />
                    </OpsSelectTrigger>
                    <OpsSelectContent>
                      {taxRegimeOptionsForRfc(rfcValue, field.value).map((o) => (
                        <OpsSelectItem key={o.code} value={o.code}>
                          {formatFiscalCatalogOption(o)}
                        </OpsSelectItem>
                      ))}
                    </OpsSelectContent>
                  </OpsSelect>
                )}
              />
              <OpsFieldError fieldId={`${uid}-regime`} message={errors.taxRegime?.message} />
            </div>
            <div className="ops-pay-field">
              <OpsLabel htmlFor={`${uid}-use`}>Uso CFDI</OpsLabel>
              <Controller
                control={form.control}
                name="cfdiUse"
                rules={REQUIRED}
                render={({ field }) => (
                  <OpsSelect
                    value={field.value || SAAS_DEFAULT_CFDI_USE}
                    onValueChange={(v) => {
                      if (!v) return;
                      field.onChange(v);
                      form.clearErrors("cfdiUse");
                    }}
                  >
                    <OpsSelectTrigger
                      ref={field.ref}
                      id={`${uid}-use`}
                      onBlur={field.onBlur}
                      {...a11y("cfdiUse", `${uid}-use`)}
                    >
                      <OpsSelectValue />
                    </OpsSelectTrigger>
                    <OpsSelectContent>
                      {cfdiUseOptions(field.value).map((o) => (
                        <OpsSelectItem key={o.code} value={o.code}>
                          {formatFiscalCatalogOption(o)}
                        </OpsSelectItem>
                      ))}
                    </OpsSelectContent>
                  </OpsSelect>
                )}
              />
              <OpsFieldError fieldId={`${uid}-use`} message={errors.cfdiUse?.message} />
            </div>
            <div className="ops-pay-field">
              <OpsLabel htmlFor={`${uid}-email`}>Correo para recibir facturas</OpsLabel>
              <OpsInput
                id={`${uid}-email`}
                type="email"
                autoComplete="off"
                {...a11y("billingEmail", `${uid}-email`)}
                {...form.register("billingEmail")}
              />
              <OpsFieldError fieldId={`${uid}-email`} message={errors.billingEmail?.message} />
              <p className="m-0 ops-type-caption ops-text-muted">
                Es el contacto de facturación de la cuenta. Llegan PDF y XML de cada factura, nota de
                crédito y comprobante de pago.
              </p>
            </div>
          </form>
        )}

        <OpsSheetFooter>
          <OpsButton variant="ghost" onClick={() => onOpenChange(false)}>
            Cancelar
          </OpsButton>
          <OpsButton
            type="submit"
            form={`${uid}-form`}
            disabled={mutation.isPending || accountQuery.isLoading}
          >
            {mutation.isPending ? "Guardando…" : "Guardar datos fiscales"}
          </OpsButton>
        </OpsSheetFooter>
      </OpsSheetContent>
    </OpsSheet>
  );
}
