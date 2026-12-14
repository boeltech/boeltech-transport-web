import { Controller, type Control, type FieldValues, type Path } from "react-hook-form";
import { FormFieldShell, getFieldErrorAriaProps } from "@shared/ui/form";
import { Textarea } from "@shared/ui/text-area";
import { invoicingCopy } from "../copy/invoicingCopy";

const NOTES_MAX = 500;
const copy = invoicingCopy.label;

type NotesFormShape = {
  notes?: string;
  customer_notes?: string;
};

export type InvoiceNotesFormFieldsProps<TFieldValues extends FieldValues & NotesFormShape> = {
  control: Control<TFieldValues>;
  /** Prefijo de ids accesibles (p. ej. substitute vs create). */
  idPrefix?: string;
  notesRows?: number;
  customerNotesRows?: number;
  disabled?: boolean;
};

/**
 * Dos canales O8/O7 con contador 500 — alta/edición borrador y sustitución.
 */
export function InvoiceNotesFormFields<TFieldValues extends FieldValues & NotesFormShape>({
  control,
  idPrefix = "invoice",
  notesRows = 3,
  customerNotesRows = 3,
  disabled = false,
}: InvoiceNotesFormFieldsProps<TFieldValues>) {
  const notesId = `${idPrefix}-notes`;
  const customerNotesId = `${idPrefix}-customer-notes`;

  return (
    <div className="space-y-4">
      <Controller
        control={control}
        name={"notes" as Path<TFieldValues>}
        render={({ field, fieldState }) => {
          const value = field.value == null ? "" : String(field.value);
          const errorMessage = fieldState.error?.message;
          return (
            <FormFieldShell
              fieldId={notesId}
              label={copy.notesField}
              description={copy.notesDescription}
              errorMessage={errorMessage}
            >
              <Textarea
                id={notesId}
                {...field}
                value={value}
                rows={notesRows}
                maxLength={NOTES_MAX}
                placeholder={copy.notesPlaceholder}
                disabled={disabled}
                error={Boolean(fieldState.error)}
                {...getFieldErrorAriaProps(notesId, errorMessage)}
              />
              <p
                className="text-right text-xs text-muted-foreground"
                aria-live="polite"
              >
                {copy.notesCounter(value.length, NOTES_MAX)}
              </p>
            </FormFieldShell>
          );
        }}
      />

      <Controller
        control={control}
        name={"customer_notes" as Path<TFieldValues>}
        render={({ field, fieldState }) => {
          const value = field.value == null ? "" : String(field.value);
          const errorMessage = fieldState.error?.message;
          return (
            <FormFieldShell
              fieldId={customerNotesId}
              label={copy.customerNotesField}
              description={copy.customerNotesDescription}
              errorMessage={errorMessage}
            >
              <Textarea
                id={customerNotesId}
                {...field}
                value={value}
                rows={customerNotesRows}
                maxLength={NOTES_MAX}
                placeholder={copy.customerNotesPlaceholder}
                disabled={disabled}
                error={Boolean(fieldState.error)}
                {...getFieldErrorAriaProps(customerNotesId, errorMessage)}
              />
              <p
                className="text-right text-xs text-muted-foreground"
                aria-live="polite"
              >
                {copy.notesCounter(value.length, NOTES_MAX)}
              </p>
            </FormFieldShell>
          );
        }}
      />
    </div>
  );
}
