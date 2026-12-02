/**
 * Datos fiscales del receptor de la cuenta (F8–F9 · artboard DatosFiscalesCuenta).
 */
import { useEffect, useId } from "react";
import { useForm } from "react-hook-form";
import { useToast } from "@shared/hooks";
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

type FormValues = {
  legalName: string;
  rfc: string;
  postalCode: string;
  taxRegime: string;
  cfdiUse: string;
};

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
      cfdiUse: "G03",
    },
  });

  useEffect(() => {
    if (!open) return;
    form.reset({
      legalName: initial?.legalName ?? receiver?.legalName ?? "",
      rfc: initial?.rfc ?? receiver?.rfc ?? "",
      postalCode: initial?.postalCode ?? receiver?.postalCode ?? "",
      taxRegime: initial?.taxRegime ?? receiver?.taxRegime ?? "",
      cfdiUse: initial?.cfdiUse ?? receiver?.cfdiUse ?? "G03",
    });
  }, [open, receiver, initial, form]);

  const mutation = usePutPlatformFiscalReceiver({
    onSuccess: (data) => {
      toast({
        title: data.complete
          ? "Datos fiscales guardados"
          : "Datos guardados · aún incompletos",
        variant: "success",
      });
      onOpenChange(false);
    },
    onError: (error) => {
      const mapped = mapBackendError(error);
      toast({
        title: "No se pudieron guardar los datos",
        description: mapped.message,
        variant: "error",
      });
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    mutation.mutate({
      accountId,
      input: {
        legalName: values.legalName.trim(),
        rfc: values.rfc.trim().toUpperCase(),
        postalCode: values.postalCode.trim(),
        taxRegime: values.taxRegime.trim(),
        cfdiUse: values.cfdiUse.trim() || "G03",
      },
    });
  });

  const waiting = accountQuery.data?.cfdiSummary?.waiting ?? 0;

  return (
    <OpsSheet open={open} onOpenChange={onOpenChange}>
      <OpsSheetContent data-testid="ops-fiscal-receiver-sheet">
        <OpsSheetHeader>
          <OpsSheetTitle>A quién facturamos</OpsSheetTitle>
          <OpsSheetDescription>
            Datos fiscales del receptor de la cuenta. Al guardar, las facturas detenidas por datos
            vuelven a Emitiendo.
          </OpsSheetDescription>
        </OpsSheetHeader>

        {accountQuery.isLoading ? (
          <OpsEmptyState variant="loading" title="Cargando…" panel={false} />
        ) : (
          <form id={`${uid}-form`} onSubmit={onSubmit} className="space-y-3 px-1" noValidate>
            {waiting > 0 ? (
              <OpsAlert tone="warn" title={`${waiting} factura${waiting === 1 ? "" : "s"} esperando`}>
                Se timbran solas en cuanto completes los datos.
              </OpsAlert>
            ) : null}

            <div className="ops-pay-field">
              <OpsLabel htmlFor={`${uid}-name`}>Razón social</OpsLabel>
              <OpsInput id={`${uid}-name`} {...form.register("legalName", { required: "Obligatoria" })} />
              <OpsFieldError fieldId={`${uid}-name`} message={form.formState.errors.legalName?.message} />
            </div>
            <div className="ops-pay-grid">
              <div className="ops-pay-field">
                <OpsLabel htmlFor={`${uid}-rfc`}>RFC</OpsLabel>
                <OpsInput
                  id={`${uid}-rfc`}
                  className="ops-font-mono"
                  {...form.register("rfc", {
                    required: "Obligatorio",
                    minLength: { value: 12, message: "RFC inválido" },
                  })}
                />
                <OpsFieldError fieldId={`${uid}-rfc`} message={form.formState.errors.rfc?.message} />
              </div>
              <div className="ops-pay-field">
                <OpsLabel htmlFor={`${uid}-cp`}>CP fiscal</OpsLabel>
                <OpsInput
                  id={`${uid}-cp`}
                  className="ops-font-mono"
                  {...form.register("postalCode", {
                    required: "Obligatorio",
                    pattern: { value: /^\d{5}$/, message: "5 dígitos" },
                  })}
                />
                <OpsFieldError fieldId={`${uid}-cp`} message={form.formState.errors.postalCode?.message} />
              </div>
            </div>
            <div className="ops-pay-grid">
              <div className="ops-pay-field">
                <OpsLabel htmlFor={`${uid}-regime`}>Régimen fiscal</OpsLabel>
                <OpsInput
                  id={`${uid}-regime`}
                  className="ops-font-mono"
                  placeholder="601"
                  {...form.register("taxRegime", { required: "Obligatorio" })}
                />
                <OpsFieldError fieldId={`${uid}-regime`} message={form.formState.errors.taxRegime?.message} />
              </div>
              <div className="ops-pay-field">
                <OpsLabel htmlFor={`${uid}-use`}>Uso CFDI</OpsLabel>
                <OpsInput
                  id={`${uid}-use`}
                  className="ops-font-mono"
                  {...form.register("cfdiUse")}
                />
              </div>
            </div>
            {receiver?.billingEmail ? (
              <p className="m-0 ops-type-caption ops-text-muted">
                Correo de facturación: {receiver.billingEmail}
              </p>
            ) : (
              <p className="m-0 ops-type-caption ops-text-muted">
                El correo sale del contacto de facturación de la cuenta.
              </p>
            )}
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
