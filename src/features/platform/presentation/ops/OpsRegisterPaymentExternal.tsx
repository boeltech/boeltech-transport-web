/** Registrar pago con una factura hecha por fuera: quién hace el complemento, con qué datos y cómo quedó. */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp, CircleCheck } from "lucide-react";
import type { RegisteredExternalComplement } from "../../domain/externalComplements";
import { formatDeadlineDay, opsRegisterPaymentCopy } from "./opsCollectionsCopy";
import { hasResponsible, opsExternalComplementCopy } from "./opsExternalComplementCopy";
import { OpsFolioText } from "./OpsFolioText";
import { OpsAlert, OpsButton, OpsFieldError, OpsInput, OpsLabel } from "./ui";

const copy = opsRegisterPaymentCopy.external;
const LINK =
  "inline-flex min-h-11 items-center gap-1 border-0 bg-transparent p-0 font-medium text-inherit underline sm:min-h-0";

export function ResponsibleField({
  id,
  value,
  onChange,
  invalid,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
}) {
  return (
    <div className="ops-pay-field">
      <OpsLabel htmlFor={id}>{copy.responsible.label}</OpsLabel>
      <OpsInput
        id={id}
        value={value}
        maxLength={120}
        autoComplete="off"
        error={invalid}
        aria-invalid={invalid}
        aria-describedby={invalid ? `${id}-hint ${id}-error` : `${id}-hint`}
        onChange={(e) => onChange(e.target.value)}
      />
      <p id={`${id}-hint`} className="ops-pay-hint">
        {copy.responsible.hint}
      </p>
      <OpsFieldError fieldId={id} message={invalid ? copy.responsible.error : undefined} />
    </div>
  );
}

/** Aviso ámbar: quién lo hace y para cuándo. Sin nombre guardado, el campo va dentro. */
export function ExternalComplementNotice({
  fieldId,
  responsible,
  asking,
  invalid,
  deadline,
  overdue,
  onChange,
  onAsk,
  children,
}: {
  fieldId: string;
  responsible: string;
  /** Se está escribiendo el nombre: no hay uno guardado, o se eligió «Cambiar». */
  asking: boolean;
  invalid: boolean;
  deadline: string | null;
  overdue: boolean;
  onChange: (value: string) => void;
  onAsk: () => void;
  /** «Ver datos del complemento», ya con su `id`. */
  children: (id: string) => ReactNode;
}) {
  const dataId = useId();
  const [open, setOpen] = useState(false);
  const day = deadline ? <strong className="font-semibold">{formatDeadlineDay(deadline)}</strong> : null;
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <div className="flex flex-col gap-3" data-testid="ops-pay-external-complement">
      {/* Lleva un campo y botones: es un grupo con nombre, no una alerta que se lee de corrido. */}
      <OpsAlert tone="warn" title={copy.title} role="group" aria-label={copy.title}>
        {asking ? (
          <>
            {!day ? null : overdue ? <>Debió hacerse a más tardar el {day}. </> : <>Se hace a más tardar el {day}. </>}
            {day && overdue ? copy.notSentWithoutNameOverdue : copy.notSentWithoutName}
            <div className="mt-2.5 rounded-[3px] border border-[var(--ops-border)] bg-[var(--ops-bg-elevated)] p-3">
              <ResponsibleField id={fieldId} value={responsible} onChange={onChange} invalid={invalid} />
            </div>
          </>
        ) : (
          <>
            Lo hace <strong className="font-semibold">{responsible.trim()}</strong>
            {day && !overdue ? <>, a más tardar el {day}. </> : ". "}
            {day && overdue ? (
              <strong className="font-semibold">Debió hacerse a más tardar el {day}: pídeselo hoy.</strong>
            ) : null}
            {day && overdue ? " " : null}
            {copy.notSentBySystem}
          </>
        )}
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
          {asking ? null : (
            <button type="button" className={`${LINK} ops-ring-accent`} onClick={onAsk}>
              {copy.change}
            </button>
          )}
          <button
            type="button"
            className={`${LINK} ops-ring-accent`}
            aria-expanded={open}
            aria-controls={open ? dataId : undefined}
            onClick={() => setOpen(!open)}
          >
            {copy.showData}
            <Chevron className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
          </button>
        </div>
      </OpsAlert>
      {open ? children(dataId) : null}
    </div>
  );
}

/** Al terminar: el pago quedó y falta el complemento. */
export function PaymentRegistered({
  title,
  complements,
  extra,
  onView,
}: {
  title: string;
  /** Vacío si el cobro se sumó a uno que ya se conocía. */
  complements: readonly RegisteredExternalComplement[];
  extra?: string;
  onView: (id: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // El botón que tenía el foco ya no existe.
  useEffect(() => ref.current?.focus(), []);
  return (
    <div ref={ref} tabIndex={-1} className="flex flex-col gap-3.5 outline-none" data-testid="ops-pay-registered">
      <div role="status" className="ops-alert" data-tone="ok">
        <span className="ops-alert-icon" aria-hidden>
          <CircleCheck className="h-4 w-4" strokeWidth={1.75} />
        </span>
        <div className="ops-alert-body">
          <p className="ops-alert-title" style={{ margin: 0 }}>
            <OpsFolioText>{title}</OpsFolioText>
          </p>
        </div>
      </div>
      {complements.map((c) => (
        <div key={c.id} className="flex flex-col items-start gap-2.5">
          {c.joined ? null : <RegisteredComplementText complement={c} />}
          <OpsButton variant="outline" onClick={() => onView(c.id)}>
            {opsExternalComplementCopy.view}
          </OpsButton>
        </div>
      ))}
      {extra ? <p className="m-0 text-[14px]">{extra}</p> : null}
    </div>
  );
}

function RegisteredComplementText({ complement: c }: { complement: RegisteredExternalComplement }) {
  const day = c.deadline ? <strong className="font-semibold">{formatDeadlineDay(c.deadline)}</strong> : null;
  const overdue = c.status === "overdue";
  return (
    <p className="m-0 text-[14px]">
      {hasResponsible(c) ? (
        <>
          Falta el complemento: lo hace <strong className="font-semibold">{c.responsibleName}</strong> a mano
          {!day ? "." : overdue ? <>. El plazo venció el {day}: pídeselo hoy.</> : <>, a más tardar el {day}.</>}
        </>
      ) : (
        <>
          Del complemento, falta confirmar quién lo hace.
          {!day ? null : overdue ? (
            <> El plazo venció el {day}: hay que hacerlo hoy.</>
          ) : (
            <> Se hace a mano, a más tardar el {day}.</>
          )}
        </>
      )}
    </p>
  );
}
