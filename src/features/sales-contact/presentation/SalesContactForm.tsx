/**
 * Formulario de contacto con ventas: faltan datos y no se pudo enviar. Lo
 * enviado y su corrección, en `SalesContactSent`.
 *
 * Toma los colores, las fuentes y el botón de `.landing-root`.
 */
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { TurnstileWidget } from "@shared/ui/turnstile/TurnstileWidget";
import { useTurnstileToken } from "@shared/ui/turnstile/useTurnstileToken";
import type { SalesContact, SalesContactSource } from "../domain/entities";
import { useSendSalesContact } from "../application/useSendSalesContact";
import { SalesContactSent } from "./SalesContactSent";
import { salesContactCopy as copy } from "./salesContactCopy";
import {
  isUnconfirmed,
  salesContactFailureKind,
  scrollToCenter,
} from "./salesContactFailure";
import {
  salesContactSchema,
  type SalesContactFormInput,
  type SalesContactFormOutput,
} from "./salesContactSchema";
import "./salesContactForm.css";

const FIELDS = [
  { name: "name", type: "text", autoComplete: "name" },
  { name: "company", type: "text", autoComplete: "organization" },
  { name: "phone", type: "tel", autoComplete: "tel", inputMode: "tel" },
  {
    name: "fleetUnits",
    type: "text",
    autoComplete: "off",
    inputMode: "numeric",
  },
] as const;

type SalesContactFormProps = {
  /** El título de la sección, que da nombre al formulario. */
  titleId: string;
  /** Motrices elegidas en Precios; se copian mientras no se edite el campo. */
  fleetUnits: number;
  source: SalesContactSource;
  /** Ventas ya recibió los datos: el aviso ocupa el lugar del formulario. */
  onSent?: () => void;
};

export function SalesContactForm({
  titleId,
  fleetUnits,
  source,
  onSent,
}: SalesContactFormProps) {
  const baseId = useId();
  /** Un objeto por intento: el foco vuelve al aviso aunque el texto se repita. */
  const [failure, setFailure] = useState<{
    message: string;
    /** Pide completar el recuadro de Cloudflare: los dos quedan a la vista. */
    atCaptcha?: boolean;
  } | null>(null);
  const [invalidField, setInvalidField] = useState<{ id: string } | null>(null);
  const [sentContact, setSentContact] = useState<SalesContact | null>(null);
  /** Cloudflare se carga hasta que alguien usa el formulario. */
  const [captchaArmed, setCaptchaArmed] = useState(false);
  const captcha = useTurnstileToken();
  const failureRef = useRef<HTMLParagraphElement>(null);
  const sendRef = useRef<HTMLDivElement>(null);
  /** Se conserva hasta un envío bien terminado, aunque en medio falle otra cosa. */
  const previousUnconfirmed = useRef(false);
  const sendContact = useSendSalesContact();

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, dirtyFields, isSubmitting },
  } = useForm<SalesContactFormInput, unknown, SalesContactFormOutput>({
    resolver: zodResolver(salesContactSchema),
    defaultValues: {
      name: "",
      company: "",
      phone: "",
      fleetUnits: String(fleetUnits),
    },
  });

  const fleetUnitsEdited = Boolean(dirtyFields.fleetUnits);
  useEffect(() => {
    if (!fleetUnitsEdited) setValue("fleetUnits", String(fleetUnits));
  }, [fleetUnits, fleetUnitsEdited, setValue]);

  useEffect(() => {
    if (!failure) return;
    failureRef.current?.focus({ preventScroll: failure.atCaptcha });
    // Aviso, recuadro y botón juntos.
    if (failure.atCaptcha) scrollToCenter(sendRef.current);
  }, [failure]);

  // La barra fija tapa el campo que enfoca react-hook-form: con el mensaje ya
  // pintado se centra el campo completo (etiqueta, control y mensaje).
  useEffect(() => {
    if (!invalidField) return;
    scrollToCenter(
      document
        .getElementById(invalidField.id)
        ?.closest(".sales-contact-field"),
    );
  }, [invalidField]);

  const onInvalid = (invalid: FieldErrors<SalesContactFormInput>) => {
    const first = FIELDS.find(({ name }) => invalid[name]);
    if (first) setInvalidField({ id: `${baseId}-${first.name}` });
  };

  const onSubmit = async (values: SalesContactFormOutput) => {
    setFailure(null);
    setCaptchaArmed(true);

    // Sin red no sale nada: es una falla, no un envío sin confirmar.
    if (!navigator.onLine) {
      setFailure({ message: copy.failure.generic });
      return;
    }

    const verification = await captcha.requestToken();
    if (verification.problem) {
      setFailure(
        verification.problem === "interactive"
          ? { message: copy.failure.captchaRequired, atCaptcha: true }
          : { message: copy.failure.captchaNotLoaded },
      );
      return;
    }

    const contact = { ...values, source };
    try {
      await sendContact.mutateAsync({
        contact,
        captchaToken: verification.token,
        previousUnconfirmed: previousUnconfirmed.current,
      });
      previousUnconfirmed.current = false;
      setSentContact(contact);
      onSent?.();
    } catch (error) {
      if (isUnconfirmed(error)) previousUnconfirmed.current = true;
      setFailure({ message: copy.failure[salesContactFailureKind(error)] });
      // El token es de un solo uso: el siguiente intento necesita otro.
      captcha.resetToken();
    }
  };

  if (sentContact) return <SalesContactSent contact={sentContact} />;

  return (
    <form
      className="sales-contact"
      noValidate
      aria-labelledby={titleId}
      onSubmit={(event) => void handleSubmit(onSubmit, onInvalid)(event)}
      onFocusCapture={() => setCaptchaArmed(true)}
    >
      <div className="sales-contact-fields">
        {FIELDS.map(({ name, ...input }) => {
          const id = `${baseId}-${name}`;
          const error = errors[name]?.message;
          return (
            <div key={name} className="sales-contact-field" data-field={name}>
              <label htmlFor={id}>{copy.fields[name].label}</label>
              <input
                id={id}
                {...input}
                placeholder={copy.fields[name].placeholder}
                aria-required
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${id}-error` : undefined}
                readOnly={isSubmitting}
                {...register(name)}
              />
              {error ? <small id={`${id}-error`}>{error}</small> : null}
            </div>
          );
        })}
      </div>

      <div ref={sendRef} className="sales-contact-send">
        {failure ? (
          <p
            ref={failureRef}
            tabIndex={-1}
            role="alert"
            className="sales-contact-failure"
          >
            {failure.message}
          </p>
        ) : null}
        {captchaArmed ? (
          <TurnstileWidget
            {...captcha.widgetProps}
            size="flexible"
            className="sales-contact-captcha"
            appearance="interaction-only"
            theme="light"
          />
        ) : null}
        <button
          type="submit"
          className="landing-btn sales-contact-submit"
          disabled={isSubmitting}
        >
          {isSubmitting ? copy.submitting : failure ? copy.retry : copy.submit}
        </button>
      </div>

      <p className="sales-contact-legal">
        {copy.privacy} <Link to="/privacy">{copy.privacyLink}</Link>
      </p>
    </form>
  );
}
