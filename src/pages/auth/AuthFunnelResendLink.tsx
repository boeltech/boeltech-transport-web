/**
 * «Enviar de nuevo»: la verificación es de un solo uso, así que al pedir otro
 * correo se muestra de nuevo y el envío sale cuando se completa. Un minuto
 * después de enviarlo se puede pedir otro.
 */
import { useEffect, useRef, useState } from "react";
import { TurnstileWidget } from "@shared/ui/turnstile";
import { useTurnstileToken } from "@shared/ui/turnstile/useTurnstileToken";
import { AuthFunnelError } from "./AuthFunnelError";
import { authFunnelCopy } from "./authFunnelCopy";
import {
  authFunnelCaptchaMessage,
  authFunnelErrorMessage,
} from "./authFunnelErrors";
import { useAuthFunnelError } from "./useAuthFunnelError";

export const RESEND_AGAIN_MS = 60_000;

type AuthFunnelResendLinkProps = {
  onSend: (captchaToken: string | null) => Promise<unknown>;
  copy: { resend: string; resending: string; resent: string };
  /** Texto de demasiados intentos; por omisión, el del acceso. */
  rateLimit?: string;
};

export function AuthFunnelResendLink({
  onSend,
  copy,
  rateLimit,
}: AuthFunnelResendLinkProps) {
  const [state, setState] = useState<"idle" | "verifying" | "sending" | "sent">(
    "idle",
  );
  /** El aviso sigue a la vista cuando el botón vuelve. */
  const [resent, setResent] = useState(false);
  const resentRef = useRef<HTMLParagraphElement>(null);
  const [error, setError] = useAuthFunnelError();
  /** Cloudflare se carga hasta que alguien pide otro correo. */
  const [captchaArmed, setCaptchaArmed] = useState(false);
  const captcha = useTurnstileToken();
  /** Un solo envío por clic. */
  const inFlight = useRef(false);

  useEffect(() => {
    if (state !== "sent") return;
    // El botón se quitó con el foco puesto: pasa al aviso, que queda en su lugar.
    if (document.activeElement === document.body) resentRef.current?.focus();
    const timer = setTimeout(() => setState("idle"), RESEND_AGAIN_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const send = async () => {
    setError(null);
    setResent(false);
    setCaptchaArmed(true);
    setState("verifying");
    const verification = await captcha.requestToken({ waitForPerson: true });
    if (verification.problem) {
      setError(authFunnelCaptchaMessage(verification.problem));
      setState("idle");
      return;
    }

    setState("sending");
    try {
      await onSend(verification.token);
      setState("sent");
      setResent(true);
      setCaptchaArmed(false);
    } catch (err: unknown) {
      setError(authFunnelErrorMessage(err, rateLimit));
      setState("idle");
      captcha.resetToken();
    }
  };

  const start = async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    await send();
    inFlight.current = false;
  };

  const labels = {
    idle: copy.resend,
    verifying: authFunnelCopy.captchaVerifying,
    sending: copy.resending,
  };

  return (
    <div className="auth-sign-resend">
      <AuthFunnelError error={error} plain className="auth-sign-alert" />
      {captchaArmed ? (
        <TurnstileWidget
          {...captcha.widgetProps}
          className="auth-sign-captcha"
        />
      ) : null}
      <div className="auth-sign-resend-row">
        {/* Siempre montada: así el lector de pantalla anuncia el cambio. */}
        <p ref={resentRef} tabIndex={-1} aria-live="polite">
          {resent ? copy.resent : null}
        </p>
        {state !== "sent" ? (
          <button
            type="button"
            className="auth-sign-link"
            // `disabled` le quitaría el foco mientras se envía.
            aria-disabled={state !== "idle"}
            onClick={() => void start()}
          >
            {labels[state]}
          </button>
        ) : (
          // Guarda el lugar del enlace: al volver no mueve la pantalla.
          <span aria-hidden className="auth-sign-resend-space">
            {copy.resend}
          </span>
        )}
      </div>
    </div>
  );
}
