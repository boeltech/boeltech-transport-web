/** «Cerrar sin timbrar»: el complemento que la consola emitió para ese pago y el que ya se hizo a mano. */
import { useRef, useState } from "react";
import type { UseFormRegister } from "react-hook-form";
import type { externalCloseQuestions, PlatformExternalClosePreview } from "../../domain/externalClose";
import { closeExternalCopy as copy } from "../copy/closeExternalCopy";
import type { CloseExternalCfdiFormData } from "../validation";
import { joinFolios, SUM_MISMATCH } from "./externalCloseErrors";
import { complementTerm } from "./externalCloseNotes";
import { formatCollectionsCents } from "./opsCollectionsCopy";
import {
  ChoiceField,
  ConfirmField,
  NestedFields,
  TextField,
  type CloseExternalErrors,
} from "./OpsExternalCloseFields";
import { parseAmountToCents } from "./registerPaymentForm";
import { OpsAlert, OpsButton } from "./ui";
import type { useExternalCloseSatCheck } from "./useExternalCloseSatCheck";

/** El aviso que explica por qué «Cerrar sin timbrar» está apagado. */
export const CLOSE_BLOCKED_ID = "ops-external-blocked";

type Complement = NonNullable<ReturnType<typeof externalCloseQuestions>["complement"]>;
type Preview = Pick<PlatformExternalClosePreview, "deadline" | "daysLeft">;

const termOf = ({ deadline, daysLeft }: Preview) => complementTerm(deadline ?? "", daysLeft);

export function SatCheckNotice({
  check,
  oursUuid,
  preview,
}: {
  check: NonNullable<ReturnType<typeof useExternalCloseSatCheck>>;
  oursUuid: string;
  preview: Preview;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const uuid = check.uuid ?? oursUuid;
  return (
    <div ref={ref} tabIndex={-1} className="outline-none empty:hidden">
      {check.status === "checking" ? (
        <p className="m-0 text-[13px] ops-text-muted">{copy.satChecking}</p>
      ) : check.status === "in_process" ? (
        <OpsAlert tone="danger" id={CLOSE_BLOCKED_ID}>
          {copy.satInProcess(uuid, termOf(preview))}
        </OpsAlert>
      ) : check.status === "unconfirmed" ? (
        <OpsAlert tone="warn">
          <p className="m-0">{copy.satUnconfirmed(uuid)}</p>
          <OpsButton
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={() => {
              // El botón desaparece mientras comprueba.
              ref.current?.focus();
              check.retry();
            }}
          >
            {copy.retry}
          </OpsButton>
        </OpsAlert>
      ) : null}
    </div>
  );
}

function OursNotice({ complement: { kind, ours } }: { complement: Complement }) {
  return (
    <OpsAlert tone="notice">
      {kind === "cancelled" ? (
        copy.complementCancelled(ours.uuid ?? "")
      ) : (
        <>
          {copy.oursStamped.before}
          <span className="ops-font-mono whitespace-nowrap">{ours.uuid}</span>
          {copy.oursStamped.amount}
          <span className="whitespace-nowrap">{formatCollectionsCents(ours.amountCents)}</span>
          {copy.oursStamped.folios(joinFolios(ours.coveredFolios))}
        </>
      )}
    </OpsAlert>
  );
}

/** Qué hacer antes de volver. */
function BlockedNotice({
  complement,
  preview,
  shouldBeCash,
}: {
  complement: Complement;
  preview: Preview;
  shouldBeCash: boolean;
}) {
  const { text, steps } = copy.blocked(
    joinFolios(complement.group.otherCreditFolios),
    termOf(preview),
    shouldBeCash,
  );
  return (
    <OpsAlert tone="danger" id={CLOSE_BLOCKED_ID}>
      <p className="m-0">{text}</p>
      <ol className="m-0 mt-2 list-decimal space-y-1 pl-5">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </OpsAlert>
  );
}

export function ExistingComplementFields({
  complement,
  asked,
  preview,
  register,
  errors,
  amount,
  today,
}: {
  complement: Complement;
  asked: ReturnType<typeof externalCloseQuestions>;
  preview: Preview;
  register: UseFormRegister<CloseExternalCfdiFormData>;
  errors: CloseExternalErrors;
  amount: string;
  today: string;
}) {
  // La suma sale al terminar de escribir, no con cada tecla.
  const [finishedAmount, setFinishedAmount] = useState<string | null>(null);
  const { kind, ours, group } = complement;
  const coexists = kind === "coexists";
  const sumCents = ours.amountCents + (parseAmountToCents(amount) ?? 0);
  const others = joinFolios(group.otherCreditFolios);
  return (
    <>
      <OursNotice complement={complement} />
      <ChoiceField
        field={register("complementAnswer")}
        label={copy.existing}
        help={coexists ? copy.existingHelp.coexists : copy.existingHelp.cancelled(others)}
        options={copy.existingAnswers}
        error={errors.complementAnswer?.message}
      />
      {asked.blocked ? (
        <BlockedNotice complement={complement} preview={preview} shouldBeCash={asked.conserve} />
      ) : null}
      {asked.complementDone ? (
        <NestedFields>
          <TextField
            field={register("complementUuid")}
            label={copy.complementUuid}
            help={copy.complementUuidHelp}
            error={errors.complementUuid?.message}
            className="ops-font-mono"
          />
          <TextField
            field={register("complementIssuedOn")}
            type="date"
            max={today}
            label={copy.complementIssuedOn}
            help={copy.complementIssuedOnHelp}
            error={errors.complementIssuedOn?.message}
            className="ops-font-mono sm:max-w-[234px]"
          />
          {coexists ? (
            <>
              <div onBlur={() => setFinishedAmount(amount)}>
                <TextField
                  field={register("complementAmount")}
                  inputMode="decimal"
                  label={copy.complementAmount}
                  help={copy.complementAmountHelp}
                  error={errors.complementAmount?.message}
                  className="ops-font-mono"
                />
                <p
                  className="m-0 mt-1.5 text-[13px] empty:hidden"
                  aria-live="polite"
                  data-testid="ops-external-sum"
                >
                  {finishedAmount === amount &&
                  !errors.complementAmount &&
                  sumCents === group.creditPaidCents
                    ? copy.sumMatches(formatCollectionsCents(sumCents))
                    : null}
                </p>
              </div>
              {errors.complementAmount?.type === SUM_MISMATCH ? (
                <OpsAlert tone="warn">{copy.sumMismatchGuide}</OpsAlert>
              ) : null}
            </>
          ) : null}
          <TextField
            field={register("complementBy")}
            label={copy.complementBy}
            help={copy.complementByHelp}
            error={errors.complementBy?.message}
          />
          <TextField
            field={register("complementFiles")}
            label={copy.complementFiles}
            help={copy.complementFilesHelp}
            error={errors.complementFiles?.message}
          />
          <ConfirmField
            field={register("complementConfirmed")}
            label={
              coexists
                ? copy.complementCheck.coexists
                : copy.complementCheck.cancelled(group.otherCreditFolios.length > 0)
            }
            error={errors.complementConfirmed?.message}
          />
          <p className="m-0 text-[13px]">{copy.complementNote[kind]}</p>
        </NestedFields>
      ) : null}
    </>
  );
}
