import { useEffect, useId, useState } from "react";
import { useForm } from "react-hook-form";
import { useCompanySettings } from "@features/settings";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { useToast } from "@shared/hooks";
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

type FormValues = {
  legalName: string;
  rfc: string;
  postalCode: string;
  taxRegime: string;
  cfdiUse: string;
};

function toFormValues(receiver: BillingFiscalReceiver | null | undefined): FormValues {
  return {
    legalName: receiver?.legalName ?? "",
    rfc: receiver?.rfc ?? "",
    postalCode: receiver?.postalCode ?? "",
    taxRegime: receiver?.taxRegime ?? "",
    cfdiUse: receiver?.cfdiUse?.trim() || "G03",
  };
}

export function BillingFiscalReceiverSheet({
  open,
  onOpenChange,
  canEdit,
}: BillingFiscalReceiverSheetProps) {
  const copy = billingCopy.fiscalReceiver;
  const uid = useId();
  const { success: toastSuccess, error: toastError } = useToast();
  const receiverQuery = useBillingFiscalReceiver({ enabled: open });
  const companyQuery = useCompanySettings({ enabled: open && canEdit });
  const [copiedHint, setCopiedHint] = useState(false);

  const form = useForm<FormValues>({
    defaultValues: toFormValues(null),
  });

  useEffect(() => {
    if (!open) return;
    form.reset(toFormValues(receiverQuery.data));
    setCopiedHint(false);
  }, [open, receiverQuery.data, form]);

  const mutation = usePutBillingFiscalReceiver({
    onSuccess: (data) => {
      toastSuccess(
        data.complete ? copy.saveSuccessComplete : copy.saveSuccessIncomplete,
      );
      onOpenChange(false);
    },
    onError: (error) => {
      toastError(getErrorMessage(error) || copy.saveError);
    },
  });

  const onSubmit = form.handleSubmit((values) => {
    if (!canEdit) return;
    mutation.mutate({
      legalName: values.legalName.trim(),
      rfc: values.rfc.trim().toUpperCase(),
      postalCode: values.postalCode.trim(),
      taxRegime: values.taxRegime.trim(),
      cfdiUse: values.cfdiUse.trim() || "G03",
    });
  });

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
    form.reset({
      legalName: company.legalName?.trim() ?? "",
      rfc: company.rfc?.trim().toUpperCase() ?? "",
      postalCode: postal,
      taxRegime: company.regimenFiscal?.trim() ?? "",
      cfdiUse: form.getValues("cfdiUse") || "G03",
    });
    setCopiedHint(true);
  };

  const email = receiverQuery.data?.billingEmail?.trim() || "";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="flex w-full flex-col sm:max-w-lg"
        data-testid="billing-fiscal-receiver-sheet"
      >
        <SheetHeader>
          <SheetTitle>{copy.sheetTitle}</SheetTitle>
          <SheetDescription>{copy.sheetDescription}</SheetDescription>
        </SheetHeader>

        <form
          className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-1 py-2"
          onSubmit={onSubmit}
          noValidate
        >
          {canEdit ? (
            <div className="rounded-lg border bg-muted/30 px-3 py-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-medium">{copy.copyFromCompanyTitle}</p>
                  <p className="text-xs text-muted-foreground">
                    {copy.copyFromCompanyHint}
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={copyFromCompany}
                  disabled={companyQuery.isLoading}
                >
                  {copy.copyFromCompanyCta}
                </Button>
              </div>
              {copiedHint ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  {copy.copyFromCompanyDone}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">{copy.readOnlyHint}</p>
          )}

          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-legal`}>{copy.fields.legalName}</Label>
            <Input
              id={`${uid}-legal`}
              disabled={!canEdit || mutation.isPending}
              aria-invalid={Boolean(form.formState.errors.legalName)}
              {...form.register("legalName", { required: copy.required })}
            />
            <FieldInlineError
              fieldId={`${uid}-legal`}
              message={form.formState.errors.legalName?.message}
            />
            <p className="text-xs text-muted-foreground">{copy.hints.legalName}</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-rfc`}>{copy.fields.rfc}</Label>
              <Input
                id={`${uid}-rfc`}
                className="font-mono uppercase"
                disabled={!canEdit || mutation.isPending}
                aria-invalid={Boolean(form.formState.errors.rfc)}
                {...form.register("rfc", { required: copy.required })}
              />
              <FieldInlineError
                fieldId={`${uid}-rfc`}
                message={form.formState.errors.rfc?.message}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-cp`}>{copy.fields.postalCode}</Label>
              <Input
                id={`${uid}-cp`}
                className="font-mono"
                inputMode="numeric"
                maxLength={5}
                disabled={!canEdit || mutation.isPending}
                aria-invalid={Boolean(form.formState.errors.postalCode)}
                {...form.register("postalCode", { required: copy.required })}
              />
              <FieldInlineError
                fieldId={`${uid}-cp`}
                message={form.formState.errors.postalCode?.message}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-regime`}>{copy.fields.taxRegime}</Label>
              <Input
                id={`${uid}-regime`}
                className="font-mono"
                maxLength={3}
                disabled={!canEdit || mutation.isPending}
                aria-invalid={Boolean(form.formState.errors.taxRegime)}
                {...form.register("taxRegime", { required: copy.required })}
              />
              <FieldInlineError
                fieldId={`${uid}-regime`}
                message={form.formState.errors.taxRegime?.message}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${uid}-use`}>{copy.fields.cfdiUse}</Label>
              <Input
                id={`${uid}-use`}
                className="font-mono"
                disabled={!canEdit || mutation.isPending}
                {...form.register("cfdiUse")}
              />
              <p className="text-xs text-muted-foreground">{copy.hints.cfdiUse}</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${uid}-email`}>{copy.fields.billingEmail}</Label>
            <Input
              id={`${uid}-email`}
              value={email}
              readOnly
              disabled
              placeholder={copy.billingEmailEmpty}
            />
            <p className="text-xs text-muted-foreground">
              {copy.hints.billingEmail}
            </p>
          </div>

          <SheetFooter className="mt-auto gap-2 sm:justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {copy.cancel}
            </Button>
            {canEdit ? (
              <Button type="submit" disabled={mutation.isPending}>
                {mutation.isPending ? copy.saving : copy.save}
              </Button>
            ) : null}
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
