/**
 * Formulario de contacto con ventas y sus estados: faltan datos, no se pudo
 * enviar y enviado. Lámina `Web-Landing-Contacto-Estados`.
 *
 * Toma los colores y las fuentes de `.landing-root`.
 */
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useForm, type FieldErrors } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check } from "lucide-react";
import { ApiError } from "@shared/api/interceptors/error-handler";
import { TurnstileWidget } from "@shared/ui/turnstile/TurnstileWidget";
import { useTurnstileToken } from "@shared/ui/turnstile/useTurnstileToken";
import type { SalesContactSource } from "../domain/entities";
import { useSendSalesContact } from "../application/useSendSalesContact";
import { salesContactCopy as copy } from "./salesContactCopy";
import {
  formatMexicanPhone,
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

/**
 * El correo pudo haber salido: el navegador o la api dejaron de esperar, o
 * contestó el balanceador (sin código) en lugar de la api.
 */
function isUnconfirmed(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === 504 ||
      ([502, 503].includes(error.status) && !error.code) ||
      error.code === "TIMEOUT" ||
      error.code === "NETWORK_ERROR")
  );
}

function failureMessage(error: unknown): string {
  if (isUnconfirmed(error)) return copy.failure.unconfirmed;
  const code = error instanceof ApiError ? error.code : undefined;
  if (code === "RATE_LIMIT_EXCEEDED") return copy.failure.rateLimit;
  if (code === "CAPTCHA_REQUIRED" || code === "CAPTCHA_INVALID") {
    return copy.failure.captchaRejected;
  }
  return copy.failure.generic;
}

function scrollToCenter(element: Element | null | undefined) {
  element?.scrollIntoView({
    block: "center",
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
  });
}

type SalesContactFormProps = {
  /** Motrices elegidas en Precios; se copian mientras no se edite el campo. */
  fleetUnits: number;
  source: SalesContactSource;
};

export function SalesContactForm({
  fleetUnits,
  source,
}: SalesContactFormProps) {
  const baseId = useId();
  /** Un objeto por intento: el foco vuelve al aviso aunque el texto se repita. */
  const [failure, setFailure] = useState<{
    message: string;
    /** El aviso va junto al recuadro de Cloudflare, no al inicio. */
    atCaptcha?: boolean;
  } | null>(null);
  const [invalidField, setInvalidField] = useState<{ id: string } | null>(null);
  const [sentPhone, setSentPhone] = useState<string | null>(null);
  /** Cloudflare se carga hasta que alguien usa el formulario. */
  const [captchaArmed, setCaptchaArmed] = useState(false);
  const captcha = useTurnstileToken();
  const failureRef = useRef<HTMLParagraphElement>(null);
  const sendRef = useRef<HTMLDivElement>(null);
  const successRef = useRef<HTMLHeadingElement>(null);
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

  useEffect(() => {
    if (sentPhone) successRef.current?.focus();
  }, [sentPhone]);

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

    try {
      await sendContact.mutateAsync({
        contact: { ...values, source },
        captchaToken: verification.token,
        previousUnconfirmed: previousUnconfirmed.current,
      });
      previousUnconfirmed.current = false;
      setSentPhone(formatMexicanPhone(values.phone));
    } catch (error) {
      if (isUnconfirmed(error)) previousUnconfirmed.current = true;
      setFailure({ message: failureMessage(error) });
      // El token es de un solo uso: el siguiente intento necesita otro.
      captcha.resetToken();
    }
  };

  if (sentPhone) {
    return (
      <div className="sales-contact">
        <span className="sales-contact-done" aria-hidden>
          <Check strokeWidth={2.4} />
        </span>
        <h3 ref={successRef} tabIndex={-1} className="sales-contact-title">
          {copy.success.title}
        </h3>
        <p>{copy.success.body(sentPhone)}</p>
      </div>
    );
  }

  const failureNotice = failure ? (
    <p
      ref={failureRef}
      tabIndex={-1}
      role="alert"
      className="sales-contact-failure"
    >
      {failure.message}
    </p>
  ) : null;

  return (
    <form
      className="sales-contact"
      noValidate
      aria-labelledby={`${baseId}-title`}
      onSubmit={(event) => void handleSubmit(onSubmit, onInvalid)(event)}
      onFocusCapture={() => setCaptchaArmed(true)}
    >
      <h3 id={`${baseId}-title`} className="sales-contact-title">
        {copy.title}
      </h3>

      {failure?.atCaptcha ? null : failureNotice}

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
                {...register(name)}
              />
              {error ? <small id={`${id}-error`}>{error}</small> : null}
            </div>
          );
        })}
      </div>

      <div ref={sendRef} className="sales-contact-send">
        {failure?.atCaptcha ? failureNotice : null}
        {captchaArmed ? (
          <TurnstileWidget
            {...captcha.widgetProps}
            size="flexible"
            className="sales-contact-captcha"
            appearance="interaction-only"
            theme="light"
          />
        ) : null}
        <button type="submit" className="landing-cta" disabled={isSubmitting}>
          {isSubmitting ? copy.submitting : failure ? copy.retry : copy.submit}
        </button>
      </div>

      <p className="sales-contact-legal">
        {copy.privacy} <Link to="/privacy">{copy.privacyLink}</Link>
      </p>
    </form>
  );
}
