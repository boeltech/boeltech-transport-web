import { useEffect, useState } from "react";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@shared/ui/button";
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
  getFieldErrorAriaProps,
} from "@shared/ui/form";
import { Textarea } from "@shared/ui/text-area";
import { collectFieldErrorMessages } from "@shared/utils/formErrors";
import { getErrorMessage } from "@shared/api/interceptors/error-handler";
import { useToast } from "@shared/hooks";
import { useUpdateInternalNotes } from "@features/invoicing/application";
import { invoicingCopy } from "../copy/invoicingCopy";
import {
  SUBSTITUTION_SHEET_BODY_CLASS,
  SUBSTITUTION_SHEET_CONTENT_CLASS,
  SUBSTITUTION_SHEET_FOOTER_CLASS,
  SUBSTITUTION_SHEET_HEADER_CLASS,
  SUBSTITUTION_SHEET_PRIMARY_BUTTON_CLASS,
} from "./substitutionSheetLayout";

const NOTES_MAX = 500;
const FIELD_ID = "invoice-internal-notes";
const copy = invoicingCopy.detail.notes;

const internalNotesSchema = z.object({
  notes: z.string().max(NOTES_MAX),
});

type InternalNotesFormValues = z.infer<typeof internalNotesSchema>;

export type InvoiceInternalNotesSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceId: string;
  initialNotes: string | null;
};

/**
 * Post-timbre: edita solo nota interna (O8) vía PATCH …/internal-notes.
 */
export function InvoiceInternalNotesSheet({
  open,
  onOpenChange,
  invoiceId,
  initialNotes,
}: InvoiceInternalNotesSheetProps) {
  const { toast } = useToast();
  const [showSummary, setShowSummary] = useState(false);

  const form = useForm<InternalNotesFormValues>({
    resolver: zodResolver(internalNotesSchema) as Resolver<InternalNotesFormValues>,
    defaultValues: { notes: initialNotes ?? "" },
    mode: "onChange",
  });

  const { control, handleSubmit, reset, formState } = form;

  useEffect(() => {
    if (!open) return;
    reset({ notes: initialNotes ?? "" });
  }, [open, initialNotes, reset]);

  const handleOpenChange = (next: boolean) => {
    if (!next) setShowSummary(false);
    onOpenChange(next);
  };

  const mutation = useUpdateInternalNotes({
    onSuccess: () => {
      toast({ title: copy.sheetSuccess });
      handleOpenChange(false);
    },
    onError: (error) => {
      toast({
        variant: "destructive",
        title: copy.sheetError,
        description: getErrorMessage(error),
      });
    },
  });

  const onValid = (values: InternalNotesFormValues) => {
    setShowSummary(false);
    const trimmed = values.notes.trim();
    mutation.mutate({
      id: invoiceId,
      payload: { notes: trimmed.length > 0 ? trimmed : null },
    });
  };

  const summaryMessages = collectFieldErrorMessages(formState.errors);

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent className={SUBSTITUTION_SHEET_CONTENT_CLASS} side="right">
        <SheetHeader className={SUBSTITUTION_SHEET_HEADER_CLASS}>
          <SheetTitle>{copy.sheetTitle}</SheetTitle>
          <SheetDescription>{copy.sheetDescription}</SheetDescription>
        </SheetHeader>

        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={handleSubmit(onValid, () => setShowSummary(true))}
          noValidate
        >
          <div className={SUBSTITUTION_SHEET_BODY_CLASS}>
            <Controller
              control={control}
              name="notes"
              render={({ field, fieldState }) => {
                const value = field.value ?? "";
                const errorMessage = fieldState.error?.message;
                return (
                  <FormFieldShell
                    fieldId={FIELD_ID}
                    label={copy.sheetTitle}
                    description={copy.sheetDescription}
                    errorMessage={errorMessage}
                  >
                    <Textarea
                      id={FIELD_ID}
                      {...field}
                      value={value}
                      rows={4}
                      maxLength={NOTES_MAX}
                      placeholder={copy.sheetPlaceholder}
                      disabled={mutation.isPending}
                      error={Boolean(fieldState.error)}
                      {...getFieldErrorAriaProps(FIELD_ID, errorMessage)}
                    />
                    <p
                      className="text-right text-xs text-muted-foreground"
                      aria-live="polite"
                    >
                      {copy.sheetCounter(value.length, NOTES_MAX)}
                    </p>
                  </FormFieldShell>
                );
              }}
            />

            {showSummary ? (
              <FormValidationSummary
                title={copy.validationSummary}
                messages={summaryMessages}
              />
            ) : null}
          </div>

          <SheetFooter className={SUBSTITUTION_SHEET_FOOTER_CLASS}>
            <Button
              type="button"
              variant="outline"
              className={SUBSTITUTION_SHEET_PRIMARY_BUTTON_CLASS}
              onClick={() => handleOpenChange(false)}
              disabled={mutation.isPending}
            >
              {copy.sheetCancel}
            </Button>
            <Button
              type="submit"
              className={SUBSTITUTION_SHEET_PRIMARY_BUTTON_CLASS}
              disabled={mutation.isPending}
            >
              {mutation.isPending ? copy.sheetSaving : copy.sheetSave}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
