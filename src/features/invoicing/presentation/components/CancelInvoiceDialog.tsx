import { useEffect, useState } from "react";
import { useForm, useWatch, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@shared/ui/dialog";
import { Alert, AlertDescription, AlertTitle } from "@shared/ui/alert";
import { Button } from "@shared/ui/button";
import { Label } from "@shared/ui/label";
import {
  FormValidationSummary,
  RHFTextField,
} from "@shared/ui/form";
import { cn } from "@shared/lib/utils/cn";
import { collectFieldErrorMessages } from "@shared/utils/formErrors";
import { useCancelInvoice } from "@features/invoicing/application";
import { useOverlayMutationFeedback, useToast } from "@shared/hooks";
import { invoicingCopy } from "../copy/invoicingCopy";
import { resolveCancelMutationError } from "../helpers/resolveCancelMutationError";

const copy = invoicingCopy.detail;

const MOTIVE_CODES = ["01", "02", "03", "04"] as const;

const schema = z.object({
  cancellation_reason: z.string().max(500).optional(),
  cancellation_code: z.enum(["01", "02", "03", "04"]),
}).superRefine((data, ctx) => {
  if (data.cancellation_code === "01") {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["cancellation_code"],
      message: copy.cancelDialog.motive01PreferSubstituteBody,
    });
  }
});

type FormValues = z.infer<typeof schema>;

interface Props {
  invoiceId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** PD5: camino falso → motivo SAT 03. */
  defaultCancellationCode?: "01" | "02" | "03" | "04";
  /** D5: cobros/REP no migran al cancelar. */
  hasRegisteredPayments?: boolean;
  /** FA8 / X10 — motivo 01 abre Sustituir. */
  onRequestSubstitute?: () => void;
  /** Subtítulo contextual (cliente · total). */
  contextLine?: string;
}

export function CancelInvoiceDialog({
  invoiceId,
  open,
  onOpenChange,
  defaultCancellationCode = "02",
  hasRegisteredPayments = false,
  onRequestSubstitute,
  contextLine,
}: Props) {
  const { toast } = useToast();
  const [alertTitle, setAlertTitle] = useState<string>(copy.cancelErrorTitle);
  const { submissionError, showOverlayError, clearOverlayError } =
    useOverlayMutationFeedback({
      errorTitle: copy.cancelErrorTitle,
      seeInlineCopy: copy.overlayErrorSeeInline,
      toast,
    });
  const [showValidationSummary, setShowValidationSummary] = useState(false);

  const initialCode =
    defaultCancellationCode === "01" ? "02" : defaultCancellationCode;

  const form = useForm<FormValues, unknown, FormValues>({
    resolver: zodResolver(schema) as Resolver<FormValues>,
    defaultValues: {
      cancellation_reason: "",
      cancellation_code: initialCode,
    },
    mode: "onChange",
  });

  useEffect(() => {
    if (!open) return;
    form.reset({
      cancellation_reason: "",
      cancellation_code:
        defaultCancellationCode === "01" ? "02" : defaultCancellationCode,
    });
    setAlertTitle(copy.cancelErrorTitle);
    clearOverlayError();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset al abrir
  }, [open, defaultCancellationCode]);

  const { control } = form;

  const cancellationCode = useWatch({
    control,
    name: "cancellation_code",
  });

  const { mutate, isPending } = useCancelInvoice({
    onSuccess: (invoice) => {
      const isPendingAcceptance = invoice.status === "cancellation_pending";
      toast({
        title: isPendingAcceptance
          ? copy.cancelDialog.toastPendingTitle
          : copy.cancelDialog.toastCancelledTitle,
        description: isPendingAcceptance
          ? copy.cancelDialog.toastPendingDescription
          : undefined,
      });
      form.reset();
      onOpenChange(false);
    },
    onError: (err) => {
      const mapped = resolveCancelMutationError(err);
      setAlertTitle(mapped.title);
      showOverlayError(mapped.body);
    },
  });

  const handleFormSubmit = form.handleSubmit(
    (values) => {
      if (values.cancellation_code === "01") {
        onOpenChange(false);
        onRequestSubstitute?.();
        return;
      }
      setShowValidationSummary(false);
      clearOverlayError();
      setAlertTitle(copy.cancelErrorTitle);
      mutate({
        id: invoiceId,
        payload: {
          cancellationReason: values.cancellation_reason?.trim() || "Cancelación",
          cancellationCode: values.cancellation_code,
          replacementCfdiUuid: undefined,
        },
      });
    },
    () => {
      setShowValidationSummary(true);
    },
  );

  const validationMessages = collectFieldErrorMessages(form.formState.errors);
  const isMotive01 = cancellationCode === "01";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 p-0 sm:max-w-lg">
        <DialogHeader className="shrink-0 space-y-1.5 px-6 pt-6 text-left">
          <DialogTitle>{copy.cancelDialog.title}</DialogTitle>
          {contextLine ? (
            <p className="text-sm text-muted-foreground">{contextLine}</p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {copy.cancelDialog.description}
            </p>
          )}
        </DialogHeader>

        <form
          onSubmit={handleFormSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div
            data-slot="cancel-invoice-body"
            className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-4"
          >
            {hasRegisteredPayments ? (
              <Alert variant="warning">
                <AlertTitle>{copy.cancelDialog.paymentsNoticeTitle}</AlertTitle>
                <AlertDescription>
                  {copy.cancelDialog.paymentsNotice}
                </AlertDescription>
              </Alert>
            ) : null}

            {submissionError ? (
              <Alert variant="destructive">
                <AlertTitle>{alertTitle}</AlertTitle>
                <AlertDescription className="select-text whitespace-pre-wrap break-words">
                  {submissionError}
                </AlertDescription>
              </Alert>
            ) : null}

            <fieldset className="space-y-2">
              <Legend className="text-sm font-medium">
                {copy.cancelDialog.question}
              </Legend>
              <div className="space-y-2">
                {MOTIVE_CODES.map((code) => {
                  const motive = copy.cancelDialog.motives[code];
                  const selected = cancellationCode === code;
                  return (
                    <label
                      key={code}
                      className={cn(
                        "flex cursor-pointer gap-3 rounded-lg border p-3 text-sm transition-colors",
                        selected
                          ? "border-primary bg-primary/5"
                          : "border-border hover:bg-muted/40",
                      )}
                    >
                      <input
                        type="radio"
                        className="mt-1"
                        value={code}
                        checked={selected}
                        onChange={() =>
                          form.setValue("cancellation_code", code, {
                            shouldValidate: true,
                            shouldDirty: true,
                          })
                        }
                      />
                      <span className="min-w-0 space-y-1">
                        <span className="block font-medium">
                          {motive.label}{" "}
                          <span className="text-muted-foreground">{code}</span>
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {motive.hint}
                        </span>
                        {code === "01" && selected ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="mt-2"
                            onClick={() => {
                              onOpenChange(false);
                              onRequestSubstitute?.();
                            }}
                          >
                            {copy.cancelDialog.motives["01"].cta}
                          </Button>
                        ) : null}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {!isMotive01 ? (
              <RHFTextField
                control={control}
                name="cancellation_reason"
                label={copy.cancelDialog.reason}
                placeholder={copy.cancelDialog.reasonPlaceholder}
              />
            ) : null}

            <section className="space-y-2 rounded-md border bg-muted/30 p-3 text-sm">
              <h3 className="font-medium">{copy.cancelDialog.onConfirmTitle}</h3>
              <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                {copy.cancelDialog.onConfirmItems.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>

            {showValidationSummary && validationMessages.length > 0 ? (
              <FormValidationSummary
                title={copy.cancelDialog.validationSummary}
                messages={validationMessages}
              />
            ) : null}
          </div>

          <DialogFooter className="shrink-0 border-t px-6 py-4 sm:space-x-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {copy.cancelDialog.back}
            </Button>
            {isMotive01 ? (
              <Button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  onRequestSubstitute?.();
                }}
              >
                {copy.cancelDialog.motives["01"].cta}
              </Button>
            ) : (
              <Button type="submit" variant="destructive" disabled={isPending}>
                {isPending
                  ? copy.cancelDialog.submitting
                  : copy.cancelDialog.confirm}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Legend({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <Label className={className}>{children}</Label>;
}
