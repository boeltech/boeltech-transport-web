/**
 * «Recibimos tus datos» y la corrección del teléfono, en el mismo recuadro.
 * Lámina `Web-Landing-Corregir-Telefono`. Nada se guarda en el navegador: al
 * recargar se pierde la opción.
 */
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check } from "lucide-react";
import { z } from "zod";
import { TurnstileWidget } from "@shared/ui/turnstile/TurnstileWidget";
import { useTurnstileToken } from "@shared/ui/turnstile/useTurnstileToken";
import type { SalesContact } from "../domain/entities";
import { useSendSalesContact } from "../application/useSendSalesContact";
import { salesContactCopy } from "./salesContactCopy";
import {
  isUnconfirmed,
  salesContactFailureKind,
  scrollToCenter,
} from "./salesContactFailure";
import { formatMexicanPhone, salesContactSchema } from "./salesContactSchema";

const copy = salesContactCopy.correction;
/** Los de Cloudflare son los del formulario. */
const failureCopy = { ...salesContactCopy.failure, ...copy.failure };

type SalesContactSentProps = {
  /** Lo que ventas ya recibió. */
  contact: SalesContact;
};

export function SalesContactSent({ contact }: SalesContactSentProps) {
  const [phone, setPhone] = useState(contact.phone);
  const [isCorrected, setIsCorrected] = useState(false);
  const [isCorrecting, setIsCorrecting] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const openRef = useRef<HTMLButtonElement>(null);
  const wasCancelled = useRef(false);
  /** Se conserva al cancelar, hasta una corrección bien terminada. */
  const previousUnconfirmed = useRef(false);

  useEffect(() => {
    if (isCorrecting) return;
    if (wasCancelled.current) openRef.current?.focus();
    else titleRef.current?.focus();
    wasCancelled.current = false;
  }, [isCorrecting]);

  if (isCorrecting) {
    return (
      <PhoneCorrection
        contact={{ ...contact, phone }}
        previousUnconfirmedRef={previousUnconfirmed}
        onCorrected={(corrected) => {
          setPhone(corrected);
          setIsCorrected(true);
          setIsCorrecting(false);
        }}
        onCancel={() => {
          wasCancelled.current = true;
          setIsCorrecting(false);
        }}
      />
    );
  }

  return (
    <div className="sales-contact">
      <span className="sales-contact-done" aria-hidden>
        <Check strokeWidth={2.4} />
      </span>
      <h3 ref={titleRef} tabIndex={-1} className="sales-contact-title">
        {isCorrected ? copy.successTitle : salesContactCopy.success.title}
      </h3>
      {/* Con espacios duros: el teléfono no se parte entre líneas. */}
      <p>
        {salesContactCopy.success.body(
          formatMexicanPhone(phone).replaceAll(" ", "\u00a0"),
        )}
      </p>
      <div className="sales-contact-correct">
        <span>{copy.question}</span>
        <button
          ref={openRef}
          type="button"
          onClick={() => setIsCorrecting(true)}
        >
          {copy.open}
        </button>
      </div>
    </div>
  );
}

type PhoneCorrectionProps = {
  contact: SalesContact;
  previousUnconfirmedRef: RefObject<boolean>;
  onCorrected: (phone: string) => void;
  onCancel: () => void;
};

function PhoneCorrection({
  contact,
  previousUnconfirmedRef,
  onCorrected,
  onCancel,
}: PhoneCorrectionProps) {
  const baseId = useId();
  const phoneId = `${baseId}-phone`;
  /** Un objeto por intento: el foco vuelve al aviso aunque el texto se repita. */
  const [failure, setFailure] = useState<{
    message: string;
    atCaptcha?: boolean;
  } | null>(null);
  /** Token propio: el del primer envío ya se usó. */
  const captcha = useTurnstileToken();
  const fieldRef = useRef<HTMLDivElement>(null);
  const failureRef = useRef<HTMLParagraphElement>(null);
  const sendRef = useRef<HTMLDivElement>(null);
  const sendContact = useSendSalesContact();

  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(
      z.object({
        phone: salesContactSchema.shape.phone.refine(
          (value) => value !== contact.phone,
          copy.samePhone,
        ),
      }),
    ),
    defaultValues: { phone: formatMexicanPhone(contact.phone) },
  });

  useEffect(() => setFocus("phone"), [setFocus]);

  useEffect(() => {
    if (!failure) return;
    failureRef.current?.focus({ preventScroll: failure.atCaptcha });
    if (failure.atCaptcha) scrollToCenter(sendRef.current);
  }, [failure]);

  const onSubmit = async ({ phone }: { phone: string }) => {
    setFailure(null);

    if (!navigator.onLine) {
      setFailure({ message: failureCopy.generic });
      return;
    }

    const verification = await captcha.requestToken();
    if (verification.problem) {
      setFailure(
        verification.problem === "interactive"
          ? { message: failureCopy.captchaRequired, atCaptcha: true }
          : { message: failureCopy.captchaNotLoaded },
      );
      return;
    }

    try {
      await sendContact.mutateAsync({
        contact: { ...contact, phone, previousPhone: contact.phone },
        captchaToken: verification.token,
        previousUnconfirmed: previousUnconfirmedRef.current,
      });
      previousUnconfirmedRef.current = false;
      onCorrected(phone);
    } catch (error) {
      if (isUnconfirmed(error)) previousUnconfirmedRef.current = true;
      setFailure({ message: failureCopy[salesContactFailureKind(error)] });
      captcha.resetToken();
    }
  };

  const error = errors.phone?.message;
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
      onSubmit={(event) =>
        void handleSubmit(onSubmit, () => scrollToCenter(fieldRef.current))(
          event,
        )
      }
    >
      <h3 id={`${baseId}-title`} className="sales-contact-title">
        {copy.title}
      </h3>

      {failure?.atCaptcha ? null : failureNotice}

      <div ref={fieldRef} className="sales-contact-field">
        <label htmlFor={phoneId}>{salesContactCopy.fields.phone.label}</label>
        <input
          id={phoneId}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder={salesContactCopy.fields.phone.placeholder}
          aria-required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${phoneId}-error` : undefined}
          {...register("phone")}
        />
        {error ? <small id={`${phoneId}-error`}>{error}</small> : null}
      </div>

      <div ref={sendRef} className="sales-contact-send">
        {failure?.atCaptcha ? failureNotice : null}
        <TurnstileWidget
          {...captcha.widgetProps}
          size="flexible"
          className="sales-contact-captcha"
          appearance="interaction-only"
          theme="light"
        />
        <button type="submit" className="landing-cta" disabled={isSubmitting}>
          {isSubmitting
            ? salesContactCopy.submitting
            : failure
              ? salesContactCopy.retry
              : copy.submit}
        </button>
        <button
          type="button"
          className="landing-cta-secondary"
          disabled={isSubmitting}
          onClick={onCancel}
        >
          {copy.cancel}
        </button>
      </div>
    </form>
  );
}
