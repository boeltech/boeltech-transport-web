/** Campos de «Cerrar sin timbrar». */
import { formatDeadlineDay } from "./opsCollectionsCopy";
import type { ReactNode } from "react";
import type { UseFormRegister, UseFormRegisterReturn } from "react-hook-form";
import type { externalCloseQuestions, PlatformExternalClosePreview } from "../../domain/externalClose";
import { closeExternalCopy as copy } from "../copy/closeExternalCopy";
import type { CloseExternalCfdiFormData } from "../validation";
import type { CloseExternalField } from "./externalCloseErrors";
import { complementTerm, confirmedResponsible } from "./externalCloseNotes";
import {
  OpsAlert,
  OpsCheckbox,
  OpsFieldError,
  OpsInput,
  OpsLabel,
  OpsRadio,
  OpsRadioGroup,
  type OpsInputProps,
} from "./ui";

export type CloseExternalErrors = Partial<
  Record<CloseExternalField, { message?: string; type?: string }>
>;
type Questions = ReturnType<typeof externalCloseQuestions>;

interface FieldProps {
  field: UseFormRegisterReturn<CloseExternalField>;
  label: ReactNode;
  help?: string;
  error?: string;
}

const describedBy = (id: string, help?: string, error?: string) =>
  [help ? `${id}-help` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;

const fieldId = (name: CloseExternalField) => `ops-external-${name}`;

/** Lo que se pide por una respuesta va dentro de ella. */
export function NestedFields({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-4 border-l-2 border-[var(--ops-border)] pl-3.5">{children}</div>
  );
}

export function FieldHelp({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={`${id}-help`} className="m-0 ops-type-caption ops-text-muted">
      {children}
    </p>
  );
}

export function TextField({
  field,
  label,
  help,
  error,
  ...input
}: FieldProps & Pick<OpsInputProps, "type" | "className" | "max" | "autoCapitalize" | "inputMode">) {
  const id = fieldId(field.name);
  return (
    <div className="flex flex-col gap-1.5">
      <OpsLabel htmlFor={id}>{label}</OpsLabel>
      <OpsInput
        id={id}
        autoComplete="off"
        spellCheck={false}
        {...input}
        {...field}
        error={Boolean(error)}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, help, error)}
      />
      {help ? <FieldHelp id={id}>{help}</FieldHelp> : null}
      <OpsFieldError fieldId={id} message={error} />
    </div>
  );
}

export function ChoiceField({
  field,
  label,
  help,
  error,
  options,
}: FieldProps & {
  label: string;
  options: readonly { value: string; label: string; hint: string }[];
}) {
  const id = fieldId(field.name);
  return (
    <div className="flex flex-col gap-2">
      <OpsRadioGroup legend={label} aria-describedby={describedBy(id, help, error)}>
        {/* Dice cómo responder: va antes de las opciones. */}
        {help ? <FieldHelp id={id}>{help}</FieldHelp> : null}
        {options.map((option) => (
          <OpsRadio
            key={option.value}
            value={option.value}
            label={
              option.hint ? (
                <>
                  {option.label}{" "}
                  <span className="block text-[13px] ops-text-muted">{option.hint}</span>
                </>
              ) : (
                option.label
              )
            }
            {...field}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
          />
        ))}
      </OpsRadioGroup>
      <OpsFieldError fieldId={id} message={error} />
    </div>
  );
}

export function ConfirmField({ field, label, help, error }: FieldProps) {
  const id = fieldId(field.name);
  return (
    <div className="flex flex-col gap-1">
      <OpsCheckbox
        id={id}
        label={
          help ? (
            <>
              {label} <span className="mt-1 block text-[13px] ops-text-muted">{help}</span>
            </>
          ) : (
            label
          )
        }
        {...field}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : undefined}
      />
      <OpsFieldError fieldId={id} message={error} />
    </div>
  );
}

/** A crédito y hecha el día del pago o después: por qué, y qué hace falta en cada caso. */
export function PpdAfterPaymentFields({
  asked,
  register,
  errors,
  today,
}: {
  asked: Questions;
  register: UseFormRegister<CloseExternalCfdiFormData>;
  errors: CloseExternalErrors;
  today: string;
}) {
  if (!asked.afterPayment || !asked.paidOn) return null;
  return (
    <>
      <OpsAlert tone="warn">
        {copy.afterPayment(formatDeadlineDay(asked.paidOn), asked.sameDay)}
      </OpsAlert>
      <ChoiceField
        field={register("ppdCase")}
        label={copy.ppdCase(asked.sameDay)}
        options={copy.ppdCases.filter((o) => asked.sameDay || o.value !== "issued_before_payment")}
        error={errors.ppdCase?.message}
      />
      {asked.replacedPue ? (
        <NestedFields>
          <TextField
            field={register("replacedUuid")}
            label={copy.replacedUuid}
            help={copy.replacedUuidHelp}
            error={errors.replacedUuid?.message}
            className="ops-font-mono"
          />
          <TextField
            field={register("replacedIssuedOn")}
            type="date"
            max={today}
            label={copy.replacedIssuedOn}
            help={copy.issuedOnHelp}
            error={errors.replacedIssuedOn?.message}
            className="ops-font-mono sm:max-w-[234px]"
          />
          <ConfirmField
            field={register("replacedConfirmed")}
            label={copy.replacedConfirmed}
            error={errors.replacedConfirmed?.message}
          />
        </NestedFields>
      ) : null}
      {asked.conserve ? (
        <ConfirmField
          field={register("conserveConfirmed")}
          label={copy.conserve}
          error={errors.conserveConfirmed?.message}
        />
      ) : null}
    </>
  );
}

function PendingComplementNotice({ pending }: { pending: NonNullable<Questions["pending"]> }) {
  const responsible = confirmedResponsible(pending);
  return (
    <OpsAlert tone="notice">
      {responsible
        ? copy.joinsPending(responsible)
        : copy.joinsPendingAssumed(pending.responsibleName)}
    </OpsAlert>
  );
}

/** Complemento que se hará a mano: quién, para cuándo y con qué facturas. */
export function ManualComplementFields({
  asked,
  preview,
  register,
  errors,
  folios,
  onHold,
}: {
  asked: Questions;
  preview: PlatformExternalClosePreview;
  register: UseFormRegister<CloseExternalCfdiFormData>;
  errors: CloseExternalErrors;
  /** Cobros que quizá llegaron en la misma transferencia. */
  folios: string;
  /** Primero hay que saber del SAT cómo está el de la consola. */
  onHold: boolean;
}) {
  if (!asked.ppd) return null;
  const { complement } = asked;
  const toBeDone =
    !onHold && !asked.willBeRejected && (!complement || (complement.kind === "cancelled" && asked.complementNotDone));
  return (
    <>
      {asked.pending && !onHold && !asked.willBeRejected ? <PendingComplementNotice pending={asked.pending} /> : null}
      {asked.responsible && !onHold ? (
        <TextField
          field={register("responsibleName")}
          label={copy.responsible}
          help={copy.responsibleHelp}
          error={errors.responsibleName?.message}
        />
      ) : null}
      {toBeDone && asked.paidOn && preview.deadline ? (
        <OpsAlert tone="warn">
          <p className="m-0">
            {copy.complementNotice(
              formatDeadlineDay(asked.paidOn),
              complementTerm(preview.deadline, preview.daysLeft),
              complement !== null,
            )}
          </p>
          {asked.cancelledComplementUuid && !complement ? (
            <p className="m-0 mt-2 break-words">
              {copy.complementCancelled(asked.cancelledComplementUuid)}
            </p>
          ) : null}
        </OpsAlert>
      ) : null}
      {asked.paid && folios ? (
        <OpsAlert tone="warn">{copy.sameDeposit(folios)}</OpsAlert>
      ) : null}
    </>
  );
}
